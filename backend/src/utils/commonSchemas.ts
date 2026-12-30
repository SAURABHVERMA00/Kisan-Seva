import { z } from 'zod';

/**
 * Small Zod schemas shared by several modules, so every module
 * validates emails, phone numbers and IDs in exactly the same way.
 */

/** Trimmed and lowercased, so "Ravi@Example.com " and "ravi@example.com" are the same address. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address'));

/** A 10-digit Indian mobile number, e.g. 9876543210. */
export const indianMobileSchema = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number');

/** A 6-digit Indian PIN code, e.g. 411001. */
export const pincodeSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code');

/** A UUID, used for IDs in URLs such as /shops/:shopId. */
export const uuidSchema = z.uuid('Must be a valid ID');
