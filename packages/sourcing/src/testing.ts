import type {
  ExtractedPromotion,
  ExtractionRequest,
  ExtractionResult,
  Extractor,
  FetchResult,
  Fetcher,
  Mailbox,
  NewsletterEmail,
} from './ports';

/** A pretend internet for tests: a map from address to page. */
export class FakeFetcher implements Fetcher {
  readonly requested: string[] = [];
  /** The headers sent with each get, by address. */
  readonly sent: Record<string, Record<string, string>> = {};
  readonly posts: { url: string; body: unknown }[] = [];

  constructor(public pages: Record<string, string | { status: number; text?: string }> = {}) {}

  async get(url: string, headers: Record<string, string> = {}): Promise<FetchResult> {
    this.requested.push(url);
    this.sent[url] = headers;
    const page = this.pages[url];
    if (page === undefined) return { ok: false, status: 404, url, text: '' };
    if (typeof page === 'string') return { ok: true, status: 200, url, text: page };
    return { ok: page.status < 400, status: page.status, url, text: page.text ?? '' };
  }

  async postJson(url: string, body: unknown): Promise<FetchResult> {
    this.posts.push({ url, body });
    const page = this.pages[`POST ${url}`];
    if (page === undefined) return { ok: false, status: 404, url, text: '' };
    if (typeof page === 'string') return { ok: true, status: 200, url, text: page };
    return { ok: page.status < 400, status: page.status, url, text: page.text ?? '' };
  }
}

export function extracted(partial: Partial<ExtractedPromotion> = {}): ExtractedPromotion {
  return {
    title: 'Everything',
    type: 'sale',
    discountKind: 'percent',
    discountValue: 20,
    upTo: false,
    extraOnSale: false,
    multiBuy: null,
    code: null,
    codeRequired: null,
    startsOn: null,
    endsOn: null,
    minSpend: null,
    excludes: null,
    newCustomersOnly: false,
    membersOnly: false,
    appOnly: false,
    alsoInStore: false,
    categories: [],
    evidence: '20% off everything',
    ...partial,
  };
}

/** A pretend AI reader: answers each pass from a script keyed by page address. */
export class FakeExtractor implements Extractor {
  readonly calls: ExtractionRequest[] = [];

  constructor(
    public script: (request: ExtractionRequest) => ExtractedPromotion[],
    public costUsd = 0.01,
  ) {}

  async extract(request: ExtractionRequest): Promise<ExtractionResult> {
    this.calls.push(request);
    return { promotions: this.script(request), costUsd: this.costUsd };
  }
}

/** A pretend inbox. */
export class FakeMailbox implements Mailbox {
  constructor(public emails: NewsletterEmail[] = []) {}

  async receivedSince(since: Date): Promise<NewsletterEmail[]> {
    return this.emails.filter((email) => Date.parse(email.receivedAt) >= since.getTime());
  }
}

export function newsletter(partial: Partial<NewsletterEmail> = {}): NewsletterEmail {
  return {
    id: '<1@email.zara.com>',
    from: 'news@email.zara.com',
    to: ['news-es@example.com'],
    subject: 'Rebajas: hasta 50%',
    receivedAt: '2026-12-22T08:00:00.000Z',
    html: '<h1>Rebajas hasta 50% hasta el 27 de diciembre</h1>',
    text: null,
    authenticated: true,
    ...partial,
  };
}
