import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

/**
 * CORS: decides which websites may call this API from a browser.
 *
 * A browser attaches an `Origin` header (for example http://localhost:5173)
 * when a page on one site calls an API on another. This middleware compares it
 * with the list in CORS_ALLOWED_ORIGINS:
 *
 *   no Origin header     not a cross-site browser call (curl, a mobile app, the
 *                        Razorpay webhook): let through, CORS does not apply
 *   Origin on the list   let through, and tell the browser it is allowed
 *   Origin is this API   a same-site call: let through
 *   any other Origin     403, the request is not processed
 *
 * The list is exact: scheme + host + port, no wildcards. Login uses an
 * `Authorization: Bearer` header, not cookies, so `Access-Control-Allow-
 * Credentials` is deliberately never sent.
 *
 * CORS is enforced by browsers only. It stops other websites from using a
 * visitor's browser against this API; it is not a firewall, and every route
 * still does its own authentication and authorization.
 */

const allowedOrigins = new Set(env.CORS_ALLOWED_ORIGINS);

const ALLOWED_METHODS = 'GET, POST, PATCH, DELETE';
const ALLOWED_HEADERS = 'Authorization, Content-Type';
/** Response headers that page scripts may read (the rate-limit information). */
const EXPOSED_HEADERS = 'RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset, Retry-After';
/** How long, in seconds, a browser may remember the answer to a preflight. */
const PREFLIGHT_MAX_AGE = '600';

export function cors(req: Request, res: Response, next: NextFunction): void {
  // The answer depends on who asks, so shared caches must keep answers apart.
  res.vary('Origin');

  const origin = req.headers.origin;
  if (!origin) {
    next();
    return;
  }

  if (!allowedOrigins.has(origin)) {
    const sameSite = origin === `${req.protocol}://${req.get('host') ?? ''}`;
    if (sameSite) {
      next();
      return;
    }
    throw new AppError(403, 'This website is not allowed to use the AgroMart API');
  }

  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Expose-Headers', EXPOSED_HEADERS);

  // A "preflight": before a call with an Authorization header or a JSON body,
  // the browser first asks with OPTIONS whether that call would be allowed.
  if (req.method === 'OPTIONS' && req.headers['access-control-request-method']) {
    res.setHeader('Access-Control-Allow-Methods', ALLOWED_METHODS);
    res.setHeader('Access-Control-Allow-Headers', ALLOWED_HEADERS);
    res.setHeader('Access-Control-Max-Age', PREFLIGHT_MAX_AGE);
    res.status(204).end();
    return;
  }

  next();
}
