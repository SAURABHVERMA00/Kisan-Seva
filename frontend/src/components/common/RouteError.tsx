import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { ErrorFallback } from '@/components/common/ErrorFallback';
import { env } from '@/config/env';
import { NotFoundPage } from '@/pages/NotFoundPage';

/** Shown by the router, inside the site layout, when a page fails to load or render. */
export function RouteError() {
  const error = useRouteError();

  if (isRouteErrorResponse(error) && error.status === 404) {
    return <NotFoundPage />;
  }

  const details = error instanceof Error ? error.message : undefined;
  return <ErrorFallback details={env.isDevelopment ? details : undefined} />;
}
