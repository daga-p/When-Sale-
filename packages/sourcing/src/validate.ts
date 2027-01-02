import { COUNTRY_INFO, type CountryCode, type Currency, type Shop } from '@whensale/core';
import type { Candidate } from './model';
import { belongsToSite, normaliseText } from './util';

export type Verdict =
  | { ok: true }
  /** permanent: nothing will change on a later try, so the candidate is dropped at once. */
  | { ok: false; reason: string; permanent: boolean };

const reject = (reason: string, permanent = true): Verdict => ({ ok: false, reason, permanent });

const DAY = 86_400_000;
const CODE = /^[A-Z0-9][A-Z0-9_-]{2,23}$/i;

/** Signs of money in a currency other than the country's own: the offer is from the shop's site for another country. */
const OTHER_MONEY: Record<Currency, RegExp> = {
  EUR: /[$£]|\b(?:USD|GBP|AUD)\b/,
  GBP: /[$€]|\b(?:USD|EUR|AUD)\b/,
  // The two dollars share a sign, so only a page that names the other one is told apart.
  USD: /[€£]|\b(?:EUR|GBP|AUD)\b|\bAU?\$/,
  AUD: /[€£]|\b(?:EUR|GBP|USD)\b|\bUS\$/,
};

export interface Offer {
  country: CountryCode;
  title: string;
  code: string | null;
  conditions: { newCustomersOnly?: boolean };
}

/**
 * What rules an offer out whatever page it came from. A promotion that is
 * already published is held to the same rules on every run, so one that an
 * earlier version of them let through does not stay.
 */
export function faultOf(offer: Offer, evidence = ''): string | null {
  if (offer.code && !CODE.test(offer.code)) return 'code does not look like a promo code';
  // "355" is a number picked off the page. Real codes carry a letter.
  if (offer.code && !/[a-z]/i.test(offer.code)) return 'code is only digits';
  if (offer.conditions.newCustomersOnly) return 'standing offer for new customers';
  const money = OTHER_MONEY[COUNTRY_INFO[offer.country].currency];
  if (money.test(offer.title) || money.test(evidence)) return 'priced in another country’s currency';
  return null;
}

/** The fixed rules that stand in for a human reviewer. Anything doubtful fails. */
export function checkCandidate(candidate: Candidate, shop: Shop | undefined, now: Date): Verdict {
  if (!shop || shop.country !== candidate.country) return reject('shop not in the directory for this country');
  if (!belongsToSite(candidate.url, shop.website)) return reject('link is not on the shop’s own site');

  const start = candidate.startsAt ? Date.parse(candidate.startsAt) : null;
  const end = candidate.endsAt ? Date.parse(candidate.endsAt) : null;
  if ((candidate.startsAt && Number.isNaN(start)) || (candidate.endsAt && Number.isNaN(end))) {
    return reject('unreadable date');
  }
  if (end !== null && end <= now.getTime()) return reject('already ended');
  if (start !== null && end !== null && start >= end) return reject('starts after it ends');
  if (end !== null && end - now.getTime() > 365 * DAY) return reject('ends more than a year away');
  if (start !== null && start - now.getTime() > 120 * DAY) return reject('starts more than four months away');

  const discount = candidate.discount;
  if (discount?.kind === 'percent' && (discount.value < 5 || discount.value > 90 || !Number.isFinite(discount.value))) {
    return reject('discount outside 5% to 90%');
  }
  if (discount?.kind === 'amount' && (discount.value <= 0 || discount.value > 1000)) {
    return reject('implausible money amount');
  }
  if (discount?.kind === 'multi_buy' && !(discount.buy > discount.pay && discount.pay >= 1 && discount.buy <= 10)) {
    return reject('implausible multi-buy');
  }
  if (!discount && !candidate.code) return reject('no discount and no code');
  // A partner feed is the shop's own word on its offers, so only the shape of its code is checked.
  if (candidate.source.kind === 'partner_feed') {
    if (candidate.code && !CODE.test(candidate.code)) return reject('code does not look like a promo code');
  } else {
    const fault = faultOf(candidate, candidate.grounding?.evidence);
    if (fault) return reject(fault);
  }
  if (!candidate.title) return reject('no description');

  const grounding = candidate.grounding;
  if (grounding) {
    const page = normaliseText(grounding.pageText);
    if (!grounding.evidence.trim() || !page.includes(normaliseText(grounding.evidence))) {
      return reject('quoted evidence is not on the page');
    }
    if (candidate.code && !grounding.pageText.toUpperCase().includes(candidate.code.toUpperCase())) {
      return reject('code is not on the page');
    }
    if (discount && (discount.kind === 'percent' || discount.kind === 'amount')) {
      const figure = new RegExp(`(^|[^0-9.,])${String(discount.value).replace('.', '[.,]')}([^0-9]|$)`);
      if (!figure.test(grounding.pageText)) return reject('discount figure is not on the page');
    }
  }
  return { ok: true };
}
