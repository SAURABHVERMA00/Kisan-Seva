import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import {
  NotificationType,
  ShopStatus,
  UserRole,
  VerificationStatus,
} from '../../generated/prisma/enums';
import { AppError } from '../../utils/AppError';
import { buildPagination, toSkipTake } from '../../utils/pagination';
import { notifyShopDecision } from '../notifications/notification.events';
import { assertEligibleToOperate, AWAITING_REVIEW } from './shop.rules';
import { documentSelect, shopSelect } from './shop.service';
import type { ListShopsQuery, VerifyDocumentInput } from './shop.types';

/**
 * Super Admin shop logic: listing applications and deciding on them.
 * Every route that reaches these functions is protected by
 * authenticate + authorize(SUPER_ADMIN) in shop.admin.routes.ts.
 */

/** Owner details shown to Super Admins. Never includes passwordHash. */
const ownerSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  isActive: true,
} satisfies Prisma.UserSelect;

/** Everything a Super Admin sees when opening one application. */
const shopDetailsSelect = {
  ...shopSelect,
  owner: { select: ownerSelect },
  reviewedBy: { select: { id: true, name: true, email: true } },
  documents: { select: documentSelect, orderBy: { uploadedAt: 'asc' } },
} satisfies Prisma.ShopSelect;

type Db = Prisma.TransactionClient;

async function findShopDetails(db: Db, shopId: string) {
  const shop = await db.shop.findUnique({ where: { id: shopId }, select: shopDetailsSelect });
  if (!shop) {
    throw new AppError(404, 'Shop not found');
  }
  return shop;
}

/** The three facts about a shop that a notification needs. */
function toShopRef(shop: { id: string; shopName: string; owner: { id: string } }) {
  return { id: shop.id, shopName: shop.shopName, ownerId: shop.owner.id };
}

/**
 * Moves a shop from one status to another.
 *
 * The update only matches if the shop is still in one of the `from` statuses.
 * If two admins act at the same moment, the second update matches nothing and
 * gets a 409 instead of silently overwriting the first decision.
 */
async function changeStatus(
  db: Db,
  shopId: string,
  from: ShopStatus[],
  data: Prisma.ShopUncheckedUpdateManyInput,
) {
  const { count } = await db.shop.updateMany({
    where: { id: shopId, status: { in: from } },
    data,
  });
  if (count === 0) {
    throw new AppError(409, 'The shop status changed in the meantime. Reload and try again.');
  }
}

/** Throws 409 unless the shop is in one of the allowed statuses. */
function assertStatus(current: ShopStatus, allowed: ShopStatus[], action: string): void {
  if (!allowed.includes(current)) {
    throw new AppError(
      409,
      `Cannot ${action} a shop with status ${current}. Allowed: ${allowed.join(', ')}.`,
    );
  }
}

// ── Reading ──────────────────────────────────────────────────

/** Paginated list of shops with filtering, search and sorting by creation date. */
export async function listShops(query: ListShopsQuery) {
  const { page, limit, status, search, sortOrder } = query;

  const where: Prisma.ShopWhereInput = {
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            { shopName: { contains: search, mode: 'insensitive' } },
            { phone: { contains: search } },
            { owner: { email: { contains: search, mode: 'insensitive' } } },
            { owner: { phone: { contains: search } } },
          ],
        }
      : {}),
  };

  // Run the count and the page query together so they see the same data.
  const [total, shops] = await prisma.$transaction([
    prisma.shop.count({ where }),
    prisma.shop.findMany({
      where,
      select: {
        ...shopSelect,
        owner: { select: ownerSelect },
        _count: { select: { documents: true } },
      },
      orderBy: { createdAt: sortOrder },
      ...toSkipTake(page, limit),
    }),
  ]);

  return { shops, pagination: buildPagination(page, limit, total) };
}

/** One shop with its owner, reviewer and document metadata. */
export async function getShopDetails(shopId: string) {
  return findShopDetails(prisma, shopId);
}

// ── Decisions ────────────────────────────────────────────────

/** PENDING → UNDER_REVIEW. Tells the owner someone is looking at the application. */
export async function startReview(shopId: string, adminId: string) {
  return prisma.$transaction(async (tx) => {
    const shop = await findShopDetails(tx, shopId);
    assertStatus(shop.status, [ShopStatus.PENDING], 'start reviewing');

    await changeStatus(tx, shopId, [ShopStatus.PENDING], {
      status: ShopStatus.UNDER_REVIEW,
      reviewedById: adminId,
    });
    return findShopDetails(tx, shopId);
  });
}

