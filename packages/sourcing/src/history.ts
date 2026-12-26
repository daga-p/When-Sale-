import type { ShopHistory } from '@whensale/core';
import type { StoredPromotion } from './model';
import { faultOf } from './validate';

/**
 * What each shop's sales looked like so far, month by month, from the
 * promotions on record: the live ones and the ones that ended. A promotion
 * counts for every month in which it was seen running, from its start (or the
 * day it was found, when it was running already) to its end (or the last time
 * a source still showed it).
 *
 * Left out: promotions hidden after user reports, ones that today's rules
 * would refuse, and offers without a percentage, which say nothing about how
 * deep a sale goes.
 */
export function shopHistories(promotions: Iterable<StoredPromotion>, now: Date): Map<string, ShopHistory> {
  const histories = new Map<string, ShopHistory>();
  for (const promotion of promotions) {
    if (promotion.status === 'hidden') continue;
    if (promotion.discount?.kind !== 'percent') continue;
    const fromPartner = promotion.sources.some((source) => source.kind === 'partner_feed');
    if (!fromPartner && faultOf(promotion) !== null) continue;

    const seen = Date.parse(promotion.firstSeenAt);
    const from = Math.max(seen, promotion.startsAt ? Date.parse(promotion.startsAt) : seen);
    const lastShown = Math.min(Date.parse(promotion.lastCheckedAt), now.getTime());
    const to = Math.min(lastShown, promotion.endsAt ? Date.parse(promotion.endsAt) : lastShown);
    // Announced but never seen running: not history yet.
    if (!(from <= to)) continue;

    const history = histories.get(promotion.shopId) ?? { since: '9999-12-31', biggest: new Array<number>(12).fill(0) };
    const firstDay = new Date(seen).toISOString().slice(0, 10);
    if (firstDay < history.since) history.since = firstDay;

    // Month by month. A promotion that ran for a year or more has touched all twelve.
    const cursor = new Date(from);
    cursor.setUTCDate(1);
    cursor.setUTCHours(0, 0, 0, 0);
    for (let step = 0; step < 12 && cursor.getTime() <= to; step += 1) {
      const month = cursor.getUTCMonth();
      history.biggest[month] = Math.max(history.biggest[month] ?? 0, Math.round(promotion.discount.value));
      cursor.setUTCMonth(month + 1);
    }
    histories.set(promotion.shopId, history);
  }
  return histories;
}
