import { ImapFlow } from 'imapflow';
import type { Mailbox, NewsletterEmail } from '../ports';
import { parseEmail, type ParseOptions } from './eml';

export interface ImapOptions {
  host: string;
  user: string;
  password: string;
  /** 993 by default, the port for IMAP over TLS. */
  port?: number;
  /** "INBOX" by default. */
  folder?: string;
}

/** Reads the newsletter inbox over IMAP, which every common mail provider offers. Nothing is changed or deleted. */
export class ImapMailbox implements Mailbox {
  constructor(
    private readonly options: ImapOptions,
    private readonly parsing: ParseOptions = {},
  ) {}

  async receivedSince(since: Date): Promise<NewsletterEmail[]> {
    const client = new ImapFlow({
      host: this.options.host,
      port: this.options.port ?? 993,
      secure: true,
      auth: { user: this.options.user, pass: this.options.password },
      logger: false,
    });
    const folder = this.options.folder ?? 'INBOX';
    const emails: NewsletterEmail[] = [];
    try {
      await client.connect();
      const lock = await client.getMailboxLock(folder, { readOnly: true });
      try {
        // IMAP searches by day, so the exact moment is checked again below.
        const found = await client.search({ since }, { uid: true });
        if (found && found.length > 0) {
          for await (const message of client.fetch(found, { source: true, internalDate: true }, { uid: true })) {
            if (!message.source) continue;
            const arrived = message.internalDate ? new Date(message.internalDate) : new Date();
            const email = await parseEmail(message.source, arrived, this.parsing);
            if (Date.parse(email.receivedAt) >= since.getTime()) emails.push(email);
          }
        }
      } finally {
        lock.release();
      }
    } catch (error) {
      throw new Error(describeFailure(error, this.options, folder));
    } finally {
      await client.logout().catch(() => {});
    }
    return emails;
  }
}

interface ImapFailure {
  message?: string;
  code?: string;
  authenticationFailed?: boolean;
  mailboxMissing?: boolean;
  serverResponseCode?: string;
  responseText?: string;
}

/**
 * Why the inbox could not be read, in words that are safe to keep in a public log:
 * the account name and the password never appear, whatever the mail server answered.
 */
export function describeFailure(error: unknown, account: Pick<ImapOptions, 'user' | 'password'>, folder: string): string {
  const failure = (error ?? {}) as ImapFailure;
  const code = failure.serverResponseCode ? ` (${failure.serverResponseCode})` : '';
  if (failure.authenticationFailed) return `the mail server refused the sign-in${code}`;
  if (failure.mailboxMissing) return `the folder "${folder}" does not exist`;
  const said = [failure.code, failure.message, failure.responseText].filter(Boolean).join(': ') || 'unknown error';
  let safe = said;
  for (const secret of [account.password, account.user, account.user.split('@')[0]]) {
    if (secret && secret.length >= 3) safe = safe.split(secret).join('***');
  }
  return safe;
}
