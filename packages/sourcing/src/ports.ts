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
  get(url: string): Promise<FetchResult>;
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
  categories: ('fashion' | 'beauty' | 'jewellery' | 'accessories')[];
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
}

export interface ExtractionResult {
  promotions: ExtractedPromotion[];
  costUsd: number;
}

/** Reads promotions out of page text. Throws when no usable reading came back. */
export interface Extractor {
  extract(request: ExtractionRequest): Promise<ExtractionResult>;
}

/** Where each country's state, and the day's spending shared by all of them, is kept between runs. */
export interface Store {
  load(country: CountryState['country']): Promise<CountryState>;
  save(state: CountryState): Promise<void>;
  loadBudget(): Promise<DailyBudget>;
  saveBudget(budget: DailyBudget): Promise<void>;
}

export type Logger = (message: string) => void;
