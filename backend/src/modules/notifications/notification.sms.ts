import { env } from '../../config/env';

/**
 * SMS sending, behind a small interface (the same idea as notification.email.ts).
 *
 * With SMS_PROVIDER=none (the default) there is no provider, no SMS is attempted
 * and nothing is recorded as sent.
 *
 * To add another service (MSG91, Fast2SMS, Amazon SNS...), write one more
 * function that returns an SmsProvider and add a case to getSmsProvider().
 */

export interface SmsMessage {
  /** International format, e.g. +919876543210. */
  to: string;
  text: string;
}

export interface SmsProvider {
  /** Stored with each delivery, e.g. "twilio". */
  readonly name: string;
  /** Resolves when the service has accepted the message; throws otherwise. */
  send(message: SmsMessage): Promise<void>;
}

/**
 * Users' phone numbers are stored as 10 digits (see indianMobileSchema).
 * SMS services want the international form.
 */
export function toInternationalNumber(phone: string): string {
  return phone.startsWith('+') ? phone : `${env.SMS_COUNTRY_CODE}${phone}`;
}

/**
 * Twilio, called through its plain HTTP API with Node's built-in fetch, so no
 * extra package is needed.
 */
function createTwilioProvider(): SmsProvider {
  const accountSid = env.TWILIO_ACCOUNT_SID ?? '';
  const authToken = env.TWILIO_AUTH_TOKEN ?? '';
  const from = env.TWILIO_FROM_NUMBER ?? '';

  const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`;
  const authorization = `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`;

  return {
    name: 'twilio',
    async send({ to, text }) {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: authorization,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ To: to, From: from, Body: text }),
        signal: AbortSignal.timeout(10_000),
      });

      if (!response.ok) {
        // Twilio explains errors as { code, message }. Keep only that short text.
        const detail = (await response.json().catch(() => null)) as {
          code?: unknown;
          message?: unknown;
        } | null;
        const reason = typeof detail?.message === 'string' ? `: ${detail.message}` : '';
        throw new Error(`Twilio answered HTTP ${response.status}${reason}`);
      }
    },
  };
}

let provider: SmsProvider | null | undefined;

/** The configured SMS provider, or null when SMS is switched off. */
export function getSmsProvider(): SmsProvider | null {
  if (provider === undefined) {
    provider = env.SMS_PROVIDER === 'twilio' ? createTwilioProvider() : null;
  }
  return provider;
}
