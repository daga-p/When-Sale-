import { discountWeight } from './promotion';
import type { CalendarEvent, CountryCode, CountryFeed, Promotion } from './types';

/** A calendar day as "YYYY-MM-DD", in the phone's own time zone. */
export type Day = string;

const two = (value: number) => String(value).padStart(2, '0');

export function dayOf(date: Date): Day {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Noon, so that a day never slips into its neighbour when the clocks change. */
export function dateOfDay(day: Day): Date {
  return new Date(`${day}T12:00:00`);
}

export function addDays(day: Day, count: number): Day {
  const date = dateOfDay(day);
  date.setDate(date.getDate() + count);
  return dayOf(date);
}

/** A month as year and month number, where January is 1. */
export interface Month {
  year: number;
  month: number;
}

export function monthOf(day: Day): Month {
  return { year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) };
}

export function addMonths({ year, month }: Month, count: number): Month {
  const index = year * 12 + (month - 1) + count;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** Negative when a is the earlier month. */
export function compareMonths(a: Month, b: Month): number {
  return a.year * 12 + a.month - (b.year * 12 + b.month);
}

/** Weeks start on Sunday in the United States and on Monday in the other countries. */
export function weekStartsOn(country: CountryCode): 0 | 1 {
  return country === 'US' ? 0 : 1;
}

export interface GridDay {
  day: Day;
  /** false for the days of the neighbouring months that fill the first and last week. */
  inMonth: boolean;
}

/** The weeks of a month, each with seven days, padded with the neighbouring months. */
export function monthGrid({ year, month }: Month, firstWeekday: 0 | 1): GridDay[][] {
  const first = `${year}-${two(month)}-01`;
  const lead = (dateOfDay(first).getDay() - firstWeekday + 7) % 7;
  const daysInMonth = new Date(year, month, 0).getDate();
  const weeks: GridDay[][] = [];
  for (let offset = -lead; offset < daysInMonth; offset += 7) {
    const week: GridDay[] = [];
    for (let index = 0; index < 7; index += 1) {
      const day = addDays(first, offset + index);
      week.push({ day, inMonth: offset + index >= 0 && offset + index < daysInMonth });
    }
    weeks.push(week);
  }
  return weeks;
}

/** True for a promotion that is used by typing a code. */
export function needsCode(promotion: Pick<Promotion, 'code' | 'codeRequired' | 'type'>): boolean {
  return promotion.code !== null || promotion.codeRequired === true || promotion.type === 'code';
}

export interface CalendarDay {
  /** Seasonal dates that begin on this day. */
  events: CalendarEvent[];
  /** Seasonal sale periods that began earlier and are still running on this day. */
  running: CalendarEvent[];
  /** Promotions that begin on this day. */
  promotions: Promotion[];
}

export interface SaleCalendar {
  /** What a day holds. Days with nothing are left out. */
  days: Map<Day, CalendarDay>;
  /** Days on which something begins, in order. */
  startDays: Day[];
}

const EMPTY: CalendarDay = { events: [], running: [], promotions: [] };

export function calendarDay(calendar: SaleCalendar, day: Day): CalendarDay {
  return calendar.days.get(day) ?? EMPTY;
}

/** The marks a day gets in the month view. */
export interface DayMarks {
  saleStarts: boolean;
  code: boolean;
  /** Inside a seasonal sale period, first and last day included. */
  inPeriod: boolean;
  periodStarts: boolean;
  periodEnds: boolean;
}

export function dayMarks(calendar: SaleCalendar, day: Day): DayMarks {
  const { events, running, promotions } = calendarDay(calendar, day);
  const periods = [...events.filter((event) => event.endsOn !== null && event.endsOn > event.startsOn), ...running];
  return {
    saleStarts: events.length > 0 || promotions.some((promotion) => !needsCode(promotion)),
    code: promotions.some(needsCode),
    inPeriod: periods.length > 0,
    periodStarts: periods.length > 0 && periods.every((event) => event.startsOn === day),
    periodEnds: periods.length > 0 && periods.every((event) => event.endsOn === day),
  };
}

/** The longest sale period that is drawn day by day. Guards against a wrong end date in the feed. */
const LONGEST_PERIOD_DAYS = 120;

/**
 * The sale calendar for one country: its seasonal dates, and the dated
 * promotions of the shops the person follows. Someone who follows no shop yet
 * sees every shop's promotions, so the calendar is never empty for no reason.
 */
export function buildCalendar(
  feed: Pick<CountryFeed, 'events' | 'promotions'>,
  followed: ReadonlySet<string>,
): SaleCalendar {
  const days = new Map<Day, CalendarDay>();
  const at = (day: Day): CalendarDay => {
    let entry = days.get(day);
    if (!entry) {
      entry = { events: [], running: [], promotions: [] };
      days.set(day, entry);
    }
    return entry;
  };
  const starts = new Set<Day>();

  for (const event of feed.events) {
    at(event.startsOn).events.push(event);
    starts.add(event.startsOn);
    if (event.endsOn === null || event.endsOn <= event.startsOn) continue;
    let day = addDays(event.startsOn, 1);
    for (let count = 1; day <= event.endsOn && count < LONGEST_PERIOD_DAYS; count += 1) {
      at(day).running.push(event);
      day = addDays(day, 1);
    }
  }

  for (const promotion of feed.promotions) {
    if (promotion.startsAt === null) continue;
    if (promotion.status !== 'live' && promotion.status !== 'upcoming') continue;
    if (followed.size > 0 && !followed.has(promotion.shopId)) continue;
    const day = dayOf(new Date(promotion.startsAt));
    at(day).promotions.push(promotion);
    starts.add(day);
  }

  return { days, startDays: [...starts].sort() };
}

/** An end further off than this is a standing offer, not one that "ends next". */
export const ENDING_NEXT_DAYS = 31;

/**
 * What ends next, the soonest first: the dated part of what is on now, as far
 * as a month ahead. One offer per shop, the one of its offers that ends
 * first, and the bigger of two that end together. From the followed shops
 * when any are followed, as the rest of the calendar.
 */
export function endingNext(
  feed: Pick<CountryFeed, 'promotions'>,
  followed: ReadonlySet<string>,
  now: Date,
  limit: number,
): Promotion[] {
  const from = now.getTime();
  const shops = new Set<string>();
  return feed.promotions
    .filter((promotion) => {
      if (promotion.status !== 'live' || promotion.endsAt === null) return false;
      if (followed.size > 0 && !followed.has(promotion.shopId)) return false;
      if (promotion.startsAt !== null && Date.parse(promotion.startsAt) > from) return false;
      const end = Date.parse(promotion.endsAt);
      return end > from && end <= from + ENDING_NEXT_DAYS * 86_400_000;
    })
    .sort(
      (a, b) => Date.parse(a.endsAt!) - Date.parse(b.endsAt!) || discountWeight(b.discount) - discountWeight(a.discount),
    )
    .filter((promotion) => !shops.has(promotion.shopId) && shops.add(promotion.shopId))
    .slice(0, limit);
}

/** Which day of a sale period a day is: "day 2 of 31". null for a date without a period, or outside it. */
export function periodDay(event: Pick<CalendarEvent, 'startsOn' | 'endsOn'>, day: Day): { day: number; total: number } | null {
  if (event.endsOn === null || event.endsOn <= event.startsOn) return null;
  if (day < event.startsOn || day > event.endsOn) return null;
  const between = (from: Day, to: Day) => Math.round((dateOfDay(to).getTime() - dateOfDay(from).getTime()) / 86_400_000);
  return { day: between(event.startsOn, day) + 1, total: between(event.startsOn, event.endsOn) + 1 };
}

/** The first day on or after the given one on which something begins. */
export function nextStartDay(calendar: SaleCalendar, from: Day): Day | null {
  return calendar.startDays.find((day) => day >= from) ?? null;
}
