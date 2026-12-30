import { prisma } from '../../config/prisma';
import { NotificationChannel, NotificationDeliveryStatus } from '../../generated/prisma/enums';
import { getEmailProvider } from './notification.email';
import { getSmsProvider, toInternationalNumber } from './notification.sms';

/**
 * Sends the email and SMS copies of notifications.
 *
 * Deliveries are rows in `notification_deliveries`, written in the same
 * transaction as the business change (this pattern is called an "outbox").
 * This file picks up PENDING rows and hands them to the provider. Because it
 * reads from the database, it can only ever see deliveries whose transaction
 * was committed: nothing is sent for an order that was rolled back.
 *
 * Each row is claimed (PENDING -> SENDING) with a conditional UPDATE before it
 * is sent, so two runs, or two servers, never send the same message twice.
 *
 * A failed send is retried up to MAX_ATTEMPTS, then marked FAILED. A row left in
 * SENDING by a crash is NOT retried: we cannot know whether the provider got
 * it, and a missing email is better than a duplicate one.
 */

const MAX_ATTEMPTS = 3;
const BATCH_SIZE = 25;
/** A row still SENDING after this long belongs to a run that died. */
const STALE_SENDING_MS = 10 * 60_000;
const SWEEP_INTERVAL_MS = 60_000;

/** True when at least one external channel has a provider. */
export function hasExternalChannels(): boolean {
  return getEmailProvider() !== null || getSmsProvider() !== null;
}

function shortReason(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  return text.replace(/\s+/g, ' ').trim().slice(0, 200);
}

async function sendOne(delivery: {
  channel: NotificationChannel;
  notification: {
    title: string;
    message: string;
    user: { name: string; email: string; phone: string | null };
  };
}): Promise<string> {
  const { title, message, user } = delivery.notification;

  if (delivery.channel === NotificationChannel.EMAIL) {
    const provider = getEmailProvider();
    if (!provider) throw new Error('Email is not configured');
    await provider.send({
      to: user.email,
      subject: `AgroMart: ${title}`,
      text: `Hello ${user.name},\n\n${message}\n\nAgroMart`,
    });
    return provider.name;
  }

  if (delivery.channel === NotificationChannel.SMS) {
    const provider = getSmsProvider();
    if (!provider) throw new Error('SMS is not configured');
    if (!user.phone) throw new Error('The user has no phone number');
    await provider.send({ to: toInternationalNumber(user.phone), text: `AgroMart: ${message}` });
    return provider.name;
  }

  throw new Error(`Channel ${delivery.channel} is not delivered externally`);
}

/** How long a failed delivery waits: after its 1st failure, after its 2nd. */
const RETRY_DELAYS_MS = [60_000, 5 * 60_000] as const;

let running = false;

/**
 * Sends one batch of pending deliveries. Never throws: every failure is
 * recorded on its row or logged.
 */
export async function runPendingDeliveries(): Promise<void> {
  if (running || !hasExternalChannels()) {
    return;
  }
  running = true;
  let more = false;
  try {
    // Give up on rows a dead run left behind (see the note at the top).
    await prisma.notificationDelivery.updateMany({
      where: {
        status: NotificationDeliveryStatus.SENDING,
        updatedAt: { lt: new Date(Date.now() - STALE_SENDING_MS) },
      },
      data: {
        status: NotificationDeliveryStatus.FAILED,
        lastError: 'Interrupted while sending; not retried, to avoid a duplicate',
      },
    });

    // New messages go out at once. One that failed waits before its next try
    // (1 minute after the first failure, 5 minutes after the second), so a
    // provider that is down for a moment does not use up all the attempts
    // within seconds.
    const now = Date.now();
    const pending = await prisma.notificationDelivery.findMany({
      where: {
        status: NotificationDeliveryStatus.PENDING,
        OR: [
          { attempts: 0 },
          { attempts: 1, updatedAt: { lt: new Date(now - RETRY_DELAYS_MS[0]) } },
          { attempts: { gte: 2 }, updatedAt: { lt: new Date(now - RETRY_DELAYS_MS[1]) } },
        ],
      },
      select: {
        id: true,
        channel: true,
        attempts: true,
        notification: {
          select: {
            title: true,
            message: true,
            user: { select: { name: true, email: true, phone: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
      take: BATCH_SIZE,
    });

    for (const delivery of pending) {
      // Claim it. If another run got there first, this matches nothing.
      const { count } = await prisma.notificationDelivery.updateMany({
        where: { id: delivery.id, status: NotificationDeliveryStatus.PENDING },
        data: { status: NotificationDeliveryStatus.SENDING, attempts: { increment: 1 } },
      });
      if (count === 0) continue;

      try {
        const providerName = await sendOne(delivery);
        await prisma.notificationDelivery.update({
          where: { id: delivery.id },
          data: {
            status: NotificationDeliveryStatus.SENT,
            provider: providerName,
            sentAt: new Date(),
            lastError: null,
          },
        });
      } catch (err) {
        const attempts = delivery.attempts + 1;
        const givenUp = attempts >= MAX_ATTEMPTS;
        // Logged without the recipient or the text of the message.
        console.error(
          `[notifications] ${delivery.channel} delivery ${delivery.id} failed ` +
            `(attempt ${attempts}/${MAX_ATTEMPTS}): ${shortReason(err)}`,
        );
        await prisma.notificationDelivery.update({
          where: { id: delivery.id },
          data: {
            // Back to PENDING means "try again on the next run".
            status: givenUp
              ? NotificationDeliveryStatus.FAILED
              : NotificationDeliveryStatus.PENDING,
            lastError: shortReason(err),
          },
        });
      }
    }
    // A full batch means more are probably waiting: do not leave them for the
    // next sweep a minute from now.
    more = pending.length === BATCH_SIZE;
  } catch (err) {
    console.error('[notifications] Delivery run failed:', shortReason(err));
  } finally {
    running = false;
  }
  if (more) {
    scheduleDeliveryRun();
  }
}

let scheduled: NodeJS.Timeout | null = null;

/**
 * Asks for a delivery run in a moment. Called when deliveries are queued inside
 * a transaction: by the time the run starts, that transaction has normally
 * committed. If it has not, the rows are simply picked up by the next sweep.
 */
export function scheduleDeliveryRun(delayMs = 1500): void {
  if (scheduled || !hasExternalChannels()) {
    return;
  }
  scheduled = setTimeout(() => {
    scheduled = null;
    void runPendingDeliveries();
  }, delayMs);
  scheduled.unref();
}

/**
 * Sweeps for pending deliveries once a minute while the server runs: this is
 * what retries failed sends and catches anything a scheduled run missed.
 * Does nothing at all when neither email nor SMS is configured.
 * Returns a function that stops the timer (used on shutdown).
 */
export function startNotificationDeliveryTimer(): () => void {
  if (!hasExternalChannels()) {
    return () => undefined;
  }
  const timer = setInterval(() => void runPendingDeliveries(), SWEEP_INTERVAL_MS);
  timer.unref();
  return () => clearInterval(timer);
}
