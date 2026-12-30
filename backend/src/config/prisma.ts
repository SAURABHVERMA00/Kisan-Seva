import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import { env } from './env';

/**
 * The single Prisma Client for the whole application.
 * Import this wherever the database is needed; do not create more clients,
 * because each one opens its own pool of database connections.
 *
 * Prisma 7 talks to PostgreSQL through a "driver adapter" (here the `pg` driver).
 * No connection is opened until the first query runs.
 */
const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });

export const prisma = new PrismaClient({ adapter });
