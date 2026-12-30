import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import { ShopStatus, UserRole } from '../../generated/prisma/enums';
import { AppError } from '../../utils/AppError';
import { notifyShopAwaitingReview } from '../notifications/notification.events';
import type { AuthUser } from '../../utils/getAuthUser';
import { AWAITING_REVIEW, FIELDS_REQUIRING_REAPPROVAL, MAX_DOCUMENTS_PER_SHOP } from './shop.rules';
import type { DocumentInput, RegisterShopInput, UpdateShopInput } from './shop.types';

/**
 * Owner-facing shop logic: applying, viewing, updating and managing documents.
 * Super Admin actions live in shop.admin.service.ts.
 *
 * Rule followed by every function here: the owner's ID always comes from the
 * login token (req.user), never from the request body or URL.
 */

/** Shop columns returned by the API. */
export const shopSelect = {
  id: true,
  ownerId: true,
  shopName: true,
  description: true,
  phone: true,
  email: true,
  address: true,
  city: true,
  state: true,
  pincode: true,
  status: true,
  rejectionReason: true,
  suspensionReason: true,
  approvedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ShopSelect;

/** Document columns returned by the API. */
export const documentSelect = {
  id: true,
  shopId: true,
  documentType: true,
  documentNumber: true,
  documentUrl: true,
  verificationStatus: true,
  verificationNote: true,
  verifiedAt: true,
  uploadedAt: true,
} satisfies Prisma.ShopDocumentSelect;

const shopWithDocumentsSelect = {
  ...shopSelect,
  documents: { select: documentSelect, orderBy: { uploadedAt: 'asc' } },
} satisfies Prisma.ShopSelect;

/** Either the normal client or the client inside a transaction. */
type Db = Prisma.TransactionClient;

const SHOP_NOT_FOUND = 'Shop not found';

// ── Helpers ──────────────────────────────────────────────────

/**
 * Loads a shop only if it belongs to this owner.
 * Someone else's shop gets the same 404 as a shop that does not exist,
 * so nobody can discover which shop IDs are real.
 */
async function findOwnedShop(db: Db, shopId: string, ownerId: string) {
  const shop = await db.shop.findFirst({
    where: { id: shopId, ownerId },
    select: shopSelect,
  });
  if (!shop) {
    throw new AppError(404, SHOP_NOT_FOUND);
  }
  return shop;
}

/** A user may have only one application waiting for review at a time. */
async function assertNoApplicationAwaitingReview(db: Db, ownerId: string, exceptShopId?: string) {
  const waiting = await db.shop.findFirst({
    where: {
      ownerId,
      status: { in: AWAITING_REVIEW },
      ...(exceptShopId ? { id: { not: exceptShopId } } : {}),
    },
    select: { id: true },
  });
  if (waiting) {
    throw new AppError(
      409,
      'You already have a shop application awaiting review. Wait for a decision before submitting another.',
    );
  }
}

/** An owner cannot have two live shops with the same name in the same PIN code. */
async function assertShopNameIsFree(
  db: Db,
  ownerId: string,
  shopName: string,
  pincode: string,
  exceptShopId?: string,
) {
  const duplicate = await db.shop.findFirst({
    where: {
      ownerId,
      pincode,
      shopName: { equals: shopName, mode: 'insensitive' },
      status: { not: ShopStatus.REJECTED },
      ...(exceptShopId ? { id: { not: exceptShopId } } : {}),
    },
    select: { id: true },
  });
  if (duplicate) {
    throw new AppError(409, 'You already have a shop with this name in this PIN code');
  }
}

/**
 * A licence or registration number can belong to one owner only.
 * Stops someone applying with another shop's licence number.
 */
async function assertDocumentNumbersAreFree(db: Db, ownerId: string, documents: DocumentInput[]) {
  const numbered = documents.filter((doc) => doc.documentNumber);
  if (numbered.length === 0) {
    return;
  }

  const conflict = await db.shopDocument.findFirst({
    where: {
      OR: numbered.map((doc) => ({
        documentType: doc.documentType,
        documentNumber: doc.documentNumber,
      })),
      shop: { ownerId: { not: ownerId }, status: { not: ShopStatus.REJECTED } },
    },
    select: { documentType: true },
  });
  if (conflict) {
    throw new AppError(
      409,
      `The ${conflict.documentType} number you entered is already registered to another shop`,
    );
  }
}

// ── Shops ────────────────────────────────────────────────────

/**
 * Makes one user's shop applications go one at a time. "Does this user already
 * have an application waiting?" followed by "create one" is two steps; without
 * this lock, two requests sent at the same moment (a double click) would both
 * pass the check and create two applications. The lock is on the user's own
 * row and lasts until the transaction ends.
 */
async function lockOwnerRow(db: Prisma.TransactionClient, ownerId: string): Promise<void> {
  await db.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${ownerId}::uuid FOR UPDATE`;
}

/** Creates a shop application with status PENDING for the logged-in user. */
export async function registerShop(ownerId: string, input: RegisterShopInput) {
  const { documents, ...shopData } = input;

  // One transaction: the checks and the insert succeed or fail together.
  return prisma.$transaction(async (tx) => {
    await lockOwnerRow(tx, ownerId);
    await assertNoApplicationAwaitingReview(tx, ownerId);
    await assertShopNameIsFree(tx, ownerId, shopData.shopName, shopData.pincode);
    await assertDocumentNumbersAreFree(tx, ownerId, documents);

    const shop = await tx.shop.create({
      data: {
        ...shopData,
        ownerId,
        // Always PENDING. Status is never taken from the request.
        status: ShopStatus.PENDING,
        documents: { create: documents },
      },
      select: shopWithDocumentsSelect,
    });

    await notifyShopAwaitingReview(tx, shop, 'submitted');
    return shop;
  });
}

/** All shops and applications belonging to the logged-in user, newest first. */
export async function getMyShops(ownerId: string) {
  return prisma.shop.findMany({
    where: { ownerId },
    select: { ...shopSelect, _count: { select: { documents: true } } },
    orderBy: { createdAt: 'desc' },
  });
}

/** One shop with its documents. Allowed for its owner and for Super Admins. */
export async function getShopById(shopId: string, user: AuthUser) {
  const shop = await prisma.shop.findUnique({
    where: { id: shopId },
    select: shopWithDocumentsSelect,
  });

  const isOwner = shop?.ownerId === user.id;
  const isAdmin = user.role === UserRole.SUPER_ADMIN;
  if (!shop || (!isOwner && !isAdmin)) {
    throw new AppError(404, SHOP_NOT_FOUND);
  }
  return shop;
}

/**
 * Updates a shop's details. Only its owner can do this.
 *
 * What happens depends on the shop's status:
 *   PENDING, REJECTED  - saved; the status does not change
 *   APPROVED           - saved; if a key detail changed, the shop goes back to PENDING
 *   UNDER_REVIEW       - refused, so the details cannot change under the reviewer
 *   SUSPENDED, INACTIVE - refused
 */
export async function updateShop(shopId: string, ownerId: string, input: UpdateShopInput) {
  return prisma.$transaction(async (tx) => {
    const shop = await findOwnedShop(tx, shopId, ownerId);

    if (shop.status === ShopStatus.UNDER_REVIEW) {
      throw new AppError(409, 'This shop is being reviewed and cannot be edited right now');
    }
    if (shop.status === ShopStatus.SUSPENDED || shop.status === ShopStatus.INACTIVE) {
      throw new AppError(409, `A shop with status ${shop.status} cannot be edited`);
    }

    const newName = input.shopName ?? shop.shopName;
    const newPincode = input.pincode ?? shop.pincode;
    if (newName !== shop.shopName || newPincode !== shop.pincode) {
      await assertShopNameIsFree(tx, ownerId, newName, newPincode, shop.id);
    }

    const keyDetailChanged = FIELDS_REQUIRING_REAPPROVAL.some(
      (field) => input[field] !== undefined && input[field] !== shop[field],
    );
    const requiresReapproval = shop.status === ShopStatus.APPROVED && keyDetailChanged;

    // The UPDATE only matches while the status is still the one we checked. If a
    // Super Admin suspended or started reviewing the shop at this very moment,
    // it matches nothing, instead of quietly undoing that decision.
    const { count } = await tx.shop.updateMany({
      where: { id: shop.id, status: shop.status },
      data: {
        // `input` only ever contains the fields allowed by updateShopSchema.
        ...input,
        ...(requiresReapproval ? { status: ShopStatus.PENDING, approvedAt: null } : {}),
      },
    });
    if (count === 0) {
      throw new AppError(409, 'The shop status changed in the meantime. Reload and try again.');
    }
    const updated = await tx.shop.findUniqueOrThrow({
      where: { id: shop.id },
      select: shopSelect,
    });

    if (requiresReapproval) {
      await notifyShopAwaitingReview(tx, updated, 'changed');
    }

    return { shop: updated, requiresReapproval };
  });
}

/** Sends a REJECTED application back to the Super Admin after the owner has fixed it. */
export async function resubmitShop(shopId: string, ownerId: string) {
  return prisma.$transaction(async (tx) => {
    await lockOwnerRow(tx, ownerId);
    const shop = await findOwnedShop(tx, shopId, ownerId);

    if (shop.status !== ShopStatus.REJECTED) {
      throw new AppError(409, 'Only a rejected application can be resubmitted');
    }
    await assertNoApplicationAwaitingReview(tx, ownerId, shop.id);
    await assertShopNameIsFree(tx, ownerId, shop.shopName, shop.pincode, shop.id);

    const resubmitted = await tx.shop.update({
      where: { id: shop.id },
      data: { status: ShopStatus.PENDING, rejectionReason: null },
      select: shopSelect,
    });

    await notifyShopAwaitingReview(tx, resubmitted, 'resubmitted');
    return resubmitted;
  });
}

// ── Documents ────────────────────────────────────────────────

/** Documents of one shop. Allowed for its owner and for Super Admins. */
export async function getShopDocuments(shopId: string, user: AuthUser) {
  const shop = await getShopById(shopId, user);
  return shop.documents;
}

/** Adds a document's metadata to the owner's shop. New documents start as PENDING verification. */
export async function addShopDocument(shopId: string, ownerId: string, input: DocumentInput) {
  return prisma.$transaction(async (tx) => {
    const shop = await findOwnedShop(tx, shopId, ownerId);

    const count = await tx.shopDocument.count({ where: { shopId: shop.id } });
    if (count >= MAX_DOCUMENTS_PER_SHOP) {
      throw new AppError(409, `A shop can have at most ${MAX_DOCUMENTS_PER_SHOP} documents`);
    }
    await assertDocumentNumbersAreFree(tx, ownerId, [input]);

    return tx.shopDocument.create({
      data: { ...input, shopId: shop.id },
      select: documentSelect,
    });
  });
}

/**
 * Removes a document from the owner's shop.
 * Only possible while the application is PENDING or REJECTED: once a shop has been
 * reviewed, the documents it was judged on must stay on record.
 */
export async function deleteShopDocument(shopId: string, documentId: string, ownerId: string) {
  await prisma.$transaction(async (tx) => {
    const shop = await findOwnedShop(tx, shopId, ownerId);

    if (shop.status !== ShopStatus.PENDING && shop.status !== ShopStatus.REJECTED) {
      throw new AppError(
        409,
        `Documents cannot be removed while the shop status is ${shop.status}. Add a new document instead.`,
      );
    }

    // Matching on shopId as well makes sure the document really belongs to this shop.
    const { count } = await tx.shopDocument.deleteMany({
      where: { id: documentId, shopId: shop.id },
    });
    if (count === 0) {
      throw new AppError(404, 'Document not found');
    }
  });
}
