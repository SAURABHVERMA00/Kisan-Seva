/**
 * Expires unpaid orders whose payment window has closed and releases their stock.
 *
 * The running server already does this on a timer (PAYMENT_EXPIRY_SWEEP_SECONDS).
 * Use this script when that timer is switched off, or to run it once by hand:
 *
 *   npm run payments:expire
 *
 * Example cron entry, every 5 minutes:
 *
 *   0-59/5 * * * * cd /path/to/backend && npm run --silent payments:expire
 *
 * It is safe to run at any time, and alongside the server's own timer.
 */
import { prisma } from '../config/prisma';
import { expireUnpaidOrders } from '../modules/payments/payment.expiry';

async function main(): Promise<void> {
  const summary = await expireUnpaidOrders();
  console.log(
    `Expired ${summary.expired} unpaid order(s); ${summary.foundPaid} turned out to be paid; ` +
      `${summary.skipped} left for the next run.`,
  );
}

main()
  .catch((err: unknown) => {
    console.error('Expiry run failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
