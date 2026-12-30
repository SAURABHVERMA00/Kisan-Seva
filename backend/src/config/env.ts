import 'dotenv/config';
import { z } from 'zod';

/**
 * Describes every environment variable the application needs.
 * If a variable is missing or invalid, the app refuses to start and
 * prints a clear message instead of failing later in a confusing way.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production']).default('development'),
  // Environment variables are always strings, so coerce PORT to a number.
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  // Secret key used to sign login tokens. Anyone who knows it can forge tokens,
  // so it must be long, random and never committed.
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters long'),
  // How long a login token stays valid: a number plus s, m, h or d (e.g. 15m, 12h, 1d).
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^\d+[smhd]$/, 'JWT_EXPIRES_IN must look like 15m, 12h or 1d')
    .default('1d'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  console.error('Check your .env file against .env.example.');
  process.exit(1);
}

/** Validated, fully typed environment variables. Import this instead of using process.env. */
export const env = parsed.data;
