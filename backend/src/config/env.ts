import 'dotenv/config';
import { z } from 'zod';

/**
 * Describes every environment variable the application needs.
 * If a variable is missing or invalid, the app refuses to start and
 * prints a clear message instead of failing later in a confusing way.
 */
/** An optional setting where an empty value (`KEY=`) counts as "not set". */
const optionalSecret = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().optional(),
);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production']).default('development'),
  // Environment variables are always strings, so coerce PORT to a number.
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  // Secret key used to sign login tokens. Anyone who knows it can forge tokens,
  // so it must be long, random and never committed.
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET must be at least 32 characters long')
    // The example value in .env.example is public: anyone could forge tokens with it.
    .refine(
      (value) => !value.startsWith('replace-this'),
      'JWT_SECRET is still the placeholder from .env.example. Generate your own (see .env.example).',
    ),
  // How long a login token stays valid: a number plus s, m, h or d (e.g. 15m, 12h, 1d).
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^\d+[smhd]$/, 'JWT_EXPIRES_IN must look like 15m, 12h or 1d')
    .default('1d'),

  // ── Web security ──
  // The websites (origins) whose pages may call this API from a browser,
  // separated by commas, e.g. "http://localhost:5173,https://shop.example.com".
  // Empty means no other website may. A wildcard (*) is not accepted.
  CORS_ALLOWED_ORIGINS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin !== ''),
    )
    .pipe(
      z.array(
        z.string().refine((origin) => {
          try {
            const url = new URL(origin);
            return /^https?:$/.test(url.protocol) && url.origin === origin;
          } catch {
            return false;
          }
        }, 'Each origin must look like https://example.com or http://localhost:5173 (no path, no trailing slash, no *)'),
      ),
    ),

  // How many reverse proxies (nginx, a load balancer, ...) sit between the
  // internet and this server. 0 = none: clients connect directly. It decides
  // whose IP address is used for rate limiting, so it must be exact:
  // too low and every user appears to share the proxy's address,
  // too high and a client can fake its address with an X-Forwarded-For header.
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),

  // ── Rate limiting (see src/middleware/rateLimit.ts) ──
  // Every limit is "requests per window". 0 switches that one limit off.
  RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  // Failed logins for one email address.
  RATE_LIMIT_LOGIN_MAX: z.coerce.number().int().min(0).default(10),
  // Failed logins from one IP address (higher: many farmers can share an address).
  RATE_LIMIT_LOGIN_IP_MAX: z.coerce.number().int().min(0).default(50),
  // Registrations from one IP address.
  RATE_LIMIT_REGISTER_MAX: z.coerce.number().int().min(0).default(20),
  // Payment starts + confirmations by one user.
  RATE_LIMIT_PAYMENT_MAX: z.coerce.number().int().min(0).default(30),
  // All other requests from one IP address. Off by default.
  RATE_LIMIT_GENERAL_MAX: z.coerce.number().int().min(0).default(0),

  // ── Payments (Razorpay) ──
  // All three are optional so the rest of the API still starts without them.
  // While they are missing, the payment endpoints answer 503.
  // The key ID is public (the frontend needs it); the two secrets never leave the server.
  RAZORPAY_KEY_ID: optionalSecret,
  RAZORPAY_KEY_SECRET: optionalSecret,
  RAZORPAY_WEBHOOK_SECRET: optionalSecret,

  // How long after checkout an order may still be paid. After that it expires
  // and its reserved stock is released.
  PAYMENT_WINDOW_MINUTES: z.coerce.number().int().min(5).max(1440).default(30),
  // How often the server looks for unpaid orders to expire. 0 switches the
  // built-in timer off (use `npm run payments:expire` from cron instead).
  PAYMENT_EXPIRY_SWEEP_SECONDS: z.coerce.number().int().min(0).max(3600).default(60),

  // ── Notifications: email and SMS ──
  // In-app notifications need no configuration. Email and SMS are off ("none")
  // until a provider is chosen here and its settings are filled in.
  EMAIL_PROVIDER: z.enum(['none', 'smtp']).default('none'),
  SMTP_HOST: optionalSecret,
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_USER: optionalSecret,
  SMTP_PASSWORD: optionalSecret,
  // The sender shown to recipients, e.g. "AgroMart <no-reply@example.com>".
  EMAIL_FROM: optionalSecret,

  SMS_PROVIDER: z.enum(['none', 'twilio']).default('none'),
  TWILIO_ACCOUNT_SID: optionalSecret,
  TWILIO_AUTH_TOKEN: optionalSecret,
  // The Twilio phone number or sender ID that messages come from.
  TWILIO_FROM_NUMBER: optionalSecret,
  // Put in front of 10-digit phone numbers, which is how users' numbers are stored.
  SMS_COUNTRY_CODE: z
    .string()
    .regex(/^\+\d{1,4}$/, 'SMS_COUNTRY_CODE must look like +91')
    .default('+91'),
});

/** Choosing a provider makes that provider's own settings required. */
const envSchemaWithProviders = envSchema.superRefine((values, ctx) => {
  const require = (keys: (keyof typeof values)[], provider: string) => {
    for (const key of keys) {
      if (!values[key]) {
        ctx.addIssue({ code: 'custom', path: [key], message: `Required when ${provider}` });
      }
    }
  };
  if (values.EMAIL_PROVIDER === 'smtp') {
    require(['SMTP_HOST', 'EMAIL_FROM'], 'EMAIL_PROVIDER=smtp');
  }
  if (values.SMS_PROVIDER === 'twilio') {
    require([
      'TWILIO_ACCOUNT_SID',
      'TWILIO_AUTH_TOKEN',
      'TWILIO_FROM_NUMBER',
    ], 'SMS_PROVIDER=twilio');
  }
});

const parsed = envSchemaWithProviders.safeParse(process.env);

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
