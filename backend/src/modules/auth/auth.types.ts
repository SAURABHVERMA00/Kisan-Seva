import type { z } from 'zod';
import type { UserRole } from '../../generated/prisma/enums';
import type { loginSchema, registerSchema } from './auth.validation';

/** Request bodies, derived from the Zod schemas so they can never drift apart. */
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

/** The user fields that are safe to send to clients. There is no passwordHash here. */
export interface SafeUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
}

export interface LoginResult {
  user: SafeUser;
  accessToken: string;
}
