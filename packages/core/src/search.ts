import { needsCode } from './calendar';
import { discountWeight, phaseAt } from './promotion';
import type { CountryFeed, Promotion, Shop } from './types';

/** Lower case and without accents, so "sephora" finds "Séphora". */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export type SearchFilter = 'all' | 'shops' | 'sales' | 'codes';

export interface SearchResults {
  shops: Shop[];
  /** Promotions that are on now, the biggest discount first. */
  live: Promotion[];
  /** Promotions that have not started, the nearest first. */
  upcoming: Promotion[];
}

const NOTHING: SearchResults = { shops: [], live: [], upcoming: [] };

const MOST_SHOPS = 6;
const MOST_PROMOTIONS = 20;

/**
 * Finds shops and promotions for what the person typed. Every word must match
 * somewhere: in the shop's name, the promotion's title, its code, or the words
 * `describe` adds, such as "free delivery" in the phone's language.
 */
export function searchFeed(
  feed: Pick<CountryFeed, 'shops' | 'promotions'>,
  query: string,
  filter: SearchFilter,
  now: Date,
  describe: (promotion: Promotion) => string = () => '',
): SearchResults {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return NOTHING;
  const matches = (text: string) => {
    const folded = fold(text);
    return words.every((word) => folded.includes(word));
  };

  const names = new Map(feed.shops.map((shop) => [shop.id, shop.name]));
  const shops =
    filter === 'all' || filter === 'shops'
      ? feed.shops
          .filter((shop) => matches(shop.name))
          .sort((a, b) => a.rank - b.rank)
          .slice(0, MOST_SHOPS)
      : [];
  if (filter === 'shops') return { shops, live: [], upcoming: [] };

  const found = feed.promotions.filter((promotion) => {
    if (promotion.status !== 'live' && promotion.status !== 'upcoming') return false;
    if (filter === 'codes' && !needsCode(promotion)) return false;
    if (filter === 'sales' && needsCode(promotion)) return false;
    const shop = names.get(promotion.shopId);
    if (shop === undefined) return false;
    return matches(`${shop} ${promotion.title} ${promotion.code ?? ''} ${describe(promotion)}`);
  });

  const live = found
    .filter((promotion) => phaseAt(promotion, now) === 'live')
    .sort((a, b) => discountWeight(b.discount) - discountWeight(a.discount))
    .slice(0, MOST_PROMOTIONS);
  const upcoming = found
    .filter((promotion) => phaseAt(promotion, now) === 'upcoming')
    .sort((a, b) => Date.parse(a.startsAt!) - Date.parse(b.startsAt!))
    .slice(0, MOST_PROMOTIONS);
  return { shops, live, upcoming };
}
