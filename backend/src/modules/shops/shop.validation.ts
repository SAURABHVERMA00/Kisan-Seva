import { z } from 'zod';
import { DocumentType, ShopStatus, VerificationStatus } from '../../generated/prisma/enums';
import {
  emailSchema,
  indianMobileSchema,
  pincodeSchema,
  uuidSchema,
} from '../../utils/commonSchemas';

// ── URL parameters ───────────────────────────────────────────

export const shopIdParamsSchema = z.object({ shopId: uuidSchema });

export const documentParamsSchema = z.object({ shopId: uuidSchema, documentId: uuidSchema });

// ── Documents ────────────────────────────────────────────────

/**
 * Metadata for one document. The file itself is uploaded elsewhere;
 * we only store where it is (documentUrl) and what it is.
 */
export const documentSchema = z.object({
  documentType: z.enum(DocumentType),
  // Uppercased so "mh/123" and "MH/123" count as the same licence number.
  documentNumber: z
    .string()
    .trim()
    .toUpperCase()
    .min(3, 'Document number must be at least 3 characters')
    .max(50, 'Document number must be at most 50 characters')
    .optional(),
  // Only web links are accepted, which rules out things like "javascript:" URLs.
  documentUrl: z
    .url({ protocol: /^https?$/, error: 'Document URL must be a valid http(s) link' })
    .max(2048, 'Document URL is too long'),
});

// ── Shop registration and update ─────────────────────────────

/** Fields an owner may set. Note what is missing: ownerId, status, approvedAt, reasons. */
const shopFields = {
  shopName: z
    .string()
    .trim()
    .min(3, 'Shop name must be at least 3 characters')
    .max(120, 'Shop name must be at most 120 characters'),
  description: z.string().trim().max(1000, 'Description must be at most 1000 characters'),
  phone: indianMobileSchema,
  email: emailSchema,
  address: z
    .string()
    .trim()
    .min(5, 'Address must be at least 5 characters')
    .max(255, 'Address must be at most 255 characters'),
  city: z.string().trim().min(2, 'City is required').max(100),
  state: z.string().trim().min(2, 'State is required').max(100),
  pincode: pincodeSchema,
};

export const registerShopSchema = z.object({
  shopName: shopFields.shopName,
  description: shopFields.description.optional(),
  phone: shopFields.phone,
  email: shopFields.email.optional(),
  address: shopFields.address,
  city: shopFields.city,
  state: shopFields.state,
  pincode: shopFields.pincode,
  documents: z
    .array(documentSchema)
    .min(1, 'Add at least one document')
    .max(10, 'At most 10 documents can be sent with an application')
    .refine(
      (documents) =>
        documents.some(
          (doc) => doc.documentType === DocumentType.FERTILIZER_LICENSE && doc.documentNumber,
        ),
      'A fertilizer licence document with its licence number is required',
    ),
});

/** Every field is optional, but at least one must be sent. `null` clears description or email. */
export const updateShopSchema = z
  .object({
    shopName: shopFields.shopName,
    description: shopFields.description.nullable(),
    phone: shopFields.phone,
    email: shopFields.email.nullable(),
    address: shopFields.address,
    city: shopFields.city,
    state: shopFields.state,
    pincode: shopFields.pincode,
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'Send at least one field to update');

// ── Super Admin ──────────────────────────────────────────────

/** Used for both rejecting and suspending: the admin must explain why. */
export const reasonSchema = z.object({
  reason: z
    .string({ error: 'A reason is required' })
    .trim()
    .min(10, 'Reason must be at least 10 characters')
    .max(500, 'Reason must be at most 500 characters'),
});

export const verifyDocumentSchema = z
  .object({
    verificationStatus: z.enum([VerificationStatus.VERIFIED, VerificationStatus.REJECTED]),
    verificationNote: z.string().trim().min(3).max(500).optional(),
  })
  .refine(
    (data) => data.verificationStatus !== VerificationStatus.REJECTED || data.verificationNote,
    { path: ['verificationNote'], message: 'Explain why the document is rejected' },
  );

/** Query string for GET /api/admin/shops. Query values arrive as strings, hence z.coerce. */
export const listShopsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(ShopStatus).optional(),
  search: z.string().trim().min(1).max(100).optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});
