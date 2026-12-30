import express from 'express';
import { errorHandler } from './middleware/errorHandler';
import { notFound } from './middleware/notFound';
import { requestLogger } from './middleware/requestLogger';
import { authRouter } from './modules/auth/auth.routes';
import { roleDemoRouter } from './modules/auth/role-demo.routes';
import { shopAdminRouter } from './modules/shops/shop.admin.routes';
import { shopRouter } from './modules/shops/shop.routes';

/**
 * Builds and configures the Express application.
 * It does not start listening - that is the job of server.ts.
 */
export function createApp() {
  const app = express();

  app.use(requestLogger);
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      status: 'ok',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRouter);
  // TEMPORARY: example routes showing role-based access. Remove when real modules exist.
  app.use('/api/demo', roleDemoRouter);

  app.use('/api/shops', shopRouter);
  app.use('/api/admin/shops', shopAdminRouter);

  // More feature routers (products, inventory, ...) will be mounted here in later steps.

  // These two must stay last: first the 404 for unmatched routes, then the error handler.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
