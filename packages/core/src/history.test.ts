import { describe, expect, it } from 'vitest';
import { biggestSeen, saleSeasonMonths } from './history';
import type { CalendarEvent } from './types';

function event(startsOn: string, endsOn: string | null): CalendarEvent {
  return { id: startsOn, country: 'ES', key: 'winter_sales', kind: 'expected', startsOn, endsOn };
}

describe('saleSeasonMonths', () => {
  it('marks every month a season touches', () => {
    const months = saleSeasonMonths([event('2027-01-07', '2027-02-28'), event('2027-11-26', null)]);
    expect(months.map(Number)).toEqual([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0]);
  });

  it('follows a season over the turn of the year', () => {
    const months = saleSeasonMonths([event('2026-12-26', '2027-01-10')]);
    expect(months[11]).toBe(true);
    expect(months[0]).toBe(true);
    expect(months.filter(Boolean)).toHaveLength(2);
  });

  it('is empty without events, and survives a broken date', () => {
    expect(saleSeasonMonths([]).some(Boolean)).toBe(false);
    expect(saleSeasonMonths([event('soon', null)]).some(Boolean)).toBe(false);
  });
});

describe('biggestSeen', () => {
  it('is the largest month, and 0 without a history', () => {
    expect(biggestSeen({ since: '2026-12-22', biggest: [0, 40, 0, 0, 0, 60, 0, 0, 0, 0, 0, 50] })).toBe(60);
    expect(biggestSeen(undefined)).toBe(0);
  });
});
