import { mkdtemp, readFile, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ALL_ALERTS, shopsForCountry, type CountryFeed, type Promotion } from '@whensale/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DeviceBook, readRegistration, type Registration } from './alerts/devices';
import { expoPush, type PushMessage, type PushReceipt, type PushService, type PushTicket } from './alerts/push';
import { isQuietHour, sendAlerts } from './alerts/send';
import { alertMessage } from './alerts/words';
import { createFeedServer } from './server/feeds';

const [zara, mango, sephora] = shopsForCountry('ES');
const TOKEN = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]';
const OTHER = 'ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]';

function promo(partial: Partial<Promotion> & Pick<Promotion, 'id' | 'shopId'>): Promotion {
  return {
    country: 'ES',
    type: 'sale',
    title: 'Winter sale',
    discount: { kind: 'percent', value: 40, upTo: true, extra: false },
    code: null,
    codeRequired: false,
    startsAt: null,
    endsAt: null,
    conditions: {},
    channels: ['online'],
    categories: ['fashion'],
    url: 'https://example.com',
    sources: [],
    verified: false,
    firstSeenAt: '2026-12-22T10:30:00Z',
    lastCheckedAt: '2026-12-22T10:30:00Z',
    status: 'live',
    mayNotWork: false,
    ...partial,
  };
}

const feedOf = (promotions: Promotion[]) => async () =>
  ({ version: 1, country: 'ES', promotions }) as unknown as CountryFeed;

function registration(partial: Partial<Registration> = {}): Registration {
  return {
    token: TOKEN,
    country: 'ES',
    language: 'en',
    timeZone: 'Europe/Madrid',
    followed: [zara!.id, mango!.id, sephora!.id],
    alerts: ALL_ALERTS,
    ...partial,
  };
}

/** A push service that remembers what it was handed. */
class FakePush implements PushService {
  sent: PushMessage[] = [];
  down = false;
  answer: (message: PushMessage) => PushTicket = (message) => ({
    status: 'ok',
    id: `ticket-${message.to}-${this.sent.length}`,
  });
  known: Record<string, PushReceipt> = {};

  async send(messages: readonly PushMessage[]): Promise<PushTicket[]> {
    if (this.down) throw new Error('down');
    return messages.map((message) => {
      this.sent.push(message);
      return this.answer(message);
    });
  }

  async receipts(ids: readonly string[]): Promise<Record<string, PushReceipt>> {
    return Object.fromEntries(ids.filter((id) => this.known[id]).map((id) => [id, this.known[id]!]));
  }
}

const at = (iso: string) => new Date(iso);

describe('reading a registration', () => {
  it('keeps what the app sends and nothing else', () => {
    const read = readRegistration({
      token: TOKEN,
      country: 'ES',
      language: 'es',
      timeZone: 'Europe/Madrid',
      followed: [zara!.id, 'not-a-shop', zara!.id, 7],
      alerts: { saleStarts: true, endingSoon: 'yes', newCode: false },
      name: 'someone',
    });
    expect(read).toEqual({
      token: TOKEN,
      country: 'ES',
      language: 'es',
      timeZone: 'Europe/Madrid',
      followed: [zara!.id],
      alerts: { saleStarts: true, endingSoon: false, newCode: false },
    });
  });

  it('turns away anything that is not a registration', () => {
    const good = { token: TOKEN, country: 'ES', language: 'es', followed: [], alerts: {} };
    expect(readRegistration(good)).not.toBeNull();
    expect(readRegistration({ ...good, token: 'https://example.com/hook' })).toBeNull();
    expect(readRegistration({ ...good, country: 'DE' })).toBeNull();
    expect(readRegistration({ ...good, language: 'de' })).toBeNull();
    expect(readRegistration({ ...good, followed: 'all' })).toBeNull();
    expect(readRegistration(null)).toBeNull();
    expect(readRegistration('x')).toBeNull();
  });

  it('falls back to the country’s own clock for a time zone it does not know', () => {
    const read = readRegistration({
      token: TOKEN,
      country: 'GB',
      language: 'en',
      timeZone: 'Mars/Olympus',
      followed: [],
      alerts: {},
    });
    expect(read?.timeZone).toBe('Europe/London');
  });
});

