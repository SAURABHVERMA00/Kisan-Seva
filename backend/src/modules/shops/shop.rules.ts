import type { Prisma } from '../../generated/prisma/client';
import { DocumentType, ShopStatus, VerificationStatus } from '../../generated/prisma/enums';
import { AppError } from '../../utils/AppError';

/**
 * The business rules about shop statuses, kept in one place so the
 * owner-facing and admin-facing services cannot disagree.
 *
 * Status lifecycle:
 *
 *   PENDING ──► UNDER_REVIEW ──► APPROVED ◄──► SUSPENDED
 *      │              │              │
 *      └──────────────┴──► REJECTED  └──► PENDING (owner changed key details)
 *                             │
 *                             └──► PENDING (owner resubmits)
 */

/** Statuses in which an application is waiting for a Super Admin's decision. */
export const AWAITING_REVIEW: ShopStatus[] = [ShopStatus.PENDING, ShopStatus.UNDER_REVIEW];

/** Maximum number of documents one shop can have. */
export const MAX_DOCUMENTS_PER_SHOP = 20;

/**
 * Changing any of these on an APPROVED shop sends it back for approval,
 * because they are what the Super Admin checked against the documents.
 */
export const FIELDS_REQUIRING_REAPPROVAL = [
  'shopName',
  'address',
  'city',
  'state',
  'pincode',
] as const;

/**
 * The single rule for "may this shop sell?". Only APPROVED shops can.
 * Later modules (inventory, orders) must use this instead of checking the status themselves.
 */
export function canShopSell(status: ShopStatus): boolean {
  return status === ShopStatus.APPROVED;
}

/**
 * The same rule written as a database filter, for queries that list what is on sale.
 * It also requires the owner's account to be active.
 */
export const SELLING_SHOP = {
  status: ShopStatus.APPROVED,
  owner: { isActive: true },
} satisfies Prisma.ShopWhereInput;

interface EligibilityInput {
  owner: { isActive: boolean };
  documents: { documentType: DocumentType; verificationStatus: VerificationStatus }[];
}

/**
 * Checks that a shop may operate. Used before approving and before reactivating.
 * Throws 409 with the reason if it may not.
 *
 * A shop is eligible when:
 *   1. its owner's account is active, and
 *   2. it has a fertilizer licence document that has not been rejected.
 */
export function assertEligibleToOperate(shop: EligibilityInput): void {
  if (!shop.owner.isActive) {
    throw new AppError(409, "The owner's account is deactivated, so this shop cannot operate");
  }

  const hasUsableLicence = shop.documents.some(
    (doc) =>
      doc.documentType === DocumentType.FERTILIZER_LICENSE &&
      doc.verificationStatus !== VerificationStatus.REJECTED,
  );
  if (!hasUsableLicence) {
    throw new AppError(
      409,
      'This shop needs a fertilizer licence document that has not been rejected before it can operate',
    );
  }
}
