import type { Logger } from '../http/logger.ts';

/**
 * The outbound email seam for auth (P5-08b).
 *
 * `apps/api` does not own an email provider — outbound messaging is the `notifications`
 * module's job (Bible §11, ADR-006), and that provider is not wired yet. The auth library
 * nevertheless needs a `sendMagicLink` callback to exist. This interface is the seam: the
 * process passes `createLoggingAuthMailer`, and a test passes a mailer that captures the
 * link. When the notifications module lands, it replaces the implementation, not the seam.
 *
 * **Nothing here may log the token or the URL.** The token is a single-use credential
 * (SC-43: tokens are never logged; a magic-link URL *is* the credential). The logging mailer
 * records only that a message was suppressed and which kind it was.
 */

export interface MagicLinkMessage {
  readonly email: string;
  /** The full link, including the token. Never logged, never returned to a caller. */
  readonly url: string;
  /** The single-use token. Never logged, never returned to a caller. */
  readonly token: string;
}

export interface AuthMailer {
  sendMagicLink(message: MagicLinkMessage): Promise<void>;
}

/**
 * The process's mailer until the notifications module lands.
 *
 * It deliberately does nothing with the link: no provider is configured, and printing the
 * link would put a live credential into the logs. A deployment that wants working magic
 * links must inject a real mailer (that is a wiring change, not a policy change).
 */
export function createLoggingAuthMailer(logger: Logger): AuthMailer {
  return {
    async sendMagicLink(message) {
      logger.info('auth.magic_link.suppressed', {
        // No address, no URL, no token: the event is the fact, the rest is a credential.
        kind: 'magic_link',
        recipientHashPresent: message.email.length > 0,
      });
    },
  };
}

/** A mailer that records messages for a test. Never used by the process. */
export function createCapturingAuthMailer(): AuthMailer & {
  readonly messages: MagicLinkMessage[];
} {
  const messages: MagicLinkMessage[] = [];
  return {
    messages,
    async sendMagicLink(message) {
      messages.push(message);
    },
  };
}