describe('sending alerts', () => {
  let book: DeviceBook;
  let push: FakePush;

  beforeEach(() => {
    book = new DeviceBook();
    push = new FakePush();
  });

  it('sends one notification for a new sale at a followed shop, and only once', async () => {
    book.register(registration(), at('2026-12-22T10:00:00Z'));
    const feed = feedOf([promo({ id: 'p1', shopId: zara!.id, endsAt: '2026-12-31T22:59:00Z' })]);

    const first = await sendAlerts({ book, feed, push, now: at('2026-12-22T11:00:00Z') });
    expect(first).toMatchObject({ phones: 1, sent: 1, waiting: 0 });
    expect(push.sent).toEqual([
      {
        to: TOKEN,
        title: `${zara!.name}: up to −40%`,
        body: 'Winter sale · Ends 31 December',
        data: { url: '/promo/p1' },
        sound: 'default',
        ttl: 43200,
      },
    ]);

    await sendAlerts({ book, feed, push, now: at('2026-12-22T15:00:00Z') });
    expect(push.sent).toHaveLength(1);
  });

  it('owes a new phone nothing from before it registered', async () => {
    book.register(registration(), at('2026-12-22T10:45:00Z'));
    await sendAlerts({
      book,
      feed: feedOf([promo({ id: 'p1', shopId: zara!.id })]),
      push,
      now: at('2026-12-22T11:00:00Z'),
    });
    expect(push.sent).toEqual([]);
  });

  it('holds what comes up at night and tells it together in the morning', async () => {
    book.register(registration(), at('2026-12-22T20:00:00Z'));
    const feed = feedOf([
      promo({ id: 'p1', shopId: zara!.id, firstSeenAt: '2026-12-22T23:10:00Z' }),
      promo({ id: 'p2', shopId: mango!.id, firstSeenAt: '2026-12-23T01:10:00Z' }),
    ]);

    // 01:30 in Madrid.
    const night = await sendAlerts({ book, feed, push, now: at('2026-12-23T00:30:00Z') });
    expect(night).toMatchObject({ sent: 0, waiting: 1 });
    expect(push.sent).toEqual([]);

    // 08:30 in Madrid.
    const morning = await sendAlerts({ book, feed, push, now: at('2026-12-23T07:30:00Z') });
    expect(morning).toMatchObject({ sent: 1, waiting: 0 });
    expect(push.sent).toHaveLength(1);
    expect(push.sent[0]).toMatchObject({
      title: '2 new things at your shops',
      body: `${mango!.name} and ${zara!.name}`,
      data: { url: '/alerts' },
    });
  });

  it('leaves three hours between two notifications', async () => {
    book.register(registration(), at('2026-12-22T09:00:00Z'));
    const promotions = [promo({ id: 'p1', shopId: zara!.id, firstSeenAt: '2026-12-22T09:30:00Z' })];
    await sendAlerts({ book, feed: feedOf(promotions), push, now: at('2026-12-22T10:00:00Z') });
    expect(push.sent).toHaveLength(1);

    promotions.push(promo({ id: 'p2', shopId: mango!.id, firstSeenAt: '2026-12-22T10:30:00Z' }));
    const soon = await sendAlerts({ book, feed: feedOf(promotions), push, now: at('2026-12-22T11:00:00Z') });
    expect(soon).toMatchObject({ sent: 0, waiting: 1 });

    await sendAlerts({ book, feed: feedOf(promotions), push, now: at('2026-12-22T13:00:00Z') });
    expect(push.sent).toHaveLength(2);
    expect(push.sent[1]!.data.url).toBe('/promo/p2');
  });

  it('respects the switches and the followed shops', async () => {
    book.register(
      registration({ followed: [mango!.id], alerts: { saleStarts: false, endingSoon: true, newCode: true } }),
      at('2026-12-22T10:00:00Z'),
    );
    const feed = feedOf([
      promo({ id: 'sale', shopId: mango!.id }),
      promo({ id: 'elsewhere', shopId: sephora!.id, type: 'code', code: 'GLOW' }),
      promo({
        id: 'code',
        shopId: mango!.id,
        type: 'code',
        code: 'MNG10',
        discount: { kind: 'percent', value: 10, upTo: false, extra: true },
      }),
    ]);
    await sendAlerts({ book, feed, push, now: at('2026-12-22T11:00:00Z') });
    expect(push.sent).toHaveLength(1);
    expect(push.sent[0]).toMatchObject({
      title: `New code at ${mango!.name}: MNG10`,
      body: 'extra −10% · Winter sale',
    });
  });

  it('can be held to confirmed promotions', async () => {
    book.register(registration(), at('2026-12-22T10:00:00Z'));
    const feed = feedOf([promo({ id: 'p1', shopId: zara!.id })]);
    const report = await sendAlerts({ book, feed, push, now: at('2026-12-22T11:00:00Z'), verifiedOnly: true });
    expect(report.sent).toBe(0);
  });

  it('keeps a phone owed when the push service cannot be reached', async () => {
    book.register(registration(), at('2026-12-22T10:00:00Z'));
    const feed = feedOf([promo({ id: 'p1', shopId: zara!.id })]);
    push.down = true;
    expect(await sendAlerts({ book, feed, push, now: at('2026-12-22T11:00:00Z') })).toMatchObject({
      sent: 0,
      failed: 1,
    });
    push.down = false;
    expect(await sendAlerts({ book, feed, push, now: at('2026-12-22T12:00:00Z') })).toMatchObject({ sent: 1 });
  });

  it('lets go of a phone the app is gone from, at once or when the receipt says so', async () => {
    book.register(registration(), at('2026-12-22T10:00:00Z'));
    book.register(registration({ token: OTHER }), at('2026-12-22T10:00:00Z'));
    const feed = feedOf([promo({ id: 'p1', shopId: zara!.id })]);
    push.answer = (message) =>
      message.to === TOKEN
        ? { status: 'error', details: { error: 'DeviceNotRegistered' } }
        : { status: 'ok', id: 'ticket-other' };

    expect(await sendAlerts({ book, feed, push, now: at('2026-12-22T11:00:00Z') })).toMatchObject({
      sent: 1,
      gone: 1,
      phones: 1,
    });

    push.known = { 'ticket-other': { status: 'error', details: { error: 'DeviceNotRegistered' } } };
    expect(await sendAlerts({ book, feed, push, now: at('2026-12-22T12:00:00Z') })).toMatchObject({
      gone: 1,
      phones: 0,
    });
  });

  it('forgets a phone that has not been heard from for half a year', async () => {
    book.register(registration(), at('2026-06-01T10:00:00Z'));
    const report = await sendAlerts({ book, feed: feedOf([]), push, now: at('2026-12-22T11:00:00Z') });
    expect(report).toMatchObject({ phones: 0, gone: 1 });
  });

  it('knows night from day in the phone’s own time zone', () => {
    expect(isQuietHour(at('2026-12-22T21:30:00Z'), 'Europe/Madrid')).toBe(true);
    expect(isQuietHour(at('2026-12-22T21:30:00Z'), 'America/New_York')).toBe(false);
    expect(isQuietHour(at('2026-12-22T07:30:00Z'), 'Europe/Madrid')).toBe(false);
    expect(isQuietHour(at('2026-12-22T06:30:00Z'), 'Europe/Madrid')).toBe(true);
  });
});

