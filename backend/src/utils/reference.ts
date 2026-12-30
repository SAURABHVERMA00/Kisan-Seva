import { randomInt } from 'node:crypto';

/** Letters and digits that are hard to confuse (no 0/O, 1/I/L). */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/**
 * Builds a short human-readable reference such as "PAY-20261230-7K3QXD9A":
 * a prefix, today's date and random characters. The random part comes from a
 * cryptographic generator, so one reference cannot be guessed from another.
 */
export function generateReference(prefix: string, randomLength = 8): string {
  const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  let suffix = '';
  for (let i = 0; i < randomLength; i += 1) {
    suffix += ALPHABET[randomInt(ALPHABET.length)];
  }
  return `${prefix}-${date}-${suffix}`;
}
