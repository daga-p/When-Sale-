import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import type { Mailbox, NewsletterEmail } from '../ports';
import { parseEmail } from './eml';

/** A folder of raw emails saved as .eml files. For trial runs, and for mail services that deliver to disk. */
export class FolderMailbox implements Mailbox {
  constructor(private readonly directory: string) {}

  async receivedSince(since: Date): Promise<NewsletterEmail[]> {
    const names = (await readdir(this.directory)).filter((name) => name.toLowerCase().endsWith('.eml'));
    const emails: NewsletterEmail[] = [];
    for (const name of names) {
      const file = path.join(this.directory, name);
      const email = await parseEmail(await readFile(file), (await stat(file)).mtime);
      if (Date.parse(email.receivedAt) >= since.getTime()) emails.push(email);
    }
    return emails;
  }
}
