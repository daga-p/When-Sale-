import { describe, expect, it } from 'vitest';
import type { Promotion } from './types';
import { bestDeals, widgetMoments } from './widget';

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

const now = new Date('2026-12-22T12:00:00Z');
const percent = (value: number) => ({ kind: 'percent', value, upTo: false, extra: false }) as const;
const followed = new Set(['zara-es', 'mango-es', 'sephora-es']);

const promotions = [
  promo({ id: 'zara-30', shopId: 'zara-es', discount: percent(30) }),
  promo({ id: 'zara-50', shopId: 'zara-es', discount: percent(50) }),
  promo({ id: 'zara-40', shopId: 'zara-es', discount: percent(40) }),
  promo({ id: 'mango-25', shopId: 'mango-es', discount: percent(25), endsAt: '2026-12-23T22:59:00Z' }),
  promo({ id: 'sephora-soon', shopId: 'sephora-es', discount: percent(60), startsAt: '2026-12-24T08:00:00Z' }),
  promo({ id: 'tous-70', shopId: 'tous-es', discount: percent(70) }),
  promo({ id: 'mango-gone', shopId: 'mango-es', discount: percent(80), status: 'hidden' }),
];

describe('the home screen widget', () => {
  it('shows live promotions of followed shops, every shop’s best one before a second from any shop', () => {
    expect(bestDeals({ promotions }, followed, now).map((promotion) => promotion.id)).toEqual([
      'zara-50',
      'mango-25',
      'zara-40',
      'zara-30',
    ]);
  });

  it('shows nothing from shops that are not followed', () => {
    expect(bestDeals({ promotions }, new Set(), now)).toEqual([]);
  });

  it('knows the list of a later moment, when one promotion has ended and another has started', () => {
    const later = new Date('2026-12-24T09:00:00Z');
    expect(bestDeals({ promotions }, followed, later).map((promotion) => promotion.id)).toEqual([
      'sephora-soon',
      'zara-50',
      'zara-40',
      'zara-30',
    ]);
  });

  it('is drawn again now, at each midnight, and when a followed shop’s promotion starts or ends', () => {
    const moments = widgetMoments({ promotions }, followed, now, 3).map((moment) => moment.getTime());
    expect(moments[0]).toBe(now.getTime());
    expect(moments).toEqual([...moments].sort((a, b) => a - b));
    expect(moments).toContain(Date.parse('2026-12-23T22:59:00Z'));
    expect(moments).toContain(Date.parse('2026-12-24T08:00:00Z'));
    // Zara's end is five days away, outside the three days asked for. Tous is not followed.
    expect(moments).not.toContain(Date.parse('2026-12-27T22:59:00Z'));
    const midnights = moments.filter((moment) => {
      const date = new Date(moment);
      return date.getHours() === 0 && date.getMinutes() === 0 && date.getSeconds() === 0;
    });
    expect(midnights.length).toBeGreaterThanOrEqual(3);
  });

  it('never hands over more moments than asked for', () => {
    const many = Array.from({ length: 80 }, (_, index) =>
      promo({ id: `p${index}`, shopId: 'zara-es', endsAt: new Date(now.getTime() + (index + 1) * 600_000).toISOString() }),
    );
    expect(widgetMoments({ promotions: many }, followed, now, 7, 40)).toHaveLength(40);
  });
});
