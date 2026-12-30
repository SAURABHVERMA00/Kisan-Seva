import { createHmac, timingSafeEqual } from 'node:crypto';
import Razorpay from 'razorpay';
import { env } from '../../config/env';
import { AppError } from '../../utils/AppError';

/**
 * Everything that knows about Razorpay lives in this file.
 *
 * The rest of the payments module only talks to the `PaymentGateway` interface
 * below, in plain terms ("create an order", "fetch a payment"). To add another
 * provider later, write a second implementation of the interface and return it
 * from getPaymentGateway(); the order and payment logic does not change.
 *
 * Amounts cross this boundary in the currency's smallest unit (paise for INR),
 * as whole numbers, because that is what gateways use: Rs 270.50 is 27050.
 */

// ── Gateway-neutral shapes ───────────────────────────────────

export type GatewayPaymentStatus = 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
export type GatewayRefundStatus = 'pending' | 'processed' | 'failed';

export interface GatewayOrder {
  id: string;
  amountMinor: number;
  currency: string;
}

export interface GatewayPayment {
  id: string;
  /** The gateway order this payment was made against. */
  orderId: string | null;
  amountMinor: number;
  currency: string;
  status: GatewayPaymentStatus;
  /** "upi", "card", "netbanking", "wallet"... */
  method: string | null;
  /** The gateway's explanation of a failure, written for end users. */
  failureReason: string | null;
}

export interface GatewayRefund {
  id: string;
  paymentId: string;
  amountMinor: number;
  status: GatewayRefundStatus;
  /** Our own refund reference, which we attach when creating the refund. */
  reference: string | null;
}

export interface PaymentGateway {
  /** Stored on each payment row, e.g. "RAZORPAY". */
  readonly name: string;
  /** The PUBLIC key the frontend needs to open the gateway's checkout form. */
  readonly publicKeyId: string;

  createOrder(input: {
    amountMinor: number;
    currency: string;
    /** Our payment reference; shown in the gateway's dashboard. */
    receipt: string;
    notes: Record<string, string>;
  }): Promise<GatewayOrder>;

  fetchPayment(gatewayPaymentId: string): Promise<GatewayPayment>;
  /** Collects ("captures") a payment the bank has authorised. */
  capturePayment(
    gatewayPaymentId: string,
    amountMinor: number,
    currency: string,
  ): Promise<GatewayPayment>;
  /** Every payment attempt made against one gateway order. */
  listOrderPayments(gatewayOrderId: string): Promise<GatewayPayment[]>;

  createRefund(
    gatewayPaymentId: string,
    input: { amountMinor: number; reference: string },
  ): Promise<GatewayRefund>;
  listRefunds(gatewayPaymentId: string): Promise<GatewayRefund[]>;

  /** Checks the signature the gateway's checkout form hands to the browser. */
  verifyCheckoutSignature(input: {
    gatewayOrderId: string;
    gatewayPaymentId: string;
    signature: string;
  }): boolean;
  /** Checks that a webhook really came from the gateway. Needs the exact bytes received. */
  verifyWebhookSignature(rawBody: Buffer, signature: string): boolean;
}

/**
 * A call to the gateway failed.
 *
 *   rejected = true   the gateway understood and said no (a 4xx answer).
 *                     Trying the same thing again will not help.
 *   rejected = false  the gateway could not be reached, timed out or broke.
 *                     We do not know what happened; trying again later is right.
 */
export class GatewayError extends AppError {
  constructor(
    message: string,
    public readonly rejected: boolean,
  ) {
    super(502, message);
    this.name = 'GatewayError';
  }
}

// ── Signatures ───────────────────────────────────────────────

/**
 * Compares an HMAC-SHA256 of `message` with the signature we were given.
 * timingSafeEqual takes the same time whether the first or the last character
 * differs, so an attacker cannot guess a signature one character at a time.
 */
function hmacMatches(message: string | Buffer, secret: string, signature: string): boolean {
  const expected = createHmac('sha256', secret).update(message).digest();
  // A real signature is 64 hex characters. Anything else cannot match.
  if (!/^[0-9a-f]{64}$/i.test(signature)) {
    return false;
  }
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}

// ── Razorpay ─────────────────────────────────────────────────

/** How long we wait for Razorpay before giving up on one call. */
const GATEWAY_TIMEOUT_MS = 10_000;

/** What the Razorpay SDK throws for an HTTP error answer. */
function readSdkError(err: unknown): { statusCode: number; description: string } | null {
  if (typeof err !== 'object' || err === null || !('statusCode' in err)) {
    return null;
  }
  const statusCode = Number((err as { statusCode: unknown }).statusCode);
  const detail = (err as { error?: { description?: unknown } }).error;
  const description = typeof detail?.description === 'string' ? detail.description : '';
  return Number.isFinite(statusCode) ? { statusCode, description } : null;
}

/**
 * Runs one SDK call with a timeout and turns whatever goes wrong into a GatewayError.
 * Only a short description is logged: never keys, signatures or full payloads.
 */
