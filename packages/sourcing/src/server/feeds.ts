import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import path from 'node:path';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { COUNTRIES } from '@whensale/core';
import { readRegistration, readToken, type DeviceBook } from '../alerts/devices';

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
  /** The phones that asked for alerts. Left out, the server takes no registrations. */
  devices?: DeviceBook;
  now?: () => Date;
}

/** The most a registration may weigh. A thousand followed shops fit several times over. */
const MOST_BODY_BYTES = 64 * 1024;
/** One address may register this often in ten minutes. The app does so a handful of times a day. */
const MOST_WRITES = 40;
const WRITES_WINDOW_MS = 10 * 60_000;

/** Reads a small JSON body. Null when it is too large or not JSON. */
async function readBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).byteLength;
    if (size > MOST_BODY_BYTES) return null;
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } catch {
    return null;
  }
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
  // Registrations are another matter: a page in a browser cannot send one,
  // because the server never answers the question a browser asks first.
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
 * `GET /health`. It only ever reads the country feed files. Nothing can be
 * listed or reached outside them.
 *
 * With a device book it also takes a phone's wish for alerts, `PUT /devices`,
 * and its withdrawal, `DELETE /devices`. Nothing about a phone is ever given out.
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

  const writes = new Map<string, { count: number; since: number }>();
  /** True when this address has written too often lately. */
  function tooMany(request: IncomingMessage, at: number): boolean {
    // Behind a host's proxy the caller is the first address of the forwarding header.
    const forwarded = String(request.headers['x-forwarded-for'] ?? '').split(',')[0]!.trim();
    const from = forwarded || request.socket.remoteAddress || 'unknown';
    if (writes.size > 50_000) writes.clear();
    const seen = writes.get(from);
    if (!seen || at - seen.since > WRITES_WINDOW_MS) {
      writes.set(from, { count: 1, since: at });
      return false;
    }
    seen.count += 1;
    return seen.count > MOST_WRITES;
  }

  async function handleDevices(request: IncomingMessage, response: ServerResponse, book: DeviceBook): Promise<void> {
    if (request.method !== 'PUT' && request.method !== 'DELETE') {
      sendJson(response, 405, { error: 'method_not_allowed' }, { allow: 'PUT, DELETE' });
      return;
    }
    const now = options.now?.() ?? new Date();
    if (tooMany(request, now.getTime())) {
      sendJson(response, 429, { error: 'too_many_requests' }, { 'retry-after': 600 });
      return;
    }
    if (Number(request.headers['content-length'] ?? 0) > MOST_BODY_BYTES) {
      sendJson(response, 413, { error: 'too_large' }, { connection: 'close' });
      return;
    }
    const body = await readBody(request);
    if (request.method === 'DELETE') {
      const token = readToken(body);
      if (!token) {
        sendJson(response, 400, { error: 'bad_request' });
        return;
      }
      book.remove(token);
    } else {
      const registration = readRegistration(body);
      if (!registration) {
        sendJson(response, 400, { error: 'bad_request' });
        return;
      }
      if (!book.register(registration, now)) {
        sendJson(response, 503, { error: 'full' }, { 'retry-after': 86_400 });
        return;
      }
    }
    await book.save();
    send(response, 204, { 'cache-control': 'no-store' });
  }

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    // Only the path counts. A query string is ignored, and nothing is decoded.
    const pathname = (request.url ?? '/').split('?')[0]!;
    if (pathname === '/devices' && options.devices) {
      await handleDevices(request, response, options.devices);
      return;
    }

    const head = request.method === 'HEAD';
    if (request.method !== 'GET' && !head) {
      sendJson(response, 405, { error: 'method_not_allowed' }, { allow: 'GET, HEAD' });
      return;
    }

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
