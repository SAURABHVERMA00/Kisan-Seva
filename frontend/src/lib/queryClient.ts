import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/ApiError';

const MAX_RETRIES = 2;

/**
 * Retry only when trying again can help: the network failed or the server had a
 * problem (5xx). A 4xx answer (not found, not allowed, invalid, rate limited)
 * will be the same the second time, so it is shown to the user straight away.
 */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_RETRIES) {
    return false;
  }
  if (error instanceof ApiError) {
    return error.isNetworkError || error.status >= 500;
  }
  return false;
}

/** TanStack Query's cache of server data, shared by the whole app. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Data is considered fresh for a minute: moving between pages does not
      // refetch what was just loaded.
      staleTime: 60_000,
      retry: shouldRetry,
      refetchOnWindowFocus: false,
    },
    mutations: {
      // Never repeat a write (placing an order, paying) automatically.
      retry: false,
    },
  },
});
