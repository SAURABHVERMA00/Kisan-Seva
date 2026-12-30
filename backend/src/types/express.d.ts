import type { UserRole } from '../generated/prisma/enums';

/**
 * Adds `req.user` to Express's Request type.
 * The `authenticate` middleware fills it in after checking the JWT.
 */
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: UserRole;
      };
    }
  }
}

export {};
