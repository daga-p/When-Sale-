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
    await client.connect();
    const emails: NewsletterEmail[] = [];
    try {
      const lock = await client.getMailboxLock(this.options.folder ?? 'INBOX', { readOnly: true });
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
    } finally {
      await client.logout().catch(() => {});
    }
    return emails;
  }
}