/**
 * PENDING / UNDER_REVIEW → APPROVED.
 * If the owner is still a FARMER, they become a SHOP_OWNER in the same transaction,
 * so the shop and the role can never get out of step.
 */
export async function approveShop(shopId: string, adminId: string) {
  return prisma.$transaction(async (tx) => {
    const shop = await findShopDetails(tx, shopId);
    assertStatus(shop.status, AWAITING_REVIEW, 'approve');
    assertEligibleToOperate(shop);

    await changeStatus(tx, shopId, AWAITING_REVIEW, {
      status: ShopStatus.APPROVED,
      approvedAt: new Date(),
      rejectionReason: null,
      suspensionReason: null,
      reviewedById: adminId,
    });

    // Promote only FARMERs. An existing SHOP_OWNER already has the role,
    // and a SUPER_ADMIN must never be changed by this action.
    const ownerPromoted = shop.owner.role === UserRole.FARMER;
    if (ownerPromoted) {
      await tx.user.update({
        where: { id: shop.owner.id },
        data: { role: UserRole.SHOP_OWNER },
      });
    }

    await notifyShopDecision(tx, toShopRef(shop), NotificationType.SHOP_APPROVED);

    return { shop: await findShopDetails(tx, shopId), ownerPromoted };
  });
}

/** PENDING / UNDER_REVIEW → REJECTED, with the reason. The owner's role is not touched. */
export async function rejectShop(shopId: string, adminId: string, reason: string) {
  return prisma.$transaction(async (tx) => {
    const shop = await findShopDetails(tx, shopId);
    assertStatus(shop.status, AWAITING_REVIEW, 'reject');

    await changeStatus(tx, shopId, AWAITING_REVIEW, {
      status: ShopStatus.REJECTED,
      rejectionReason: reason,
      approvedAt: null,
      reviewedById: adminId,
    });
    await notifyShopDecision(tx, toShopRef(shop), NotificationType.SHOP_REJECTED, reason);
    return findShopDetails(tx, shopId);
  });
}

/** APPROVED → SUSPENDED, with the reason. A suspended shop cannot sell. */
export async function suspendShop(shopId: string, adminId: string, reason: string) {
  return prisma.$transaction(async (tx) => {
    const shop = await findShopDetails(tx, shopId);
    assertStatus(shop.status, [ShopStatus.APPROVED], 'suspend');

    await changeStatus(tx, shopId, [ShopStatus.APPROVED], {
      status: ShopStatus.SUSPENDED,
      suspensionReason: reason,
      reviewedById: adminId,
    });
    await notifyShopDecision(tx, toShopRef(shop), NotificationType.SHOP_SUSPENDED, reason);
    return findShopDetails(tx, shopId);
  });
}

/** SUSPENDED → APPROVED, but only if the shop is still eligible to operate. */
export async function reactivateShop(shopId: string, adminId: string) {
  return prisma.$transaction(async (tx) => {
    const shop = await findShopDetails(tx, shopId);
    assertStatus(shop.status, [ShopStatus.SUSPENDED], 'reactivate');
    assertEligibleToOperate(shop);

    await changeStatus(tx, shopId, [ShopStatus.SUSPENDED], {
      status: ShopStatus.APPROVED,
      suspensionReason: null,
      reviewedById: adminId,
    });
    await notifyShopDecision(tx, toShopRef(shop), NotificationType.SHOP_REACTIVATED);
    return findShopDetails(tx, shopId);
  });
}

// ── Documents ────────────────────────────────────────────────

/** Marks one document as VERIFIED or REJECTED. */
export async function verifyDocument(
  shopId: string,
  documentId: string,
  input: VerifyDocumentInput,
) {
  const isVerified = input.verificationStatus === VerificationStatus.VERIFIED;

  // Matching on shopId as well makes sure the document belongs to the shop in the URL.
  const { count } = await prisma.shopDocument.updateMany({
    where: { id: documentId, shopId },
    data: {
      verificationStatus: input.verificationStatus,
      verificationNote: input.verificationNote ?? null,
      verifiedAt: isVerified ? new Date() : null,
    },
  });
  if (count === 0) {
    throw new AppError(404, 'Document not found');
  }

  return prisma.shopDocument.findUniqueOrThrow({
    where: { id: documentId },
    select: documentSelect,
  });
}
