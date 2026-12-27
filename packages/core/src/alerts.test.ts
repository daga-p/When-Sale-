import { describe, expect, it } from 'vitest';
import { ALL_ALERTS, alertEvents, groupAlerts } from './alerts';
import type { Promotion } from './types';

function promo(partial: Partial<Promotion> & Pick<Promotion, 'id' | 'shopId'>): Promotion {
  return {
    country: 'ES',
    type: 'sale',
    title: 'Everything',
    discount: { kind: 'percent', value: 20, upTo: false, extra: false },
    code: null,
    codeRequired: false,
    startsAt: null,
    endsAt: null,
    conditions: {},
    channels: ['online'],
    categories: ['fashion'],
    url: 'https://example.com',
    sources: [],
    verified: false,
    firstSeenAt: '2026-12-20T09:00:00Z',
    lastCheckedAt: '2026-12-22T10:00:00Z',
    status: 'live',
    mayNotWork: false,
    ...partial,
  };
}

const followed = new Set(['zara-es', 'mango-es', 'sephora-es']);
const at = (iso: string) => new Date(iso);
const kinds = (promotions: Promotion[], since: string, until: string, switches = ALL_ALERTS, options = {}) =>
  alertEvents({ promotions }, followed, switches, at(since), at(until), options).map(
    (event) => `${event.kind}:${event.promotion.id}`,
  );

describe('alerts', () => {
  it('owes "a sale starts" for a promotion found since the last look, once', () => {
    const promotions = [promo({ id: 'a', shopId: 'zara-es', firstSeenAt: '2026-12-22T10:30:00Z' })];
    expect(kinds(promotions, '2026-12-22T10:00:00Z', '2026-12-22T11:00:00Z')).toEqual(['sale_started:a']);
    expect(kinds(promotions, '2026-12-22T11:00:00Z', '2026-12-22T12:00:00Z')).toEqual([]);
  });

  it('waits for an announced promotion to go live', () => {
    const promotions = [
      promo({ id: 'a', shopId: 'zara-es', firstSeenAt: '2026-12-20T09:00:00Z', startsAt: '2026-12-22T23:00:00Z' }),
    ];
    expect(kinds(promotions, '2026-12-22T10:00:00Z', '2026-12-22T22:00:00Z')).toEqual([]);
    expect(kinds(promotions, '2026-12-22T22:00:00Z', '2026-12-22T23:30:00Z')).toEqual(['sale_started:a']);
  });

  it('calls a promotion with a code a new code', () => {
    const promotions = [
      promo({ id: 'a', shopId: 'sephora-es', type: 'code', code: 'GLOW20', firstSeenAt: '2026-12-22T10:30:00Z' }),
    ];
    expect(kinds(promotions, '2026-12-22T10:00:00Z', '2026-12-22T11:00:00Z')).toEqual(['new_code:a']);
    expect(
      kinds(promotions, '2026-12-22T10:00:00Z', '2026-12-22T11:00:00Z', { ...ALL_ALERTS, newCode: false }),
    ).toEqual([]);
    // A sale that needs a code is told as a sale, so it is heard with the code alerts off.
    const sale = [promo({ id: 'b', shopId: 'zara-es', code: 'EXTRA10', firstSeenAt: '2026-12-22T10:30:00Z' })];
    expect(kinds(sale, '2026-12-22T10:00:00Z', '2026-12-22T11:00:00Z', { ...ALL_ALERTS, newCode: false })).toEqual([
      'sale_started:b',
    ]);
  });

  it('nudges 24 hours before the end, but not for a promotion that only just began', () => {
    const long = promo({ id: 'long', shopId: 'mango-es', endsAt: '2026-12-24T22:00:00Z' });
    const short = promo({
      id: 'short',
      shopId: 'mango-es',
      firstSeenAt: '2026-12-23T12:00:00Z',
      endsAt: '2026-12-24T22:00:00Z',
    });
    expect(kinds([long, short], '2026-12-23T21:30:00Z', '2026-12-23T22:30:00Z')).toEqual(['ending_soon:long']);
    expect(kinds([long], '2026-12-23T21:30:00Z', '2026-12-23T22:30:00Z', { ...ALL_ALERTS, endingSoon: false })).toEqual(
      [],
    );
  });

  it('owes nothing for shops that are not followed, for what is over, hidden or reported as not working', () => {
    const promotions = [
      promo({ id: 'other', shopId: 'tous-es', firstSeenAt: '2026-12-22T10:30:00Z' }),
      promo({ id: 'over', shopId: 'zara-es', firstSeenAt: '2026-12-22T10:30:00Z', endsAt: '2026-12-22T10:45:00Z' }),
      promo({ id: 'hidden', shopId: 'zara-es', firstSeenAt: '2026-12-22T10:30:00Z', status: 'hidden' }),
      promo({ id: 'broken', shopId: 'zara-es', firstSeenAt: '2026-12-22T10:30:00Z', mayNotWork: true }),
    ];
    expect(kinds(promotions, '2026-12-22T10:00:00Z', '2026-12-22T11:00:00Z')).toEqual([]);
  });

  it('can be held to confirmed promotions only', () => {
    const promotions = [
      promo({ id: 'once', shopId: 'zara-es', firstSeenAt: '2026-12-22T10:30:00Z' }),
      promo({ id: 'twice', shopId: 'zara-es', firstSeenAt: '2026-12-22T10:30:00Z', verified: true }),
    ];
    expect(
      kinds(promotions, '2026-12-22T10:00:00Z', '2026-12-22T11:00:00Z', ALL_ALERTS, { verifiedOnly: true }),
    ).toEqual(['sale_started:twice']);
  });

  it('lists the newest first', () => {
    const promotions = [
      promo({ id: 'early', shopId: 'zara-es', firstSeenAt: '2026-12-21T10:00:00Z' }),
      promo({ id: 'late', shopId: 'mango-es', firstSeenAt: '2026-12-22T10:00:00Z' }),
    ];
    expect(kinds(promotions, '2026-12-15T00:00:00Z', '2026-12-22T12:00:00Z')).toEqual([
      'sale_started:late',
      'sale_started:early',
    ]);
  });
});

describe('the alerts list', () => {
  it('tells a shop once a day, and what ends apart from what is new', () => {
    const promotions = [
      promo({ id: 'a', shopId: 'zara-es', firstSeenAt: '2026-12-22T10:30:00Z' }),
      promo({ id: 'b', shopId: 'zara-es', firstSeenAt: '2026-12-22T10:31:00Z' }),
      promo({ id: 'c', shopId: 'zara-es', firstSeenAt: '2026-12-20T10:30:00Z' }),
      promo({ id: 'd', shopId: 'mango-es', firstSeenAt: '2026-12-22T10:30:00Z' }),
      promo({ id: 'e', shopId: 'zara-es', firstSeenAt: '2026-12-18T09:00:00Z', endsAt: '2026-12-23T11:00:00Z' }),
    ];
    const events = alertEvents({ promotions }, followed, ALL_ALERTS, at('2026-12-17T00:00:00Z'), at('2026-12-22T12:00:00Z'));
    expect(
      groupAlerts(events).map((group) => `${group.shopId} ${group.ending ? 'ending' : 'new'} ${group.events.map((e) => e.promotion.id)}`),
    ).toEqual(['zara-es ending e', 'zara-es new b,a', 'mango-es new d', 'zara-es new c', 'zara-es new e']);
    expect(groupAlerts(events)[1]?.at).toBe('2026-12-22T10:31:00.000Z');
  });
});
