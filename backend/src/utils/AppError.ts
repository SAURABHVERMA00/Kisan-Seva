/**
 * An error with an HTTP status code attached.
 * Throw this from anywhere in a request handler and the central
 * error handler will turn it into a JSON response.
 *
 * Example: throw new AppError(404, 'Shop not found');
 *
 * `errors` is optional extra detail, used for validation failures:
 *   throw new AppError(400, 'Validation failed', [{ field: 'email', message: 'Invalid email' }]);
 */
export interface FieldError {
  field: string;
  message: string;
}

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly errors?: FieldError[],
  ) {
    super(message);
    this.name = 'AppError';
  }
}
