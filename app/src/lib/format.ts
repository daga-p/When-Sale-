import {
  countdown,
  dateOfDay,
  dayOf,
  discountNumeral,
  formatMoney as moneyIn,
  msLeft,
  type Currency,
  type Discount,
  type Promotion,
} from '@whensale/core';
import { currentLanguage, localeTag, t, tn } from '@/i18n';

const DAY = 86_400_000;

function format(date: Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(localeTag(), options).format(date).replace(/,/g, '');
}

/** "Tue 22 Dec" */
export function headerDate(now: Date): string {
  return format(now, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "Fri 18 December", and "Sun 27 December, 23:59" when the time of day matters. */
export function longDate(iso: string, withTime = false): string {
  const date = new Date(iso);
  const day = format(date, { weekday: 'short', day: 'numeric', month: 'long' });
  if (!withTime) return day;
  const time = new Intl.DateTimeFormat(localeTag(), { hour: '2-digit', minute: '2-digit' }).format(date);
  return `${day}, ${time}`;
}

/** "7 January" */
export function dayAndMonth(isoOrDay: string): string {
  // A bare calendar day is read as local, so it does not slip to the day before.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(isoOrDay) ? new Date(`${isoOrDay}T12:00:00`) : new Date(isoOrDay);
  return format(date, { day: 'numeric', month: 'long' });
}

/** "Thu 7 January" */
export function weekdayDayMonth(day: string): string {
  return format(new Date(`${day}T12:00:00`), { weekday: 'short', day: 'numeric', month: 'long' });
}

/** "Thursday 7 January" */
export function fullDate(day: string): string {
  return capitalised(format(new Date(`${day}T12:00:00`), { weekday: 'long', day: 'numeric', month: 'long' }));
}

/** "22 December 2026", for a bare calendar day. */
export function dayMonthYear(day: string): string {
  return format(new Date(`${day}T12:00:00`), { day: 'numeric', month: 'long', year: 'numeric' });
}

/** The twelve months as one letter each, January first: "J F M A M J J A S O N D". */
export function monthInitials(): string[] {
  const narrow = new Intl.DateTimeFormat(localeTag(), { month: 'narrow' });
  return Array.from({ length: 12 }, (_, month) => narrow.format(new Date(2027, month, 15, 12)).toUpperCase());
}

/** "January", for a month counted from 0. */
export function monthName(month: number): string {
  return capitalised(format(new Date(2027, month, 15, 12), { month: 'long' }));
}

/** "January 2027" */
export function monthTitle(year: number, month: number): string {
  return capitalised(format(new Date(year, month - 1, 15, 12), { month: 'long', year: 'numeric' }));
}

/** One letter per weekday, starting from Sunday (0) or Monday (1): "M T W T F S S". */
export function weekdayInitials(firstWeekday: 0 | 1): string[] {
  const narrow = new Intl.DateTimeFormat(localeTag(), { weekday: 'narrow' });
  // 4 January 2026 is a Sunday.
  return Array.from({ length: 7 }, (_, index) =>
    narrow.format(new Date(2026, 0, 4 + firstWeekday + index, 12)).toUpperCase(),
  );
}

/** Spanish, French and Italian write days and months in lower case, which looks wrong in a heading. */
function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Whole calendar days from now until a date: 0 is today, 1 is tomorrow. */
export function daysUntil(target: Date, now: Date): number {
  return Math.round((startOfDay(target) - startOfDay(now)) / DAY);
}

const two = (value: number) => String(value).padStart(2, '0');

/** "Ends in 5 days", "Ends in 06:12:44" on the last day, or null when no end was announced. */
export function endsLabel(promotion: Pick<Promotion, 'endsAt'>, now: Date): string | null {
  const left = msLeft(promotion, now);
  if (left === null) return null;
  const parts = countdown(left);
  if (parts.days >= 1) return t('endsIn', { time: tn('days', parts.days) });
  return t('endsIn', { time: `${two(parts.hours)}:${two(parts.minutes)}:${two(parts.seconds)}` });
}

/**
 * Only the time that is left, for a chip with a clock on it: "5 days", and in
 * the last day "06:12:42" where the chip ticks, "6 h" or "12 min" where it
 * does not. The words stand alone here, which is another form than after
 * "ends in" in German ("2 Tage", not "2 Tagen").
 */
export function countdownLabel(promotion: Pick<Promotion, 'endsAt'>, now: Date, ticking = true): string | null {
  const left = msLeft(promotion, now);
  if (left === null) return null;
  const parts = countdown(left);
  if (parts.days >= 1) return tn('daysLeft', parts.days);
  if (ticking) return `${two(parts.hours)}:${two(parts.minutes)}:${two(parts.seconds)}`;
  if (parts.hours >= 1) return t('hoursShort', { count: parts.hours });
  return t('minutesShort', { count: Math.max(1, parts.minutes) });
}

/** For rows that are not redrawn every second: "Ends in 5 days", "Ends in 6h", "Ends in 12 min". */
export function endsRowLabel(promotion: Pick<Promotion, 'endsAt'>, now: Date): string | null {
  const left = msLeft(promotion, now);
  if (left === null) return null;
  const parts = countdown(left);
  if (parts.days >= 1) return t('endsIn', { time: tn('days', parts.days) });
  if (parts.hours >= 1) return t('endsIn', { time: t('hoursShort', { count: parts.hours }) });
  return t('endsIn', { time: t('minutesShort', { count: Math.max(1, parts.minutes) }) });
}

/** The short form for rows: "ends today", "ends Sun", "ends 31 Dec". null when no end was announced. */
export function endsShortLabel(promotion: Pick<Promotion, 'endsAt'>, now: Date): string | null {
  if (promotion.endsAt === null) return null;
  const end = new Date(promotion.endsAt);
  const days = daysUntil(end, now);
  if (days <= 0) return t('endsTodayShort');
  if (days < 7) return t('endsWeekday', { day: format(end, { weekday: 'short' }) });
  return t('endsDate', { day: shortDate(promotion.endsAt) });
}

/** "7 Jan" */
export function shortDate(iso: string): string {
  return format(new Date(iso), { day: 'numeric', month: 'short' });
}

/** "Ended today", "Ended yesterday", "Ended 3 days ago" */
export function endedLabel(endedAt: string, now: Date): string {
  const days = daysUntil(now, new Date(endedAt));
  if (days <= 0) return t('endedToday');
  if (days === 1) return t('endedYesterday');
  return tn('endedDaysAgo', days);
}

/** "starts Friday", "starts tomorrow", "starts 7 January" */
export function startsLabel(startsAt: string, now: Date): string {
  const start = new Date(startsAt);
  const days = daysUntil(start, now);
  if (days <= 0) return t('startsToday');
  if (days === 1) return t('startsTomorrow');
  if (days < 7) return t('starts', { day: format(start, { weekday: 'long' }) });
  return t('starts', { day: dayAndMonth(startsAt) });
}

/** "Just now", "25 min ago", "3h ago", "2d ago" */
export function agoLabel(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - Date.parse(iso)) / 60_000);
  if (minutes < 2) return t('justNow');
  if (minutes < 60) return t('ago', { time: t('minutesShort', { count: minutes }) });
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return t('ago', { time: t('hoursShort', { count: hours }) });
  return t('ago', { time: t('daysShort', { count: Math.floor(hours / 24) }) });
}

