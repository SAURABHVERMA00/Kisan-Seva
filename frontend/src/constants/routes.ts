/**
 * Every URL of the app, in one place. Link with `ROUTES.home` instead of
 * typing '/' in components, so a path can be changed here without a search.
 * New pages are added here as later steps build them.
 */
export const ROUTES = {
  home: '/',
  /** Development only: this route does not exist in a production build. */
  designSystem: '/design-system',
} as const;
