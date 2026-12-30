import { lazy } from 'react';

/**
 * Pages loaded on demand: a visitor only downloads the code of the pages they
 * open. RootLayout shows a loader while a page's code arrives.
 * Each page file must `export default` its component.
 */
export const HomePage = lazy(() => import('@/pages/HomePage'));

/**
 * The design-system preview exists only while developing. `import.meta.env.DEV`
 * is replaced by `false` when building for production, which removes this
 * import, so the preview page is not even part of the production files.
 */
export const DesignSystemPage = import.meta.env.DEV
  ? lazy(() => import('@/pages/design-system/DesignSystemPage'))
  : null;
