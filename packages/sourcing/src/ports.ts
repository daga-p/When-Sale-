import type { Shop } from '@whensale/core';
import type { CountryState, DailyBudget } from './model';

export interface FetchResult {
  ok: boolean;
  status: number;
  /** The address after redirects. */
  url: string;
  text: string;
}

/**
 * How the engine reaches the outside world. The default is a plain HTTP fetch.
 * A real-browser rendering service can be swapped in for sites that need one.
 */
export interface Fetcher {
  get(url: string, headers?: Record<string, string>): Promise<FetchResult>;
  postJson(url: string, body: unknown, headers?: Record<string, string>): Promise<FetchResult>;
}

/** One promotion as the AI read it. Dates are local to the shop's country. */
export interface ExtractedPromotion {
  title: string;
  type:
    | 'sale'
    | 'flash'
    | 'code'
    | 'gift'
    | 'free_delivery'
    | 'multi_buy'
    | 'member'
    | 'student'
    | 'outlet';
  discountKind: 'percent' | 'amount' | 'multi_buy' | 'free_delivery' | 'gift' | 'none';
  discountValue: number | null;
  upTo: boolean;
  extraOnSale: boolean;
  multiBuy: { buy: number; pay: number } | null;
  code: string | null;
  codeRequired: boolean | null;
  /** "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm", or null when the page does not say. */
  startsOn: string | null;
  endsOn: string | null;
  minSpend: number | null;
  excludes: string | null;
  newCustomersOnly: boolean;
  membersOnly: boolean;
  appOnly: boolean;
  alsoInStore: boolean;
  categories: ('fashion' | 'beauty' | 'jewellery' | 'accessories' | 'home')[];
  /** The exact words on the page that state the offer. */
  evidence: string;
}

export interface ExtractionRequest {
  shop: Shop;
  url: string;
  text: string;
  /** Today's date in the shop's country, so "ends Sunday" can be resolved. */
  today: string;
  /**
   * Two independent readings are taken of every page. When they differ, or one
   * of them fails, a referee reading settles it.
   */
  pass: 'first' | 'second' | 'referee';
  /** Set when the text is one of the shop's emails and not a web page. */
  medium?: 'newsletter';
}

export interface ExtractionResult {
  promotions: ExtractedPromotion[];
  costUsd: number;
}

/** Reads promotions out of page text. Throws when no usable reading came back. */
export interface Extractor {
  extract(request: ExtractionRequest): Promise<ExtractionResult>;
}

/** What became of one request that was handed over for reading at the batch price. */
export type BatchOutcome =
  | { ok: true; promotions: ExtractedPromotion[]; costUsd: number }
  | { ok: false; reason: string; costUsd: number };

/**
 * Reads texts at the batch price: the requests are handed over together and
 * their readings are fetched later, usually within the hour. Half the cost of
 * asking one by one, for readings nobody is waiting on.
 */
export interface BatchExtractor {
  /** Roughly what one reading of this text will cost, to keep the daily cap before the bill is known. */
  estimateUsd(request: ExtractionRequest): number;
  /** Hands the requests over and returns the name of their batch. Each id is unique within it. */
  submit(requests: { id: string; request: ExtractionRequest }[]): Promise<string>;
  /**
   * The outcome of each request of a batch, by its id, or null while the batch
   * is still in the works. A batch that is not known any more gives no outcomes.
   */
  collect(batchId: string): Promise<Map<string, BatchOutcome> | null>;
}

/** Where each country's state, and the day's spending shared by all of them, is kept between runs. */
export interface Store {
  load(country: CountryState['country']): Promise<CountryState>;
  save(state: CountryState): Promise<void>;
  loadBudget(): Promise<DailyBudget>;
  saveBudget(budget: DailyBudget): Promise<void>;
}

export type Logger = (message: string) => void;

/** One email from a shop's newsletter, as the mailbox holds it. */
export interface NewsletterEmail {
  /** Stays the same however often the email is fetched. */
  id: string;
  /** The sender's address, lower case. */
  from: string;
  /** Every address the email was delivered to, lower case. */
  to: string[];
  subject: string;
  receivedAt: string;
  html: string | null;
  text: string | null;
  /**
   * True when the email's DKIM signature proves that it really comes from the
   * sender's domain. Anything else is not read.
   */
  authenticated: boolean;
  /** Why not, when it is not. */
  unproven?: Unproven;
}

/** Why an email is not proven to come from its sender. */
export interface Unproven {
  /** A reason that can be logged: it names at most the domains that signed the email. */
  why: string;
  /** True when the check itself failed, as on a DNS error, so the same email deserves another look. */
  retry: boolean;
}

/** The inbox that is signed up to the shops' newsletters. */
export interface Mailbox {
  /** Emails received on or after the given moment, in any order. */
  receivedSince(since: Date): Promise<NewsletterEmail[]>;
}
