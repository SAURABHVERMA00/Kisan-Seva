import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

/** Reads the HTTP status that Express/body-parser attach to their own errors (e.g. 400 for bad JSON). */
function getHttpStatus(err: unknown): number | undefined {
  if (typeof err === 'object' && err !== null && 'status' in err) {
    const status = (err as { status: unknown }).status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return status;
    }
  }
  return undefined;
}

/**
 * Central error handler. Every error thrown in a route or passed to next(err) ends up here.
 * Express recognises it as an error handler because it has four parameters.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  // Errors we threw on purpose: safe to show the message to the client.
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      // Only present for validation failures.
      ...(err.errors ? { errors: err.errors } : {}),
    });
    return;
  }

  // Client errors raised by Express itself, such as malformed JSON bodies.
  const status = getHttpStatus(err);
  if (status !== undefined) {
    const message = err instanceof Error ? err.message : 'Bad request';
    res.status(status).json({ success: false, message });
    return;
  }

  // Anything else is an unexpected bug: log it, but hide details in production.
  console.error(err);
  const message =
    env.NODE_ENV === 'production' || !(err instanceof Error)
      ? 'Internal server error'
      : err.message;
  res.status(500).json({ success: false, message });
}
