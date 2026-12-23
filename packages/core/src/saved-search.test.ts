import { describe, expect, it } from 'vitest';
import { fold, searchFeed, snapshotOf, sortSaved, type Promotion, type Shop } from './index';

const now = new Date('2026-12-22T12:00:00Z');
const DAY = 86_400_000;
const at = (days: number) => new Date(now.getTime() + days * DAY).toISOString();

function promo(partial: Partial<Promotion> & Pick<Promotion, 'id' | 'shopId'>): Promotion {
  return {
    country: 'ES',
    type: 'sale',
    title: 'Everything',
    discount: { kind: 'percent', value: 20, upTo: false, extra: false },
    code: null,
    codeRequired: false,
    startsAt: at(-3),
    endsAt: at(4),
    conditions: {},
    channels: ['online'],
    categories: ['fashion'],
    url: 'https://example.com',
    sources: [],
    verified: true,
    firstSeenAt: at(-3),
    lastCheckedAt: at(0),
    status: 'live',
    mayNotWork: false,
    ...partial,
  };
}

const shop = (id: string, name: string, rank: number): Shop => ({
  id,
  brandId: id.replace(/-es$/, ''),
  name,
  country: 'ES',
  categories: ['fashion'],
  website: `${id}.example`,
  rank,
});

describe('the saved list', () => {
  const coats = promo({ id: 'coats', shopId: 'mango-es', endsAt: at(0.25) });
  const makeup = promo({ id: 'makeup', shopId: 'sephora-es', code: 'GLOW20', endsAt: at(5) });
  const charms = promo({ id: 'charms', shopId: 'pandora-es', status: 'upcoming', startsAt: at(3), endsAt: null });
  const info = {
    coats: snapshotOf(coats, 'Mango', now),
    makeup: snapshotOf(makeup, 'Sephora', now),
    charms: snapshotOf(charms, 'Pandora', now),
    gone: { ...snapshotOf(promo({ id: 'gone', shopId: 'zara-es', endsAt: at(-1) }), 'Zara', now) },
    vanished: { ...snapshotOf(promo({ id: 'vanished', shopId: 'zara-es', endsAt: null }), 'Zara', now) },
    old: { ...snapshotOf(promo({ id: 'old', shopId: 'zara-es', endsAt: at(-9) }), 'Zara', now), endedAt: at(-9) },
  };

  it('puts live promotions first, soonest end on top, then what is still to come', () => {
    const lists = sortSaved(['charms', 'makeup', 'coats'], info, [coats, makeup, charms], now);
    expect(lists.active.map((entry) => entry.id)).toEqual(['coats', 'makeup', 'charms']);
    expect(lists.ended).toEqual([]);
    expect(lists.forget).toEqual([]);
  });

  it('keeps an ended promotion for a week, from its announced end or from when it was found gone', () => {
    const lists = sortSaved(['gone', 'vanished', 'old', 'coats'], info, [coats], now);
    expect(lists.active.map((entry) => entry.id)).toEqual(['coats']);
    expect(lists.ended.map((entry) => entry.id)).toEqual(['vanished', 'gone']);
    expect(lists.newlyEnded).toEqual({ gone: at(-1), vanished: now.toISOString() });
    expect(lists.forget).toEqual(['old']);
  });

  it('counts a promotion as ended once its end has passed, even while the feed still lists it', () => {
    const over = promo({ id: 'over', shopId: 'zara-es', endsAt: at(-0.1) });
    const lists = sortSaved(['over'], { over: snapshotOf(over, 'Zara', now) }, [over], now);
    expect(lists.active).toEqual([]);
    expect(lists.ended.map((entry) => entry.id)).toEqual(['over']);
  });

  it('forgets a saved id it knows nothing about', () => {
    expect(sortSaved(['mystery'], {}, [], now).forget).toEqual(['mystery']);
  });
});

describe('search', () => {
  const feed = {
    shops: [shop('sephora-es', 'Séphora', 2), shop('zara-es', 'Zara', 1), shop('zara-home-es', 'Zara Home', 9)],
    promotions: [
      promo({ id: 'makeup', shopId: 'sephora-es', title: 'Selected make-up', code: 'GLOW20' }),
      promo({ id: 'app', shopId: 'sephora-es', title: 'First order in the app', discount: { kind: 'percent', value: 15, upTo: false, extra: false } }),
      promo({ id: 'week', shopId: 'sephora-es', title: 'Beauty week', status: 'upcoming', startsAt: at(16), endsAt: null }),
      promo({ id: 'delivery', shopId: 'zara-es', title: 'All orders', discount: { kind: 'free_delivery' } }),
      promo({ id: 'ended', shopId: 'zara-es', title: 'Old sale', status: 'expired' }),
    ],
  };

  it('ignores accents and capitals', () => {
    expect(fold('SÉPHORA')).toBe('sephora');
    expect(searchFeed(feed, 'sephora', 'all', now).shops.map((entry) => entry.id)).toEqual(['sephora-es']);
  });

  it('finds a shop, what it has on now and what is coming up', () => {
    const results = searchFeed(feed, 'seph', 'all', now);
    expect(results.live.map((entry) => entry.id)).toEqual(['makeup', 'app']);
    expect(results.upcoming.map((entry) => entry.id)).toEqual(['week']);
  });

  it('needs every word to match, in any order and any place', () => {
    expect(searchFeed(feed, 'make sephora', 'all', now).live.map((entry) => entry.id)).toEqual(['makeup']);
    expect(searchFeed(feed, 'glow20', 'all', now).live.map((entry) => entry.id)).toEqual(['makeup']);
    expect(searchFeed(feed, 'sephora shoes', 'all', now)).toEqual({ shops: [], live: [], upcoming: [] });
  });

  it('searches the offer in words when the app describes it', () => {
    const describe = (promotion: Promotion) => (promotion.discount?.kind === 'free_delivery' ? 'Free delivery' : '');
    expect(searchFeed(feed, 'free delivery', 'all', now, describe).live.map((entry) => entry.id)).toEqual(['delivery']);
    expect(searchFeed(feed, 'free delivery', 'all', now).live).toEqual([]);
  });

  it('narrows to shops, sales or codes', () => {
    expect(searchFeed(feed, 'zara', 'shops', now)).toEqual({ shops: [feed.shops[1], feed.shops[2]], live: [], upcoming: [] });
    expect(searchFeed(feed, 'sephora', 'codes', now).live.map((entry) => entry.id)).toEqual(['makeup']);
    expect(searchFeed(feed, 'sephora', 'sales', now).live.map((entry) => entry.id)).toEqual(['app']);
    expect(searchFeed(feed, 'sephora', 'sales', now).shops).toEqual([]);
  });

  it('never shows a promotion that is over, and nothing for an empty search', () => {
    expect(searchFeed(feed, 'old sale', 'all', now).live).toEqual([]);
    expect(searchFeed(feed, '   ', 'all', now)).toEqual({ shops: [], live: [], upcoming: [] });
  });
});