/** The day something came up: "Today", "Yesterday", "Thu 24 December". */
export function dayInWords(day: string, now: Date): string {
  const days = Math.round((dateOfDay(dayOf(now)).getTime() - dateOfDay(day).getTime()) / DAY);
  if (days <= 0) return t('dayToday');
  if (days === 1) return t('dayYesterday');
  return weekdayDayMonth(day);
}

/** "Checked 2h ago" */
export function checkedLabel(lastCheckedAt: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - Date.parse(lastCheckedAt)) / 60_000);
  if (minutes < 2) return t('checkedJustNow');
  if (minutes < 60) return t('checkedAgo', { time: t('minutesShort', { count: minutes }) });
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return t('checkedAgo', { time: t('hoursShort', { count: hours }) });
  return t('checkedAgo', { time: t('daysShort', { count: Math.floor(hours / 24) }) });
}

export interface Headline {
  /** The big figure: "−40%", "3 for 2". null when the offer has no number. */
  numeral: string | null;
  /** The offer in words, for offers without a number: "Free delivery". */
  words: string;
}

export function headline(discount: Discount | null): Headline {
  if (discount?.kind === 'multi_buy') {
    const words = t('offer_multi_buy', { buy: discount.buy, pay: discount.pay });
    return { numeral: words, words };
  }
  const numeral = discountNumeral(discount, currentLanguage());
  if (numeral) return { numeral, words: numeral };
  if (discount?.kind === 'free_delivery') return { numeral: null, words: t('offer_free_delivery') };
  if (discount?.kind === 'gift') return { numeral: null, words: t('offer_gift') };
  return { numeral: null, words: t('offer_sale') };
}

/** The small word that qualifies the number: "up to" or "extra". */
export function qualifier(discount: Discount | null): string | null {
  if (discount?.kind !== 'percent' && discount?.kind !== 'amount') return null;
  if (discount.upTo) return t('upTo');
  if (discount.extra) return t('extra');
  return null;
}

/** One line for rows and share text: "up to −40% · Festive sale". */
export function offerLine(promotion: Pick<Promotion, 'discount' | 'title'>): string {
  const { words } = headline(promotion.discount);
  const prefix = qualifier(promotion.discount);
  const offer = prefix ? `${prefix} ${words}` : words;
  return promotion.title ? `${offer} · ${promotion.title}` : offer;
}

/**
 * What a row calls an offer beside its figure: the shop's own words. Without a
 * figure the row leads with what the offer is, or "On orders over 50" would
 * stand alone: "Free delivery · On orders over 50".
 */
export function rowTitle(promotion: Pick<Promotion, 'discount' | 'title'>): string {
  const { numeral, words } = headline(promotion.discount);
  const kind = promotion.discount?.kind;
  if (numeral || (kind !== 'free_delivery' && kind !== 'gift')) return promotion.title || words;
  const own = promotion.title && promotion.title.toLowerCase() !== words.toLowerCase() ? promotion.title : null;
  return own ? `${words} · ${own}` : words;
}

/** An amount the way the app's language writes it: "£25", "40 €". */
export function formatMoney(value: number, currency: Currency): string {
  return moneyIn(value, currency, currentLanguage());
}
