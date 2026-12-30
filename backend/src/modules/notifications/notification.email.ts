import { createTransport } from 'nodemailer';
import { env } from '../../config/env';

/**
 * Email sending, behind a small interface.
 *
 * The rest of the notification module only knows `EmailProvider`. Which service
 * actually sends the mail is decided here, from EMAIL_PROVIDER. To add another
 * service (an HTTP API such as SES or SendGrid, say), write one more function
 * that returns an EmailProvider and add a case to getEmailProvider().
 *
 * With EMAIL_PROVIDER=none (the default) there is no provider, no email is
 * attempted and nothing is recorded as sent.
 */

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface EmailProvider {
  /** Stored with each delivery, e.g. "smtp". */
  readonly name: string;
  /** Resolves when the service has accepted the message; throws otherwise. */
  send(message: EmailMessage): Promise<void>;
}

/**
 * SMTP is the standard protocol every mail service speaks, so this one provider
 * covers a company mail server, Gmail, Amazon SES, Brevo, Mailgun and others
 * without tying the project to any of them.
 */
function createSmtpProvider(): EmailProvider {
  const transport = createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    // Port 465 speaks TLS from the first byte; other ports upgrade with STARTTLS.
    secure: env.SMTP_PORT === 465,
    ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD ?? '' } } : {}),
    // Do not let a stuck mail server hold a delivery for minutes.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  return {
    name: 'smtp',
    async send({ to, subject, text }) {
      await transport.sendMail({ from: env.EMAIL_FROM, to, subject, text });
    },
  };
}

let provider: EmailProvider | null | undefined;

/** The configured email provider, or null when email is switched off. */
export function getEmailProvider(): EmailProvider | null {
  if (provider === undefined) {
    provider = env.EMAIL_PROVIDER === 'smtp' ? createSmtpProvider() : null;
  }
  return provider;
}
