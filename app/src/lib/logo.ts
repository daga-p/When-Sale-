import { allShops, shopDomain } from '@whensale/core';

/**
 * Where a shop's logo is loaded from, with {domain}, {id} and {size} filled in
 * for each shop: its domain ("zara.com"), its id ("zara-es") and the width in
 * pixels. Empty means no logos: every shop then shows its initial, which is
 * also what a shop without a logo falls back to.
 */
const TEMPLATE = process.env.EXPO_PUBLIC_LOGO_URL ?? '';

/** Sent with each request for a logo. A logo service wants to know which site or app embeds it. */
export const LOGO_HEADERS = { Referer: 'https://whensale.net/' };

let domains: Map<string, string> | undefined;

/** The address of a shop's logo, or null when logos are off or the shop is unknown. */
export function logoUrl(shopId: string, displaySize: number, template: string = TEMPLATE): string | null {
  if (!template) return null;
  domains ??= new Map(allShops().map((shop) => [shop.id, shopDomain(shop)]));
  const domain = domains.get(shopId);
  if (!domain) return null;
  // Two sizes only, so the same logo is not fetched again for every size of avatar.
  const size = displaySize * 3 > 128 ? 256 : 128;
  return template
    .replaceAll('{domain}', encodeURIComponent(domain))
    .replaceAll('{id}', encodeURIComponent(shopId))
    .replaceAll('{size}', String(size));
}

/** Logos that could not be loaded, so a list does not ask for them again on every scroll. */
const missing = new Set<string>();

export function logoIsMissing(url: string): boolean {
  return missing.has(url);
}

export function noteMissingLogo(url: string): void {
  missing.add(url);
}
