import {
  COUNTRY_INFO,
  shopsForCountry,
  type CalendarEvent,
  type Category,
  type CountryCode,
  type CountryFeed,
  type Promotion,
  type Shop,
} from '@whensale/core';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * Made-up promotions for development and screenshots, timed relative to now.
 * Never shown in a release build: see feed.ts.
 */
export function sampleFeed(country: CountryCode, now = new Date()): CountryFeed {
  const shops = shopsForCountry(country);
  const currency = COUNTRY_INFO[country].currency;
  const time = now.getTime();
  const at = (offsetMs: number) => new Date(time + offsetMs).toISOString();
  const used = new Set<string>();

  // Prefers the shop from the design, then the most popular unused shop in the category.
  const pick = (brandId: string, category: Category): Shop | null => {
    const shop =
      shops.find((entry) => entry.brandId === brandId && !used.has(entry.id)) ??
      shops.find((entry) => entry.categories.includes(category) && !used.has(entry.id)) ??
      null;
    if (shop) used.add(shop.id);
    return shop;
  };

  const promotions: Promotion[] = [];
  const add = (
    shop: Shop | null,
    details: Pick<Promotion, 'type' | 'title' | 'discount' | 'startsAt' | 'endsAt'> & Partial<Promotion>,
  ) => {
    if (!shop) return;
    promotions.push({
      id: `sample-${shop.id}-${promotions.length + 1}`,
      shopId: shop.id,
      country,
      code: null,
      codeRequired: false,
      conditions: {},
      channels: ['online'],
      categories: shop.categories,
      url: `https://${shop.website}`,
      sources: [{ kind: 'website', url: `https://${shop.website}`, seenAt: at(-2 * HOUR) }],
      verified: true,
      firstSeenAt: at(-2 * DAY),
      lastCheckedAt: at(-2 * HOUR),
      status: details.startsAt && Date.parse(details.startsAt) > time ? 'upcoming' : 'live',
      mayNotWork: false,
      ...details,
    });
  };

  add(pick('zara', 'fashion'), {
    type: 'sale',
    title: 'Festive sale',
    discount: { kind: 'percent', value: 40, upTo: true, extra: false },
    startsAt: at(-4 * DAY),
    endsAt: at(5 * DAY + 3 * HOUR),
  });
  add(pick('sephora', 'beauty'), {
    type: 'code',
    title: 'Selected make-up',
    discount: { kind: 'percent', value: 20, upTo: false, extra: false },
    code: 'GLOW20',
    codeRequired: true,
    startsAt: at(-4 * DAY),
    endsAt: at(5 * DAY + 7 * HOUR + 12 * 60_000),
    conditions: { minSpend: { value: 40, currency }, excludes: 'Gift cards and Dyson' },
    firstSeenAt: at(-1 * DAY),
  });
  add(pick('mango', 'fashion'), {
    type: 'flash',
    title: 'Coats and knitwear',
    discount: { kind: 'percent', value: 30, upTo: false, extra: false },
    startsAt: at(-1 * DAY),
    endsAt: at(6 * HOUR + 12 * 60_000 + 44_000),
  });
  add(pick('pandora', 'jewellery'), {
    type: 'multi_buy',
    title: 'Charms',
    discount: { kind: 'multi_buy', buy: 3, pay: 2 },
    startsAt: at(3 * DAY),
    endsAt: at(10 * DAY),
  });
  add(pick('parfois', 'accessories'), {
    type: 'sale',
    title: 'Bags',
    discount: { kind: 'percent', value: 25, upTo: false, extra: false },
    startsAt: at(6 * DAY),
    endsAt: at(13 * DAY),
  });
  add(pick('swarovski', 'jewellery'), {
    type: 'sale',
    title: 'Selected jewellery',
    discount: { kind: 'percent', value: 50, upTo: true, extra: false },
    startsAt: at(-6 * DAY),
    endsAt: at(9 * DAY),
  });
  add(pick('kiko-milano', 'beauty'), {
    type: 'gift',
    title: 'With orders over 30',
    discount: { kind: 'gift' },
    startsAt: at(-2 * DAY),
    endsAt: null,
  });
  add(pick('h-and-m', 'fashion'), {
    type: 'free_delivery',
    title: 'For members, this weekend',
    discount: { kind: 'free_delivery' },
    startsAt: at(-1 * DAY),
    endsAt: at(2 * DAY),
    conditions: { membersOnly: true },
  });
  add(pick('zara-home', 'home'), {
    type: 'sale',
    title: 'Bed linen and towels',
    discount: { kind: 'percent', value: 30, upTo: true, extra: false },
    startsAt: at(-1 * DAY),
    endsAt: at(5 * DAY),
  });

  const year = now.getUTCMonth() === 0 && now.getUTCDate() < 7 ? now.getUTCFullYear() : now.getUTCFullYear() + 1;
  const events: CalendarEvent[] = [
    { id: `sample-winter-${year}`, country, key: 'winter_sales', kind: 'expected', startsOn: `${year}-01-07`, endsOn: `${year}-02-28` },
  ];

  return { version: 1, country, generatedAt: now.toISOString(), shops, promotions, events };
}
