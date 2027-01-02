import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { request, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { shopsForCountry } from '@whensale/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyState } from './model';
import { runCountry } from './pipeline';
import { createFeedServer, type ServerStatus } from './server/feeds';
import { startSchedule } from './server/schedule';
import { FileStore } from './store/file';
import { FakeExtractor, FakeFetcher, extracted } from './testing';

const status: ServerStatus = { startedAt: '2026-12-23T09:00:00.000Z', running: false, lastFinishedAt: null, lastFailed: [] };

describe('serving the feeds', () => {
  let folder: string;
  let base: string;
  let close: () => Promise<void>;

  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'whensale-test-'));
    await mkdir(path.join(folder, 'feed'));
    const server = createFeedServer({ feedDir: path.join(folder, 'feed'), status: () => status });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    close = () => new Promise((resolve) => server.close(() => resolve()));
  });

  afterEach(async () => {
    await close();
    await rm(folder, { recursive: true, force: true });
  });

  const publish = (country: string, body: unknown) =>
    writeFile(path.join(folder, 'feed', `${country}.json`), JSON.stringify(body));

  /** A request exactly as written: nothing tidies the address or unpacks the answer on the way. */
  const raw = (address: string, headers: Record<string, string> = {}) =>
    new Promise<{ status: number; headers: IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
      const outgoing = request(`${base}`, { path: address, headers }, (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () =>
          resolve({ status: response.statusCode ?? 0, headers: response.headers, body: Buffer.concat(chunks) }),
        );
      });
      outgoing.on('error', reject);
      outgoing.end();
    });

  it('serves a country feed, compressed when asked, and says how long it may be kept', async () => {
    await publish('es', { version: 1, country: 'ES', promotions: ['a'.repeat(2000)] });

    const response = await fetch(`${base}/feed/es.json`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('cache-control')).toBe('public, max-age=300');
    expect((await response.json()).country).toBe('ES');

    const packed = await raw('/feed/es.json', { 'accept-encoding': 'gzip, br' });
    expect(packed.headers['content-encoding']).toBe('gzip');
    expect(packed.headers.vary).toBe('accept-encoding');
    expect(packed.body.byteLength).toBeLessThan(500);
    expect(JSON.parse(gunzipSync(packed.body).toString()).country).toBe('ES');

    const plain = await raw('/feed/es.json');
    expect(plain.headers['content-encoding']).toBeUndefined();
    expect(plain.body.byteLength).toBeGreaterThan(2000);
    expect(plain.headers.etag).toBe(packed.headers.etag);
  });

  it('sends nothing again when the phone already has this version, and the new one when it changed', async () => {
    await publish('fr', { version: 1, country: 'FR', promotions: [] });
    const first = await fetch(`${base}/feed/fr.json`);
    const etag = first.headers.get('etag')!;
    expect(etag).toMatch(/^".+"$/);

    const again = await fetch(`${base}/feed/fr.json`, { headers: { 'if-none-match': etag } });
    expect(again.status).toBe(304);
    expect(await again.text()).toBe('');

    await publish('fr', { version: 1, country: 'FR', promotions: ['new'] });
    const changed = await fetch(`${base}/feed/fr.json`, { headers: { 'if-none-match': etag } });
    expect(changed.status).toBe(200);
    expect((await changed.json()).promotions).toEqual(['new']);
  });

  it('asks to come back later while a country has no feed yet', async () => {
    const response = await fetch(`${base}/feed/it.json`);
    expect(response.status).toBe(503);
    expect(response.headers.get('retry-after')).toBe('300');
  });

  it('reaches the country feed files and nothing else', async () => {
    await publish('es', { version: 1, country: 'ES' });
    await mkdir(path.join(folder, 'state'));
    await writeFile(path.join(folder, 'state', 'es.json'), '{"private":true}');
    await writeFile(path.join(folder, 'feed', 'pt.json'), '{}');
    await symlink(path.join(folder, 'state', 'es.json'), path.join(folder, 'feed', 'secret.json'));

    for (const address of [
      '/',
      '/feed',
      '/feed/',
      '/feed/pt.json',
      '/feed/secret.json',
      '/feed/ES.json',
      '/feed/es.json/',
      '/feed/../state/es.json',
      '/feed/..%2Fstate%2Fes.json',
      '/feed/%2e%2e/state/es.json',
      '/feed/es.json%00',
      '/state/es.json',
      '//feed/es.json',
    ]) {
      const response = await raw(address);
      expect(response.status, address).toBe(404);
      expect(response.body.toString(), address).not.toContain('private');
    }
    // A query string changes nothing.
    expect((await raw('/feed/es.json?x=../state/es.json')).status).toBe(200);
  });

  it('takes no writes', async () => {
    await publish('es', { version: 1, country: 'ES' });
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      const response = await fetch(`${base}/feed/es.json`, { method, body: method === 'DELETE' ? undefined : '{}' });
      expect(response.status, method).toBe(405);
    }
    expect((await (await fetch(`${base}/feed/es.json`)).json()).country).toBe('ES');
  });

  it('answers the health check before anything has run', async () => {
    const response = await fetch(`${base}/health`);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ ok: true, running: false, lastFinishedAt: null });
  });

  it('answers a HEAD request without a body', async () => {
    await publish('gb', { version: 1, country: 'GB' });
    const response = await fetch(`${base}/feed/gb.json`, { method: 'HEAD' });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('');
  });

  it('serves what the engine itself publishes', async () => {
    const store = new FileStore(folder);
    const result = await runCountry({
      country: 'US',
      now: new Date('2026-12-22T12:00:00Z'),
      shops: shopsForCountry('US').slice(0, 2),
      state: emptyState('US'),
      fetcher: new FakeFetcher(),
    });
    await store.publish(result.feed);
    const feed = await (await fetch(`${base}/feed/us.json`)).json();
    expect(feed).toMatchObject({ version: 1, country: 'US' });
    expect(feed.shops).toHaveLength(2);
  });
});

