import { phaseAt } from './promotion';
import type { Discount, Promotion } from './types';

const DAY = 86_400_000;

/** An ended promotion stays in the saved list for a week, then leaves it. */
export const ENDED_KEPT_MS = 7 * DAY;

/**
 * What the phone keeps about a saved promotion. Promotions leave the feed when
 * they end, so without this an ended one could not be shown at all.
 */
export interface SavedSnapshot {
  id: string;
  shopId: string;
  shopName: string;
  title: string;
  discount: Discount | null;
  code: string | null;
  startsAt: string | null;
  endsAt: string | null;
  savedAt: string;
  /** Set the first time the promotion is found to be over. */
  endedAt?: string;
}

export function snapshotOf(promotion: Promotion, shopName: string, now: Date): SavedSnapshot {
  return {
    id: promotion.id,
    shopId: promotion.shopId,
    shopName,
    title: promotion.title,
    discount: promotion.discount,
    code: promotion.code,
    startsAt: promotion.startsAt,
    endsAt: promotion.endsAt,
    savedAt: now.toISOString(),
  };
}

export interface SavedLists {
  /** Still running or still to come: live ones first, the one that ends soonest on top. */
  active: Promotion[];
  /** Over, and kept for a week. Newest first. */
  ended: SavedSnapshot[];
  /** Promotions found to be over just now, with the moment to record for each. */
  newlyEnded: Record<string, string>;
  /** Saved ids with nothing left to show, to be dropped from the list. */
  forget: string[];
}

function isActive(promotion: Promotion | undefined, now: Date): promotion is Promotion {
  if (!promotion) return false;
  if (promotion.status !== 'live' && promotion.status !== 'upcoming') return false;
  return phaseAt(promotion, now) !== 'ended';
}

const time = (iso: string | null, missing: number) => (iso === null ? missing : Date.parse(iso));

/** Sorts what the person saved into what is still on, what has ended, and what can be forgotten. */
export function sortSaved(
  saved: readonly string[],
  info: Readonly<Record<string, SavedSnapshot>>,
  promotions: readonly Promotion[],
  now: Date,
): SavedLists {
  const inFeed = new Map(promotions.map((promotion) => [promotion.id, promotion]));
  const lists: SavedLists = { active: [], ended: [], newlyEnded: {}, forget: [] };

  for (const id of saved) {
    const promotion = inFeed.get(id);
    if (isActive(promotion, now)) {
      lists.active.push(promotion);
      continue;
    }
    const snapshot = info[id];
    if (!snapshot) {
      lists.forget.push(id);
      continue;
    }
    let endedAt = snapshot.endedAt;
    if (!endedAt) {
      // The announced end when there was one, otherwise the moment it was found gone.
      const announced = snapshot.endsAt && Date.parse(snapshot.endsAt) <= now.getTime() ? snapshot.endsAt : null;
      endedAt = announced ?? now.toISOString();
      lists.newlyEnded[id] = endedAt;
    }
    if (now.getTime() - Date.parse(endedAt) > ENDED_KEPT_MS) lists.forget.push(id);
    else lists.ended.push({ ...snapshot, endedAt });
  }

  lists.active.sort((a, b) => {
    const aLive = phaseAt(a, now) === 'live';
    const bLive = phaseAt(b, now) === 'live';
    if (aLive !== bLive) return aLive ? -1 : 1;
    return aLive
      ? time(a.endsAt, Infinity) - time(b.endsAt, Infinity)
      : time(a.startsAt, Infinity) - time(b.startsAt, Infinity);
  });
  lists.ended.sort((a, b) => Date.parse(b.endedAt!) - Date.parse(a.endedAt!));
  return lists;
}
