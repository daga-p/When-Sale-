import { COUNTRY_INFO, slugify, type Discount, type Shop } from '@whensale/core';
import type { Candidate } from './model';
import type { ExtractedPromotion } from './ports';
import { zonedTimeToUtc } from './util';

function discountOf(promotion: ExtractedPromotion, shop: Shop): Discount | null {
  const currency = COUNTRY_INFO[shop.country].currency;
  switch (promotion.discountKind) {
    case 'percent':
      return promotion.discountValue === null
        ? null
        : { kind: 'percent', value: promotion.discountValue, upTo: promotion.upTo, extra: promotion.extraOnSale };
    case 'amount':
      return promotion.discountValue === null
        ? null
        : { kind: 'amount', value: promotion.discountValue, currency, upTo: promotion.upTo, extra: promotion.extraOnSale };
    case 'multi_buy':
      return promotion.multiBuy ? { kind: 'multi_buy', ...promotion.multiBuy } : null;
    case 'free_delivery':
      return { kind: 'free_delivery' };
    case 'gift':
      return { kind: 'gift' };
    default:
      return null;
  }
}

/**
 * A title that repeats the figure reads twice on a card, which shows the figure
 * beside it: "Up to 80% off dresses" becomes "Dresses". A title that is nothing
 * but the figure is kept, because a promotion needs some words.
 */
export function withoutFigure(title: string, discount: Discount | null): string {
  if (discount?.kind !== 'percent') return title;
  const value = String(discount.value).replace('.', '[.,]');
  const figure = new RegExp(
    `(?:(?:up to|save|hasta(?: el| un)?|ahorra|jusqu['’]à|fino al?|extra)\\s+)?[-−]?\\s*${value}\\s*%` +
      `(?:\\s*(?:off|de descuento|de dto\\.?|dto\\.?|de réduction|de remise|di sconto))?`,
    'i',
  );
  const rest = title
    .replace(figure, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:·|–—-]+|[\s,;:·|–—-]+$/g, '')
    .replace(/^(?:on|en|sur|su|sobre)\s+/i, '');
  if (rest.length < 3) return title;
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

function toUtc(local: string | null, timeZone: string, endOfDay: boolean): string | null {
  if (!local) return null;
  const withTime = local.length === 10 ? `${local}T${endOfDay ? '23:59:59' : '00:00:00'}` : local;
  try {
    return zonedTimeToUtc(withTime, timeZone).toISOString();
  } catch {
    return null;
  }
}

/** Turns a promotion the AI read from a shop page into a candidate, keeping the page text for the grounding check. */
export function candidateFromExtraction(
  promotion: ExtractedPromotion,
  shop: Shop,
  pageUrl: string,
  pageText: string,
  seenAt: string,
  kind: 'website' | 'newsletter' = 'website',
): Candidate {
  const info = COUNTRY_INFO[shop.country];
  const categories = promotion.categories.filter((category) => shop.categories.includes(category));
  const discount = discountOf(promotion, shop);
  return {
    shopId: shop.id,
    country: shop.country,
    type: promotion.code && promotion.type === 'sale' ? 'code' : promotion.type,
    title: withoutFigure(promotion.title.trim(), discount).slice(0, 120),
    discount,
    code: promotion.code?.trim() || null,
    codeRequired: promotion.code ? true : promotion.codeRequired,
    startsAt: toUtc(promotion.startsOn, info.timeZone, false),
    endsAt: toUtc(promotion.endsOn, info.timeZone, true),
    conditions: {
      ...(promotion.minSpend ? { minSpend: { value: promotion.minSpend, currency: info.currency } } : {}),
      ...(promotion.excludes ? { excludes: promotion.excludes } : {}),
      ...(promotion.newCustomersOnly ? { newCustomersOnly: true } : {}),
      ...(promotion.membersOnly ? { membersOnly: true } : {}),
      ...(promotion.appOnly ? { appOnly: true } : {}),
    },
    channels: [promotion.appOnly ? 'app' : 'online', ...(promotion.alsoInStore ? (['store'] as const) : [])],
    categories: categories.length > 0 ? categories : shop.categories,
    url: pageUrl,
    source: { kind, url: pageUrl, seenAt },
    grounding: { evidence: promotion.evidence, pageText },
  };
}

function discountSignature(discount: Discount | null): string {
  if (!discount) return 'none';
  switch (discount.kind) {
    case 'percent':
      return `percent:${discount.value}:${discount.upTo ? 'upto' : 'flat'}`;
    case 'amount':
      return `amount:${discount.value}`;
    case 'multi_buy':
      return `multi:${discount.buy}/${discount.pay}`;
    default:
      return discount.kind;
  }
}

/**
 * The identity of a promotion across sources and runs: shop, discount and code.
 * Two offers from one shop with the same discount and no code count as one.
 * That errs on the side of showing less.
 */
export function candidateKey(candidate: Pick<Candidate, 'shopId' | 'discount' | 'code' | 'title'>): string {
  const signature = discountSignature(candidate.discount);
  const code = (candidate.code ?? '').toUpperCase();
  const tail = signature === 'none' && !code ? `:${slugify(candidate.title)}` : '';
  return `${candidate.shopId}|${signature}${tail}|${code}`;
}
