import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { verifyAccessToken } from '../utils/jwt';

/**
 * Authentication: answers "who is making this request?".
 *
 * Expects the header  Authorization: Bearer <token>
 * If the token is valid and the user still exists and is active,
 * sets req.user = { id, role } and lets the request continue.
 * Otherwise responds with 401.
 */
export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization;
  const [scheme, token] = header?.split(' ') ?? [];

  if (scheme !== 'Bearer' || !token) {
    throw new AppError(
      401,
      'Authentication required. Send an "Authorization: Bearer <token>" header.',
    );
  }

  const { userId } = verifyAccessToken(token);

  // Look the user up on every request, so a deleted or deactivated account
  // stops working immediately instead of when the token expires.
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, isActive: true },
  });

  if (!user) {
    throw new AppError(401, 'Invalid token');
  }
  if (!user.isActive) {
    throw new AppError(401, 'This account has been deactivated');
  }

  // The role comes from the database, not from the token or the client,
  // so a role change takes effect straight away.
  req.user = { id: user.id, role: user.role };
  next();
}
