import type { NextFunction, Request, Response } from 'express';

/**
 * Adds a few standard security headers to every response. This API only ever
 * returns JSON, so the headers are simple and cannot break a client:
 *
 *   X-Content-Type-Options: nosniff   browsers must not guess a different content type
 *   X-Frame-Options: DENY             responses may not be shown inside a frame
 *   Referrer-Policy: no-referrer      our URLs are not passed on to other sites
 *
 * HTTPS-only headers (Strict-Transport-Security) belong on the reverse proxy
 * that terminates TLS in production, not here.
 */
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
}
