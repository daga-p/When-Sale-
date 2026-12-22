import type { ExtractedPromotion } from '../ports';

function signature(promotion: ExtractedPromotion): string {
  const discount =
    promotion.discountKind === 'multi_buy'
      ? `multi:${promotion.multiBuy?.buy}/${promotion.multiBuy?.pay}`
      : `${promotion.discountKind}:${promotion.discountValue ?? ''}:${promotion.upTo ? 'upto' : 'flat'}`;
  return `${discount}|${(promotion.code ?? '').toUpperCase()}`;
}

/** Dates agree when both readings give the same day, or both give none. */
function sameDay(a: string | null, b: string | null): boolean {
  return (a?.slice(0, 10) ?? null) === (b?.slice(0, 10) ?? null);
}

export interface Agreement {
  /** Promotions both readings found, with the same discount, code and dates. */
  agreed: ExtractedPromotion[];
  /** How many promotions only one reading found, or on which the readings differ. */
  disputed: number;
}

/**
 * Compares two independent readings of one page. A promotion counts only when
 * both readings give the same discount, the same code and the same dates.
 */
export function agree(first: ExtractedPromotion[], second: ExtractedPromotion[]): Agreement {
  const remaining = [...second];
  const agreed: ExtractedPromotion[] = [];
  let disputed = 0;
  for (const promotion of first) {
    const index = remaining.findIndex((other) => signature(other) === signature(promotion));
    if (index < 0) {
      disputed += 1;
      continue;
    }
    const [other] = remaining.splice(index, 1);
    if (other && sameDay(promotion.startsOn, other.startsOn) && sameDay(promotion.endsOn, other.endsOn)) {
      agreed.push({
        ...promotion,
        startsOn: settle(promotion.startsOn, other.startsOn, 'later'),
        endsOn: settle(promotion.endsOn, other.endsOn, 'earlier'),
      });
    } else {
      disputed += 1;
    }
  }
  return { agreed, disputed: disputed + remaining.length };
}

/**
 * Same day, different detail: a reading with a time of day beats one without,
 * and two different times settle on the cautious one (a later start, an earlier end).
 */
function settle(a: string | null, b: string | null, prefer: 'earlier' | 'later'): string | null {
  if (!a || !b) return a ?? b;
  if (a.length !== b.length) return a.length > b.length ? a : b;
  const [low, high] = a <= b ? [a, b] : [b, a];
  return prefer === 'earlier' ? low : high;
}

/** Joins lists of agreed promotions, keeping one of each discount, code and pair of dates. */
export function union(...lists: ExtractedPromotion[][]): ExtractedPromotion[] {
  const kept = new Map<string, ExtractedPromotion>();
  for (const promotion of lists.flat()) {
    const key = `${signature(promotion)}|${promotion.startsOn?.slice(0, 10) ?? ''}|${promotion.endsOn?.slice(0, 10) ?? ''}`;
    if (!kept.has(key)) kept.set(key, promotion);
  }
  return [...kept.values()];
}
