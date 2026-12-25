import { CATEGORIES, COUNTRIES, type Category, type CountryCode, type Shop } from '../types';
import { DIRECTORY_SEED } from './seed';

/** "Women’secret" -> "womensecret", "& Other Stories" -> "and-other-stories". */
export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[’'.]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** "news.shop.co.uk" and "shop.co.uk" are the same domain for our purposes: the one the shop registered. */
export function registrableDomain(host: string): string {
  const parts = host.toLowerCase().split('.');
  return parts.slice(/\.(co|com|org)\.[a-z]{2}$/.test(host) ? -3 : -2).join('.');
}

/** The domain a shop is known by: "shop.mango.com/es" -> "mango.com", "www2.hm.com/en_gb" -> "hm.com". */
export function shopDomain(shop: Pick<Shop, 'website'>): string {
  return registrableDomain(shop.website.split('/')[0]!);
}

function buildCountry(country: CountryCode): Shop[] {
  const seed = DIRECTORY_SEED[country];
  const byId = new Map<string, Shop>();
  // Popularity interleaves the categories, so the top of the list is not all fashion.
  const longest = Math.max(...CATEGORIES.map((category) => seed[category].length));
  let rank = 0;
  for (let position = 0; position < longest; position += 1) {
    for (const category of CATEGORIES) {
      const entry = seed[category][position];
      if (!entry) continue;
      const [name, website] = entry.split('|') as [string, string];
      const brandId = slugify(name);
      const id = `${brandId}-${country.toLowerCase()}`;
      const existing = byId.get(id);
      if (existing) {
        existing.categories.push(category);
        continue;
      }
      rank += 1;
      byId.set(id, { id, brandId, name, country, categories: [category], website, rank });
    }
  }
  return [...byId.values()];
}

const cache = new Map<CountryCode, Shop[]>();

/** Every shop in a country, most popular first. */
export function shopsForCountry(country: CountryCode): Shop[] {
  let shops = cache.get(country);
  if (!shops) {
    shops = buildCountry(country);
    cache.set(country, shops);
  }
  return shops;
}

export function allShops(): Shop[] {
  return COUNTRIES.flatMap(shopsForCountry);
}

export function shopCountByCategory(country: CountryCode): Record<Category, number> {
  const counts = { fashion: 0, beauty: 0, jewellery: 0, accessories: 0, home: 0 };
  for (const shop of shopsForCountry(country)) {
    for (const category of shop.categories) counts[category] += 1;
  }
  return counts;
}

export { DIRECTORY_SEED };