describe('the words of a notification', () => {
  const shops = new Map(shopsForCountry('ES').map((shop) => [shop.id, shop]));
  const event = (kind: 'sale_started' | 'new_code' | 'ending_soon', promotion: Promotion) => ({
    kind,
    promotion,
    at: promotion.firstSeenAt,
  });

  it('speaks the phone’s language', () => {
    const sale = promo({ id: 'p1', shopId: zara!.id, endsAt: '2026-12-31T22:59:00Z' });
    const reader = { country: 'ES' as const, timeZone: 'Europe/Madrid' };
    expect(alertMessage([event('sale_started', sale)], shops, { ...reader, language: 'es' })).toMatchObject({
      title: `${zara!.name}: hasta −40%`,
      body: 'Winter sale · Termina el 31 de diciembre',
    });
    expect(alertMessage([event('ending_soon', sale)], shops, { ...reader, language: 'fr' })?.title).toBe(
      `Dernier jour chez ${zara!.name} : jusqu’à −40%`,
    );
    expect(
      alertMessage([event('new_code', { ...sale, code: 'ZARA5' })], shops, { ...reader, language: 'it' })?.title,
    ).toBe(`Nuovo codice da ${zara!.name}: ZARA5`);
  });

  it('names three shops at most when there is a lot to tell', () => {
    const ids = shopsForCountry('ES').slice(0, 5);
    const events = ids.map((shop, index) => event('sale_started', promo({ id: `p${index}`, shopId: shop.id })));
    const message = alertMessage(events, shops, { country: 'ES', timeZone: 'Europe/Madrid', language: 'en' });
    expect(message).toEqual({
      title: '5 new things at your shops',
      body: `${ids[0]!.name}, ${ids[1]!.name}, ${ids[2]!.name} and 2 more`,
      url: '/alerts',
    });
  });
});

