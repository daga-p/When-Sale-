import { COUNTRY_INFO, slugify, type CountryCode, type PromotionType, type Shop } from '@whensale/core';
import { parseDiscountText } from '../discount-text';
import type { Candidate, ShopConfig } from '../model';
import type { Fetcher } from '../ports';
import { AWIN_ADVERTISERS } from './awin-advertisers';

/**
 * Awin's publisher Promotions API:
 * POST https://api.awin.com/publisher/{publisherId}/promotions
 * Field names follow Awin's documentation as read on 22 December 2026.
 */
export interface AwinPromotion {
  promotionId: number;
  type: 'promotion' | 'voucher';
  advertiser: { id: number; name: string; joined: boolean };
  title: string;
  description?: string;
  terms?: string;
  /** "YYYY-MM-DDT00:00:00.000", in UTC. */
  startDate: string;
  endDate: string;
  url: string;
  urlTracking: string;
  regions?: { all: boolean; list?: { name: string; countryCode: string }[] };
  voucher?: { code: string | null; exclusive?: boolean };
}

export interface AwinConfig {
  publisherId: string;
  accessToken: string;
}

const API = 'https://api.awin.com';
const PAGE_SIZE = 200;
const MAX_PAGES = 25;

function utc(date: string): string | null {
  const parsed = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(date) ? date : `${date}Z`);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

/** Awin names advertisers "Sephora ES", "Zara UK" or "Douglas DE": the country suffix is dropped before matching. */
function advertiserSlug(name: string): string {
  return slugify(name.replace(/\s+(ES|FR|IT|DE|UK|GB|US|AU|EU|Spain|France|Italy|Germany|Australia|España|Italia|Deutschland)$/i, ''));
}

export function matchShop(
  advertiser: AwinPromotion['advertiser'],
  shops: Shop[],
  shopConfig: Record<string, ShopConfig>,
): Shop | null {
  const byId = shops.find((shop) => shopConfig[shop.id]?.awinAdvertiserId === advertiser.id);
  if (byId) return byId;
  // A programme whose number is known belongs to one shop in one country. In
  // another country's run it matches nothing, even when a shop there shares its name.
  const known = AWIN_ADVERTISERS[advertiser.id];
  if (known) return shops.find((shop) => shop.id === known) ?? null;
  const slug = advertiserSlug(advertiser.name);
  return shops.find((shop) => shop.brandId === slug) ?? null;
}

function typeOf(promotion: AwinPromotion, text: string): PromotionType {
  if (promotion.voucher?.code) return 'code';
  if (/\b(free (delivery|shipping)|env[ií]o gratis|livraison (gratuite|offerte)|spedizione gratuita)\b/i.test(text)) {
    return 'free_delivery';
  }
  if (/\b(student|estudiantes?|[ée]tudiants?|studenti)\b/i.test(text)) return 'student';
  if (/\b(gift|regalo|cadeau|omaggio)\b/i.test(text)) return 'gift';
  if (/\boutlet\b/i.test(text)) return 'outlet';
  return 'sale';
}

/** Turns one Awin promotion into a candidate, or null when it is not for this country or shop list. */
export function awinToCandidate(
  promotion: AwinPromotion,
  country: CountryCode,
  shops: Shop[],
  shopConfig: Record<string, ShopConfig>,
  seenAt: string,
): Candidate | null {
  const regions = promotion.regions;
  if (regions && !regions.all && !regions.list?.some((region) => region.countryCode === country)) return null;
  const shop = matchShop(promotion.advertiser, shops, shopConfig);
  if (!shop) return null;

  const text = [promotion.title, promotion.description, promotion.terms].filter(Boolean).join('. ');
  const currency = COUNTRY_INFO[country].currency;
  const discount = parseDiscountText(promotion.title, currency) ?? parseDiscountText(text, currency);
  const code = promotion.voucher?.code?.trim() || null;
  // A voucher whose code is hidden belongs to a programme that has not been joined: nothing to show.
  if (promotion.type === 'voucher' && !code) return null;

  const minSpend = text.match(
    /(?:over|above|min(?:imum)?(?: spend| order)?(?: of)?|a partir de|d[èe]s|[àa] partir de|su ordini (?:superiori a|da))\s*(?:[€£$]\s?)?(\d{2,4})\s?(?:[€£$])?/i,
  );

  return {
    shopId: shop.id,
    country,
    type: typeOf(promotion, text),
    title: promotion.title.trim().slice(0, 120),
    discount,
    code,
    codeRequired: Boolean(code),
    startsAt: utc(promotion.startDate),
    endsAt: utc(promotion.endDate),
    conditions: {
      ...(minSpend ? { minSpend: { value: Number(minSpend[1]), currency } } : {}),
      ...(/\b(new customers?|nuevos clientes|nouveaux clients|nuovi clienti)\b/i.test(text)
        ? { newCustomersOnly: true }
        : {}),
    },
    channels: ['online'],
    categories: shop.categories,
    url: promotion.url,
    trackingUrl: promotion.urlTracking,
    source: { kind: 'partner_feed', url: promotion.url, seenAt },
  };
}

/** Pulls every active and upcoming promotion from joined programmes for one country. */
export async function fetchAwinPromotions(
  fetcher: Fetcher,
  config: AwinConfig,
  country: CountryCode,
): Promise<AwinPromotion[]> {
  const all: AwinPromotion[] = [];
  for (const status of ['active', 'upcoming'] as const) {
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const result = await fetcher.postJson(
        `${API}/publisher/${encodeURIComponent(config.publisherId)}/promotions`,
        {
          filters: { membership: 'joined', regionCodes: [country], status, type: 'all' },
          pagination: { page, pageSize: PAGE_SIZE },
        },
        { authorization: `Bearer ${config.accessToken}` },
      );
      if (!result.ok) throw new Error(`Awin answered ${result.status}`);
      const body = JSON.parse(result.text) as { data?: AwinPromotion[] } | AwinPromotion[];
      const items = Array.isArray(body) ? body : (body.data ?? []);
      all.push(...items);
      if (items.length < PAGE_SIZE) break;
    }
  }
  return all;
}
