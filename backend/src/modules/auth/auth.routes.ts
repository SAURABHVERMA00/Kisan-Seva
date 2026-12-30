import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { loginEmailLimiter, loginIpLimiter, registerLimiter } from '../../middleware/rateLimit';
import { validateBody } from '../../middleware/validate';
import * as authController from './auth.controller';
import { loginSchema, registerSchema } from './auth.validation';

/** Mounted at /api/auth in app.ts. */
export const authRouter = Router();

authRouter.post(
  '/register',
  registerLimiter,
  validateBody(registerSchema),
  authController.register,
);
// The IP limiter runs first; the email limiter needs the validated body.
authRouter.post(
  '/login',
  loginIpLimiter,
  validateBody(loginSchema),
  loginEmailLimiter,
  authController.login,
);
authRouter.get('/me', authenticate, authController.me);
authRouter.post('/logout', authenticate, authController.logout);
