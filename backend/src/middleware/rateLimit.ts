import type { Request, RequestHandler } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

/**
 * Rate limiting: a ceiling on how often one caller may hit a sensitive route.
 *
 * Only a few routes are limited, on purpose. Browsing products, the cart and
 * order operations are NOT limited by default: many farmers share one public IP
 * address (mobile networks put thousands of phones behind one address), so a
 * tight per-IP limit would lock out honest users.
 *
 *   route                     counted per     what counts
 *   POST /auth/login          IP address      failed attempts only
 *   POST /auth/login          email address   failed attempts only
 *   POST /auth/register       IP address      every request
 *   POST /payments/initiate   logged-in user  every request (shared with verify)
 *   POST /payments/verify     logged-in user  every request (shared with initiate)
 *   everything else           IP address      off unless RATE_LIMIT_GENERAL_MAX is set
 *
 * A caller over the limit gets 429 in the usual { success, message } shape,
 * plus the headers RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset and
 * Retry-After (seconds to wait).
 *
 * LIMITATION: the counters live in this process's memory. They are lost on a
 * restart, and every running copy of the server counts on its own. With N
 * copies behind a load balancer a caller really gets up to N times each limit.
 * That is fine for one server; see README "Rate limiting" before scaling out.
 */

const windowMs = env.RATE_LIMIT_WINDOW_MINUTES * 60_000;

const noLimit: RequestHandler = (_req, _res, next) => next();

interface LimiterOptions {
  /** Requests allowed per window. 0 switches this limiter off. */
  max: number;
  message: string;
  /** Who is being counted. Defaults to the caller's IP address. */
  key?: (req: Request) => string;
  /** Count only requests that end in an error (status 400 or above). */
  failedOnly?: boolean;
}

/** IPv6 users own a whole block of addresses, so they are counted per block, not per address. */
const byIp = (req: Request): string => ipKeyGenerator(req.ip ?? 'unknown');

function createLimiter(options: LimiterOptions): RequestHandler {
  if (options.max === 0) {
    return noLimit;
  }
  return rateLimit({
    windowMs,
    limit: options.max,
    standardHeaders: 'draft-6',
    legacyHeaders: false,
    skipSuccessfulRequests: options.failedOnly ?? false,
    keyGenerator: options.key ?? byIp,
    // Hand over to the central error handler, so a 429 looks like every other error.
    handler: (_req, _res, next) => next(new AppError(429, options.message)),
  });
}

const TRY_LATER = 'Please wait a few minutes and try again.';

/** Guards against one computer guessing passwords for many accounts. Put it BEFORE validation. */
export const loginIpLimiter = createLimiter({
  max: env.RATE_LIMIT_LOGIN_IP_MAX,
  message: `Too many failed login attempts from this network. ${TRY_LATER}`,
  failedOnly: true,
});

/**
 * Guards one account against password guessing from many computers.
 * Put it AFTER validation: it reads the cleaned-up (lower-cased) email.
 *
 * Trade-off: somebody who knows a user's email can lock that user out of
 * logging in for one window by failing on purpose. A successful login is never
 * counted, and the window is short, which keeps that nuisance small.
 */
export const loginEmailLimiter = createLimiter({
  max: env.RATE_LIMIT_LOGIN_MAX,
  message: `Too many failed login attempts for this account. ${TRY_LATER}`,
  failedOnly: true,
  key: (req) => {
    const body = req.body as { email?: unknown } | undefined;
    return typeof body?.email === 'string' ? `email:${body.email}` : byIp(req);
  },
});

/** Slows down automated account creation. */
export const registerLimiter = createLimiter({
  max: env.RATE_LIMIT_REGISTER_MAX,
  message: `Too many accounts were created from this network. ${TRY_LATER}`,
});

/**
 * Shared by "start a payment" and "confirm a payment": each one talks to the
 * payment gateway, so a client stuck in a loop must not be able to flood it.
 * Put it AFTER `authenticate`: it counts per user, so farmers sharing an IP
 * address never use up each other's allowance.
 */
export const paymentLimiter = createLimiter({
  max: env.RATE_LIMIT_PAYMENT_MAX,
  message: `Too many payment requests. ${TRY_LATER}`,
  key: (req) => (req.user ? `user:${req.user.id}` : byIp(req)),
});

/** Optional ceiling for the whole API, per IP address. Off unless configured. */
export const generalLimiter = createLimiter({
  max: env.RATE_LIMIT_GENERAL_MAX,
  message: `Too many requests. ${TRY_LATER}`,
});
