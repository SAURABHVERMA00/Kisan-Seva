import axios, { AxiosError } from 'axios';
import { env } from '@/config/env';
import { ApiError } from '@/lib/ApiError';
import type { ApiFailure } from '@/types/api';

/**
 * The one Axios instance of the app. Every request to the backend goes through
 * it (from the files in src/services), so the base URL, timeout and error
 * handling are defined once.
 *
 * Login is not implemented yet. When it is, the access token will be attached
 * here, in a request interceptor, as an `Authorization: Bearer` header. The
 * backend does not use cookies, so `withCredentials` stays off.
 */
export const api = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 15_000,
  headers: { Accept: 'application/json' },
});

function isApiFailure(body: unknown): body is ApiFailure {
  return (
    typeof body === 'object' &&
    body !== null &&
    'message' in body &&
    typeof (body as { message: unknown }).message === 'string'
  );
}

function parseRetryAfter(value: unknown): number | null {
  const seconds = Number(value);
  return typeof value === 'string' && Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
}

/** Turns anything Axios throws into an ApiError with a message fit for the user. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  if (!(error instanceof AxiosError)) {
    return new ApiError(0, 'Something went wrong. Please try again.');
  }

  const { response } = error;
  if (!response) {
    return new ApiError(
      0,
      error.code === AxiosError.ECONNABORTED
        ? 'The server took too long to answer. Please try again.'
        : 'Could not reach the server. Check your internet connection and try again.',
    );
  }

  const body: unknown = response.data;
  return new ApiError(
    response.status,
    isApiFailure(body) ? body.message : 'Something went wrong. Please try again.',
    {
      fieldErrors: isApiFailure(body) ? body.errors : undefined,
      retryAfterSeconds: parseRetryAfter(response.headers['retry-after']),
    },
  );
}

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => Promise.reject(toApiError(error)),
);
