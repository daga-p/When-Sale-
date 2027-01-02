import type { CalendarEvent, CalendarEventKind, CountryCode } from '@whensale/core';

const DAY = 86_400_000;

function ymd(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function utcDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY);
}

/** The nth given weekday of a month (weekday 0 is Sunday). n = -1 gives the last one. */
function nthWeekday(year: number, month: number, weekday: number, n: number): Date {
  if (n > 0) {
    const first = utcDate(year, month, 1);
    const shift = (weekday - first.getUTCDay() + 7) % 7;
    return addDays(first, shift + (n - 1) * 7);
  }
  const last = utcDate(year, month + 1, 0);
  const shift = (last.getUTCDay() - weekday + 7) % 7;
  return addDays(last, -shift);
}

/**
 * France fixes its sale seasons by decree (arrêté of 27 May 2019): winter sales
 * start on the second Wednesday of January, or the first when the second falls
 * after the 12th. Summer sales start on the last Wednesday of June, or the one
 * before when the last falls after the 28th. Each season lasts four weeks.
 * Border departments and overseas territories have their own dates, which are
 * not included yet.
 */
export function frenchSales(year: number): { winter: [Date, Date]; summer: [Date, Date] } {
  let winter = nthWeekday(year, 1, 3, 2);
  if (winter.getUTCDate() > 12) winter = nthWeekday(year, 1, 3, 1);
  let summer = nthWeekday(year, 6, 3, -1);
  if (summer.getUTCDate() > 28) summer = addDays(summer, -7);
  return { winter: [winter, addDays(winter, 27)], summer: [summer, addDays(summer, 27)] };
}

/**
 * Italy's regions set their own dates each season, but nearly all follow the
 * shared rule: winter sales open on the first working day before Epiphany,
 * moved to the Saturday when that day is a Monday, and summer sales open on the
 * first Saturday of July. Shown as expected until the regions confirm.
 */
export function italianSales(year: number): { winter: Date; summer: Date } {
  let winter = utcDate(year, 1, 5);
  if (winter.getUTCDay() === 0) winter = addDays(winter, -1);
  if (winter.getUTCDay() === 1) winter = addDays(winter, -2);
  return { winter, summer: nthWeekday(year, 7, 6, 1) };
}

/** Black Friday is the day after the fourth Thursday of November. */
export function blackFriday(year: number): Date {
  return addDays(nthWeekday(year, 11, 4, 4), 1);
}

function event(
  country: CountryCode,
  key: string,
  kind: CalendarEventKind,
  start: Date,
  end: Date | null = null,
): CalendarEvent {
  return {
    id: `${key}-${country.toLowerCase()}-${ymd(start)}`,
    country,
    key,
    kind,
    startsOn: ymd(start),
    endsOn: end ? ymd(end) : null,
  };
}

function eventsForYear(country: CountryCode, year: number): CalendarEvent[] {
  const friday = blackFriday(year);
  const events: CalendarEvent[] = [
    event(country, 'black_friday', 'fixed', friday),
    event(country, 'cyber_monday', 'fixed', addDays(friday, 3)),
  ];
  switch (country) {
    case 'FR': {
      const { winter, summer } = frenchSales(year);
      events.push(event('FR', 'winter_sales', 'official', winter[0], winter[1]));
      events.push(event('FR', 'summer_sales', 'official', summer[0], summer[1]));
      break;
    }
    case 'IT': {
      const { winter, summer } = italianSales(year);
      // Most regions let a season run for sixty days. A few close after six weeks.
      events.push(event('IT', 'winter_sales', 'expected', winter, addDays(winter, 59)));
      events.push(event('IT', 'summer_sales', 'expected', summer, addDays(summer, 59)));
      break;
    }
    case 'ES':
      // Spanish sales have been unregulated since 2012. Shops keep to tradition: the day after Reyes, and 1 July.
      // Each shop ends when it likes. By habit the winter season is over with February and the summer one with August.
      events.push(event('ES', 'winter_sales', 'expected', utcDate(year, 1, 7), utcDate(year, 3, 0)));
      events.push(event('ES', 'summer_sales', 'expected', utcDate(year, 7, 1), utcDate(year, 8, 31)));
      events.push(event('ES', 'singles_day', 'fixed', utcDate(year, 11, 11)));
      break;
    case 'GB':
      // Britain has no regulated sale seasons. Shops keep to habit: reductions run on from Boxing Day through
      // January, and summer sales open around the third week of June, each shop on its own day.
      events.push(event('GB', 'january_sales', 'expected', utcDate(year, 1, 1), utcDate(year, 1, 31)));
      events.push(event('GB', 'summer_sales', 'expected', nthWeekday(year, 6, 6, 3)));
      events.push(event('GB', 'boxing_day_sales', 'fixed', utcDate(year, 12, 26)));
      break;
    case 'DE': {
      // Germany dropped its regulated sale seasons in 2004. Shops still keep the old opening days by habit:
      // the last Monday of January and the last Monday of July, each for about two weeks.
      const winter = nthWeekday(year, 1, 1, -1);
      const summer = nthWeekday(year, 7, 1, -1);
      events.push(event('DE', 'winter_sales', 'expected', winter, addDays(winter, 13)));
      events.push(event('DE', 'summer_sales', 'expected', summer, addDays(summer, 13)));
      events.push(event('DE', 'singles_day', 'fixed', utcDate(year, 11, 11)));
      break;
    }
    case 'AU': {
      // Australia has no regulated sale seasons. The year turns on the end of the financial year on 30 June,
      // with reductions through the whole of June, and on Boxing Day. Click Frenzy picks its own days each
      // year, so far the second Tuesday of November and the two days after it.
      events.push(event('AU', 'eofy_sales', 'expected', utcDate(year, 6, 1), utcDate(year, 6, 30)));
      const frenzy = nthWeekday(year, 11, 2, 2);
      events.push(event('AU', 'click_frenzy', 'expected', frenzy, addDays(frenzy, 2)));
      events.push(event('AU', 'boxing_day_sales', 'fixed', utcDate(year, 12, 26)));
      break;
    }
    case 'US':
      events.push(event('US', 'memorial_day_sales', 'fixed', nthWeekday(year, 5, 1, -1)));
      events.push(event('US', 'fourth_of_july_sales', 'fixed', utcDate(year, 7, 4)));
      events.push(event('US', 'labor_day_sales', 'fixed', nthWeekday(year, 9, 1, 1)));
      break;
  }
  return events;
}

/** The big retail dates for a country, from a month back to fourteen months ahead. */
export function calendarEvents(country: CountryCode, now: Date): CalendarEvent[] {
  const from = ymd(addDays(now, -31));
  const to = ymd(addDays(now, 430));
  const year = now.getUTCFullYear();
  return [year - 1, year, year + 1, year + 2]
    .flatMap((each) => eventsForYear(country, each))
    .filter((each) => (each.endsOn ?? each.startsOn) >= from && each.startsOn <= to)
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn));
}
