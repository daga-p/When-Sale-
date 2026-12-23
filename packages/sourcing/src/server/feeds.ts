import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import path from 'node:path';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { COUNTRIES } from '@whensale/core';

const compress = promisify(gzip);

/** What the health address reports. Nothing in it is private. */
export interface ServerStatus {
  startedAt: string;
  running: boolean;
  lastFinishedAt: string | null;
  /** Countries whose last run failed outright. */
  lastFailed: string[];
}

export interface FeedServerOptions {
  /** The folder the engine publishes into: one `{cc}.json` per country. */
  feedDir: string;
  status: () => ServerStatus;
  /** How long a phone or a cache may keep a feed before asking again, in seconds. */
  maxAgeSeconds?: number;
}

interface Loaded {
  /** Size and time of the file this was read from. */
  stamp: string;
  etag: string;
  plain: Buffer;
  gzipped: Buffer;
}

const FEED_PATH = new RegExp(`^/feed/(${COUNTRIES.map((country) => country.toLowerCase()).join('|')})\\.json$`);

const COMMON_HEADERS = {
  'x-content-type-options': 'nosniff',
  // The feed is public and holds nothing personal, so any page may read it.
  'access-control-allow-origin': '*',
};

function send(response: ServerResponse, status: number, headers: Record<string, string | number>, body?: Buffer | string): void {
  response.writeHead(status, { ...COMMON_HEADERS, ...headers });
  response.end(body);
}

function sendJson(response: ServerResponse, status: number, value: unknown, headers: Record<string, string | number> = {}, head = false): void {
  const body = `${JSON.stringify(value)}\n`;
  send(
    response,
    status,
    { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body), 'cache-control': 'no-store', ...headers },
    head ? undefined : body,
  );
}

/**
 * Serves what the engine published: `GET /feed/es.json` and so on, and
 * `GET /health`. It only ever reads the five feed files. Nothing can be
 * written, listed or reached outside them.
 */
export function createFeedServer(options: FeedServerOptions): Server {
  const maxAge = options.maxAgeSeconds ?? 300;
  const loaded = new Map<string, Loaded>();

  async function load(country: string): Promise<Loaded | null> {
    const file = path.join(options.feedDir, `${country}.json`);
    let stamp: string;
    try {
      const info = await stat(file);
      stamp = `${info.size}-${info.mtimeMs}`;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
    const known = loaded.get(country);
    if (known?.stamp === stamp) return known;
    const plain = await readFile(file);
    const fresh: Loaded = {
      stamp,
      etag: `"${createHash('sha256').update(plain).digest('base64url').slice(0, 27)}"`,
      plain,
      gzipped: await compress(plain),
    };
    loaded.set(country, fresh);
    return fresh;
  }

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const head = request.method === 'HEAD';
    if (request.method !== 'GET' && !head) {
      sendJson(response, 405, { error: 'method_not_allowed' }, { allow: 'GET, HEAD' });
      return;
    }
    // Only the path counts. A query string is ignored, and nothing is decoded.
    const pathname = (request.url ?? '/').split('?')[0]!;

    if (pathname === '/health') {
      sendJson(response, 200, { ok: true, ...options.status() }, {}, head);
      return;
    }

    const country = FEED_PATH.exec(pathname)?.[1];
    if (!country) {
      sendJson(response, 404, { error: 'not_found' }, {}, head);
      return;
    }

    const feed = await load(country);
    if (!feed) {
      // The first run has not finished yet. The app keeps what it has and asks again.
      sendJson(response, 503, { error: 'not_ready' }, { 'retry-after': 300 }, head);
      return;
    }

    const headers = {
      etag: feed.etag,
      'cache-control': `public, max-age=${maxAge}`,
      vary: 'accept-encoding',
    };
    const asked = request.headers['if-none-match'];
    if (asked && asked.split(',').some((tag) => tag.trim().replace(/^W\//, '') === feed.etag)) {
      send(response, 304, headers);
      return;
    }
    const wantsGzip = /\bgzip\b/.test(String(request.headers['accept-encoding'] ?? ''));
    const body = wantsGzip ? feed.gzipped : feed.plain;
    send(
      response,
      200,
      {
        ...headers,
        'content-type': 'application/json; charset=utf-8',
        'content-length': body.byteLength,
        ...(wantsGzip ? { 'content-encoding': 'gzip' } : {}),
      },
      head ? undefined : body,
    );
  }

  const server = createServer((request, response) => {
    handle(request, response).catch(() => {
      if (response.headersSent) response.destroy();
      else sendJson(response, 500, { error: 'server_error' });
    });
  });
  // A slow or silent client must not hold a connection open for long.
  server.requestTimeout = 15_000;
  server.headersTimeout = 10_000;
  return server;
}
