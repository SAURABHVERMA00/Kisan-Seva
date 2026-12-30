/**
 * Cache keys for TanStack Query, in one place so that two parts of the app
 * can never use the same key for different data by accident.
 */
export const QUERY_KEYS = {
  apiHealth: ['api-health'],
} as const;
