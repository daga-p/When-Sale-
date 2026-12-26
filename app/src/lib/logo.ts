import { allShops, shopDomain } from '@whensale/core';

/**
 * Brandfetch's logo service: a brand's square icon by its domain, at the size
 * asked for. The client id only says which app is asking. Brandfetch means it
 * to be public, so it may stand here. A brand it does not know answers 404,
 * and the shop keeps its initial.
 */
export const BRANDFETCH =
  'https://cdn.brandfetch.io/domain/{domain}/w/{size}/h/{size}/fallback/404/{mark}.png?c=1idTqT_HsUMhBww5A2A';

/**
 * Which of a brand's marks is drawn. The icon is a square that fills the
 * circle. The symbol is the bare mark, which is drawn smaller with room around it.
 */
export type LogoMark = 'icon' | 'symbol';

/**
 * Shops whose icon does not suit a circle, by domain. Most icons are a mark on
 * a ground of colour and fill the circle. Some are the shop's name on a white
 * square: the name is too wide for a circle and leaves white above and below.
 * Such a shop shows its symbol where the service has a good one, or else its
 * initial. The list comes from a look at every shop's logo.
 */
export const ODD_LOGOS: Readonly<Record<string, 'symbol' | 'letter'>> = {};

/**
 * Where a shop's logo is loaded from, with {domain}, {id} and {size} filled in
 * for each shop: its domain ("zara.com"), its id ("zara-es") and the width in
 * pixels. EXPO_PUBLIC_LOGO_URL names another service, or switches logos off
 * with "off": every shop then shows its initial, which is also what a shop
 * without a logo falls back to.
 */
const CHOSEN = process.env.EXPO_PUBLIC_LOGO_URL || BRANDFETCH;
const TEMPLATE = CHOSEN === 'off' ? '' : CHOSEN;

/** Sent with each request for a logo. A logo service wants to know which site or app embeds it. */
export const LOGO_HEADERS = { Referer: 'https://whensale.net/' };

let domains: Map<string, string> | undefined;

export interface ShopLogoSource {
  url: string;
  mark: LogoMark;
}

/**
 * A shop's logo and how to draw it, or null when the shop shows its initial:
 * logos are off, the shop is unknown, or its icon does not suit a circle and
 * there is no better mark.
 */
export function logoFor(
  shopId: string,
  displaySize: number,
  template: string = TEMPLATE,
  odd: Readonly<Record<string, 'symbol' | 'letter'>> = ODD_LOGOS,
): ShopLogoSource | null {
  if (!template) return null;
  domains ??= new Map(allShops().map((shop) => [shop.id, shopDomain(shop)]));
  const domain = domains.get(shopId);
  if (!domain) return null;
  const other = odd[domain];
  if (other === 'letter') return null;
  // Only a service that offers a choice of marks can be asked for the symbol.
  const mark: LogoMark = other === 'symbol' && template.includes('{mark}') ? 'symbol' : 'icon';
  // Two sizes only, so the same logo is not fetched again for every size of avatar.
  const size = displaySize * 3 > 128 ? 256 : 128;
  const url = template
    .replaceAll('{domain}', encodeURIComponent(domain))
    .replaceAll('{id}', encodeURIComponent(shopId))
    .replaceAll('{size}', String(size))
    .replaceAll('{mark}', mark);
  return { url, mark };
}

/** The address of a shop's logo, or null when the shop shows its initial. */
export function logoUrl(shopId: string, displaySize: number, template: string = TEMPLATE): string | null {
  return logoFor(shopId, displaySize, template)?.url ?? null;
}

/** Logos that could not be loaded, so a list does not ask for them again on every scroll. */
const missing = new Set<string>();

export function logoIsMissing(url: string): boolean {
  return missing.has(url);
}

export function noteMissingLogo(url: string): void {
  missing.add(url);
}
