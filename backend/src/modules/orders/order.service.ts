import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import { OrderStatus, ShopOrderStatus } from '../../generated/prisma/enums';
import { AppError, type FieldError } from '../../utils/AppError';
import { buildPagination, toSkipTake } from '../../utils/pagination';
import { generateReference } from '../../utils/reference';
import { getAvailableQuantity, getUnavailableReason } from '../inventory/inventory.availability';
import { reserveStock } from '../inventory/inventory.stock';
import {
  checkLowStockInTransaction,
  notifyOrderPlaced,
} from '../notifications/notification.events';
import {
  CANCELLABLE_STATUSES,
  getAmountDue,
  getPaymentDeadline,
  isOrderPayable,
} from './order.rules';
import {
  cancelShopOrders,
  lockOrderRow,
  orderItemSelect,
  syncOrderStatus,
  toOrderItemView,
} from './order.shared';
import type { CancelOrderInput, CheckoutInput, ListOrdersQuery } from './order.types';
import { getRefundView, sendAutomaticRefund } from '../payments/payment.refund';

/**
 * Farmer-facing order logic: checkout, viewing orders and cancelling.
 * The shop-facing side (fulfilment) is in shop-order.service.ts.
 *
 * An order has three levels:
 *
 *   Order      - one checkout: the total and the delivery address
 *   ShopOrder  - the part of the order one shop must fulfil
 *   OrderItem  - one product, with name, unit and price copied at checkout
 */

// ── What we read and how we present it ───────────────────────

