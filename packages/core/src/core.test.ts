import { describe, expect, it } from 'vitest';
import {
  COUNTRIES,
  biggestOffers,
  buildToday,
  countdown,
  daysSinceFound,
  countryForRegion,
  discountNumeral,
  formatMoney,
  isEndingSoon,
  phaseAt,
  shopCountByCategory,
  shopStatus,
  shopsForCountry,
  slugify,
  tileNote,
  type Promotion,
} from './index';

const now = new Date('2026-12-22T12:00:00Z');

function promo(partial: Partial<Promotion> & Pick<Promotion, 'id' | 'shopId'>): Promotion {
  return {
    country: 'ES',
    type: 'sale',
    title: 'Everything',
    discount: { kind: 'percent', value: 20, upTo: false, extra: false },
    code: null,
    codeRequired: false,
    startsAt: '2026-12-18T00:00:00Z',
    endsAt: '2026-12-27T22:59:00Z',
    conditions: {},
    channels: ['online'],
    categories: ['fashion'],
    url: 'https://example.com',
    sources: [],
    verified: true,
    firstSeenAt: '2026-12-18T00:00:00Z',
    lastCheckedAt: '2026-12-22T10:00:00Z',
    status: 'live',
    mayNotWork: false,
    ...partial,
  };
}

describe('directory', () => {
  it('gives every launch country a ranked list with unique ids', () => {
    for (const country of COUNTRIES) {
      const shops = shopsForCountry(country);
      expect(shops.length).toBeGreaterThan(35);
      expect(new Set(shops.map((shop) => shop.id)).size).toBe(shops.length);
      expect(shops.map((shop) => shop.rank)).toEqual(shops.map((_, index) => index + 1));
      for (const shop of shops) expect(shop.website).toMatch(/^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i);
    }
  });

  it('mixes categories at the top of the list', () => {
    const top = shopsForCountry('ES').slice(0, 4);
    expect(new Set(top.flatMap((shop) => shop.categories)).size).toBe(4);
  });

  it('counts shops per category', () => {
    expect(shopCountByCategory('ES')).toEqual({ fashion: 34, beauty: 10, jewellery: 8, accessories: 8, home: 14 });
  });

  it('slugs awkward names', () => {
    expect(slugify('Women’secret')).toBe('womensecret');
    expect(slugify('& Other Stories')).toBe('and-other-stories');
    expect(slugify('El Corte Inglés')).toBe('el-corte-ingles');
  });

  it('maps device regions to launch countries', () => {
    expect(countryForRegion('gb')).toBe('GB');
    expect(countryForRegion('UK')).toBe('GB');
    expect(countryForRegion('de')).toBe('DE');
    expect(countryForRegion('AU')).toBe('AU');
    expect(countryForRegion('PL')).toBeNull();
  });
});

describe('promotion timing', () => {
  it('knows live, upcoming and ended', () => {
    expect(phaseAt(promo({ id: 'a', shopId: 's' }), now)).toBe('live');
    expect(phaseAt(promo({ id: 'a', shopId: 's', startsAt: '2026-12-25T00:00:00Z' }), now)).toBe('upcoming');
    expect(phaseAt(promo({ id: 'a', shopId: 's', endsAt: '2026-12-22T11:00:00Z' }), now)).toBe('ended');
  });

  it('treats a missing end date as unknown, never as ending soon', () => {
    const open = promo({ id: 'a', shopId: 's', endsAt: null });
    expect(phaseAt(open, now)).toBe('live');
    expect(isEndingSoon(open, now)).toBe(false);
  });

  it('breaks time left into parts', () => {
    expect(countdown(5 * 86_400_000 + 7 * 3_600_000 + 12 * 60_000)).toEqual({ days: 5, hours: 7, minutes: 12, seconds: 0 });
  });

  it('writes the headline number', () => {
    expect(discountNumeral({ kind: 'percent', value: 40, upTo: true, extra: false })).toBe('−40%');
    expect(discountNumeral({ kind: 'amount', value: 10, currency: 'GBP', upTo: false, extra: false })).toBe('−£10');
    expect(discountNumeral({ kind: 'free_delivery' })).toBeNull();
  });

  it('writes money the way the language does', () => {
    expect(formatMoney(40, 'EUR')).toBe('€40');
    expect(formatMoney(19.5, 'USD', 'en')).toBe('$19.50');
    expect(formatMoney(40, 'EUR', 'es')).toBe('40\u00A0€');
    expect(formatMoney(19.5, 'EUR', 'fr')).toBe('19,50\u00A0€');
    expect(formatMoney(25, 'GBP', 'it')).toBe('25\u00A0£');
    expect(formatMoney(19.5, 'EUR', 'de')).toBe('19,50\u00A0€');
    // Australians write their dollar with a plain sign.
    expect(formatMoney(40, 'AUD')).toBe('$40');
    expect(discountNumeral({ kind: 'amount', value: 35, currency: 'EUR', upTo: false, extra: false }, 'fr')).toBe(
      '−35\u00A0€',
    );
  });
});

