import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import type { Prisma } from '../../generated/prisma/client';
import { OrderPaymentStatus, PaymentStatus } from '../../generated/prisma/enums';
import { AppError } from '../../utils/AppError';
import { CANCELLABLE_STATUSES } from '../orders/order.rules';
import { cancelShopOrders, lockOrderRow, syncOrderStatus } from '../orders/order.shared';
import { GatewayError, getPaymentGateway, isPaymentGatewayConfigured } from './payment.gateway';
import { reconcileGatewayPayment } from './payment.reconcile';
import { retryPendingRefunds } from './payment.refund';
import { OPEN_PAYMENT_STATUSES } from './payment.rules';

/**
 * Expiring unpaid orders.
 *
 * Checkout reserves stock straight away. If the farmer never pays, that stock
 * would stay reserved for ever and nobody else could buy it. So an order that
 * is still UNPAID once its payment window has closed is expired:
 *
 *   - every ShopOrder not yet cancelled is cancelled, which releases its stock
 *     through the same cancelShopOrders() that ordinary cancellation uses;
 *   - the order's paymentStatus becomes EXPIRED, so it can never be paid;
 *   - its unfinished payment attempts become EXPIRED.
 *
 * "Exactly once" comes from two things: the order row is locked first, so
 * expiring, paying and cancelling cannot overlap; and cancelShopOrders() only
 * acts on a ShopOrder that is still in the status it read.
 */

type Db = Prisma.TransactionClient;

const EXPIRED_REASON = 'Payment was not received in time';

/**
 * Expires one order. The caller must have locked the order row in this
 * transaction and confirmed that it is still UNPAID.
 */
export async function expireOrderInTransaction(db: Db, orderId: string): Promise<void> {
  const shopOrders = await db.shopOrder.findMany({
    where: { orderId, status: { in: CANCELLABLE_STATUSES } },
    select: {
      id: true,
      status: true,
      items: { select: { inventoryId: true, quantity: true, productName: true } },
    },
  });

  const cancelled = await cancelShopOrders(db, orderId, shopOrders, EXPIRED_REASON, 'SYSTEM');
  if (!cancelled) {
    // Cannot normally happen while the order is locked. If it does, roll
    // everything back; the next run will see the new situation and handle it.
    throw new AppError(409, 'This order changed in the meantime. Please try again.');
  }

  await db.order.update({
    where: { id: orderId },
    data: { paymentStatus: OrderPaymentStatus.EXPIRED },
  });
  await syncOrderStatus(db, orderId);

  await db.payment.updateMany({
    where: { orderId, paymentStatus: { in: OPEN_PAYMENT_STATUSES } },
    data: {
      paymentStatus: PaymentStatus.EXPIRED,
      failureReason: 'The time allowed for paying this order ran out',
    },
  });
}

export interface ExpirySummary {
  /** Orders expired in this run (stock released). */
  expired: number;
  /** Orders that turned out to be paid when we asked the gateway one last time. */
  foundPaid: number;
  /** Orders left for the next run because of an error or an unreachable gateway. */
  skipped: number;
}

/**
 * Finds unpaid orders whose payment window has closed and expires them.
 * Safe to run as often as you like, and from several places at once.
 *
 * Before an order is expired, the gateway is asked one last time whether money
 * arrived for it (the farmer may have paid and then lost their connection
 * before the result reached us). If it did, the order is marked paid instead.
 * If the gateway cannot be reached, the order is left alone until the next run:
 * it is better to hold stock a little longer than to release paid-for goods.
 */
