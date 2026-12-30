import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env';
import { UserRole } from '../generated/prisma/enums';
import { AppError } from './AppError';

/** The signing algorithm. Fixing it stops tokens signed with any other algorithm being accepted. */
const ALGORITHM = 'HS256';

/** What we put inside an access token. */
export interface AccessTokenPayload {
  userId: string;
  role: UserRole;
}

/** Shape a decoded token must have. `sub` ("subject") is the standard JWT field for the user ID. */
const tokenSchema = z.object({
  sub: z.uuid(),
  role: z.enum(UserRole),
});

/** Creates a signed access token for a user. */
export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign({ role: payload.role }, env.JWT_SECRET, {
    algorithm: ALGORITHM,
    subject: payload.userId,
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

/**
 * Checks a token's signature and expiry and returns its contents.
 * Throws a 401 AppError if the token is expired, tampered with or malformed.
 */
export function verifyAccessToken(token: string): AccessTokenPayload {
  let decoded: unknown;

  try {
    decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: [ALGORITHM] });
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new AppError(401, 'Token has expired. Please log in again.');
    }
    throw new AppError(401, 'Invalid token');
  }

  const result = tokenSchema.safeParse(decoded);
  if (!result.success) {
    throw new AppError(401, 'Invalid token');
  }

  return { userId: result.data.sub, role: result.data.role };
}