describe('the list of phones', () => {
  let folder: string;
  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'whensale-test-'));
  });
  afterEach(() => rm(folder, { recursive: true, force: true }));

  it('outlives a restart', async () => {
    const file = path.join(folder, 'state', 'devices.json');
    const book = new DeviceBook({ file });
    book.register(registration(), at('2026-12-22T10:00:00Z'));
    book.addTicket({ id: 't1', token: TOKEN, sentAt: '2026-12-22T10:00:00Z' });
    await book.save();

    const again = new DeviceBook({ file });
    await again.load();
    expect(again.all()).toEqual(book.all());
    expect(again.takeTickets(at('2026-12-22T11:00:00Z'))).toHaveLength(1);
  });

  it('keeps a phone’s place when it registers again, lets it go when every switch is off, and can be full', () => {
    const book = new DeviceBook({ most: 1 });
    expect(book.register(registration(), at('2026-12-22T10:00:00Z'))).toBe(true);
    book.settle(TOKEN, at('2026-12-22T11:00:00Z'), true);
    book.register(registration({ language: 'es' }), at('2026-12-22T12:00:00Z'));
    expect(book.all()[0]).toMatchObject({
      language: 'es',
      cursor: '2026-12-22T11:00:00.000Z',
      lastSentAt: '2026-12-22T11:00:00.000Z',
    });

    expect(book.register(registration({ token: OTHER }), at('2026-12-22T12:00:00Z'))).toBe(false);

    book.register(
      registration({ alerts: { saleStarts: false, endingSoon: false, newCode: false } }),
      at('2026-12-22T13:00:00Z'),
    );
    expect(book.size).toBe(0);
  });
});

describe('registering over the network', () => {
  let folder: string;
  let base: string;
  let book: DeviceBook;
  let close: () => Promise<void>;

  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'whensale-test-'));
    book = new DeviceBook({ file: path.join(folder, 'devices.json') });
    const server = createFeedServer({
      feedDir: folder,
      status: () => ({ startedAt: '', running: false, lastFinishedAt: null, lastFailed: [] }),
      devices: book,
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    close = () => new Promise((resolve) => server.close(() => resolve()));
  });

  afterEach(async () => {
    await close();
    await rm(folder, { recursive: true, force: true });
  });

  const call = (method: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}/devices`, { method, body: typeof body === 'string' ? body : JSON.stringify(body), headers });

  it('takes a phone on, writes it down, and lets it go again', async () => {
    const put = await call('PUT', registration());
    expect(put.status).toBe(204);
    expect(book.size).toBe(1);
    const saved = JSON.parse(await readFile(path.join(folder, 'devices.json'), 'utf8')) as { devices: unknown[] };
    expect(saved.devices).toHaveLength(1);

    expect((await call('DELETE', { token: TOKEN })).status).toBe(204);
    expect(book.size).toBe(0);
  });

  it('turns away what is not a registration, and never gives the list out', async () => {
    expect((await call('PUT', { token: 'nope' })).status).toBe(400);
    expect((await call('PUT', 'not json')).status).toBe(400);
    expect((await call('PUT', { ...registration(), followed: ['x'.repeat(70_000)] })).status).toBe(413);
    expect((await call('DELETE', {})).status).toBe(400);
    const get = await fetch(`${base}/devices`);
    expect(get.status).toBe(405);
    expect(await get.text()).not.toContain('Token');
    expect(book.size).toBe(0);
  });

  it('stops an address that writes too often', async () => {
    const from = { 'x-forwarded-for': '203.0.113.9' };
    let last = 0;
    for (let i = 0; i < 41; i += 1) last = (await call('PUT', registration(), from)).status;
    expect(last).toBe(429);
    expect((await call('PUT', registration(), { 'x-forwarded-for': '203.0.113.10' })).status).toBe(204);
  });
});

describe('talking to the push service', () => {
  const message: PushMessage = {
    to: TOKEN,
    title: 't',
    body: 'b',
    data: { url: '/alerts' },
    sound: 'default',
    ttl: 60,
  };

  it('sends a hundred at a time and tries again after a fault on their side', async () => {
    const calls: { url: string; count: number }[] = [];
    let faults = 1;
    const fake = (async (url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as unknown[];
      calls.push({ url: String(url), count: body.length });
      if (faults > 0) {
        faults -= 1;
        return new Response('busy', { status: 503 });
      }
      return Response.json({ data: body.map((_, index) => ({ status: 'ok', id: `id-${index}` })) });
    }) as typeof fetch;

    const tickets = await expoPush({ fetch: fake, waits: [0, 0] }).send(Array.from({ length: 150 }, () => message));
    expect(tickets).toHaveLength(150);
    expect(calls.map((entry) => entry.count)).toEqual([100, 100, 50]);
    expect(calls[0]!.url).toBe('https://exp.host/--/api/v2/push/send');
  });

  it('does not try again when the request itself was refused', async () => {
    let count = 0;
    const fake = (async () => {
      count += 1;
      return new Response('bad', { status: 400 });
    }) as typeof fetch;
    await expect(expoPush({ fetch: fake, waits: [0, 0] }).send([message])).rejects.toThrow('400');
    expect(count).toBe(1);
  });
});
