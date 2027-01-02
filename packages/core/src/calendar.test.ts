import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  buildCalendar,
  calendarDay,
  dayMarks,
  dayOf,
  endingNext,
  periodDay,
  monthGrid,
  needsCode,
  nextStartDay,
  weekStartsOn,
  type CalendarEvent,
  type Promotion,
} from './index';

function promo(partial: Partial<Promotion> & Pick<Promotion, 'id' | 'shopId'>): Promotion {
  return {
    country: 'ES',
    type: 'sale',
    title: 'Everything',
    discount: { kind: 'percent', value: 20, upTo: false, extra: false },
    code: null,
    codeRequired: false,
    startsAt: '2027-01-08T10:00:00',
    endsAt: null,
    conditions: {},
    channels: ['online'],
    categories: ['fashion'],
    url: 'https://example.com',
    sources: [],
    verified: true,
    firstSeenAt: '2026-12-20T00:00:00Z',
    lastCheckedAt: '2026-12-22T00:00:00Z',
    status: 'upcoming',
    mayNotWork: false,
    ...partial,
  };
}

const winter: CalendarEvent = {
  id: 'winter',
  country: 'ES',
  key: 'winter_sales',
  kind: 'expected',
  startsOn: '2027-01-07',
  endsOn: '2027-01-29',
};
const blackFriday: CalendarEvent = {
  id: 'bf',
  country: 'ES',
  key: 'black_friday',
  kind: 'fixed',
  startsOn: '2027-11-26',
  endsOn: null,
};

describe('days and months', () => {
  it('moves across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(addMonths({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
    expect(dayOf(new Date(2027, 0, 7, 23, 30))).toBe('2027-01-07');
  });

  it('lays out January 2027 from Monday, as in the approved design', () => {
    const weeks = monthGrid({ year: 2027, month: 1 }, 1);
    expect(weeks).toHaveLength(5);
    expect(weeks[0]!.map((cell) => cell.day.slice(8))).toEqual(['28', '29', '30', '31', '01', '02', '03']);
    expect(weeks[0]!.map((cell) => cell.inMonth)).toEqual([false, false, false, false, true, true, true]);
    expect(weeks[4]!.at(-1)).toEqual({ day: '2027-01-31', inMonth: true });
  });

  it('starts the week on Sunday for the United States', () => {
    expect(weekStartsOn('US')).toBe(0);
    expect(weekStartsOn('GB')).toBe(1);
    const weeks = monthGrid({ year: 2027, month: 1 }, 0);
    expect(weeks).toHaveLength(6);
    expect(weeks[0]![0]).toEqual({ day: '2026-12-27', inMonth: false });
    expect(weeks[5]![0]).toEqual({ day: '2027-01-31', inMonth: true });
  });

  it('gives every week seven days, whatever the month', () => {
    for (let month = 1; month <= 12; month += 1) {
      for (const first of [0, 1] as const) {
        const weeks = monthGrid({ year: 2028, month }, first);
        expect(weeks.every((week) => week.length === 7)).toBe(true);
        expect(weeks.flat().filter((cell) => cell.inMonth)).toHaveLength(new Date(2028, month, 0).getDate());
      }
    }
  });
});