async function call<T>(what: string, request: () => Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      request(),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('timed out')), GATEWAY_TIMEOUT_MS);
      }),
    ]);
  } catch (err) {
    const sdkError = readSdkError(err);

    if (sdkError && sdkError.statusCode === 401) {
      console.error(`[payments] Razorpay refused our API keys while trying to ${what}`);
      throw new GatewayError('The payment gateway is not configured correctly', false);
    }
    if (sdkError && sdkError.statusCode >= 400 && sdkError.statusCode < 500) {
      console.error(
        `[payments] Razorpay rejected "${what}" (${sdkError.statusCode}): ${sdkError.description}`,
      );
      throw new GatewayError(
        sdkError.description
          ? `The payment gateway rejected the request: ${sdkError.description}`
          : 'The payment gateway rejected the request',
        true,
      );
    }

    const reason = sdkError
      ? `HTTP ${sdkError.statusCode}`
      : err instanceof Error
        ? err.message
        : '';
    console.error(`[payments] Razorpay call "${what}" failed: ${reason}`);
    throw new GatewayError(
      'The payment gateway could not be reached. Please try again in a moment.',
      false,
    );
  } finally {
    clearTimeout(timer);
  }
}

/** The fields we read from a Razorpay payment. Everything else is ignored. */
interface RazorpayPaymentLike {
  id: string;
  order_id?: string | null;
  amount: number | string;
  currency: string;
  status: string;
  method?: string | null;
  error_description?: string | null;
}

function toGatewayPayment(payment: RazorpayPaymentLike): GatewayPayment {
  const known: GatewayPaymentStatus[] = ['created', 'authorized', 'captured', 'refunded', 'failed'];
  return {
    id: payment.id,
    orderId: payment.order_id ?? null,
    amountMinor: Number(payment.amount),
    currency: payment.currency,
    // An unknown status is treated as "not paid yet", never as success.
    status: known.includes(payment.status as GatewayPaymentStatus)
      ? (payment.status as GatewayPaymentStatus)
      : 'created',
    method: payment.method ?? null,
    failureReason: payment.error_description ?? null,
  };
}

interface RazorpayRefundLike {
  id: string;
  payment_id: string;
  amount?: number | string;
  status: string;
  notes?: unknown;
}

function toGatewayRefund(refund: RazorpayRefundLike): GatewayRefund {
  const notes =
    typeof refund.notes === 'object' && refund.notes !== null
      ? (refund.notes as Record<string, unknown>)
      : {};
  const reference = notes['refundReference'];
  return {
    id: refund.id,
    paymentId: refund.payment_id,
    amountMinor: Number(refund.amount ?? 0),
    status: refund.status === 'processed' || refund.status === 'failed' ? refund.status : 'pending',
    reference: typeof reference === 'string' ? reference : null,
  };
}

function createRazorpayGateway(
  keyId: string,
  keySecret: string,
  webhookSecret: string | undefined,
): PaymentGateway {
  const client = new Razorpay({ key_id: keyId, key_secret: keySecret });

  return {
    name: 'RAZORPAY',
    publicKeyId: keyId,

    async createOrder({ amountMinor, currency, receipt, notes }) {
      const order = await call('create an order', () =>
        client.orders.create({ amount: amountMinor, currency, receipt, notes }),
      );
      return { id: order.id, amountMinor: Number(order.amount), currency: order.currency };
    },

    async fetchPayment(gatewayPaymentId) {
      return toGatewayPayment(
        await call('fetch a payment', () => client.payments.fetch(gatewayPaymentId)),
      );
    },

    async capturePayment(gatewayPaymentId, amountMinor, currency) {
      return toGatewayPayment(
        await call('capture a payment', () =>
          client.payments.capture(gatewayPaymentId, amountMinor, currency),
        ),
      );
    },

    async listOrderPayments(gatewayOrderId) {
      const result = await call('list the payments of an order', () =>
        client.orders.fetchPayments(gatewayOrderId),
      );
      return result.items.map(toGatewayPayment);
    },

    async createRefund(gatewayPaymentId, { amountMinor, reference }) {
      return toGatewayRefund(
        await call('create a refund', () =>
          client.payments.refund(gatewayPaymentId, {
            amount: amountMinor,
            speed: 'normal',
            receipt: reference,
            notes: { refundReference: reference },
          }),
        ),
      );
    },

    async listRefunds(gatewayPaymentId) {
      const result = await call('list the refunds of a payment', () =>
        client.payments.fetchMultipleRefund(gatewayPaymentId, { count: 100 }),
      );
      return result.items.map(toGatewayRefund);
    },

    // Razorpay signs "<order id>|<payment id>" with the API key secret.
    verifyCheckoutSignature({ gatewayOrderId, gatewayPaymentId, signature }) {
      return hmacMatches(`${gatewayOrderId}|${gatewayPaymentId}`, keySecret, signature);
    },

    // Razorpay signs the exact request body with the webhook secret.
    verifyWebhookSignature(rawBody, signature) {
      if (!webhookSecret) {
        throw new AppError(503, 'Payment webhooks are not configured on this server');
      }
      return hmacMatches(rawBody, webhookSecret, signature);
    },
  };
}

// ── Access ───────────────────────────────────────────────────

let gateway: PaymentGateway | null = null;

/** True when the Razorpay key pair is present in the environment. */
export function isPaymentGatewayConfigured(): boolean {
  return Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
}

/**
 * The payment gateway, created on first use.
 * Throws 503 when the API keys are missing, so every payment endpoint gives a
 * clear answer instead of crashing when payments have not been set up.
 */
export function getPaymentGateway(): PaymentGateway {
  if (gateway) {
    return gateway;
  }
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw new AppError(503, 'Online payments are not configured on this server');
  }
  gateway = createRazorpayGateway(
    env.RAZORPAY_KEY_ID,
    env.RAZORPAY_KEY_SECRET,
    env.RAZORPAY_WEBHOOK_SECRET,
  );
  return gateway;
}
