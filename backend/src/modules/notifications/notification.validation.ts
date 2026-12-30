import { z } from 'zod';
import { NotificationType } from '../../generated/prisma/enums';
import { booleanQuerySchema, uuidSchema } from '../../utils/commonSchemas';
import { paginationQuery } from '../../utils/pagination';

export const notificationIdParamsSchema = z.object({ notificationId: uuidSchema });

/** ?page=1&limit=20&isRead=false&type=ORDER_SHIPPED */
export const listNotificationsQuerySchema = z.object({
  ...paginationQuery,
  isRead: booleanQuerySchema.optional(),
  type: z.enum(NotificationType).optional(),
});

/** Any subset of the switches; at least one. Fields left out keep their value. */
export const updatePreferencesSchema = z
  .object({
    emailEnabled: z.boolean(),
    smsEnabled: z.boolean(),
    orderUpdates: z.boolean(),
    paymentUpdates: z.boolean(),
    promotional: z.boolean(),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'Send at least one preference to change');
