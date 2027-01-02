/**
 * The shared language of When Sale?: what a shop, a promotion and a country
 * feed look like. The sourcing engine writes these shapes and the app reads them.
 */

export const COUNTRIES = ['ES', 'FR', 'IT', 'DE', 'GB', 'US', 'AU'] as const;
export type CountryCode = (typeof COUNTRIES)[number];

export const CATEGORIES = ['fashion', 'beauty', 'jewellery', 'accessories', 'home'] as const;
export type Category = (typeof CATEGORIES)[number];

export type Currency = 'EUR' | 'GBP' | 'USD' | 'AUD';
export type Language = 'en' | 'es' | 'fr' | 'it' | 'de';

export const PROMOTION_TYPES = [
  'sale',
  'flash',
  'code',
  'social',
  'gift',
  'free_delivery',
  'multi_buy',
  'member',
  'student',
  'outlet',
] as const;
export type PromotionType = (typeof PROMOTION_TYPES)[number];

export type Channel = 'online' | 'app' | 'store';

export type SourceKind =
  | 'partner_feed'
  | 'website'
  | 'newsletter'
  | 'instagram'
  | 'facebook'
  | 'official';

export interface Shop {
  /** Stable id, unique per country: "zara-es". */
  id: string;
  /** The same brand across countries: "zara". */
  brandId: string;
  name: string;
  country: CountryCode;
  categories: Category[];
  /** Site root for this country, without protocol: "zara.com/es". */
  website: string;
  /** 1 is the most popular shop in its country. Drives check frequency and onboarding order. */
  rank: number;
  /** True when at least one source could not be read and coverage is thinner than usual. */
  limitedCoverage?: boolean;
  /** What has been seen of the shop's sales so far. Absent until its first promotion is recorded. */
  history?: ShopHistory;
}

/**
 * A shop's sales over the year, from what the sourcing engine itself saw.
 * It starts empty and fills in month by month: nothing in it is a guess.
 */
export interface ShopHistory {
  /** The day the shop's first promotion was recorded: YYYY-MM-DD. */
  since: string;
  /**
   * Twelve numbers, January first: the biggest percentage off that was seen
   * running in that month, in any year. 0 for a month with none.
   */
  biggest: number[];
}

/**
 * The headline of a promotion. Only what the shop itself claimed: "up to" stays
 * "up to" and a missing value stays missing.
 */
export type Discount =
  | { kind: 'percent'; value: number; upTo: boolean; extra: boolean }
  | { kind: 'amount'; value: number; currency: Currency; upTo: boolean; extra: boolean }
  | { kind: 'multi_buy'; buy: number; pay: number }
  | { kind: 'free_delivery' }
  | { kind: 'gift' };

export interface Conditions {
  minSpend?: { value: number; currency: Currency };
  /** Brands or lines that are left out, in the shop's own words. */
  excludes?: string;
  newCustomersOnly?: boolean;
  membersOnly?: boolean;
  appOnly?: boolean;
  oneUse?: boolean;
  cannotCombine?: boolean;
}

export interface PromotionSource {
  kind: SourceKind;
  /** Link to the original announcement. */
  url: string;
  seenAt: string;
}

export type PromotionStatus = 'live' | 'upcoming' | 'expired' | 'hidden';

export interface Promotion {
  id: string;
  shopId: string;
  country: CountryCode;
  type: PromotionType;
  /** What the offer applies to, in the shop's own language: "Selected make-up". */
  title: string;
  discount: Discount | null;
  /** The promo code, when there is one. */
  code: string | null;
  /** false means "no code needed". null means the system could not tell. */
  codeRequired: boolean | null;
  /** ISO timestamp. null when the start was not announced (already running when found). */
  startsAt: string | null;
  /** ISO timestamp. null means "end date not announced", never a guess. */
  endsAt: string | null;
  conditions: Conditions;
  channels: Channel[];
  categories: Category[];
  /** Where "Shop now" goes. A tracking link when the shop is on a partner network. */
  url: string;
  sources: PromotionSource[];
  /** From a partner feed, or confirmed by two independent sources. */
  verified: boolean;
  firstSeenAt: string;
  lastCheckedAt: string;
  status: PromotionStatus;
  /** Set after two users reported that it did not work. */
  mayNotWork: boolean;
}

export type CalendarEventKind =
  /** Dates fixed by law or by an official body. */
  | 'official'
  /** A retail date that is the same every year, such as Black Friday. */
  | 'fixed'
  /** Projected from past years. Shown outlined and labelled "expected". */
  | 'expected';

export interface CalendarEvent {
  id: string;
  country: CountryCode;
  /** Key into the app's translations: "winter_sales", "black_friday". */
  key: string;
  kind: CalendarEventKind;
  /** YYYY-MM-DD in the country's own calendar. */
  startsOn: string;
  endsOn: string | null;
  /** Regions the date applies to, when it is not national. */
  regions?: string[];
  /** Where the date comes from. */
  sourceUrl?: string;
}

/** Everything the app needs for one country, published as one document. */
export interface CountryFeed {
  version: 1;
  country: CountryCode;
  generatedAt: string;
  shops: Shop[];
  promotions: Promotion[];
  events: CalendarEvent[];
}
