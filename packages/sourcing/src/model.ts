import type {
  CalendarEvent,
  Category,
  Channel,
  Conditions,
  CountryCode,
  Discount,
  Promotion,
  PromotionSource,
  PromotionType,
  SourceKind,
} from '@whensale/core';

/** A promotion as one source reported it, before any checks. */
export interface Candidate {
  shopId: string;
  country: CountryCode;
  type: PromotionType;
  title: string;
  discount: Discount | null;
  code: string | null;
  codeRequired: boolean | null;
  startsAt: string | null;
  endsAt: string | null;
  conditions: Conditions;
  channels: Channel[];
  categories: Category[];
  /** The shop's own page for the offer. This is the link that gets checked. */
  url: string;
  /** A partner tracking link for the same page. Never fetched, so no click is faked. */
  trackingUrl?: string;
  source: PromotionSource;
  /**
   * Set for promotions read by AI: the exact words on the page that state the
   * offer, and the page text they must be found in.
   */
  grounding?: { evidence: string; pageText: string };
}

export interface StoredPromotion extends Promotion {
  /** Identity across runs and sources: shop, discount and code. */
  key: string;
  /** Checks in a row in which no source showed this promotion any more. */
  misses: number;
  /** Ids of users who said it did not work. Distinct users only. */
  failedReports: string[];
  workedReports: number;
  /** A push may go out only for promotions from a partner feed or seen by two sources. */
  pushEligible: boolean;
  /** Set when user reports asked for a fresh look on the next run. */
  recheck?: boolean;
  /** The dates each source gave, so a disagreement can clear up later. */
  dates: Partial<Record<SourceKind, { startsAt: string | null; endsAt: string | null }>>;
}

/** A candidate that failed a check and waits for another try. Dropped after three. */
export interface PendingCandidate {
  key: string;
  candidate: Candidate;
  attempts: number;
  lastReason: string;
  nextTryAt: string;
}

export interface PageState {
  /** Hash of the page text at the last successful read. */
  hash: string | null;
  checkedAt: string;
  /** Keys of the promotions that were read from this page. */
  promotionKeys: string[];
  /** Reads in a row in which the two AI passes disagreed. */
  disagreements: number;
  /** The reading rules and the shop's categories at the last read. A page is read again when they change. */
  rules?: string;
}

export interface SourceHealth {
  lastSuccessAt: string | null;
  lastTriedAt: string | null;
  consecutiveFailures: number;
}

export interface ShopConfig {
  /** Sale and offers pages found on the shop's site. */
  salePages?: string[];
  /** Extra domains the shop sends its newsletter from, when they differ from its website. */
  newsletterSenders?: string[];
  /** The shop's advertiser id on Awin, once its programme is joined. */
  awinAdvertiserId?: number;
}

/** A text whose two readings were asked for at the batch price and have not come back yet. */
export interface PendingReading {
  id: string;
  shopId: string;
  /** The page, or the shop's home page for a newsletter. */
  url: string;
  text: string;
  /** The day the text speaks from, in the shop's country. */
  today: string;
  createdAt: string;
  /** The batch it went out in. None while it waits to be handed over. */
  batchId?: string;
  /** What its readings were reckoned to cost when they were asked for. The bill replaces it. */
  reservedUsd: number;
  /** Set for a web page: what the page looked like, and whether the whole shop was fetched on that visit. */
  page?: { hash: string; rules: string; wholeShop: boolean };
  /** Set for a newsletter. */
  email?: { mark: string; receivedAt: string };
}

/** Everything the engine remembers for one country between runs. */
export interface CountryState {
  version: 1;
  country: CountryCode;
  promotions: Record<string, StoredPromotion>;
  pending: Record<string, PendingCandidate>;
  pages: Record<string, PageState>;
  health: Record<string, Partial<Record<SourceKind, SourceHealth>>>;
  shopConfig: Record<string, ShopConfig>;
  events: CalendarEvent[];
  /** Newsletter emails already dealt with, by a hash of their id, with the time each arrived. */
  emails?: Record<string, string>;
  /** Texts handed to the readers at the batch price, until their readings are back. */
  readings?: Record<string, PendingReading>;
}

/** What the AI reading has cost so far on one UTC day, across every country. */
export interface DailyBudget {
  day: string;
  spentUsd: number;
}

export function emptyState(country: CountryCode): CountryState {
  return {
    version: 1,
    country,
    promotions: {},
    pending: {},
    pages: {},
    health: {},
    shopConfig: {},
    events: [],
  };
}

export interface RunReport {
  country: CountryCode;
  startedAt: string;
  shopsChecked: number;
  /** Shops that were due but left for a later pass: the pass was full, or it was asked to stop. */
  shopsLeft: number;
  pagesFetched: number;
  pagesUnchanged: number;
  pagesBlockedByRobots: number;
  /** Emails of the last days that the inbox holds for this country, the ones dealt with in earlier runs included. */
  emailsFound: number;
  /** Newsletter emails read by AI in this run. */
  emailsRead: number;
  /** Newsletter emails left unread: no shop matched, not confirmed as genuine, or meant for another country. */
  emailsSkipped: number;
  sourceFailures: number;
  candidates: number;
  published: number;
  refreshed: number;
  waitingForRetry: number;
  dropped: { key: string; reason: string }[];
  disagreements: number;
  expired: number;
  aiCalls: number;
  /** Third readings taken by the stronger model to settle a page. */
  refereeCalls: number;
  /** Texts whose readings were asked for at the batch price and are not back yet. */
  readingsWaiting: number;
  aiCostUsd: number;
  budgetExhausted: boolean;
  /** The AI reader could not be used at all (a wrong key, no credit), so the reading stopped early. */
  readerUnavailable: boolean;
}