describe('today', () => {
  const shops = shopsForCountry('ES');
  const promotions = [
    promo({ id: 'zara', shopId: 'zara-es', discount: { kind: 'percent', value: 40, upTo: true, extra: false } }),
    promo({ id: 'sephora', shopId: 'sephora-es', categories: ['beauty'], code: 'GLOW20', codeRequired: true, type: 'code' }),
    promo({ id: 'mango', shopId: 'mango-es', discount: { kind: 'percent', value: 30, upTo: false, extra: false }, endsAt: '2026-12-22T18:00:00Z' }),
    promo({ id: 'pandora', shopId: 'pandora-es', categories: ['jewellery'], startsAt: '2026-12-25T00:00:00Z', status: 'upcoming' }),
    promo({ id: 'druni', shopId: 'druni-es', categories: ['beauty'] }),
    promo({ id: 'hidden', shopId: 'zara-es', status: 'hidden' }),
  ];
  const followed = new Set(['zara-es', 'sephora-es', 'mango-es', 'pandora-es']);
  const categories = new Set(['fashion', 'beauty', 'jewellery'] as const);

  it('puts the biggest live sale first and what ends soonest next', () => {
    const today = buildToday({ shops, promotions }, followed, categories, { category: null }, now);
    expect(today.hero?.id).toBe('zara');
    expect(today.live.map((p) => p.id)).toEqual(['mango', 'sephora']);
    expect(today.startingSoon.map((p) => p.id)).toEqual(['pandora']);
    expect(today.popular.map((p) => p.id)).toEqual(['druni']);
    expect(today.liveShopCount).toBe(3);
  });

  it('filters by category and never shows hidden promotions', () => {
    const today = buildToday({ shops, promotions }, followed, categories, { category: 'beauty' }, now);
    expect(today.hero?.id).toBe('sephora');
    expect(today.live).toEqual([]);
  });

  it('always shows a followed shop, and suggests others only in the chosen categories', () => {
    const fashionOnly = new Set(['fashion'] as const);
    const today = buildToday({ shops, promotions }, followed, fashionOnly, { category: null }, now);
    // Sephora and Pandora are followed, so they show although only fashion was chosen.
    expect(today.live.map((p) => p.id)).toEqual(['mango', 'sephora']);
    expect(today.startingSoon.map((p) => p.id)).toEqual(['pandora']);
    // Druni is beauty and not followed, so it is not suggested.
    expect(today.popular).toEqual([]);
  });

  it('tells each followed shop as one tile, with its best offer and a count of the rest', () => {
    const more = [
      ...promotions,
      promo({ id: 'zara-small', shopId: 'zara-es', discount: { kind: 'percent', value: 15, upTo: false, extra: false } }),
      promo({ id: 'zara-delivery', shopId: 'zara-es', discount: { kind: 'free_delivery' } }),
      promo({ id: 'mango-delivery', shopId: 'mango-es', discount: { kind: 'free_delivery' } }),
    ];
    const today = buildToday({ shops, promotions: more }, followed, categories, { category: null }, now);
    expect(today.shops.map((group) => [group.shopId, group.best.id, group.more, group.freeDelivery])).toEqual([
      ['zara-es', 'zara', 2, true],
      ['mango-es', 'mango', 1, true],
      ['sephora-es', 'sephora', 0, false],
    ]);
    expect(today.liveShopCount).toBe(3);
    expect(today.liveOfferCount).toBe(6);
  });

  it('orders the tiles as asked, and keeps the biggest sale first', () => {
    const dated = [
      promo({ id: 'zara', shopId: 'zara-es', discount: { kind: 'percent', value: 40, upTo: true, extra: false } }),
      promo({ id: 'mango', shopId: 'mango-es', discount: { kind: 'percent', value: 20, upTo: false, extra: false }, firstSeenAt: '2026-12-21T08:00:00Z' }),
      promo({ id: 'sephora', shopId: 'sephora-es', discount: { kind: 'percent', value: 30, upTo: false, extra: false }, firstSeenAt: '2026-12-01T08:00:00Z' }),
    ];
    const tiles = (sort: 'biggest' | 'newest') =>
      buildToday({ shops, promotions: dated }, followed, categories, { category: null, sort }, now).shops.map((group) => group.shopId);
    expect(tiles('biggest')).toEqual(['zara-es', 'sephora-es', 'mango-es']);
    expect(tiles('newest')).toEqual(['zara-es', 'mango-es', 'sephora-es']);
  });

  it('puts every offer with an end date first when asked for what ends first, however far off', () => {
    const dated = [
      promo({ id: 'zara', shopId: 'zara-es', endsAt: null, discount: { kind: 'percent', value: 60, upTo: true, extra: false } }),
      promo({ id: 'mango', shopId: 'mango-es', endsAt: null, discount: { kind: 'percent', value: 40, upTo: false, extra: false } }),
      promo({ id: 'sephora', shopId: 'sephora-es', discount: { kind: 'percent', value: 10, upTo: false, extra: false }, endsAt: '2027-02-20T22:00:00Z' }),
      promo({ id: 'pandora', shopId: 'pandora-es', startsAt: null, discount: { kind: 'percent', value: 20, upTo: false, extra: false }, endsAt: '2027-01-15T22:00:00Z' }),
    ];
        const tiles = (sort?: 'ending') =>
      buildToday({ shops, promotions: dated }, followed, categories, { category: null, sort }, now).shops.map((group) => group.shopId);
    // The biggest sale keeps the large card. After it: the two with an end date, the nearer first, then the rest.
    expect(tiles('ending')).toEqual(['zara-es', 'pandora-es', 'sephora-es', 'mango-es']);
    // With no order asked for, as the widget does, only what ends within days is lifted.
    expect(tiles()).toEqual(['zara-es', 'mango-es', 'pandora-es', 'sephora-es']);
  });

  it('gives a tile one thing to say: an end date, then a code, then that it is new', () => {
    const base = { endsAt: null, code: null, firstSeenAt: '2026-12-01T08:00:00Z' };
    expect(tileNote({ ...base, endsAt: '2027-01-15T22:00:00Z', code: 'GLOW' }, now)).toEqual({ kind: 'ends' });
    expect(tileNote({ ...base, code: 'GLOW' }, now)).toEqual({ kind: 'code', code: 'GLOW' });
    expect(tileNote({ ...base, firstSeenAt: now.toISOString() }, now)).toEqual({ kind: 'new', daysAgo: 0 });
    expect(tileNote({ ...base, firstSeenAt: new Date(now.getTime() - 86_400_000).toISOString() }, now)).toEqual({ kind: 'new', daysAgo: 1 });
    expect(tileNote(base, now)).toBeNull();
    expect(daysSinceFound({ firstSeenAt: new Date(now.getTime() - 3 * 86_400_000).toISOString() }, now)).toBe(3);
  });

  it('suggests the biggest offers elsewhere, one per shop, checked by a person or not', () => {
    const elsewhere = [
      promo({ id: 'druni-small', shopId: 'druni-es', categories: ['beauty'], discount: { kind: 'percent', value: 10, upTo: false, extra: false } }),
      promo({ id: 'druni-big', shopId: 'druni-es', categories: ['beauty'], verified: false, discount: { kind: 'percent', value: 50, upTo: true, extra: false } }),
      promo({ id: 'primor', shopId: 'primor-es', categories: ['beauty'], verified: false, discount: { kind: 'percent', value: 30, upTo: false, extra: false } }),
    ];
    const today = buildToday({ shops, promotions: elsewhere }, new Set(), categories, { category: null }, now);
    expect(today.hero).toBeNull();
    expect(today.shops).toEqual([]);
    expect(today.popular.map((p) => p.id)).toEqual(['druni-big', 'primor']);
    expect(today.suggested.map((group) => group.more)).toEqual([1, 0]);
  });

  it('names the biggest offers of the country, one per shop, followed or not', () => {
    const biggest = biggestOffers({ shops, promotions }, now, 2);
    expect(biggest).toHaveLength(2);
    expect(new Set(biggest.map((group) => group.shopId)).size).toBe(2);
    // Nothing upcoming, and the biggest first.
    expect(biggest.map((group) => group.best.id)).not.toContain('pandora');
    expect(biggest[0]?.best.id).toBe(buildToday({ shops, promotions }, new Set(shops.map((s) => s.id)), categories, { category: null }, now).hero?.id);
  });

  it('summarises a shop in one line', () => {
    expect(shopStatus('zara-es', promotions, now)).toEqual({ kind: 'live' });
    expect(shopStatus('sephora-es', promotions, now)).toEqual({ kind: 'new_codes', count: 1 });
    expect(shopStatus('pandora-es', promotions, now)).toEqual({ kind: 'next', startsAt: '2026-12-25T00:00:00Z' });
    expect(shopStatus('tous-es', promotions, now)).toEqual({ kind: 'quiet' });
  });
});
