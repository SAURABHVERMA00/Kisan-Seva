import { z } from 'zod';
import { emailSchema, indianMobileSchema } from '../../utils/commonSchemas';

/**
 * Note: there is deliberately no `role` field. Zod removes unknown fields,
 * so a client that sends { "role": "SUPER_ADMIN" } has it ignored.
 */
export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(100, 'Name must be at most 100 characters'),
  email: emailSchema,
  phone: indianMobileSchema,
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    // bcrypt only looks at the first 72 bytes of a password. Letters outside
    // plain English take 2-4 bytes each, so the bytes are checked as well.
    .max(72, 'Password must be at most 72 characters')
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password is too long')
    .regex(/[A-Za-z]/, 'Password must contain at least one letter')
    .regex(/\d/, 'Password must contain at least one number'),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required').max(72, 'Password is too long'),
});
