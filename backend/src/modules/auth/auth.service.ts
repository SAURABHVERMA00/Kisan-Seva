import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import { UserRole } from '../../generated/prisma/enums';
import { AppError } from '../../utils/AppError';
import { signAccessToken } from '../../utils/jwt';
import { hashPassword, verifyPassword } from '../../utils/password';
import type { LoginInput, LoginResult, RegisterInput, SafeUser } from './auth.types';

/**
 * The only columns we ever read for API responses.
 * Because passwordHash is not listed, it cannot leak by accident.
 */
const safeUserSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  isActive: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

/**
 * A real bcrypt hash of a random value. When a login uses an unknown email we still
 * compare against this, so the response takes about as long as for a real account
 * and attackers cannot tell from timing which emails are registered.
 */
const DUMMY_PASSWORD_HASH = '$2b$12$f0NS5tUTbF4U6oTUHnIn7eVPLho40Ym3BWD9nwIVp63C67rKYgyCa';

const INVALID_CREDENTIALS = 'Invalid email or password';

/** Creates a new FARMER account. */
export async function registerUser(input: RegisterInput): Promise<SafeUser> {
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email: input.email }, { phone: input.phone }] },
    select: { email: true },
  });

  if (existing) {
    const field = existing.email === input.email ? 'email' : 'phone number';
    throw new AppError(409, `An account with this ${field} already exists`);
  }

  const passwordHash = await hashPassword(input.password);

  try {
    return await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        phone: input.phone,
        passwordHash,
        // Always FARMER. The role is never taken from the request.
        role: UserRole.FARMER,
      },
      select: safeUserSelect,
    });
  } catch (err) {
    // Two requests with the same email can both pass the check above at the same
    // moment. The database's unique constraint (error P2002) catches the second one.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(409, 'An account with this email or phone number already exists');
    }
    throw err;
  }
}

/** Checks email and password and returns the user with a new access token. */
export async function loginUser(input: LoginInput): Promise<LoginResult> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: { ...safeUserSelect, passwordHash: true },
  });

  const passwordMatches = await verifyPassword(
    input.password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );

  // Same message for "no such email" and "wrong password", so nobody can
  // use this endpoint to find out which emails are registered.
  if (!user || !passwordMatches) {
    throw new AppError(401, INVALID_CREDENTIALS);
  }

  // Only someone who knows the correct password gets told the account is deactivated.
  if (!user.isActive) {
    throw new AppError(403, 'This account has been deactivated. Please contact support.');
  }

  // Separate the hash from the fields we return.
  const { passwordHash: _passwordHash, ...safeUser } = user;

  const accessToken = signAccessToken({ userId: user.id, role: user.role });
  return { user: safeUser, accessToken };
}

/** Loads the profile of the logged-in user. */
export async function getCurrentUser(userId: string): Promise<SafeUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: safeUserSelect,
  });

  if (!user) {
    throw new AppError(404, 'User not found');
  }
  return user;
}
