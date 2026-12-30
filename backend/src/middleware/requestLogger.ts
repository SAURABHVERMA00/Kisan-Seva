import type { NextFunction, Request, Response } from 'express';

/**
 * Logs one line per request once the response has been sent, e.g.
 *   GET /api/health 200 3ms
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const startedAt = Date.now();

  res.on('finish', () => {
    const durationMs = Date.now() - startedAt;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${durationMs}ms`);
  });

  next();
}
