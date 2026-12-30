import { createHash } from 'node:crypto';
import express, { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import { AppError } from '../../utils/AppError';
import { getPaymentGateway } from './payment.gateway';
import { reconcileGatewayPayment, recordFailedAttempt } from './payment.reconcile';
import { recordGatewayRefund } from './payment.refund';

/**
 * POST /api/payments/webhook - Razorpay calling us directly.
 *
 * Razorpay cannot log in, so this route has no JWT. What protects it instead is
 * the signature: Razorpay computes an HMAC of the request body with the webhook
 * secret that only it and this server know, and sends it in a header. We compute
 * the same HMAC and compare. Anyone else posting here gets a 400.
 *
 * The signature covers the body BYTE FOR BYTE. Parsing JSON and writing it out
 * again can change spacing or key order and break the match, so this route is
 * mounted with express.raw() (see app.ts) and receives the untouched bytes.
 * Nothing in the body is read until the signature has been checked.
 *
 * Razorpay delivers an event again if we do not answer 2xx, and sometimes even
 * if we do. Two things make repeats harmless:
 *
 *   - every event has an ID; handled IDs are stored in payment_webhook_events
 *     and a known ID is acknowledged without doing anything;
 *   - the handlers themselves are safe to repeat (see payment.reconcile.ts), so
 *     even two copies racing each other cannot pay or refund twice.
 */

/** Only the fields we use. Everything else in the event is ignored. */
const webhookEventSchema = z.object({
  event: z.string().min(1).max(100),
  payload: z
    .object({
      payment: z
        .object({
          entity: z.object({
            id: z.string().min(1),
            order_id: z.string().nullish(),
            error_description: z.string().nullish(),
          }),
        })
        .optional(),
      refund: z
        .object({
          entity: z.object({
            id: z.string().min(1),
            payment_id: z.string().min(1),
            amount: z.number().int().nonnegative(),
            status: z.string(),
            notes: z.unknown().optional(),
          }),
        })
        .optional(),
    })
    .default({}),
});

type WebhookEvent = z.infer<typeof webhookEventSchema>;
export type WebhookResult = 'processed' | 'duplicate' | 'ignored';

function findPaymentByGatewayOrder(gatewayOrderId: string | null | undefined) {
  if (!gatewayOrderId) {
    return null;
  }
  return prisma.payment.findUnique({ where: { gatewayOrderId }, select: { id: true } });
}

/** Does the work for one verified event. Returns false if the event is not for us. */
async function processEvent(event: WebhookEvent): Promise<boolean> {
  switch (event.event) {
    // The money is collected, or ready to be. All three go through the same
    // check as POST /payments/verify, so whichever comes first wins and the
    // rest change nothing.
    case 'payment.authorized':
    case 'payment.captured':
    case 'order.paid': {
      const entity = event.payload.payment?.entity;
      const payment = await findPaymentByGatewayOrder(entity?.order_id);
      if (!entity || !payment) return false;
      await reconcileGatewayPayment(payment.id, entity.id);
      return true;
    }

    // One attempt failed. The order stays UNPAID and keeps its stock, so the
    // farmer can try again until the payment window closes.
    case 'payment.failed': {
      const entity = event.payload.payment?.entity;
      const payment = await findPaymentByGatewayOrder(entity?.order_id);
      if (!entity || !payment) return false;
      await recordFailedAttempt(payment.id, entity.id, entity.error_description ?? null);
      return true;
    }

    case 'refund.processed':
    case 'refund.failed': {
      const entity = event.payload.refund?.entity;
      if (!entity) return false;
      const notes =
        typeof entity.notes === 'object' && entity.notes !== null
          ? (entity.notes as Record<string, unknown>)
          : {};
      const reference = notes['refundReference'];
      return recordGatewayRefund({
        id: entity.id,
        paymentId: entity.payment_id,
        amountMinor: entity.amount,
        // The event name is the fact being reported; do not rely on the nested field.
        status: event.event === 'refund.processed' ? 'processed' : 'failed',
        reference: typeof reference === 'string' ? reference : null,
      });
    }

    default:
      return false;
  }
}

/**
 * Verifies and handles one webhook delivery.
 *
 * @param rawBody    the request body exactly as received
 * @param signature  the X-Razorpay-Signature header
 * @param eventId    the X-Razorpay-Event-Id header (the same for every redelivery)
 */
export async function handleWebhook(
  rawBody: Buffer,
  signature: string | undefined,
  eventId: string | undefined,
): Promise<WebhookResult> {
  const gateway = getPaymentGateway();

  // 1. Signature first. Until this passes, the body is just untrusted bytes.
  if (!signature || !gateway.verifyWebhookSignature(rawBody, signature)) {
    throw new AppError(400, 'Invalid webhook signature');
  }

  // 2. Now it is safe to read.
  let json: unknown;
  try {
    json = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new AppError(400, 'Webhook body is not valid JSON');
  }
  const parsed = webhookEventSchema.safeParse(json);
  if (!parsed.success) {
    throw new AppError(400, 'Webhook body is not a recognised event');
  }
  const event = parsed.data;

  // 3. Seen before? If Razorpay sent no event ID, a hash of the body stands in:
  //    a redelivery has the identical body.
  const id =
    eventId && /^[\w-]{1,100}$/.test(eventId)
      ? eventId
      : `sha256:${createHash('sha256').update(rawBody).digest('hex')}`;

  const seen = await prisma.paymentWebhookEvent.findUnique({
    where: { eventId: id },
    select: { id: true },
  });
  if (seen) {
    return 'duplicate';
  }

  // 4. Handle it.
  let handled: boolean;
  try {
    handled = await processEvent(event);
  } catch (err) {
    // A refusal that will be the same every time (for example the amount does
    // not match) is logged and acknowledged; redelivering it cannot help.
    // Anything else (gateway or database trouble) is re-thrown: we answer 5xx,
    // the event is NOT recorded as handled, and Razorpay delivers it again.
    if (err instanceof AppError && err.statusCode < 500) {
      console.error(`[payments] Webhook ${event.event} (${id}) was refused: ${err.message}`);
      handled = false;
    } else {
      throw err;
    }
  }

  // 5. Remember the event only after the work is done. If two copies arrive
  //    together, both do the (repeat-safe) work and one insert loses the race.
  try {
    await prisma.paymentWebhookEvent.create({
      data: { gateway: gateway.name, eventId: id, eventType: event.event },
    });
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) {
      throw err;
    }
  }

  return handled ? 'processed' : 'ignored';
}

// ── Route ────────────────────────────────────────────────────

async function receiveWebhook(req: Request, res: Response): Promise<void> {
  // express.raw() leaves the body as a Buffer. Anything else means no body arrived.
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    throw new AppError(400, 'Webhook body is missing');
  }

  const result = await handleWebhook(
    req.body,
    req.get('x-razorpay-signature'),
    req.get('x-razorpay-event-id'),
  );

  // Razorpay only looks at the status code. The body is for people reading logs.
  res.json({ success: true, message: `Webhook ${result}` });
}

/**
 * Mounted in app.ts at /api/payments/webhook, BEFORE express.json().
 * express.raw() keeps the body as bytes whatever its Content-Type says.
 */
export const paymentWebhookRouter = Router();

paymentWebhookRouter.post('/', express.raw({ type: () => true, limit: '1mb' }), receiveWebhook);
