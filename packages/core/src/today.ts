import { dateOfDay, dayOf } from './calendar';
import { discountWeight, isEndingSoon, isNewCode, phaseAt } from './promotion';
import type { Category, CountryFeed, Promotion } from './types';

/**
 * How the shops' tiles are ordered: what ends first, the biggest discount, or
 * what was found last. "Ending first" puts every offer with a known end date
 * before the others, however far off that date is.
 */
export type TodaySort = 'ending' | 'biggest' | 'newest';

export interface TodayFilter {
  /** null means "For you": every followed shop, plus suggestions in the chosen categories. */
  category: Category | null;
  minPercent?: number;
  /** Left out, the tiles come as before: what ends within days first, then the biggest. */
  sort?: TodaySort;
}

/** Everything one shop has live, told as one tile: its best offer and a count of the rest. */
export interface ShopOffers {
  shopId: string;
  /** The offer the tile shows: the shop's biggest one. */
  best: Promotion;
  /** How many other live offers the shop has. */
  more: number;
  /** One of those others is free delivery, which the tile says in words. */
  freeDelivery: boolean;
}

export interface TodaySections {
  /** The biggest live sale from followed shops. Takes the large card. */
  hero: Promotion | null;
  /** Other live promotions from followed shops, ending soonest first. */
  live: Promotion[];
  startingSoon: Promotion[];
  newCodes: Promotion[];
  /**
   * From shops that are not followed: each shop's biggest live offer, the
   * biggest first. Shown apart and labelled, or in place of the followed
   * shops' tiles when those have nothing on.
   */
  popular: Promotion[];
  /** The followed shops with something live, one entry each. The first is the hero's shop. */
  shops: ShopOffers[];
  /** The same for shops that are not followed, in the order of `popular`. */
  suggested: ShopOffers[];
  /** How many followed shops have something live. */
  liveShopCount: number;
  /** How many live offers those shops have between them. */
  liveOfferCount: number;
}

/** How many shops are suggested at most. */
const SUGGESTIONS = 8;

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

function byWeight(a: Promotion, b: Promotion): number {
  return discountWeight(b.discount) - discountWeight(a.discount);
}

/** Offers with an end date first, the nearest end leading. The others follow, the biggest first. */
function byEnd(a: Promotion, b: Promotion): number {
  if (a.endsAt && b.endsAt) return Date.parse(a.endsAt) - Date.parse(b.endsAt) || byWeight(a, b);
  if (a.endsAt || b.endsAt) return a.endsAt ? -1 : 1;
  return byWeight(a, b);
}

function order(sort: TodaySort | undefined, now: Date): (a: Promotion, b: Promotion) => number {
  if (sort === 'ending') return byEnd;
  if (sort === 'biggest') return byWeight;
  if (sort === 'newest') return (a, b) => Date.parse(b.firstSeenAt) - Date.parse(a.firstSeenAt) || byWeight(a, b);
  return byEndThenWeight(now);
}

/** Whole calendar days since a promotion was first found: 0 is today, 1 is yesterday. */
export function daysSinceFound(promotion: Pick<Promotion, 'firstSeenAt'>, now: Date): number {
  const found = dateOfDay(dayOf(new Date(promotion.firstSeenAt))).getTime();
  return Math.max(0, Math.round((dateOfDay(dayOf(now)).getTime() - found) / 86_400_000));
}

/**
 * The one thing a shop's tile says about its offer, so that tiles differ at a
 * glance. The first that applies: it has an end date, it needs a promo code,
 * or it was found today or yesterday. null when none does.
 */
export type TileNote = { kind: 'ends' } | { kind: 'code'; code: string } | { kind: 'new'; daysAgo: 0 | 1 } | null;

export function tileNote(promotion: Pick<Promotion, 'endsAt' | 'code' | 'firstSeenAt'>, now: Date): TileNote {
  if (promotion.endsAt && Date.parse(promotion.endsAt) > now.getTime()) return { kind: 'ends' };
  if (promotion.code) return { kind: 'code', code: promotion.code };
  const days = daysSinceFound(promotion, now);
  if (days <= 1) return { kind: 'new', daysAgo: days === 0 ? 0 : 1 };
  return null;
}

/** Gathers live promotions by shop, in the order the shops first appear. */
function groupByShop(promotions: readonly Promotion[]): ShopOffers[] {
  const groups = new Map<string, Promotion[]>();
  for (const promotion of promotions) {
    const group = groups.get(promotion.shopId);
    if (group) group.push(promotion);
    else groups.set(promotion.shopId, [promotion]);
  }
  return [...groups].map(([shopId, own]) => {
    const best = [...own].sort(byWeight)[0]!;
    return {
      shopId,
      best,
      more: own.length - 1,
      freeDelivery: own.some((promotion) => promotion !== best && promotion.discount?.kind === 'free_delivery'),
    };
  });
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
  const hero = [...liveMine].sort(byWeight)[0] ?? null;
  const live = liveMine.filter((promotion) => promotion !== hero).sort(order(filter.sort, now));

  // One tile per shop. The hero's shop leads, and the others follow in the order of their best offers.
  const groups = groupByShop(liveMine);
  const first = groups.filter((group) => group.best === hero);
  const rest = groups
    .filter((group) => group.best !== hero)
    .sort((a, b) => order(filter.sort, now)(a.best, b.best));

  const startingSoon = mine
    .filter((promotion) => phaseAt(promotion, now) === 'upcoming')
    .sort((a, b) => Date.parse(a.startsAt!) - Date.parse(b.startsAt!));

  const newCodes = liveMine.filter((promotion) => isNewCode(promotion, now));

  // Suggestions: the biggest offers elsewhere, one per shop. Between equals the better-known shop comes first.
  const rank = new Map(feed.shops.map((shop) => [shop.id, shop.rank]));
  const suggested = groupByShop(others.filter((promotion) => phaseAt(promotion, now) === 'live'))
    .sort((a, b) => byWeight(a.best, b.best) || (rank.get(a.shopId) ?? 999) - (rank.get(b.shopId) ?? 999))
    .slice(0, SUGGESTIONS);

  return {
    hero,
    live,
    startingSoon,
    newCodes,
    popular: suggested.map((group) => group.best),
    shops: [...first, ...rest],
    suggested,
    liveShopCount: groups.length,
    liveOfferCount: liveMine.length,
  };
}

/**
 * The biggest offers running in the country right now, one per shop: what the
 * search screen shows before anything is typed. Between equals the
 * better-known shop comes first.
 */
export function biggestOffers(feed: Pick<CountryFeed, 'promotions' | 'shops'>, now: Date, limit: number): ShopOffers[] {
  const rank = new Map(feed.shops.map((shop) => [shop.id, shop.rank]));
  const running = feed.promotions.filter(
    (promotion) => visible(promotion) && !promotion.mayNotWork && phaseAt(promotion, now) === 'live',
  );
  return groupByShop(running)
    .sort((a, b) => byWeight(a.best, b.best) || (rank.get(a.shopId) ?? 999) - (rank.get(b.shopId) ?? 999))
    .slice(0, limit);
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
