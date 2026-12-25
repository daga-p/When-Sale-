import { discountWeight, phaseAt } from './promotion';
import type { CountryFeed, Promotion } from './types';

const DAY = 86_400_000;

type Feed = Pick<CountryFeed, 'promotions'>;

function shown(promotion: Promotion): boolean {
  return promotion.status === 'live' || promotion.status === 'upcoming';
}

function endOf(promotion: Promotion): number {
  return promotion.endsAt ? Date.parse(promotion.endsAt) : Number.POSITIVE_INFINITY;
}

/** The strongest first. Between equals, the one that ends sooner. */
function byStrength(a: Promotion, b: Promotion): number {
  return discountWeight(b.discount) - discountWeight(a.discount) || endOf(a) - endOf(b) || a.id.localeCompare(b.id);
}

/**
 * What the home screen widget shows: the promotions of followed shops that
 * are live at a given moment, the strongest first. Every shop gets its best
 * promotion in before any shop gets a second one, so one shop with a long
 * list cannot push the others out of a small widget.
 */
export function bestDeals(feed: Feed, followedShopIds: ReadonlySet<string>, at: Date): Promotion[] {
  const live = feed.promotions
    .filter((promotion) => followedShopIds.has(promotion.shopId) && shown(promotion) && phaseAt(promotion, at) === 'live')
    .sort(byStrength);
  const first: Promotion[] = [];
  const rest: Promotion[] = [];
  const seen = new Set<string>();
  for (const promotion of live) {
    if (seen.has(promotion.shopId)) rest.push(promotion);
    else {
      seen.add(promotion.shopId);
      first.push(promotion);
    }
  }
  return [...first, ...rest];
}

/**
 * The moments at which the widget has to be drawn again while the app is
 * closed: now, each coming midnight (so "ends today" stays true), and each
 * time a promotion of a followed shop starts or ends. A widget cannot fetch
 * anything, so the app hands it these in advance.
 */
export function widgetMoments(
  feed: Feed,
  followedShopIds: ReadonlySet<string>,
  now: Date,
  days = 7,
  limit = 40,
): Date[] {
  const from = now.getTime();
  const until = from + days * DAY;
  const moments = new Set<number>([from]);
  for (let day = 1; day <= days; day += 1) {
    moments.add(new Date(now.getFullYear(), now.getMonth(), now.getDate() + day).getTime());
  }
  for (const promotion of feed.promotions) {
    if (!followedShopIds.has(promotion.shopId) || !shown(promotion)) continue;
    const start = promotion.startsAt ? Date.parse(promotion.startsAt) : Number.NaN;
    const end = promotion.endsAt ? Date.parse(promotion.endsAt) : Number.NaN;
    for (const moment of [start, end]) {
      if (moment > from && moment < until) moments.add(moment);
    }
  }
  return [...moments]
    .sort((a, b) => a - b)
    .slice(0, limit)
    .map((moment) => new Date(moment));
}
