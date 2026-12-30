import { createBrowserRouter } from 'react-router-dom';
import { RouteError } from '@/components/common/RouteError';
import { ROUTES } from '@/constants/routes';
import { RootLayout } from '@/layouts/RootLayout';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { DesignSystemPage, HomePage } from '@/routes/lazyPages';

/**
 * Every route of the app. All pages sit inside RootLayout (header + footer).
 * A page that throws is replaced by RouteError; the layout stays on screen.
 */
export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      {
        errorElement: <RouteError />,
        children: [
          { path: ROUTES.home, element: <HomePage /> },
          // Development only: null in a production build, so the route does not exist there.
          ...(DesignSystemPage
            ? [{ path: ROUTES.designSystem, element: <DesignSystemPage /> }]
            : []),
          // Must stay last: matches every URL that nothing above matched.
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
