import {
  discountNumeral,
  type AlertEvent,
  type CountryCode,
  type Discount,
  type Language,
  type Shop,
} from '@whensale/core';

/** The words of a notification. The app's own strings live in the app; these are the few the server needs. */
interface Words {
  upTo: string;
  extra: string;
  multiBuy: (buy: number, pay: number) => string;
  freeDelivery: string;
  gift: string;
  sale: string;
  ends: (date: string) => string;
  newCode: (shop: string, code: string) => string;
  lastDay: (shop: string, offer: string) => string;
  saleStarted: string;
  several: (count: number) => string;
  andMore: (count: number) => string;
}

const WORDS: Record<Language, Words> = {
  en: {
    upTo: 'up to',
    extra: 'extra',
    multiBuy: (buy, pay) => `${buy} for ${pay}`,
    freeDelivery: 'Free delivery',
    gift: 'Free gift',
    sale: 'Sale',
    ends: (date) => `Ends ${date}`,
    newCode: (shop, code) => `New code at ${shop}: ${code}`,
    lastDay: (shop, offer) => `Last day at ${shop}: ${offer}`,
    saleStarted: 'A new sale has just started.',
    several: (count) => `${count} new things at your shops`,
    andMore: (count) => `and ${count} more`,
  },
  es: {
    upTo: 'hasta',
    extra: 'extra',
    multiBuy: (buy, pay) => `${buy} por ${pay}`,
    freeDelivery: 'Envío gratis',
    gift: 'Regalo',
    sale: 'Rebajas',
    ends: (date) => `Termina el ${date}`,
    newCode: (shop, code) => `Nuevo código en ${shop}: ${code}`,
    lastDay: (shop, offer) => `Último día en ${shop}: ${offer}`,
    saleStarted: 'Acaban de empezar unas rebajas.',
    several: (count) => `${count} novedades en tus tiendas`,
    andMore: (count) => `y ${count} más`,
  },
  fr: {
    upTo: 'jusqu’à',
    extra: 'en plus',
    multiBuy: (buy, pay) => `${buy} pour ${pay}`,
    freeDelivery: 'Livraison offerte',
    gift: 'Cadeau offert',
    sale: 'Promo',
    ends: (date) => `Jusqu’au ${date}`,
    newCode: (shop, code) => `Nouveau code chez ${shop} : ${code}`,
    lastDay: (shop, offer) => `Dernier jour chez ${shop} : ${offer}`,
    saleStarted: 'Une nouvelle promo vient de commencer.',
    several: (count) => `${count} nouveautés dans vos boutiques`,
    andMore: (count) => `et ${count} de plus`,
  },
  it: {
    upTo: 'fino a',
    extra: 'extra',
    multiBuy: (buy, pay) => `${buy} al prezzo di ${pay}`,
    freeDelivery: 'Spedizione gratuita',
    gift: 'Omaggio',
    sale: 'Saldi',
    ends: (date) => `Fino al ${date}`,
    newCode: (shop, code) => `Nuovo codice da ${shop}: ${code}`,
    lastDay: (shop, offer) => `Ultimo giorno da ${shop}: ${offer}`,
    saleStarted: 'Sono appena iniziati dei nuovi saldi.',
    several: (count) => `${count} novità nei tuoi negozi`,
    andMore: (count) => `e altre ${count}`,
  },
  de: {
    upTo: 'bis zu',
    extra: 'zusätzlich',
    multiBuy: (buy, pay) => `${buy} für ${pay}`,
    freeDelivery: 'Gratisversand',
    gift: 'Gratisgeschenk',
    sale: 'Sale',
    ends: (date) => `Bis ${date}`,
    newCode: (shop, code) => `Neuer Code bei ${shop}: ${code}`,
    lastDay: (shop, offer) => `Letzter Tag bei ${shop}: ${offer}`,
    saleStarted: 'Ein neuer Sale hat gerade begonnen.',
    several: (count) => `${count} Neuigkeiten in deinen Shops`,
    andMore: (count) => `und ${count} weitere`,
  },
};

/** "up to −40%", "3 for 2", "Free delivery". The same wording as the app's cards. */
function offer(discount: Discount | null, words: Words, language: Language): string {
  if (discount?.kind === 'multi_buy') return words.multiBuy(discount.buy, discount.pay);
  const numeral = discountNumeral(discount, language);
  if (numeral && (discount?.kind === 'percent' || discount?.kind === 'amount')) {
    if (discount.upTo) return `${words.upTo} ${numeral}`;
    if (discount.extra) return `${words.extra} ${numeral}`;
    return numeral;
  }
  if (discount?.kind === 'free_delivery') return words.freeDelivery;
  if (discount?.kind === 'gift') return words.gift;
  return words.sale;
}

function localeOf(language: Language, country: CountryCode): string {
  if (language === 'en') return country === 'US' ? 'en-US' : country === 'AU' ? 'en-AU' : 'en-GB';
  return language;
}

export interface AlertMessage {
  title: string;
  body: string;
  /** Where a tap leads, as a path inside the app. */
  url: string;
}

export interface Reader {
  language: Language;
  country: CountryCode;
  timeZone: string;
}

const MOST_NAMES = 3;

/**
 * The one notification for what a phone is owed. A single alert names its
 * promotion and opens it. Several are told as one, so a morning after a busy
 * night brings one notification and not ten.
 */
export function alertMessage(
  events: readonly AlertEvent[],
  shops: ReadonlyMap<string, Shop>,
  reader: Reader,
): AlertMessage | null {
  const words = WORDS[reader.language];
  const locale = localeOf(reader.language, reader.country);
  const first = events[0];
  if (!first) return null;
  const nameOf = (shopId: string) => shops.get(shopId)?.name ?? shopId;

  if (events.length === 1) {
    const { kind, promotion } = first;
    const shop = nameOf(promotion.shopId);
    const what = offer(promotion.discount, words, reader.language);
    const until = promotion.endsAt
      ? words.ends(
          new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: reader.timeZone }).format(
            new Date(promotion.endsAt),
          ),
        )
      : '';
    const url = `/promo/${encodeURIComponent(promotion.id)}`;
    if (kind === 'new_code') {
      return {
        title: words.newCode(shop, promotion.code ?? ''),
        body: [what, promotion.title, until].filter(Boolean).join(' · '),
        url,
      };
    }
    if (kind === 'ending_soon') {
      return { title: words.lastDay(shop, what), body: [promotion.title, until].filter(Boolean).join(' · '), url };
    }
    return {
      title: `${shop}: ${what}`,
      body: [promotion.title, until].filter(Boolean).join(' · ') || words.saleStarted,
      url,
    };
  }

  const names = [...new Set(events.map((event) => nameOf(event.promotion.shopId)))];
  const shown = names.slice(0, MOST_NAMES);
  const rest = names.length - shown.length;
  const list =
    rest > 0
      ? `${shown.join(', ')} ${words.andMore(rest)}`
      : new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(shown);
  return { title: words.several(events.length), body: list, url: '/alerts' };
}
