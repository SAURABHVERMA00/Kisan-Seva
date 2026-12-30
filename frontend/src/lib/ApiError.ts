import type { FieldError } from '@/types/api';

/**
 * What every failed API call is turned into (see lib/api.ts), so the rest of
 * the app handles one kind of error instead of Axios internals.
 *
 * `status` is the HTTP status, or 0 when the server could not be reached at all.
 */
export class ApiError extends Error {
  readonly status: number;
  /** Per-field messages for validation failures; empty otherwise. */
  readonly fieldErrors: FieldError[];
  /** Seconds to wait before trying again, when the server said so (HTTP 429). */
  readonly retryAfterSeconds: number | null;

  constructor(
    status: number,
    message: string,
    options: { fieldErrors?: FieldError[]; retryAfterSeconds?: number | null } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = options.fieldErrors ?? [];
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
  }

  /** True when the request never got an answer (offline, server down, blocked by CORS). */
  get isNetworkError(): boolean {
    return this.status === 0;
  }
}

/** A message that is safe to show to the user, whatever was thrown. */
export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  return 'Something went wrong. Please try again.';
}
