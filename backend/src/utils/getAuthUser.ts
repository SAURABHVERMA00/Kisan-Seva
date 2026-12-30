import type { Request } from 'express';
import { AppError } from './AppError';

/** The logged-in user, as set on the request by the `authenticate` middleware. */
export type AuthUser = NonNullable<Request['user']>;

/**
 * Returns req.user, or throws 401 if the route forgot to use `authenticate`.
 * Controllers call this instead of reading req.user directly, so they never
 * have to deal with it being undefined.
 */
export function getAuthUser(req: Request): AuthUser {
  if (!req.user) {
    throw new AppError(401, 'Authentication required');
  }
  return req.user;
}
