import { discountWeight, isEndingSoon, isNewCode, phaseAt } from './promotion';
import type { Category, CountryFeed, Promotion } from './types';

export interface TodayFilter {
  /** null means "For you": every followed shop, plus suggestions in the chosen categories. */
  category: Category | null;
  minPercent?: number;
}

export interface TodaySections {
  /** The biggest live sale from followed shops. Takes the large card. */
  hero: Promotion | null;
  /** Other live promotions from followed shops, ending soonest first. */
  live: Promotion[];
  startingSoon: Promotion[];
  newCodes: Promotion[];
  /** Live promotions from shops that are not followed. Shown apart and labelled. */
  popular: Promotion[];
  /** How many followed shops have something live. */
  liveShopCount: number;
}

function visible(promotion: Promotion): boolean {
  return promotion.status === 'live' || promotion.status === 'upcoming';
}

/**
 * A category chip filters everything. Without one ("For you"), a followed
 * shop always shows, whatever it sells, and the chosen categories only decide
 * which other shops are suggested.
 */
function matches(
  promotion: Promotion,
  filter: TodayFilter,
  categories: ReadonlySet<Category>,
  followed: boolean,
): boolean {
  if (filter.category) {
    if (!promotion.categories.includes(filter.category)) return false;
  } else if (!followed && categories.size > 0) {
    if (!promotion.categories.some((category) => categories.has(category))) return false;
  }
  if (filter.minPercent && promotion.discount?.kind === 'percent' && promotion.discount.value < filter.minPercent) {
    return false;
  }
  return true;
}

function byEndThenWeight(now: Date) {
  return (a: Promotion, b: Promotion) => {
    const soonA = isEndingSoon(a, now);
    const soonB = isEndingSoon(b, now);
    if (soonA !== soonB) return soonA ? -1 : 1;
    if (soonA && soonB) return Date.parse(a.endsAt!) - Date.parse(b.endsAt!);
    return discountWeight(b.discount) - discountWeight(a.discount);
  };
}

/** Arranges one country's feed into the sections of the Today screen. */
export function buildToday(
  feed: Pick<CountryFeed, 'promotions' | 'shops'>,
  followedShopIds: ReadonlySet<string>,
  categories: ReadonlySet<Category>,
  filter: TodayFilter,
  now: Date,
): TodaySections {
  const mine: Promotion[] = [];
  const others: Promotion[] = [];
  for (const promotion of feed.promotions) {
    const followed = followedShopIds.has(promotion.shopId);
    if (!visible(promotion) || !matches(promotion, filter, categories, followed)) continue;
    (followed ? mine : others).push(promotion);
  }

  const liveMine = mine.filter((promotion) => phaseAt(promotion, now) === 'live');
  const hero =
    [...liveMine].sort((a, b) => discountWeight(b.discount) - discountWeight(a.discount))[0] ?? null;
  const live = liveMine.filter((promotion) => promotion !== hero).sort(byEndThenWeight(now));

  const startingSoon = mine
    .filter((promotion) => phaseAt(promotion, now) === 'upcoming')
    .sort((a, b) => Date.parse(a.startsAt!) - Date.parse(b.startsAt!));

  const newCodes = liveMine.filter((promotion) => isNewCode(promotion, now));

  const rank = new Map(feed.shops.map((shop) => [shop.id, shop.rank]));
  const popular = others
    .filter((promotion) => phaseAt(promotion, now) === 'live' && promotion.verified)
    .sort((a, b) => (rank.get(a.shopId) ?? 999) - (rank.get(b.shopId) ?? 999))
    .slice(0, 8);

  return {
    hero,
    live,
    startingSoon,
    newCodes,
    popular,
    liveShopCount: new Set(liveMine.map((promotion) => promotion.shopId)).size,
  };
}

export type ShopStatus =
  | { kind: 'live' }
  | { kind: 'new_codes'; count: number }
  | { kind: 'next'; startsAt: string }
  | { kind: 'quiet' };

/** The one-line status under a shop's name: "Sale now on", "2 new promo codes", "Next sale 7 January". */
export function shopStatus(shopId: string, promotions: readonly Promotion[], now: Date): ShopStatus {
  const own = promotions.filter((promotion) => promotion.shopId === shopId && visible(promotion));
  const live = own.filter((promotion) => phaseAt(promotion, now) === 'live');
  if (live.some((promotion) => promotion.type !== 'code')) return { kind: 'live' };
  const codes = live.filter((promotion) => promotion.code);
  if (codes.length > 0) return { kind: 'new_codes', count: codes.length };
  const next = own
    .filter((promotion) => phaseAt(promotion, now) === 'upcoming')
    .sort((a, b) => Date.parse(a.startsAt!) - Date.parse(b.startsAt!))[0];
  if (next?.startsAt) return { kind: 'next', startsAt: next.startsAt };
  return { kind: 'quiet' };
}
