import { Router } from 'express';
import type { Request, Response } from 'express';
import { UserRole } from '../../generated/prisma/enums';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';

/**
 * TEMPORARY - delete this file (and its line in app.ts) once real modules exist.
 *
 * These routes do nothing useful. They only demonstrate how `authenticate`
 * and `authorize` protect a route. Mounted at /api/demo in app.ts.
 */
export const roleDemoRouter = Router();

function sendAccessGranted(req: Request, res: Response): void {
  res.json({
    success: true,
    message: `Access granted to ${req.path}`,
    data: { user: req.user },
  });
}

// Every route below needs a valid token.
roleDemoRouter.use(authenticate);

roleDemoRouter.get('/admin', authorize(UserRole.SUPER_ADMIN), sendAccessGranted);
roleDemoRouter.get('/shop-owner', authorize(UserRole.SHOP_OWNER), sendAccessGranted);
roleDemoRouter.get('/farmer', authorize(UserRole.FARMER), sendAccessGranted);

// Several roles can be allowed at once.
roleDemoRouter.get(
  '/admin-or-shop-owner',
  authorize(UserRole.SUPER_ADMIN, UserRole.SHOP_OWNER),
  sendAccessGranted,
);
