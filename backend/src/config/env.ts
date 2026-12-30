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
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters long'),
  // How long a login token stays valid: a number plus s, m, h or d (e.g. 15m, 12h, 1d).
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^\d+[smhd]$/, 'JWT_EXPIRES_IN must look like 15m, 12h or 1d')
    .default('1d'),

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
