import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { startNotificationDeliveryTimer } from './modules/notifications/notification.delivery';
import { startPaymentExpiryTimer } from './modules/payments/payment.expiry';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`AgroMart API running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

// Expires unpaid orders in the background so their reserved stock is released.
const stopPaymentExpiryTimer = startPaymentExpiryTimer();
// Sends queued email/SMS notifications. Does nothing unless a provider is configured.
const stopNotificationDeliveryTimer = startNotificationDeliveryTimer();

server.on('error', (err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});

/** Stop accepting new requests, let in-flight ones finish, close the database, then exit. */
function shutdown(signal: string): void {
  console.log(`${signal} received, shutting down...`);
  stopPaymentExpiryTimer();
  stopNotificationDeliveryTimer();
  server.close(() => {
    void prisma.$disconnect().finally(() => process.exit(0));
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
