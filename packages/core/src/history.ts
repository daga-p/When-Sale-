import type { CalendarEvent, ShopHistory } from './types';

/**
 * The months, January first, in which one of a country's big sale dates
 * falls: the seasons a shopper can expect, whatever a single shop does.
 */
export function saleSeasonMonths(events: readonly CalendarEvent[]): boolean[] {
  const months = new Array<boolean>(12).fill(false);
  for (const event of events) {
    const start = /^(\d{4})-(\d{2})/.exec(event.startsOn);
    const end = /^(\d{4})-(\d{2})/.exec(event.endsOn ?? event.startsOn);
    if (!start || !end) continue;
    const first = Number(start[1]) * 12 + Number(start[2]) - 1;
    const last = Number(end[1]) * 12 + Number(end[2]) - 1;
    // A season never runs for a year. The limit only guards against a broken date.
    for (let month = first; month <= last && month < first + 12; month += 1) months[month % 12] = true;
  }
  return months;
}

/** The biggest percentage a shop has been seen at so far. 0 when nothing was seen. */
export function biggestSeen(history: ShopHistory | undefined): number {
  return Math.max(0, ...(history?.biggest ?? []));
}
