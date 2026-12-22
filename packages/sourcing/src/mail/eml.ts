import { dkimVerify } from 'mailauth/lib/dkim/verify';
import PostalMime from 'postal-mime';
import type { NewsletterEmail } from '../ports';
import { registrableDomain } from '../sources/newsletter';
import { sha256 } from '../util';

/** Looks up DNS records, with the signature of `dns.promises.resolve`. Tests pass their own. */
export type DnsResolver = (name: string, recordType: string) => Promise<string[][]>;

/**
 * Whether the email really comes from the domain in its From line. The DKIM
 * signature is checked here, against the key the sender publishes in DNS, so
 * nothing rests on headers that the sender or a server in between could have
 * written. A signature that covers only the start of the body does not count,
 * because anyone could have added to the rest.
 */
export async function signedBySender(
  raw: string | Uint8Array,
  fromDomain: string,
  resolver?: DnsResolver,
): Promise<boolean> {
  if (!fromDomain) return false;
  try {
    const message = typeof raw === 'string' ? raw : Buffer.from(raw);
    const { results } = await dkimVerify(message, resolver ? { resolver } : {});
    return results.some(
      (result) =>
        result.status?.result === 'pass' &&
        !result.canonBodyLengthLimited &&
        typeof result.signingDomain === 'string' &&
        registrableDomain(result.signingDomain) === registrableDomain(fromDomain),
    );
  } catch {
    return false;
  }
}

export interface ParseOptions {
  resolver?: DnsResolver;
}

/** Reads one raw email, as a mail server stores it. */
export async function parseEmail(
  raw: string | Uint8Array,
  arrivedAt: Date,
  options: ParseOptions = {},
): Promise<NewsletterEmail> {
  const parsed = await PostalMime.parse(raw);
  const from = (parsed.from?.address ?? '').toLowerCase();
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
    authenticated: await signedBySender(raw, from.slice(from.lastIndexOf('@') + 1), options.resolver),
  };
}
