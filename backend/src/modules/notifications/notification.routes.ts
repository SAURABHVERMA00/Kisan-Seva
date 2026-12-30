import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate';
import * as notificationController from './notification.controller';
import {
  listNotificationsQuerySchema,
  notificationIdParamsSchema,
  updatePreferencesSchema,
} from './notification.validation';

/**
 * Notification routes. Mounted at /api/notifications in app.ts.
 *
 * Open to every logged-in user, whatever their role: farmers, shop owners and
 * Super Admins all receive notifications. There is no authorize() here because
 * the rule is not about roles but about ownership, and that is enforced in
 * notification.service.ts: every query filters on the logged-in user's ID.
 */
export const notificationRouter = Router();

notificationRouter.use(authenticate);

const checkId = validateParams(notificationIdParamsSchema);

// Fixed paths must come before '/:notificationId'.
notificationRouter.get(
  '/',
  validateQuery(listNotificationsQuerySchema),
  notificationController.listNotifications,
);
notificationRouter.get('/unread-count', notificationController.getUnreadCount);
notificationRouter.patch('/read-all', notificationController.markAllAsRead);

notificationRouter.get('/preferences', notificationController.getPreferences);
notificationRouter.patch(
  '/preferences',
  validateBody(updatePreferencesSchema),
  notificationController.updatePreferences,
);

notificationRouter.patch('/:notificationId/read', checkId, notificationController.markAsRead);
notificationRouter.delete('/:notificationId', checkId, notificationController.deleteNotification);
