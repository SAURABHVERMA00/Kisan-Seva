import { randomUUID } from 'node:crypto';
import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import {
  NotificationChannel,
  NotificationType,
  type NotificationReferenceType,
} from '../../generated/prisma/enums';
import { AppError } from '../../utils/AppError';
import { buildPagination, toSkipTake } from '../../utils/pagination';
import { scheduleDeliveryRun } from './notification.delivery';
import { getEmailProvider } from './notification.email';
import { getSmsProvider } from './notification.sms';
import type { ListNotificationsQuery, UpdatePreferencesInput } from './notification.types';

/**
 * Creating and reading notifications.
 *
 * How a notification comes to exist:
 *
 *   1. Business code (an order is placed, a payment is verified...) calls one of
 *      the functions in notification.events.ts, inside its own transaction.
 *   2. That calls notifyInTransaction() here, which inserts the in-app
 *      notification rows IN THE SAME TRANSACTION. So a notification exists
 *      exactly when the event really happened: if the order is rolled back, so
 *      is its notification.
 *   3. If email or SMS is configured, a "delivery" row is inserted alongside.
 *      The actual sending happens later, outside the transaction
 *      (notification.delivery.ts), so a slow or broken provider can neither
 *      delay nor undo the business operation.
 *
 * Duplicates are stopped by the database: (userId, dedupeKey) is unique and
 * rows are inserted with ON CONFLICT DO NOTHING. A repeated request or webhook
 * tries to insert the same key again and simply inserts nothing.
 */

type Db = Prisma.TransactionClient;

/** The one shape every notification is created from. */
export interface NotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  /** The record this is about, so the frontend can link to it. */
  reference?: { type: NotificationReferenceType; id: string };
  /**
   * Identifies the business event. Leave it out to get
   * "<type>:<reference type>:<reference id>", which is right whenever the event
   * can happen only once for that record (an order is placed once).
   * Pass 'unique' for events that may legitimately repeat for the same record
   * (a shop can be suspended twice) and are already protected against repeats
   * by a status check in the business code.
   */
  dedupeKey?: string | 'unique';
}

// ── Which notifications also go out by email / SMS ───────────

type Category = 'order' | 'payment' | 'account';

/** Order and payment messages can be switched off by the user; account ones cannot. */
function categoryOf(type: NotificationType): Category {
  if (type.startsWith('PAYMENT_')) return 'payment';
  if (type.startsWith('ORDER_') || type === NotificationType.NEW_SHOP_ORDER) return 'order';
  return 'account';
}

/**
 * Every notification is emailed (when email is on), but SMS costs money per
 * message, so only the ones worth a text are sent that way.
 */
const SMS_TYPES: NotificationType[] = [
  NotificationType.SHOP_APPROVED,
  NotificationType.SHOP_REJECTED,
  NotificationType.SHOP_SUSPENDED,
  NotificationType.ORDER_PLACED,
  NotificationType.NEW_SHOP_ORDER,
  NotificationType.ORDER_SHIPPED,
  NotificationType.ORDER_DELIVERED,
  NotificationType.ORDER_CANCELLED,
  NotificationType.PAYMENT_SUCCESS,
  NotificationType.PAYMENT_REFUNDED,
];

const DEFAULT_PREFERENCES = {
  emailEnabled: true,
  smsEnabled: true,
  orderUpdates: true,
  paymentUpdates: true,
  promotional: false,
};

const preferenceSelect = {
  emailEnabled: true,
  smsEnabled: true,
  orderUpdates: true,
  paymentUpdates: true,
  promotional: true,
} satisfies Prisma.NotificationPreferenceSelect;

// ── Creating ─────────────────────────────────────────────────

/**
 * Inserts notifications (and their email/SMS deliveries) using `db`.
 * Not exported: callers use notifyInTransaction() or notifyUsers() below, which
 * add the protection that keeps a notification problem away from business data.
 */