describe('the schedule', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('runs soon after the start and then at the pace it was given', async () => {
    let runs = 0;
    const schedule = startSchedule({ everyMinutes: 60, firstAfterMs: 1_000, task: async () => void (runs += 1) });
    await vi.advanceTimersByTimeAsync(999);
    expect(runs).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(runs).toBe(1);
    await vi.advanceTimersByTimeAsync(3 * 60 * 60_000);
    expect(runs).toBe(4);
    await schedule.stop();
    await vi.advanceTimersByTimeAsync(3 * 60 * 60_000);
    expect(runs).toBe(4);
  });

  it('never starts a run while the last one is still going', async () => {
    let going = 0;
    let most = 0;
    let runs = 0;
    const schedule = startSchedule({
      everyMinutes: 60,
      firstAfterMs: 0,
      async task() {
        going += 1;
        most = Math.max(most, going);
        runs += 1;
        // Longer than two turns.
        await new Promise((resolve) => setTimeout(resolve, 150 * 60_000));
        going -= 1;
      },
    });
    await vi.advanceTimersByTimeAsync(10 * 60 * 60_000);
    expect(most).toBe(1);
    expect(runs).toBe(4);
    expect(schedule.running()).toBe(true);
    const stopped = schedule.stop();
    await vi.advanceTimersByTimeAsync(150 * 60_000);
    await stopped;
    expect(schedule.running()).toBe(false);
  });

  it('keeps going after a run that fails', async () => {
    const errors: unknown[] = [];
    let runs = 0;
    const schedule = startSchedule({
      everyMinutes: 60,
      firstAfterMs: 0,
      async task() {
        runs += 1;
        if (runs === 1) throw new Error('the inbox was down');
      },
      onError: (error) => errors.push(error),
    });
    await vi.advanceTimersByTimeAsync(2 * 60 * 60_000);
    expect(runs).toBe(3);
    expect(errors).toHaveLength(1);
    await schedule.stop();
  });
});

describe('spending', () => {
  it('is reported as it happens, so a run that is cut short cannot hide it', async () => {
    const sephora = shopsForCountry('ES').find((shop) => shop.id === 'sephora-es')!;
    const fetcher = new FakeFetcher({ 'https://sephora.es': '<html><body><h1>20% off everything</h1></body></html>' });
    const noted: number[] = [];
    const result = await runCountry({
      country: 'ES',
      now: new Date('2026-12-22T12:00:00Z'),
      shops: [sephora],
      state: emptyState('ES'),
      fetcher,
      extractor: new FakeExtractor(() => [extracted()]),
      onSpend: (budget) => noted.push(budget.spentUsd),
    });
    expect(noted.length).toBeGreaterThan(0);
    expect(noted.at(-1)).toBeCloseTo(result.budget.spentUsd);
    expect(result.budget.spentUsd).toBeGreaterThan(0);
  });
});
