import type { Currency, Discount } from '@whensale/core';

const UP_TO = /(^|[^a-z])(up to|hasta|jusqu['’ ]?[àa]|fino a|bis zu)/i;
const EXTRA = /\b(extra|further|additional|adicional|suppl[ée]mentaires?|ulteriore|zus[äa]tzlich(?:e[nr]?)?)\b/i;
const FREE_DELIVERY =
  /\b(free (?:delivery|shipping)|env[ií]o gratis|env[ií]os gratis|livraison (?:gratuite|offerte)|spedizione gratuita|consegna gratuita|gratis[- ]?versand|kostenlose[rn]? (?:versand|lieferung)|versandkostenfrei)\b/i;
const MULTI_BUY = /\b(\d)\s*(?:for|x|por|pour|per|f[üu]r)\s*(\d)\b/i;

/**
 * Reads the headline discount out of a short promotion title, in English,
 * Spanish, French, Italian or German. Used for partner feeds, which give the title as
 * text. Returns null when the title holds no clear discount.
 */
export function parseDiscountText(text: string, currency: Currency): Discount | null {
  const percents = [...text.matchAll(/(\d{1,2})\s?%/g)].map((match) => Number(match[1]));
  if (percents.length > 0) {
    // "20% off, 30% off over €100" is a tiered offer: the honest headline is "up to" the top tier.
    const distinct = [...new Set(percents)];
    return {
      kind: 'percent',
      value: Math.max(...distinct),
      upTo: UP_TO.test(text) || distinct.length > 1,
      extra: EXTRA.test(text),
    };
  }
  const money =
    text.match(/([€£$])\s?(\d{1,3}(?:[.,]\d{2})?)\s*(?:off|de descuento|de r[ée]duction|di sconto|rabatt)/i) ??
    text.match(/(\d{1,3}(?:[.,]\d{2})?)\s?([€£$])\s*(?:off|de descuento|de r[ée]duction|offerts?|di sconto|rabatt)/i);
  if (money) {
    const amount = Number((/\d/.test(money[1]!) ? money[1]! : money[2]!).replace(',', '.'));
    return { kind: 'amount', value: amount, currency, upTo: UP_TO.test(text), extra: false };
  }
  const multi = text.match(MULTI_BUY);
  if (multi && Number(multi[1]) > Number(multi[2])) {
    return { kind: 'multi_buy', buy: Number(multi[1]), pay: Number(multi[2]) };
  }
  if (FREE_DELIVERY.test(text)) return { kind: 'free_delivery' };
  return null;
}
