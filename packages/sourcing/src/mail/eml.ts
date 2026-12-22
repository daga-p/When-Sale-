import PostalMime from 'postal-mime';
import type { NewsletterEmail } from '../ports';
import { registrableDomain } from '../sources/newsletter';
import { sha256 } from '../util';

/**
 * Whether the receiving server vouched for the sender. Only the topmost
 * Authentication-Results header counts: it is the one the mailbox's own server
 * added, and anything below it could have been written by the sender.
 */
export function passedDkim(authenticationResults: string | undefined, fromDomain: string): boolean {
  if (!authenticationResults || !fromDomain) return false;
  const passes = authenticationResults.matchAll(/dkim=pass\b[^;]*?header\.(?:d|i)=@?([a-z0-9.-]+)/gi);
  for (const pass of passes) {
    if (registrableDomain(pass[1]!) === registrableDomain(fromDomain)) return true;
  }
  return false;
}

/** Reads one raw email, as a mail server stores it. */
export async function parseEmail(raw: string | Uint8Array, arrivedAt: Date): Promise<NewsletterEmail> {
  const parsed = await PostalMime.parse(raw);
  const from = (parsed.from?.address ?? '').toLowerCase();
  const header = (name: string) => parsed.headers.find((each) => each.key === name)?.value;
  const delivered = parsed.headers
    .filter((each) => each.key === 'delivered-to' || each.key === 'x-original-to')
    .map((each) => each.value);
  const addressed = [...(parsed.to ?? []), ...(parsed.cc ?? [])].flatMap((each) =>
    'address' in each && each.address ? [each.address] : [],
  );
  const to = [...addressed, ...delivered].map((address) => address.trim().toLowerCase());
  // The sender writes the Date header, so it cannot make an email look newer than its arrival.
  const sent = parsed.date ? Date.parse(parsed.date) : Number.NaN;
  const receivedAt = Number.isNaN(sent) ? arrivedAt : new Date(Math.min(sent, arrivedAt.getTime()));
  return {
    id: parsed.messageId?.trim() || sha256(typeof raw === 'string' ? raw : Buffer.from(raw).toString('latin1')),
    from,
    to: [...new Set(to)],
    subject: (parsed.subject ?? '').trim(),
    receivedAt: receivedAt.toISOString(),
    html: parsed.html || null,
    text: parsed.text || null,
    authenticated: passedDkim(header('authentication-results'), from.slice(from.lastIndexOf('@') + 1)),
  };
}
