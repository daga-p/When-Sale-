import { dkimVerify } from 'mailauth/lib/dkim/verify';
import PostalMime from 'postal-mime';
import type { NewsletterEmail, Unproven } from '../ports';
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
  arrivedAt?: Date,
): Promise<boolean> {
  return (await proofOfSender(raw, fromDomain, resolver, arrivedAt)) === true;
}

/** What the DKIM library says about a signature that does not hold. Fixed words of its own, nothing from the email. */
const KNOWN_FAULTS = new Set([
  'expired',
  'invalid expiration',
  'body hash did not verify',
  'bad signature',
  'no key',
  'weak algorithm',
  'signature syntax error',
]);

/**
 * The same check, with the reason when it fails. The reason names at most the
 * domains that signed the email, and nothing else from it, so it can be logged.
 * It matters for telling a shop that signs with another company's domain from
 * a forgery, and a DNS hiccup from both.
 *
 * Some shops sign their emails for a few days only. So a signature is judged
 * as of the moment the email arrived, which our own mail server noted, and an
 * email of the day before yesterday is not turned away for its age.
 */
export async function proofOfSender(
  raw: string | Uint8Array,
  fromDomain: string,
  resolver?: DnsResolver,
  arrivedAt?: Date,
): Promise<true | Unproven> {
  if (!fromDomain) return { why: 'it names no sender', retry: false };
  const senders = registrableDomain(fromDomain);
  let results: Awaited<ReturnType<typeof dkimVerify>>['results'];
  try {
    const message = typeof raw === 'string' ? raw : Buffer.from(raw);
    ({ results } = await dkimVerify(message, { ...(resolver ? { resolver } : {}), ...(arrivedAt ? { curTime: arrivedAt } : {}) }));
  } catch {
    return { why: 'its signature could not be checked', retry: true };
  }
  const signed = results.filter((result) => typeof result.signingDomain === 'string' && result.signingDomain);
  const bySender = signed.filter((result) => registrableDomain(result.signingDomain!) === senders);
  const holds = bySender.filter((result) => result.status?.result === 'pass');
  if (holds.some((result) => !result.canonBodyLengthLimited)) return true;
  if (holds.length > 0) return { why: 'its signature covers only a part of the email', retry: false };
  // The key could not be fetched. That says nothing about the email, so it is looked at again.
  if (bySender.some((result) => result.status?.result === 'temperror')) {
    return { why: 'the key for its signature could not be fetched', retry: true };
  }
  if (bySender.length > 0) {
    const faults = [...new Set(bySender.map((result) => result.status?.comment).filter((fault) => fault && KNOWN_FAULTS.has(fault)))];
    const detail = faults.length > 0 ? ` (${faults.join(', ')})` : '';
    return { why: `the signature of the sender’s domain does not hold${detail}`, retry: false };
  }
  const others = [
    ...new Set(
      signed.filter((result) => result.status?.result === 'pass').map((result) => registrableDomain(result.signingDomain!)),
    ),
  ].sort();
  if (others.length > 0) {
    return { why: `it is signed by ${others.slice(0, 3).join(', ')} and not by the sender’s domain`, retry: false };
  }
  return { why: 'it carries no valid signature', retry: false };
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
  const proof = await proofOfSender(raw, from.slice(from.lastIndexOf('@') + 1), options.resolver, arrivedAt);
  return {
    id: parsed.messageId?.trim() || sha256(typeof raw === 'string' ? raw : Buffer.from(raw).toString('latin1')),
    from,
    to: [...new Set(to)],
    subject: (parsed.subject ?? '').trim(),
    receivedAt: receivedAt.toISOString(),
    html: parsed.html || null,
    text: parsed.text || null,
    authenticated: proof === true,
    ...(proof === true ? {} : { unproven: proof }),
  };
}
