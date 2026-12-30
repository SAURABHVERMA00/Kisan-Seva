import bcrypt from 'bcryptjs';

/**
 * How much work bcrypt does per hash. Each +1 doubles the time.
 * 12 is a common choice: slow enough to resist guessing, fast enough for logins.
 */
const SALT_ROUNDS = 12;

/** Turns a plain-text password into a bcrypt hash that is safe to store. */
export function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, SALT_ROUNDS);
}

/** Checks a plain-text password against a stored bcrypt hash. */
export function verifyPassword(plainPassword: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(plainPassword, passwordHash);
}
