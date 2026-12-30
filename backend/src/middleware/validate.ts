import type { NextFunction, Request, Response } from 'express';
import type { ZodError, ZodType } from 'zod';
import { AppError } from '../utils/AppError';

/** Converts Zod's error into the { field, message } list our API returns. */
function toFieldErrors(error: ZodError, fallbackField: string) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || fallbackField,
    message: issue.message,
  }));
}

/**
 * Builds a middleware that checks req.body against a Zod schema.
 * On success, req.body is replaced with the cleaned data (unknown fields removed).
 * On failure, a 400 response lists what is wrong with each field.
 *
 * Usage: router.post('/login', validateBody(loginSchema), controller.login);
 */
export function validateBody(schema: ZodType) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      next(new AppError(400, 'Validation failed', toFieldErrors(result.error, 'body')));
      return;
    }

    req.body = result.data;
    next();
  };
}

/**
 * Checks URL parameters such as :shopId.
 *
 * Usage: router.get('/:shopId', validateParams(shopIdParamsSchema), controller.getShop);
 */
export function validateParams(schema: ZodType) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);

    if (!result.success) {
      next(new AppError(400, 'Invalid URL parameter', toFieldErrors(result.error, 'params')));
      return;
    }
    next();
  };
}

/**
 * Checks the query string (?page=2&status=PENDING).
 * Express does not allow req.query to be replaced, so the cleaned values
 * (with defaults filled in and numbers converted) are stored in res.locals.query.
 *
 * Usage: router.get('/', validateQuery(listSchema), controller.list);
 */
export function validateQuery(schema: ZodType) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);

    if (!result.success) {
      next(new AppError(400, 'Invalid query parameters', toFieldErrors(result.error, 'query')));
      return;
    }

    res.locals.query = result.data;
    next();
  };
}
