import { dayOf, type Day } from './calendar';
import { phaseAt } from './promotion';
import type { CountryFeed, Promotion } from './types';

const HOUR = 3_600_000;

/** How long before its end a promotion's "ending soon" alert is due. */
export const ENDING_NUDGE_MS = 24 * HOUR;
/** A promotion that runs for less than this gets no "ending soon" alert: its start was hardly a day ago. */
const SHORTEST_FOR_NUDGE_MS = 36 * HOUR;

export type AlertKind = 'sale_started' | 'new_code' | 'ending_soon';

/** The three switches of the alerts screen. */
export interface AlertSwitches {
  saleStarts: boolean;
  endingSoon: boolean;
  newCode: boolean;
}

export const ALL_ALERTS: AlertSwitches = { saleStarts: true, endingSoon: true, newCode: true };

export interface AlertEvent {
  kind: AlertKind;
  promotion: Promotion;
  /** The moment the alert became due. */
  at: string;
}

export interface AlertOptions {
  /** Only promotions from a partner feed or confirmed by two sources. */
  verifiedOnly?: boolean;
}

/**
 * The moment a promotion became news: when it went live, or when it was first
 * found if it was already running by then.
 */
function newsMoment(promotion: Promotion): number {
  const seen = Date.parse(promotion.firstSeenAt);
  const start = promotion.startsAt ? Date.parse(promotion.startsAt) : seen;
  return Math.max(seen, start);
}

/**
 * The alerts a follower of these shops is owed for a stretch of time: after
 * `since`, up to and including `until`. The app's alerts list and the server
 * that sends the notifications both ask this, so they always agree.
 *
 * - A promotion of a followed shop goes live, or is found already live: "a
 *   sale starts", or "new promo code" when the promotion is a code and
 *   nothing else. A sale that also needs a code is still a sale.
 * - A promotion is 24 hours from its end: "ending soon".
 *
 * Nothing is owed for a promotion that is over by `until`, that users
 * reported as not working, or that the feed no longer shows.
 */
export function alertEvents(
  feed: Pick<CountryFeed, 'promotions'>,
  followedShopIds: ReadonlySet<string>,
  switches: AlertSwitches,
  since: Date,
  until: Date,
  options: AlertOptions = {},
): AlertEvent[] {
  const from = since.getTime();
  const to = until.getTime();
  const events: AlertEvent[] = [];
  const due = (moment: number) => moment > from && moment <= to;

  for (const promotion of feed.promotions) {
    if (!followedShopIds.has(promotion.shopId)) continue;
    if (promotion.status !== 'live' && promotion.status !== 'upcoming') continue;
    if (promotion.mayNotWork || (options.verifiedOnly && !promotion.verified)) continue;
    if (phaseAt(promotion, until) !== 'live') continue;

    const news = newsMoment(promotion);
    const kind: AlertKind = promotion.type === 'code' && promotion.code ? 'new_code' : 'sale_started';
    if (due(news) && (kind === 'new_code' ? switches.newCode : switches.saleStarts)) {
      events.push({ kind, promotion, at: new Date(news).toISOString() });
    }

    if (switches.endingSoon && promotion.endsAt) {
      const end = Date.parse(promotion.endsAt);
      const nudge = end - ENDING_NUDGE_MS;
      if (due(nudge) && end - news >= SHORTEST_FOR_NUDGE_MS) {
        events.push({ kind: 'ending_soon', promotion, at: new Date(nudge).toISOString() });
      }
    }
  }
  // The newest first. Between two of the same moment, a fixed order.
  return events.sort(
    (a, b) => b.at.localeCompare(a.at) || a.promotion.id.localeCompare(b.promotion.id) || a.kind.localeCompare(b.kind),
  );
}

/** What one shop brought on one day, as one row of the alerts list. */
export interface AlertGroup {
  shopId: string;
  /** The day on the reader's own calendar. */
  day: Day;
  /** false: offers that are new. true: offers about to end. */
  ending: boolean;
  /** The newest moment of the row. */
  at: string;
  /** The newest first. */
  events: AlertEvent[];
}

/**
 * The alerts list tells a shop once a day: four offers found at one shop on
 * one morning are one row, "4 new offers", not four rows that push every
 * other shop off the screen. What is about to end is told apart from what is
 * new. Takes the events newest first and keeps that order.
 */
export function groupAlerts(events: readonly AlertEvent[]): AlertGroup[] {
  const groups = new Map<string, AlertGroup>();
  for (const event of events) {
    const day = dayOf(new Date(event.at));
    const ending = event.kind === 'ending_soon';
    const key = `${event.promotion.shopId}|${day}|${ending}`;
    const group = groups.get(key);
    if (group) group.events.push(event);
    else groups.set(key, { shopId: event.promotion.shopId, day, ending, at: event.at, events: [event] });
  }
  return [...groups.values()];
}