const orderSelect = {
  id: true,
  orderNumber: true,
  status: true,
  totalAmount: true,
  paymentStatus: true,
  paidAt: true,
  deliveryName: true,
  deliveryPhone: true,
  deliveryAddress: true,
  deliveryCity: true,
  deliveryState: true,
  deliveryPincode: true,
  createdAt: true,
  updatedAt: true,
  shopOrders: {
    select: {
      id: true,
      shopId: true,
      shopName: true,
      shopCity: true,
      shopState: true,
      subtotal: true,
      status: true,
      cancellationReason: true,
      cancelledAt: true,
      createdAt: true,
      updatedAt: true,
      items: { select: orderItemSelect, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
    },
    orderBy: [{ shopName: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.OrderSelect;

type OrderRow = Prisma.OrderGetPayload<{ select: typeof orderSelect }>;

function toOrderView(order: OrderRow) {
  const payable = isOrderPayable(order);
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    // How many shops' parts were cancelled. An order that is still in progress
    // keeps a status like PROCESSING or SHIPPED; this tells the farmer that not
    // everything is coming. A finished one becomes PARTIALLY_COMPLETED.
    cancelledShopOrders: order.shopOrders.filter((so) => so.status === ShopOrderStatus.CANCELLED)
      .length,
    totalAmount: order.totalAmount.toFixed(2),
    // Payment is separate from fulfilment: see the payments module.
    payment: {
      status: order.paymentStatus,
      paidAt: order.paidAt,
      // What is still to be paid: the parts of the order that are not cancelled.
      // Less than totalAmount if a shop cancelled its part before payment.
      // Empty once the order is paid, expired or cancelled.
      amountDue: payable ? getAmountDue(order.shopOrders).toFixed(2) : null,
      // Until when the order can be paid. Empty once it is paid or expired.
      dueBy: payable ? getPaymentDeadline(order.createdAt) : null,
    },
    delivery: {
      name: order.deliveryName,
      phone: order.deliveryPhone,
      address: order.deliveryAddress,
      city: order.deliveryCity,
      state: order.deliveryState,
      pincode: order.deliveryPincode,
    },
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    shopOrders: order.shopOrders.map((shopOrder) => ({
      id: shopOrder.id,
      status: shopOrder.status,
      subtotal: shopOrder.subtotal.toFixed(2),
      // Shop details as they were when the order was placed.
      shop: {
        id: shopOrder.shopId,
        shopName: shopOrder.shopName,
        city: shopOrder.shopCity,
        state: shopOrder.shopState,
      },
      cancellationReason: shopOrder.cancellationReason,
      cancelledAt: shopOrder.cancelledAt,
      createdAt: shopOrder.createdAt,
      updatedAt: shopOrder.updatedAt,
      items: shopOrder.items.map(toOrderItemView),
    })),
  };
}

const ORDER_NOT_FOUND = 'Order not found';

// ── Checkout ─────────────────────────────────────────────────

/** A cart line with everything checkout needs to validate it and copy into the order. */
const checkoutLineSelect = {
  id: true,
  quantity: true,
  inventory: {
    select: {
      id: true,
      stockQuantity: true,
      reservedQuantity: true,
      isAvailable: true,
      product: {
        select: {
          id: true,
          name: true,
          brand: true,
          unit: true,
          isActive: true,
          category: { select: { isActive: true } },
        },
      },
      shop: {
        select: {
          id: true,
          shopName: true,
          city: true,
          state: true,
          status: true,
          owner: { select: { isActive: true } },
        },
      },
    },
  },
} satisfies Prisma.CartItemSelect;

/** e.g. "AGM-20261230-7K3QXD": readable, and not guessable from other order numbers. */
function generateOrderNumber(): string {
  return generateReference('AGM', 6);
}

/** The largest amount the money columns (Decimal(10,2)) can hold. */
const MAX_ORDER_TOTAL = new Prisma.Decimal('99999999.99');

function isOrderNumberClash(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

/**
 * Turns the farmer's cart into an order.
 *
 * Everything happens in ONE database transaction. If any step fails, for
 * example one item has just sold out, the whole transaction is rolled back:
 * no order is created, no stock stays reserved, and the cart is left as it was.
 */
async function placeOrder(userId: string, input: CheckoutInput) {
  return prisma.$transaction(
    async (tx) => {
      // 1. Who to deliver to. Name and phone fall back to the farmer's account.
      const user = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { name: true, phone: true },
      });
      const deliveryPhone = input.deliveryPhone ?? user.phone;
      if (!deliveryPhone) {
        throw new AppError(400, 'Validation failed', [
          { field: 'deliveryPhone', message: 'A delivery phone number is required' },
        ]);
      }

      // 2. Lock the farmer's cart until this transaction ends. If the farmer clicks
      //    "place order" twice, the second request waits here, then finds the cart
      //    already emptied by the first, and stops. Without this, both would order.
      await tx.$queryRaw`SELECT "id" FROM "carts" WHERE "userId" = ${userId}::uuid FOR UPDATE`;

      // 3. Read the cart with the CURRENT state of every listing, product and shop.
      //    Sorting by inventoryId makes every checkout lock listings in the same
      //    order, which prevents two checkouts from deadlocking each other.
      const lines = await tx.cartItem.findMany({
        where: { cart: { userId } },
        select: checkoutLineSelect,
        orderBy: { inventoryId: 'asc' },
      });
      if (lines.length === 0) {
        throw new AppError(400, 'Your cart is empty');
      }

      // 4. Check every line and report ALL problems at once, not just the first.
      const problems: FieldError[] = [];
      for (const line of lines) {
        const { inventory } = line;
        const label = `${inventory.product.name} (${inventory.shop.shopName})`;
        const unavailableReason = getUnavailableReason(inventory);
        const available = getAvailableQuantity(inventory);

        if (unavailableReason) {
          problems.push({ field: `items.${line.id}`, message: `${label}: ${unavailableReason}` });
        } else if (line.quantity > available) {
          problems.push({
            field: `items.${line.id}`,
            message: `${label}: Only ${available} available, but your cart has ${line.quantity}`,
          });
        }
      }
      if (problems.length > 0) {
        throw new AppError(
          409,
          'Some items in your cart cannot be ordered. Update your cart and try again.',
          problems,
        );
      }

      // 5. Reserve the stock. The check above was only a read, and another farmer
      //    may have bought the same units a millisecond later. reserveStock() checks
      //    and reserves in one atomic statement, so this is the check that counts.
      //    It also returns the latest price, which is the price we charge.
      const pricedLines = [];
      for (const line of lines) {
        const unitPrice = await reserveStock(tx, line.inventory.id, line.quantity);
        if (unitPrice === null) {
          throw new AppError(
            409,
            `"${line.inventory.product.name}" from ${line.inventory.shop.shopName} was just sold or changed. ` +
              'Review your cart and try again.',
          );
        }
        pricedLines.push({ line, unitPrice, subtotal: unitPrice.mul(line.quantity) });
        // Reserving may have taken the listing down to its low-stock threshold.
        await checkLowStockInTransaction(tx, line.inventory.id);
      }

      // 6. Group the lines by shop: one ShopOrder per shop.
      type ShopGroup = {
        shop: (typeof lines)[number]['inventory']['shop'];
        subtotal: Prisma.Decimal;
        items: typeof pricedLines;
      };
      const groups = new Map<string, ShopGroup>();
      let totalAmount = new Prisma.Decimal(0);

      for (const priced of pricedLines) {
        const { shop } = priced.line.inventory;
        const group = groups.get(shop.id) ?? {
          shop,
          subtotal: new Prisma.Decimal(0),
          items: [],
        };
        group.items.push(priced);
        group.subtotal = group.subtotal.add(priced.subtotal);
        groups.set(shop.id, group);
        totalAmount = totalAmount.add(priced.subtotal);
      }

      // A total the database could not store would otherwise fail with an
      // unhelpful error. (Throwing here also undoes the reservations above.)
      if (totalAmount.gt(MAX_ORDER_TOTAL)) {
        throw new AppError(
          400,
          'This order is too large to place in one go. Reduce the quantities and try again.',
        );
      }

      // 7. Create the Order, its ShopOrders and their OrderItems together.
      //    Names, units and prices are copied in, so the order never changes
      //    when the catalog, the shop or the price changes later.
      const order = await tx.order.create({
        data: {
          orderNumber: generateOrderNumber(),
          userId,
          status: OrderStatus.PENDING,
          totalAmount,
          deliveryName: input.deliveryName ?? user.name,
          deliveryPhone,
          deliveryAddress: input.deliveryAddress,
          deliveryCity: input.deliveryCity,
          deliveryState: input.deliveryState,
          deliveryPincode: input.deliveryPincode,
          shopOrders: {
            create: [...groups.values()].map((group) => ({
              shopId: group.shop.id,
              shopName: group.shop.shopName,
              shopCity: group.shop.city,
              shopState: group.shop.state,
              subtotal: group.subtotal,
              status: ShopOrderStatus.PLACED,
              items: {
                create: group.items.map(({ line, unitPrice, subtotal }) => ({
                  inventoryId: line.inventory.id,
                  productId: line.inventory.product.id,
                  productName: line.inventory.product.name,
                  productBrand: line.inventory.product.brand,
                  unit: line.inventory.product.unit,
                  unitPrice,
                  quantity: line.quantity,
                  subtotal,
                })),
              },
            })),
          },
        },
        select: orderSelect,
      });

      // 8. Only now, with the order safely created, empty the cart.
      await tx.cartItem.deleteMany({ where: { cart: { userId } } });

      // 9. Tell the farmer and each shop. Written in this same transaction, so
      //    the notifications exist if and only if the order does.
      await notifyOrderPlaced(tx, order.id);

      return toOrderView(order);
    },
    // A large cart needs more than the default 5 seconds only in extreme cases; allow 15.
    { timeout: 15_000 },
  );
}

/** Places an order from the farmer's cart. */
export async function checkout(userId: string, input: CheckoutInput) {
  // An order number clash is extremely unlikely, but if it happens the whole
  // transaction was rolled back, so it is safe to simply try again with a new number.
  const MAX_ATTEMPTS = 3;
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await placeOrder(userId, input);
    } catch (err) {
      if (!isOrderNumberClash(err) || attempt >= MAX_ATTEMPTS) {
        throw err;
      }
    }
  }
}

// ── Reading ──────────────────────────────────────────────────

/** The logged-in user's orders, newest first. */
export async function listOrders(userId: string, query: ListOrdersQuery) {
  const { page, limit, status } = query;
  // Filtering on userId means a user can only ever see their own orders.
  const where: Prisma.OrderWhereInput = { userId, ...(status ? { status } : {}) };

  const [total, orders] = await prisma.$transaction([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      select: orderSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      ...toSkipTake(page, limit),
    }),
  ]);

  return { orders: orders.map(toOrderView), pagination: buildPagination(page, limit, total) };
}

