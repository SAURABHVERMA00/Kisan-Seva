import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '../generated/prisma/client';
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

  // Two requests changed the same thing at the same moment and the database
  // let only one through: P2002 = a unique rule (the other request created the
  // same record first), P2034 = the two transactions collided. Services catch
  // the cases they expect; this is the net for the rest. It is the caller's
  // cue to try again, not a server fault. No database detail is passed on.
  if (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    (err.code === 'P2002' || err.code === 'P2034')
  ) {
    res.status(409).json({
      success: false,
      message: 'This conflicts with another change made at the same moment. Please try again.',
    });
    return;
  }

  // Anything else is an unexpected bug. The details go to the server log only:
  // an internal message (a database error, say) can reveal table names or
  // queries, so the client always gets the same neutral text, in every
  // environment. Read the server's console to see what went wrong.
  console.error(err);
  res.status(500).json({ success: false, message: 'Internal server error' });
}
