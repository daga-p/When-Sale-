import { describe, expect, it } from 'vitest';
import { isTimeToAsk } from './rating-time';

const now = new Date('2026-12-26T12:00:00Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

describe('the time to ask for a rating', () => {
  it('is never in the first days, however much the app was used', () => {
    expect(isTimeToAsk({ moments: 0, firstAt: null, askedAt: null }, now)).toBe(false);
    expect(isTimeToAsk({ moments: 9, firstAt: daysAgo(0), askedAt: null }, now)).toBe(false);
    expect(isTimeToAsk({ moments: 9, firstAt: daysAgo(1.9), askedAt: null }, now)).toBe(false);
  });

  it('comes after the app was of use a few times', () => {
    expect(isTimeToAsk({ moments: 2, firstAt: daysAgo(30), askedAt: null }, now)).toBe(false);
    expect(isTimeToAsk({ moments: 3, firstAt: daysAgo(2), askedAt: null }, now)).toBe(true);
  });

  it('does not come again for four months', () => {
    expect(isTimeToAsk({ moments: 12, firstAt: daysAgo(200), askedAt: daysAgo(119) }, now)).toBe(false);
    expect(isTimeToAsk({ moments: 12, firstAt: daysAgo(200), askedAt: daysAgo(120) }, now)).toBe(true);
  });
});