export async function expireUnpaidOrders(batchSize = 100): Promise<ExpirySummary> {
  const cutoff = new Date(Date.now() - env.PAYMENT_WINDOW_MINUTES * 60_000);
  const summary: ExpirySummary = { expired: 0, foundPaid: 0, skipped: 0 };

  const overdue = await prisma.order.findMany({
    where: { paymentStatus: OrderPaymentStatus.UNPAID, createdAt: { lt: cutoff } },
    select: {
      id: true,
      orderNumber: true,
      payments: {
        where: { paymentStatus: { in: OPEN_PAYMENT_STATUSES }, gatewayOrderId: { not: null } },
        select: { id: true, gatewayOrderId: true },
      },
    },
    orderBy: { createdAt: 'asc' },
    take: batchSize,
  });

  for (const order of overdue) {
    try {
      // 1. Last look at the gateway.
      let paid = false;
      if (isPaymentGatewayConfigured()) {
        const gateway = getPaymentGateway();
        for (const payment of order.payments) {
          if (!payment.gatewayOrderId) continue;
          const attempts = await gateway.listOrderPayments(payment.gatewayOrderId);
          const good = attempts.find((a) => a.status === 'captured' || a.status === 'authorized');
          if (!good) continue;
          try {
            if ((await reconcileGatewayPayment(payment.id, good.id)) === 'PAID') {
              paid = true;
              break;
            }
          } catch (err) {
            // "Gateway unreachable" must postpone the expiry. Any other refusal
            // (for example an amount that does not match) means this payment
            // will never count, so it must not block the expiry for ever.
            if (err instanceof GatewayError) throw err;
            console.error(
              `[payments] Payment ${payment.id} was not accepted during expiry:`,
              err instanceof Error ? err.message : err,
            );
          }
        }
      }
      if (paid) {
        summary.foundPaid += 1;
        continue;
      }

      // 2. Expire it, unless it was paid or expired in the meantime.
      const expired = await prisma.$transaction(async (tx) => {
        await lockOrderRow(tx, order.id);
        const current = await tx.order.findUniqueOrThrow({
          where: { id: order.id },
          select: { paymentStatus: true },
        });
        if (current.paymentStatus !== OrderPaymentStatus.UNPAID) {
          return false;
        }
        await expireOrderInTransaction(tx, order.id);
        return true;
      });
      if (expired) {
        summary.expired += 1;
        console.log(
          `[payments] Order ${order.orderNumber} expired unpaid; reserved stock released`,
        );
      }
    } catch (err) {
      summary.skipped += 1;
      console.error(
        `[payments] Could not expire order ${order.orderNumber}; will retry next run:`,
        err instanceof Error ? err.message : err,
      );
    }
  }

  return summary;
}

// ── Built-in timer ───────────────────────────────────────────

/**
 * Runs expireUnpaidOrders(), then retryPendingRefunds(), every
 * PAYMENT_EXPIRY_SWEEP_SECONDS while the server is up. Returns a function that
 * stops the timer (used on shutdown).
 *
 * This is a plain in-process timer: it only runs while this server runs. If the
 * server is down, nothing expires until it is back (then everything overdue is
 * handled on the first run). Set the variable to 0 to turn it off and schedule
 * `npm run payments:expire` yourself, for example from cron.
 */
export function startPaymentExpiryTimer(): () => void {
  const seconds = env.PAYMENT_EXPIRY_SWEEP_SECONDS;
  if (seconds === 0) {
    console.log('Unpaid-order expiry timer is off (PAYMENT_EXPIRY_SWEEP_SECONDS=0)');
    return () => undefined;
  }

  let running = false;
  // Remembered so a problem that lasts (for example the database being down)
  // is logged once, not on every tick.
  let lastRunFailed = false;

  const timer = setInterval(() => {
    // Skip this tick if the previous run has not finished.
    if (running) return;
    running = true;
    expireUnpaidOrders()
      .then(() => retryPendingRefunds())
      .then(() => {
        lastRunFailed = false;
      })
      .catch((err: unknown) => {
        if (!lastRunFailed) {
          console.error(
            '[payments] Expiry run failed (will keep trying):',
            err instanceof Error ? err.message.trim().split('\n').pop() : err,
          );
        }
        lastRunFailed = true;
      })
      .finally(() => {
        running = false;
      });
  }, seconds * 1000);

  // Do not keep the process alive just for this timer.
  timer.unref();
  return () => clearInterval(timer);
}
