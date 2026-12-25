import type { FetchResult, Fetcher } from './ports';

export const DEFAULT_USER_AGENT = 'WhenSaleBot/0.1 (+https://whensale.net/support)';

const MAX_BYTES = 3_000_000;

/** Plain HTTP with a named crawler, a time limit and a size limit. */
export class HttpFetcher implements Fetcher {
  constructor(
    private readonly userAgent = process.env.WHENSALE_USER_AGENT ?? DEFAULT_USER_AGENT,
    private readonly timeoutMs = 20_000,
  ) {}

  get(url: string, headers: Record<string, string> = {}): Promise<FetchResult> {
    return this.request(url, { method: 'GET', headers });
  }

  postJson(url: string, body: unknown, headers: Record<string, string> = {}): Promise<FetchResult> {
    return this.request(url, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...headers },
    });
  }

  private async request(url: string, init: RequestInit): Promise<FetchResult> {
    const response = await fetch(url, {
      ...init,
      redirect: 'follow',
      signal: AbortSignal.timeout(this.timeoutMs),
      headers: {
        'user-agent': this.userAgent,
        accept: 'text/html,application/json;q=0.9,*/*;q=0.5',
        ...(init.headers as Record<string, string> | undefined),
      },
    });
    const buffer = await response.arrayBuffer();
    const text = new TextDecoder().decode(buffer.slice(0, MAX_BYTES));
    return { ok: response.ok, status: response.status, url: response.url || url, text };
  }
}
