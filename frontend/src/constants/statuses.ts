import type { Tone } from '@/components/ui/tones';

/**
 * How each status the backend can send is coloured. Purely presentation: the
 * statuses themselves, and what may follow what, are decided by the backend.
 * A status that is not listed is shown in the neutral tone.
 */
export const STATUS_TONES: Record<string, Tone> = {
  // Shops
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
  SUSPENDED: 'error',
  INACTIVE: 'neutral',

  // Orders and shop orders
  PLACED: 'info',
  CONFIRMED: 'info',
  PROCESSING: 'info',
  READY_FOR_DISPATCH: 'info',
  SHIPPED: 'primary',
  DELIVERED: 'success',
  PARTIALLY_COMPLETED: 'warning',
  CANCELLED: 'neutral',

  // Payments
  UNPAID: 'warning',
  PAID: 'success',
  EXPIRED: 'neutral',
  FAILED: 'error',
  REFUNDED: 'neutral',

  // Availability (see types/marketplace.ts)
  IN_STOCK: 'success',
  LOW_STOCK: 'warning',
  OUT_OF_STOCK: 'error',
};
