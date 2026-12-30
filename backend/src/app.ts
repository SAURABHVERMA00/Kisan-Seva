import express from 'express';
import { errorHandler } from './middleware/errorHandler';
import { notFound } from './middleware/notFound';
import { requestLogger } from './middleware/requestLogger';
import { authRouter } from './modules/auth/auth.routes';
import { roleDemoRouter } from './modules/auth/role-demo.routes';
import { cartRouter } from './modules/cart/cart.routes';
import { categoryAdminRouter } from './modules/categories/category.admin.routes';
import { categoryRouter } from './modules/categories/category.routes';
import { inventoryRouter } from './modules/inventory/inventory.routes';
import { orderRouter } from './modules/orders/order.routes';
import { notificationRouter } from './modules/notifications/notification.routes';
import { shopOrderRouter } from './modules/orders/shop-order.routes';
import { paymentAdminRouter } from './modules/payments/payment.admin.routes';
import { paymentRouter } from './modules/payments/payment.routes';
import { paymentWebhookRouter } from './modules/payments/payment.webhook';
import { productAdminRouter } from './modules/products/product.admin.routes';
import { productRouter } from './modules/products/product.routes';
import { shopAdminRouter } from './modules/shops/shop.admin.routes';
import { shopRouter } from './modules/shops/shop.routes';

/**
 * Builds and configures the Express application.
 * It does not start listening - that is the job of server.ts.
 */
export function createApp() {
  const app = express();

  app.use(requestLogger);

  // The payment webhook must be mounted BEFORE express.json(). Its signature is
  // calculated over the exact bytes Razorpay sent, and express.json() would
  // replace those bytes with a parsed object. This router reads the raw body itself.
  app.use('/api/payments/webhook', paymentWebhookRouter);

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

  // Catalog: browsing is public, managing is Super Admin only.
  app.use('/api/categories', categoryRouter);
  app.use('/api/products', productRouter);
  app.use('/api/admin/categories', categoryAdminRouter);
  app.use('/api/admin/products', productAdminRouter);

  // Inventory: what each shop sells. Browsing is public, managing is for owners and admins.
  app.use('/api/inventory', inventoryRouter);

  // Cart: farmers only.
  app.use('/api/cart', cartRouter);

  // Orders: farmers place and track them, shop owners fulfil their own part.
  app.use('/api/orders', orderRouter);
  app.use('/api/shop-orders', shopOrderRouter);

  // Payments: farmers pay for their orders, Super Admins issue refunds.
  // (The webhook route is mounted near the top of this function.)
  app.use('/api/payments', paymentRouter);
  app.use('/api/admin/payments', paymentAdminRouter);

  // Notifications: every logged-in user reads and manages their own.
  app.use('/api/notifications', notificationRouter);

  // These two must stay last: first the 404 for unmatched routes, then the error handler.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
