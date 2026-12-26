import { describe, expect, it } from 'vitest';
import { shopHistories } from './history';
import type { StoredPromotion } from './model';

const NOW = new Date('2027-03-10T12:00:00Z');

function promotion(over: Partial<StoredPromotion>): StoredPromotion {
  return {
    key: 'k',
    id: 'p',
    shopId: 'zara-es',
    country: 'ES',
    type: 'sale',
    title: 'Rebajas',
    discount: { kind: 'percent', value: 40, upTo: true, extra: false },
    code: null,
    codeRequired: false,
    startsAt: null,
    endsAt: null,
    conditions: {},
    channels: ['online'],
    categories: ['fashion'],
    url: 'https://zara.com/es/rebajas',
    sources: [{ kind: 'website', url: 'https://zara.com/es/rebajas', seenAt: '2027-01-07T08:00:00Z' }],
    verified: false,
    firstSeenAt: '2027-01-07T08:00:00Z',
    lastCheckedAt: '2027-01-07T08:00:00Z',
    status: 'expired',
    mayNotWork: false,
    misses: 0,
    failedReports: [],
    workedReports: 0,
    pushEligible: false,
    dates: {},
    ...over,
  };
}

describe('shopHistories', () => {
  it('counts a promotion for every month it was seen running', () => {
    const histories = shopHistories(
      [promotion({ firstSeenAt: '2027-01-07T08:00:00Z', lastCheckedAt: '2027-02-12T08:00:00Z' })],
      NOW,
    );
    expect(histories.get('zara-es')).toEqual({
      since: '2027-01-07',
      biggest: [40, 40, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    });
  });

  it('keeps the biggest percentage of a month and the earliest day', () => {
    const histories = shopHistories(
      [
        promotion({ id: 'a', firstSeenAt: '2026-12-26T08:00:00Z', lastCheckedAt: '2026-12-30T08:00:00Z' }),
        promotion({
          id: 'b',
          discount: { kind: 'percent', value: 60, upTo: true, extra: false },
          firstSeenAt: '2026-12-28T08:00:00Z',
          lastCheckedAt: '2027-01-02T08:00:00Z',
        }),
      ],
      NOW,
    );
    expect(histories.get('zara-es')?.since).toBe('2026-12-26');
    expect(histories.get('zara-es')?.biggest[11]).toBe(60);
    expect(histories.get('zara-es')?.biggest[0]).toBe(60);
  });

  it('stops at the announced end, and starts at the announced start', () => {
    const histories = shopHistories(
      [
        promotion({
          firstSeenAt: '2027-01-20T08:00:00Z',
          startsAt: '2027-02-01T00:00:00Z',
          endsAt: '2027-02-10T00:00:00Z',
          lastCheckedAt: '2027-03-05T08:00:00Z',
        }),
      ],
      NOW,
    );
    expect(histories.get('zara-es')?.biggest).toEqual([0, 40, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('leaves out what was announced but never seen running', () => {
    const histories = shopHistories(
      [promotion({ status: 'upcoming', startsAt: '2027-06-01T00:00:00Z', lastCheckedAt: '2027-03-09T08:00:00Z' })],
      NOW,
    );
    expect(histories.size).toBe(0);
  });

  it('leaves out offers without a percentage, hidden ones and ones the rules refuse', () => {
    const histories = shopHistories(
      [
        promotion({ id: 'a', discount: { kind: 'free_delivery' } }),
        promotion({ id: 'b', discount: null }),
        promotion({ id: 'c', status: 'hidden' }),
        promotion({ id: 'd', conditions: { newCustomersOnly: true } }),
        promotion({ id: 'e', title: 'Save $20 on shoes' }),
      ],
      NOW,
    );
    expect(histories.size).toBe(0);
  });

  it('fills all twelve months for a promotion that never went away', () => {
    const histories = shopHistories(
      [promotion({ firstSeenAt: '2025-01-07T08:00:00Z', lastCheckedAt: '2027-03-09T08:00:00Z', status: 'live' })],
      NOW,
    );
    expect(histories.get('zara-es')?.biggest.every((value) => value === 40)).toBe(true);
  });
});
