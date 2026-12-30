import type { z } from 'zod';
import type {
  listNotificationsQuerySchema,
  updatePreferencesSchema,
} from './notification.validation';

/** Request shapes, derived from the Zod schemas so they can never drift apart. */
export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
