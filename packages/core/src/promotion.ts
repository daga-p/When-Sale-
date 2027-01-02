import type { Currency, Discount, Language, Promotion } from './types';

const HOUR = 3_600_000;
export const ENDING_SOON_MS = 48 * HOUR;
/** A code counts as new for three days after it was first seen. */
export const NEW_CODE_MS = 72 * HOUR;

export type Phase = 'upcoming' | 'live' | 'ended';

export function phaseAt(promotion: Pick<Promotion, 'startsAt' | 'endsAt'>, now: Date): Phase {
  const time = now.getTime();
  if (promotion.endsAt && Date.parse(promotion.endsAt) <= time) return 'ended';
  if (promotion.startsAt && Date.parse(promotion.startsAt) > time) return 'upcoming';
  return 'live';
}

/** Milliseconds until the end, or null when the end date was not announced. */
export function msLeft(promotion: Pick<Promotion, 'endsAt'>, now: Date): number | null {
  if (!promotion.endsAt) return null;
  return Math.max(0, Date.parse(promotion.endsAt) - now.getTime());
}

export function isEndingSoon(promotion: Pick<Promotion, 'startsAt' | 'endsAt'>, now: Date): boolean {
  const left = msLeft(promotion, now);
  return phaseAt(promotion, now) === 'live' && left !== null && left <= ENDING_SOON_MS;
}

export function isNewCode(promotion: Pick<Promotion, 'code' | 'firstSeenAt'>, now: Date): boolean {
  return Boolean(promotion.code) && now.getTime() - Date.parse(promotion.firstSeenAt) <= NEW_CODE_MS;
}

export interface Countdown {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function countdown(ms: number): Countdown {
  const totalSeconds = Math.floor(ms / 1000);
  return {
    days: Math.floor(totalSeconds / 86_400),
    hours: Math.floor((totalSeconds % 86_400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

/** Australians write their own dollar with a plain "$", as Americans do theirs. */
const SYMBOL: Record<Currency, string> = { EUR: '€', GBP: '£', USD: '$', AUD: '$' };

/** Languages that write the amount first and a decimal comma: "40 €", "19,50 €". */
const SYMBOL_LAST: readonly Language[] = ['es', 'fr', 'it', 'de'];

/** "€40", "£25", "$19.50" in English. "40 €", "19,50 €" in Spanish, French, Italian and German. */
export function formatMoney(value: number, currency: Currency, language: Language = 'en'): string {
  const amount = Number.isInteger(value) ? String(value) : value.toFixed(2);
  if (SYMBOL_LAST.includes(language)) return `${amount.replace('.', ',')}\u00A0${SYMBOL[currency]}`;
  return `${SYMBOL[currency]}${amount}`;
}

/**
 * The big number on a card: "−20%", "−€10", "3 for 2". Returns null for
 * discounts that have no number, which the app words in the user's language.
 */
export function discountNumeral(discount: Discount | null, language: Language = 'en'): string | null {
  if (!discount) return null;
  switch (discount.kind) {
    case 'percent':
      return `\u2212${discount.value}%`;
    case 'amount':
      return `\u2212${formatMoney(discount.value, discount.currency, language)}`;
    case 'multi_buy':
      return `${discount.buy}/${discount.pay}`;
    default:
      return null;
  }
}

/** A sortable strength, so the biggest live sale can take the biggest card. */
export function discountWeight(discount: Discount | null): number {
  if (!discount) return 0;
  switch (discount.kind) {
    case 'percent':
      return discount.value;
    case 'amount':
      return Math.min(discount.value, 50) * 0.5;
    case 'multi_buy':
      return Math.round((1 - discount.pay / discount.buy) * 100);
    case 'gift':
      return 8;
    case 'free_delivery':
      return 5;
  }
}
