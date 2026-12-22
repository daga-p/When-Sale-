const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  euro: '€',
  pound: '£',
  minus: '−',
  ndash: '–',
  mdash: '—',
  percnt: '%',
};

function decodeEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&([a-z]+);/gi, (whole, name: string) => ENTITIES[name.toLowerCase()] ?? whole);
}

/** How much page text is handed to the reader. Sale banners sit near the top of a page. */
export const MAX_PAGE_CHARS = 24_000;

/**
 * Reduces a web page to the words a visitor can read, including the alt text
 * of images, because sale banners are often pictures.
 */
export function htmlToText(html: string): string {
  const withAlt = html.replace(/<img\b[^>]*\balt\s*=\s*("([^"]*)"|'([^']*)')[^>]*>/gi, (_, __, a: string, b: string) => {
    const alt = (a ?? b ?? '').trim();
    return alt ? ` [image: ${alt}] ` : ' ';
  });
  const text = withAlt
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template|iframe)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/section|\/tr)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decodeEntities(text)
    .replace(/[ \t\f\v\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
    .slice(0, MAX_PAGE_CHARS);
}

const SALE_WORDS =
  /\b(sale|sales|outlet|offers?|deals?|promo(?:tions?|s)?|discounts?|rebajas|ofertas|promociones|descuentos|soldes|promos?|bons?-plans|offres|saldi|offerte|sconti|promozioni)\b/i;

/** Finds up to two sale or offers pages linked from a shop's home page, on the same site. */
export function findSalePages(html: string, baseUrl: string): string[] {
  const base = new URL(baseUrl);
  const found = new Map<string, number>();
  const pattern = /<a\b[^>]*\bhref\s*=\s*("([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html))) {
    const href = match[2] ?? match[3] ?? '';
    const label = (match[4] ?? '').replace(/<[^>]+>/g, ' ');
    let url: URL;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    if (url.hostname !== base.hostname || !/^https?:$/.test(url.protocol)) continue;
    url.hash = '';
    const path = decodeURIComponent(url.pathname).replace(/[-_/]+/g, ' ');
    const score = (SALE_WORDS.test(path) ? 2 : 0) + (SALE_WORDS.test(label) ? 1 : 0);
    if (score === 0 || url.pathname === base.pathname) continue;
    // Shorter paths are section pages. Long ones are single products.
    const depth = url.pathname.split('/').filter(Boolean).length;
    const total = score * 10 - depth;
    const key = url.toString();
    if ((found.get(key) ?? -Infinity) < total) found.set(key, total);
  }
  return [...found.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([url]) => url);
}
