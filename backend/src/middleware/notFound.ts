import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/AppError';

/** Runs when no route matched the request and forwards a 404 to the error handler. */
export function notFound(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}
