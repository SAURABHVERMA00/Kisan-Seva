import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../generated/prisma/enums';
import { AppError } from '../utils/AppError';

/**
 * Authorization: answers "is this user allowed to do this?".
 * Always use it after `authenticate`.
 *
 * Usage:
 *   router.get('/admin', authenticate, authorize(UserRole.SUPER_ADMIN), handler);
 *   router.get('/staff', authenticate, authorize(UserRole.SUPER_ADMIN, UserRole.SHOP_OWNER), handler);
 */
export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      // authenticate did not run first: treat the request as not logged in.
      next(new AppError(401, 'Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError(403, 'You do not have permission to perform this action'));
      return;
    }

    next();
  };
}