async function insertNotifications(db: Db, inputs: NotificationInput[]): Promise<void> {
  if (inputs.length === 0) {
    return;
  }

  const rows = inputs.map((input) => ({
    id: randomUUID(),
    userId: input.userId,
    type: input.type,
    title: input.title,
    message: input.message,
    referenceType: input.reference?.type ?? null,
    referenceId: input.reference?.id ?? null,
    dedupeKey:
      input.dedupeKey === 'unique'
        ? `${input.type}:${randomUUID()}`
        : (input.dedupeKey ??
          `${input.type}:${input.reference?.type ?? 'NONE'}:${input.reference?.id ?? 'NONE'}`),
  }));

  // ON CONFLICT DO NOTHING: an event that was already notified inserts no row.
  await db.notification.createMany({ data: rows, skipDuplicates: true });

  // External channels: nothing to do unless a provider is configured.
  const emailOn = getEmailProvider() !== null;
  const smsOn = getSmsProvider() !== null;
  if (!emailOn && !smsOn) {
    return;
  }

  // Only rows that were really inserted just now have one of our new IDs.
  const inserted = await db.notification.findMany({
    where: { id: { in: rows.map((row) => row.id) } },
    select: {
      id: true,
      type: true,
      user: {
        select: {
          phone: true,
          isActive: true,
          notificationPreference: { select: preferenceSelect },
        },
      },
    },
  });

  const deliveries: { notificationId: string; channel: NotificationChannel }[] = [];
  for (const notification of inserted) {
    const { user } = notification;
    const preferences = user.notificationPreference ?? DEFAULT_PREFERENCES;
    const category = categoryOf(notification.type);

    const wanted =
      user.isActive &&
      (category !== 'order' || preferences.orderUpdates) &&
      (category !== 'payment' || preferences.paymentUpdates);
    if (!wanted) continue;

    if (emailOn && preferences.emailEnabled) {
      deliveries.push({ notificationId: notification.id, channel: NotificationChannel.EMAIL });
    }
    if (smsOn && preferences.smsEnabled && user.phone && SMS_TYPES.includes(notification.type)) {
      deliveries.push({ notificationId: notification.id, channel: NotificationChannel.SMS });
    }
  }

  if (deliveries.length > 0) {
    await db.notificationDelivery.createMany({ data: deliveries, skipDuplicates: true });
    // Sending starts shortly, and only ever sees rows whose transaction committed.
    scheduleDeliveryRun();
  }
}

function logFailure(err: unknown): void {
  console.error(
    '[notifications] Could not create a notification:',
    err instanceof Error ? err.message.trim().split('\n').pop() : err,
  );
}

/**
 * Creates notifications as part of the caller's transaction.
 *
 * A notification is never worth losing an order over. In PostgreSQL any failed
 * statement poisons the whole transaction, so a plain try/catch is not enough.
 * A SAVEPOINT is: if anything in here fails, only the work since the savepoint
 * is undone, the failure is logged, and the caller's transaction carries on
 * untouched.
 */
export async function notifyInTransaction(tx: Db, inputs: NotificationInput[]): Promise<void> {
  await withSavepoint(tx, () => insertNotifications(tx, inputs));
}

/** Runs `work` so that its failure cannot damage the surrounding transaction. */
export async function withSavepoint(tx: Db, work: () => Promise<void>): Promise<void> {
  await tx.$executeRawUnsafe('SAVEPOINT agromart_notification');
  try {
    await work();
    await tx.$executeRawUnsafe('RELEASE SAVEPOINT agromart_notification');
  } catch (err) {
    await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT agromart_notification');
    logFailure(err);
  }
}

/**
 * Creates notifications outside any transaction, for code that has already
 * saved its change. Never throws.
 */
export async function notifyUsers(inputs: NotificationInput[]): Promise<void> {
  try {
    await prisma.$transaction((tx) => insertNotifications(tx, inputs));
  } catch (err) {
    logFailure(err);
  }
}

