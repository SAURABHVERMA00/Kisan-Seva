import type { Request, Response } from 'express';
import { getAuthUser } from '../../utils/getAuthUser';
import * as notificationService from './notification.service';
import type { ListNotificationsQuery, UpdatePreferencesInput } from './notification.types';

/** Notification controllers. The user's ID always comes from the login token. */
type NotificationParams = { notificationId: string };

export async function listNotifications(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const result = await notificationService.listNotifications(
    user.id,
    res.locals.query as ListNotificationsQuery,
  );

  res.json({ success: true, message: 'Notifications fetched successfully', data: result });
}

export async function getUnreadCount(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const unreadCount = await notificationService.getUnreadCount(user.id);

  res.json({ success: true, message: 'Unread count fetched successfully', data: { unreadCount } });
}

export async function markAsRead(req: Request<NotificationParams>, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const notification = await notificationService.markAsRead(req.params.notificationId, user.id);

  res.json({ success: true, message: 'Notification marked as read', data: { notification } });
}

export async function markAllAsRead(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const updatedCount = await notificationService.markAllAsRead(user.id);

  res.json({
    success: true,
    message: 'All notifications marked as read',
    data: { updatedCount },
  });
}

export async function deleteNotification(
  req: Request<NotificationParams>,
  res: Response,
): Promise<void> {
  const user = getAuthUser(req);
  await notificationService.deleteNotification(req.params.notificationId, user.id);

  res.json({ success: true, message: 'Notification deleted', data: null });
}

export async function getPreferences(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const preferences = await notificationService.getPreferences(user.id);

  res.json({ success: true, message: 'Preferences fetched successfully', data: { preferences } });
}

export async function updatePreferences(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const preferences = await notificationService.updatePreferences(
    user.id,
    req.body as UpdatePreferencesInput,
  );

  res.json({ success: true, message: 'Preferences updated', data: { preferences } });
}
