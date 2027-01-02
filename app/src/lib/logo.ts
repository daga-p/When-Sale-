import { allShops, shopDomain } from '@whensale/core';

/**
 * Brandfetch's logo service: a brand's square icon by its domain, at the size
 * asked for. The client id only says which app is asking. Brandfetch means it
 * to be public, so it may stand here. A brand it does not know answers 404,
 * and the shop keeps its initial.
 */
export const BRANDFETCH =
  'https://cdn.brandfetch.io/domain/{domain}/w/{size}/h/{size}/fallback/404/icon.png?c=1idTqT_HsUMhBww5A2A';

/**
 * How a shop whose icon does not suit a circle is drawn instead: with its
 * initial, with its icon enlarged, or with the icon the same brand has under
 * another domain.
 */
export type OddLogo = 'letter' | { zoom: number } | { from: string };

/**
 * Shops whose icon does not suit a circle, by domain. Most icons are a mark on
 * a ground of colour and fill the circle; those are not listed. The list comes
 * from a look at every shop's icon as the service sent it on 26 December 2026.
 * A wide name cannot be made larger in a circle, so a name that can be read
 * stays as it is, with white above and below it.
 */
export const ODD_LOGOS: Readonly<Record<string, OddLogo>> = {
  // The service has no icon for these.
  'bimbaylola.com': 'letter',
  'cb2.com': 'letter',
  'coincasa.it': 'letter',
  'gemo.fr': 'letter',
  'kavehome.com': 'letter',
  'lefties.com': 'letter',
  'marionnaud.fr': 'letter',
  'pinalli.it': 'letter',
  'scarpescarpe.it': 'letter',
  'sezane.com': 'letter',
  // The icon is another company's.
  'net-a-porter.com': 'letter',
  'printemps.com': 'letter',
  // The icon is a photograph, not a logo.
  'kurtgeiger.com': 'letter',
  // The name is too faint on its ground to be seen.
  'womensecret.com': 'letter',
  'wyconcosmetics.com': 'letter',
  // The icon is blank, cut off or a speck.
  'calzedonia.com': 'letter',
  'glossier.com': 'letter',
  'ohmycream.com': 'letter',
  'typology.com': 'letter',
  // The icon is the shop's name in letters too thin to read at this size.
  'abbottlyon.com': 'letter',
  'aritzia.com': 'letter',
  'bershka.com': 'letter',
  'brosway.com': 'letter',
  'carpisa.it': 'letter',
  'coach.com': 'letter',
  'conforama.fr': 'letter',
  'crateandbarrel.com': 'letter',
  'cuyana.com': 'letter',
  'ernestjones.co.uk': 'letter',
  'hsamuel.co.uk': 'letter',
  'kasanova.com': 'letter',
  'lancaster.com': 'letter',
  'lesnereides.com': 'letter',
  'majorica.com': 'letter',
  'mango.com': 'letter',
  'marypaz.com': 'letter',
  'michaelkors.co.uk': 'letter',
  'michaelkors.com': 'letter',
  'michaelkors.es': 'letter',
  'michaelkors.fr': 'letter',
  'michaelkors.it': 'letter',
  'misako.com': 'letter',
  'motivi.com': 'letter',
  'newlook.com': 'letter',
  'office.co.uk': 'letter',
  'oysho.com': 'letter',
  'parfois.com': 'letter',
  'revolve.com': 'letter',
  'sandro-paris.com': 'letter',
  'sarenza.com': 'letter',
  'showroomprive.com': 'letter',
  'spacenk.com': 'letter',
  'sunglasshut.com': 'letter',
  'terranovastyle.com': 'letter',
  'thewhitecompany.com': 'letter',
  'wayfair.co.uk': 'letter',
  'zarahome.com': 'letter',
  // The mark is small on its white square: drawn larger, as far as it stays inside the circle.
  'accessorize.com': { zoom: 1.2 },
  'ba-sh.com': { zoom: 1.2 },
  'cultbeauty.co.uk': { zoom: 1.25 },
  'etam.com': { zoom: 1.2 },
  'histoiredor.com': { zoom: 1.35 },
  'hm.com': { zoom: 1.6 },
  'jimmyfairly.com': { zoom: 1.35 },
  'jonak.fr': { zoom: 1.15 },
  'maje.com': { zoom: 1.25 },
  'mondoconv.it': { zoom: 1.15 },
  'muymucho.es': { zoom: 1.4 },
  'pullandbear.com': { zoom: 1.15 },
  'scalperscompany.com': { zoom: 1.25 },
  'stroilioro.com': { zoom: 1.2 },
  'tous.com': { zoom: 1.2 },
  // No icon under this domain, but the brand has one under another.
  'sephora.co.uk': { from: 'sephora.com' },
  'sephora.es': { from: 'sephora.com' },
  'sephora.it': { from: 'sephora.com' },
};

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

/**
 * Shops that live under a sister brand's address, and the domain their own
 * logo is known by. Without this, Old Navy would wear Gap's logo.
 */
export const OWN_LOGO_DOMAINS: Readonly<Record<string, string>> = {
  'old-navy-us': 'oldnavy.com',
  'banana-republic-us': 'bananarepublic.com',
  'portmans-au': 'portmans.com.au',
  'dotti-au': 'dotti.com.au',
};

let domains: Map<string, string> | undefined;

export interface ShopLogoSource {
  url: string;
  /** How much larger than the circle the icon is drawn. 1 for nearly every shop. */
  zoom: number;
}

/**
 * A shop's logo and how to draw it, or null when the shop shows its initial:
 * logos are off, the shop is unknown, or its icon does not suit a circle.
 */
export function logoFor(
  shopId: string,
  displaySize: number,
  template: string = TEMPLATE,
  // The list describes Brandfetch's icons. Another service's are not known to be odd.
  odd: Readonly<Record<string, OddLogo>> = template === BRANDFETCH ? ODD_LOGOS : {},
): ShopLogoSource | null {
  if (!template) return null;
  domains ??= new Map(allShops().map((shop) => [shop.id, OWN_LOGO_DOMAINS[shop.id] ?? shopDomain(shop)]));
  const domain = domains.get(shopId);
  if (!domain) return null;
  const other = odd[domain];
  if (other === 'letter') return null;
  const from = other && 'from' in other ? other.from : domain;
  // Two sizes only, so the same logo is not fetched again for every size of avatar.
  const size = displaySize * 3 > 128 ? 256 : 128;
  const url = template
    .replaceAll('{domain}', encodeURIComponent(from))
    .replaceAll('{id}', encodeURIComponent(shopId))
    .replaceAll('{size}', String(size));
  return { url, zoom: other && 'zoom' in other ? other.zoom : 1 };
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