/** Convenience for a single recipient. */
export async function notifyUser(input: NotificationInput): Promise<void> {
  await notifyUsers([input]);
}

// ── Reading (the user's own notifications) ───────────────────

const notificationSelect = {
  id: true,
  type: true,
  title: true,
  message: true,
  referenceType: true,
  referenceId: true,
  isRead: true,
  readAt: true,
  createdAt: true,
} satisfies Prisma.NotificationSelect;

type NotificationRow = Prisma.NotificationGetPayload<{ select: typeof notificationSelect }>;

function toNotificationView(row: NotificationRow) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    message: row.message,
    // What to open when the notification is clicked. Empty for general messages.
    reference:
      row.referenceType && row.referenceId
        ? { type: row.referenceType, id: row.referenceId }
        : null,
    isRead: row.isRead,
    readAt: row.readAt,
    createdAt: row.createdAt,
  };
}

const NOT_FOUND = 'Notification not found';

/** Every query below starts from this, so a user can only ever touch their own rows. */
function ownVisible(userId: string): Prisma.NotificationWhereInput {
  return { userId, deletedAt: null };
}

export async function getUnreadCount(userId: string): Promise<number> {
  return prisma.notification.count({ where: { ...ownVisible(userId), isRead: false } });
}

/** The user's notifications, newest first, optionally only read/unread or one type. */
export async function listNotifications(userId: string, query: ListNotificationsQuery) {
  const { page, limit, isRead, type } = query;
  const where: Prisma.NotificationWhereInput = {
    ...ownVisible(userId),
    ...(isRead !== undefined ? { isRead } : {}),
    ...(type ? { type } : {}),
  };

  const [total, unreadCount, rows] = await prisma.$transaction([
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { ...ownVisible(userId), isRead: false } }),
    prisma.notification.findMany({
      where,
      select: notificationSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      ...toSkipTake(page, limit),
    }),
  ]);

  return {
    notifications: rows.map(toNotificationView),
    unreadCount,
    pagination: buildPagination(page, limit, total),
  };
}

/**
 * Marks one notification as read. Someone else's notification gets the same
 * 404 as one that does not exist. Marking a read one again changes nothing.
 */
export async function markAsRead(notificationId: string, userId: string) {
  await prisma.notification.updateMany({
    where: { ...ownVisible(userId), id: notificationId, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });

  const row = await prisma.notification.findFirst({
    where: { ...ownVisible(userId), id: notificationId },
    select: notificationSelect,
  });
  if (!row) {
    throw new AppError(404, NOT_FOUND);
  }
  return toNotificationView(row);
}

/** Marks all of the user's unread notifications as read. Returns how many changed. */
export async function markAllAsRead(userId: string): Promise<number> {
  const { count } = await prisma.notification.updateMany({
    where: { ...ownVisible(userId), isRead: false },
    data: { isRead: true, readAt: new Date() },
  });
  return count;
}

/**
 * Removes a notification from the user's list.
 * The row is hidden, not erased (see `deletedAt` in schema.prisma): history is
 * kept, and the same event cannot come back as a new notification.
 */
export async function deleteNotification(notificationId: string, userId: string): Promise<void> {
  const { count } = await prisma.notification.updateMany({
    where: { ...ownVisible(userId), id: notificationId },
    data: { deletedAt: new Date() },
  });
  if (count === 0) {
    throw new AppError(404, NOT_FOUND);
  }
}

// ── Preferences ──────────────────────────────────────────────

/** The user's email/SMS choices, or the defaults if they never changed any. */
export async function getPreferences(userId: string) {
  const saved = await prisma.notificationPreference.findUnique({
    where: { userId },
    select: preferenceSelect,
  });
  return saved ?? DEFAULT_PREFERENCES;
}

export async function updatePreferences(userId: string, input: UpdatePreferencesInput) {
  return prisma.notificationPreference.upsert({
    where: { userId },
    create: { userId, ...input },
    update: input,
    select: preferenceSelect,
  });
}
