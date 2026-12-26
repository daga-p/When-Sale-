const DAY = 86_400_000;

/** What the app remembers in order to ask for a rating at a good time, and rarely. */
export interface Praise {
  /** Times the app was plainly of use: a promotion saved, a code copied, a code said to have worked. */
  moments: number;
  /** When the first of them was. */
  firstAt: string | null;
  /** When a rating was last asked for. */
  askedAt: string | null;
}

/** This many good moments come before the first ask. */
const MOMENTS = 3;
/** Never in the first days: the first good moment must be this old. */
const SETTLE_DAYS = 2;
/** Not again for this long. Apple shows its sheet three times a year at most anyway. */
const AGAIN_DAYS = 120;

/**
 * True when it is a fair time to ask for a rating: right after a good moment,
 * once the app has been of use a few times over more than a day or two, and
 * not when it was asked for lately.
 */
export function isTimeToAsk(praise: Praise, now: Date): boolean {
  if (praise.moments < MOMENTS || !praise.firstAt) return false;
  if (now.getTime() - Date.parse(praise.firstAt) < SETTLE_DAYS * DAY) return false;
  return !praise.askedAt || now.getTime() - Date.parse(praise.askedAt) >= AGAIN_DAYS * DAY;
}
