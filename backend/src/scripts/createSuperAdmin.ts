/**
 * Creates the first SUPER_ADMIN account.
 *
 * Super Admins cannot register through the API, so this script is the only way
 * to create one. Run it from the backend folder:
 *
 *   ADMIN_NAME="Platform Admin" ADMIN_EMAIL="admin@example.com" \
 *   ADMIN_PASSWORD="a-strong-password-1" npm run db:create-admin
 *
 * The values are read from the environment so the password never lands in a file.
 */
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { UserRole } from '../generated/prisma/enums';
import { hashPassword } from '../utils/password';

const inputSchema = z.object({
  ADMIN_NAME: z.string().trim().min(2).default('Super Admin'),
  ADMIN_EMAIL: z.string().trim().toLowerCase().pipe(z.email()),
  ADMIN_PASSWORD: z.string().min(12, 'ADMIN_PASSWORD must be at least 12 characters').max(72),
});

async function main(): Promise<void> {
  const parsed = inputSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error('Cannot create Super Admin:');
    for (const issue of parsed.error.issues) {
      console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
    }
    process.exitCode = 1;
    return;
  }
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email: ADMIN_EMAIL } });
  if (existing) {
    console.error(`A user with email ${ADMIN_EMAIL} already exists. Nothing was changed.`);
    process.exitCode = 1;
    return;
  }

  const admin = await prisma.user.create({
    data: {
      name: ADMIN_NAME,
      email: ADMIN_EMAIL,
      passwordHash: await hashPassword(ADMIN_PASSWORD),
      role: UserRole.SUPER_ADMIN,
    },
    select: { id: true, email: true, role: true },
  });

  console.log(`Created ${admin.role} ${admin.email} (id: ${admin.id})`);
}

main()
  .catch((err: unknown) => {
    console.error('Failed to create Super Admin:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
