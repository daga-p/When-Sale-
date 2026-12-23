import { COUNTRIES, type CountryCode, type Shop } from '@whensale/core';
import { htmlToText } from '../html';
import type { ShopConfig } from '../model';
import type { NewsletterEmail } from '../ports';

/** Emails older than this are not read: "ends Sunday" no longer means anything. */
export const NEWSLETTER_DAYS = 3;
/** A newsletter offer with no end date is shown for this long after the last email that carried it. */
export const NEWSLETTER_SHELF_DAYS = 7;

function domainOf(address: string): string {
  return address.slice(address.lastIndexOf('@') + 1).toLowerCase();
}

/** "news.shop.co.uk" and "shop.co.uk" are the same sender for this purpose. */
export function registrableDomain(host: string): string {
  const parts = host.toLowerCase().split('.');
  return parts.slice(/\.(co|com|org)\.[a-z]{2}$/.test(host) ? -3 : -2).join('.');
}

/**
 * The country an email was signed up for. Each shop is subscribed with an
 * address that ends in the country, such as "news-es@example.com" or
 * "news+es@example.com", because many shops send every country's newsletter
 * from one domain. "uk" is read as GB.
 */
export function countryOfRecipients(recipients: string[]): CountryCode | null {
  for (const recipient of recipients) {
    const local = recipient.slice(0, recipient.lastIndexOf('@'));
    const tag = /[+._-]([a-z]{2})$/i.exec(local)?.[1]?.toUpperCase();
    const code = tag === 'UK' ? 'GB' : tag;
    if (code && (COUNTRIES as readonly string[]).includes(code)) return code as CountryCode;
  }
  return null;
}

/**
 * Sending domains that differ from the shop's website, by brand. Each entry was
 * seen on a real newsletter. A brand's own top-level domain (".mango") is listed
 * here and never guessed, because some such endings (".coach") are open to anyone.
 */
export const KNOWN_SENDERS: Record<string, string[]> = {
  mango: ['email.mango'],
  sephora: ['sephora-info.com'],
};

/** The shop an email comes from, going by the sender's domain. */
export function shopOfSender(
  from: string,
  shops: Shop[],
  shopConfig: Record<string, ShopConfig> = {},
): Shop | undefined {
  const sender = domainOf(from);
  if (!sender) return undefined;
  return shops.find((shop) => {
    const site = shop.website.split('/')[0]!.toLowerCase();
    const extra = [...(KNOWN_SENDERS[shop.brandId] ?? []), ...(shopConfig[shop.id]?.newsletterSenders ?? [])];
    return (
      registrableDomain(sender) === registrableDomain(site) ||
      extra.some((domain) => sender === domain.toLowerCase() || sender.endsWith(`.${domain.toLowerCase()}`))
    );
  });
}

/** The words of a newsletter as a reader sees them, image descriptions included. */
export function emailToText(email: NewsletterEmail): string {
  const body = email.html ? htmlToText(email.html) : (email.text ?? '').trim();
  return `Subject: ${email.subject}\n\n${body}`.trim();
}
