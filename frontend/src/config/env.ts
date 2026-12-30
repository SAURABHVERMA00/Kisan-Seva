import { z } from 'zod';

/**
 * Environment variables, checked once when the app loads.
 *
 * Vite only exposes variables that start with VITE_, and it bakes their values
 * into the JavaScript at build time. That means they are PUBLIC: anyone can
 * read them in the browser. Never put a secret here.
 *
 * Import `env` from this file instead of reading `import.meta.env` directly, so
 * a missing or mistyped variable fails loudly at startup, with a clear message.
 */
const envSchema = z.object({
  VITE_API_BASE_URL: z
    .url('VITE_API_BASE_URL must be a full URL, e.g. http://localhost:5000/api')
    // A trailing slash would produce URLs like /api//products.
    .transform((value) => value.replace(/\/+$/, '')),
});

const parsed = envSchema.safeParse(import.meta.env);

if (!parsed.success) {
  const problems = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  throw new Error(
    `Invalid environment variables:\n${problems}\n` +
      'Copy .env.example to .env, set the values, and restart the dev server.',
  );
}

export const env = {
  apiBaseUrl: parsed.data.VITE_API_BASE_URL,
  isDevelopment: import.meta.env.DEV,
} as const;