describe('the sale calendar', () => {
  const feed = {
    events: [winter, blackFriday],
    promotions: [
      promo({ id: 'a', shopId: 'zara-es' }),
      promo({ id: 'b', shopId: 'sephora-es', code: 'GLOW20', codeRequired: true, startsAt: '2027-01-12T09:00:00' }),
      promo({ id: 'c', shopId: 'mango-es', startsAt: null, status: 'live' }),
      promo({ id: 'd', shopId: 'zara-es', startsAt: '2027-01-08T10:00:00', status: 'expired' }),
    ],
  };

  it('puts each dated thing on the day it begins', () => {
    const calendar = buildCalendar(feed, new Set());
    expect(calendarDay(calendar, '2027-01-07').events).toEqual([winter]);
    expect(calendarDay(calendar, '2027-01-08').promotions.map((entry) => entry.id)).toEqual(['a']);
    expect(calendarDay(calendar, '2027-01-12').promotions.map((entry) => entry.id)).toEqual(['b']);
    expect(calendar.startDays).toEqual(['2027-01-07', '2027-01-08', '2027-01-12', '2027-11-26']);
  });

  it('keeps to followed shops once the person follows any', () => {
    const calendar = buildCalendar(feed, new Set(['sephora-es']));
    expect(calendarDay(calendar, '2027-01-08').promotions).toEqual([]);
    expect(calendarDay(calendar, '2027-01-12').promotions).toHaveLength(1);
    // Seasonal dates are for everyone.
    expect(calendarDay(calendar, '2027-01-07').events).toEqual([winter]);
  });

  it('marks sale starts, codes and the days of a sale period', () => {
    const calendar = buildCalendar(feed, new Set());
    expect(dayMarks(calendar, '2027-01-06')).toMatchObject({ saleStarts: false, code: false, inPeriod: false });
    expect(dayMarks(calendar, '2027-01-07')).toMatchObject({ saleStarts: true, inPeriod: true, periodStarts: true, periodEnds: false });
    expect(dayMarks(calendar, '2027-01-08')).toMatchObject({ saleStarts: true, code: false, inPeriod: true, periodStarts: false });
    expect(dayMarks(calendar, '2027-01-12')).toMatchObject({ saleStarts: false, code: true, inPeriod: true });
    expect(dayMarks(calendar, '2027-01-29')).toMatchObject({ inPeriod: true, periodEnds: true });
    expect(dayMarks(calendar, '2027-01-30')).toMatchObject({ inPeriod: false });
    // A date with no end is one day, not a period.
    expect(dayMarks(calendar, '2027-11-26')).toMatchObject({ saleStarts: true, inPeriod: false });
  });

  it('finds the next day on which something begins', () => {
    const calendar = buildCalendar(feed, new Set());
    expect(nextStartDay(calendar, '2027-01-08')).toBe('2027-01-08');
    expect(nextStartDay(calendar, '2027-01-13')).toBe('2027-11-26');
    expect(nextStartDay(calendar, '2027-12-01')).toBeNull();
  });

  it('tells a code from a sale', () => {
    expect(needsCode(promo({ id: 'x', shopId: 's' }))).toBe(false);
    expect(needsCode(promo({ id: 'x', shopId: 's', code: 'A' }))).toBe(true);
    expect(needsCode(promo({ id: 'x', shopId: 's', type: 'code' }))).toBe(true);
  });
});

describe('ending next', () => {
  const now = new Date('2026-12-26T12:00:00Z');
  const live = (id: string, shopId: string, endsAt: string | null, more: Partial<Promotion> = {}) =>
    promo({ id, shopId, status: 'live', startsAt: '2026-12-20T00:00:00Z', endsAt, ...more });
  const promotions = [
    live('later', 'zara-es', '2026-12-31T22:00:00Z'),
    live('tonight', 'mango-es', '2026-12-26T22:00:00Z'),
    live('open', 'zara-es', null),
    live('far', 'zara-es', '2027-01-20T22:00:00Z'),
    live('over', 'zara-es', '2026-12-25T22:00:00Z'),
    live('other', 'druni-es', '2026-12-27T22:00:00Z'),
    promo({ id: 'upcoming', shopId: 'zara-es', startsAt: '2026-12-28T00:00:00Z', endsAt: '2026-12-30T00:00:00Z' }),
  ];

  it('names what ends next, the soonest first, and nothing without an end date', () => {
    expect(endingNext({ promotions }, new Set(), now, 8).map((p) => p.id)).toEqual(['tonight', 'other', 'later']);
    expect(endingNext({ promotions }, new Set(), now, 2).map((p) => p.id)).toEqual(['tonight', 'other']);
  });

  it('leaves out an end more than a month away, which is a standing offer', () => {
    const standing = [...promotions, live('summer', 'sephora-es', '2027-06-18T22:00:00Z'), live('month', 'kiko-es', '2027-01-25T22:00:00Z')];
    expect(endingNext({ promotions: standing }, new Set(), now, 8).map((p) => p.id)).toEqual(['tonight', 'other', 'later', 'month']);
  });

  it('names each shop once, with the offer of its that ends first', () => {
    expect(endingNext({ promotions }, new Set(['zara-es']), now, 8).map((p) => p.id)).toEqual(['later']);
  });

  it('keeps to the followed shops when any are followed', () => {
    expect(endingNext({ promotions }, new Set(['zara-es', 'druni-es']), now, 8).map((p) => p.id)).toEqual(['other', 'later']);
  });
});

describe('the day of a sale period', () => {
  const january = { startsOn: '2027-01-01', endsOn: '2027-01-31' };

  it('counts from the first day', () => {
    expect(periodDay(january, '2027-01-01')).toEqual({ day: 1, total: 31 });
    expect(periodDay(january, '2027-01-02')).toEqual({ day: 2, total: 31 });
    expect(periodDay(january, '2027-01-31')).toEqual({ day: 31, total: 31 });
  });

  it('is nothing outside the period, or for a date that is one day', () => {
    expect(periodDay(january, '2027-02-01')).toBeNull();
    expect(periodDay(january, '2026-12-31')).toBeNull();
    expect(periodDay({ startsOn: '2026-11-27', endsOn: null }, '2026-11-27')).toBeNull();
  });
});