/** One order. Someone else's order gets the same 404 as one that does not exist. */
export async function getOrder(orderId: string, userId: string) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
    select: orderSelect,
  });
  if (!order) {
    throw new AppError(404, ORDER_NOT_FOUND);
  }
  return toOrderView(order);
}

// ── Cancelling ───────────────────────────────────────────────

/**
 * Cancels an order on the farmer's request.
 *
 * Policy: every ShopOrder that has NOT been shipped yet is cancelled and its
 * stock is given back. ShopOrders that are already shipped or delivered are
 * left exactly as they are, and are listed in `notCancelled` so the farmer
 * knows they are still coming. If nothing can be cancelled, the request fails.
 */
export async function cancelOrder(orderId: string, userId: string, input: CancelOrderInput) {
  const result = await prisma.$transaction(async (tx) => {
    // Ownership first: someone else's order looks exactly like a missing one.
    const owned = await tx.order.findFirst({
      where: { id: orderId, userId },
      select: { id: true },
    });
    if (!owned) {
      throw new AppError(404, ORDER_NOT_FOUND);
    }

    // Wait for any payment, expiry or shop update of this order to finish, then
    // read its state. From here on nothing else can change the order under us.
    await lockOrderRow(tx, owned.id);

    const order = await tx.order.findUniqueOrThrow({
      where: { id: owned.id },
      select: {
        id: true,
        shopOrders: {
          select: {
            id: true,
            status: true,
            shopName: true,
            items: { select: { inventoryId: true, quantity: true, productName: true } },
          },
        },
      },
    });

    const cancellable = order.shopOrders.filter((so) => CANCELLABLE_STATUSES.includes(so.status));
    const alreadyCancelled = order.shopOrders.filter(
      (so) => so.status === ShopOrderStatus.CANCELLED,
    );
    const tooLate = order.shopOrders.filter(
      (so) => so.status === ShopOrderStatus.SHIPPED || so.status === ShopOrderStatus.DELIVERED,
    );

    if (cancellable.length === 0) {
      throw new AppError(
        409,
        alreadyCancelled.length === order.shopOrders.length
          ? 'This order has already been cancelled'
          : 'This order can no longer be cancelled because it has already been shipped or delivered',
      );
    }

    const reason = input.reason
      ? `Cancelled by the farmer: ${input.reason}`
      : 'Cancelled by the farmer';

    const cancelled = await cancelShopOrders(tx, order.id, cancellable, reason, 'FARMER');
    if (!cancelled) {
      // Cannot normally happen while we hold the order lock. If it does,
      // throwing rolls back everything, so nothing is half-cancelled.
      throw new AppError(409, 'This order changed in the meantime. Reload it and try again.');
    }

    await syncOrderStatus(tx, order.id);

    const updated = await tx.order.findUniqueOrThrow({
      where: { id: order.id },
      select: orderSelect,
    });

    return {
      order: toOrderView(updated),
      cancelledShopOrderIds: cancellable.map((so) => so.id),
      notCancelled: tooLate.map((so) => ({
        shopOrderId: so.id,
        shopName: so.shopName,
        status: so.status,
      })),
      refundId: cancelled.refundId,
    };
  });

  // Paid parts were cancelled: their refund is on record (committed with the
  // cancellation). Now send it to the gateway. If that fails it stays PENDING
  // and is sent again automatically; the cancellation itself is final.
  const { refundId, ...cancellation } = result;
  if (refundId) {
    await sendAutomaticRefund(refundId);
  }
  return { ...cancellation, refund: refundId ? await getRefundView(refundId) : null };
}
