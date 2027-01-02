import { shopsForCountry } from '@whensale/core';
import { describe, expect, it } from 'vitest';
import { withoutFigure } from './candidates';
import { parseDiscountText } from './discount-text';
import { agree } from './extract/agree';
import { ExtractionFailed } from './extract/claude';
import { findSalePages, htmlToText } from './html';
import { emptyState } from './model';
import { runCountry } from './pipeline';
import { applyReport } from './reports';
import { isAllowed, parseRobots } from './robots';
import { blackFriday, calendarEvents, frenchSales, italianSales } from './sources/events';
import { FakeExtractor, FakeFetcher, extracted } from './testing';
import { belongsToSite, zonedTimeToUtc } from './util';

const now = new Date('2026-12-22T12:00:00Z');
const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
const sephora = shopsForCountry('ES').find((shop) => shop.id === 'sephora-es')!;
const zara = shopsForCountry('ES').find((shop) => shop.id === 'zara-es')!;

const HOME = 'https://sephora.es';
const SALE = 'https://sephora.es/ofertas';
const homeHtml = (banner: string) =>
  `<html><body><a href="/ofertas">Ofertas</a><h1>${banner}</h1><script>var x = "90% off"</script></body></html>`;

function run(overrides: Partial<Parameters<typeof runCountry>[0]> = {}) {
  return runCountry({
    country: 'ES',
    now,
    shops: [sephora],
    state: emptyState('ES'),
    fetcher: new FakeFetcher(),
    // Most tests step through time in quarter hours. The twice-a-day default has its own test.
    websiteEveryMinutes: 15,
    ...overrides,
  });
}

describe('reading pages', () => {
  it('survives broken links and character codes that real pages contain', () => {
    const html = '<a href="/rebajas%E0%A4%A">Rebajas</a><a href="/sale">Sale</a><p>20&#99999999999; off &#xD800; today</p>';
    expect(findSalePages(html, 'https://shop.example/')).toContain('https://shop.example/sale');
    expect(htmlToText(html)).toContain('20 off today');
  });

  it('keeps visible words and image alt text, and drops scripts', () => {
    const text = htmlToText('<p>20&percnt; off&nbsp;make-up</p><img alt="Rebajas hasta 50%" src="a.jpg"><script>secret()</script>');
    expect(text).toContain('20% off make-up');
    expect(text).toContain('[image: Rebajas hasta 50%]');
    expect(text).not.toContain('secret');
  });

  it('finds sale pages on the same site only', () => {
    const html = `<a href="/es/rebajas">Rebajas</a><a href="https://other.com/sale">Sale</a><a href="/es/vestidos/rojo-123">Vestido</a><a href="/es/promociones/outlet/zapatos/botas">Botas</a>`;
    expect(findSalePages(html, 'https://shop.com/es')).toEqual([
      'https://shop.com/es/rebajas',
      'https://shop.com/es/promociones/outlet/zapatos/botas',
    ]);
  });

  it('follows robots rules, longest match first', () => {
    const rules = parseRobots('User-agent: *\nDisallow: /private\nAllow: /private/sale\n\nUser-agent: whensalebot\nDisallow: /checkout', 'WhenSaleBot/0.1');
    expect(isAllowed(rules, '/checkout/cart')).toBe(false);
    expect(isAllowed(rules, '/private')).toBe(true);
    const general = parseRobots('User-agent: *\nDisallow: /private\nAllow: /private/sale', 'OtherBot');
    expect(isAllowed(general, '/private/x')).toBe(false);
    expect(isAllowed(general, '/private/sale')).toBe(true);
  });
});

describe('small rules', () => {
  it('reads discounts from titles in four languages', () => {
    expect(parseDiscountText('Hasta 50% en rebajas', 'EUR')).toEqual({ kind: 'percent', value: 50, upTo: true, extra: false });
    expect(parseDiscountText('Extra 20% off sale with code', 'GBP')).toEqual({ kind: 'percent', value: 20, upTo: false, extra: true });
    expect(parseDiscountText('Jusqu’à -40 % sur les manteaux', 'EUR')).toMatchObject({ value: 40, upTo: true });
    expect(parseDiscountText('£10 off your first order', 'GBP')).toMatchObject({ kind: 'amount', value: 10 });
    expect(parseDiscountText('3 for 2 on charms', 'GBP')).toEqual({ kind: 'multi_buy', buy: 3, pay: 2 });
    expect(parseDiscountText('Spedizione gratuita', 'EUR')).toEqual({ kind: 'free_delivery' });
    expect(parseDiscountText('Bis zu 50% im Sale', 'EUR')).toEqual({ kind: 'percent', value: 50, upTo: true, extra: false });
    expect(parseDiscountText('10 € Rabatt ab 60 €', 'EUR')).toMatchObject({ kind: 'amount', value: 10 });
    expect(parseDiscountText('Kostenloser Versand', 'EUR')).toEqual({ kind: 'free_delivery' });
    expect(parseDiscountText('$20 off orders over $150', 'AUD')).toMatchObject({ kind: 'amount', value: 20, currency: 'AUD' });
    expect(parseDiscountText('New collection', 'EUR')).toBeNull();
  });

  it('drops the figure from a title, because the card shows it beside the words', () => {
    const percent = (value: number) => ({ kind: 'percent', value, upTo: false, extra: false }) as const;
    expect(withoutFigure('Up to 80% off dresses', percent(80))).toBe('Dresses');
    expect(withoutFigure('Hasta el 50% de descuento en abrigos', percent(50))).toBe('Abrigos');
    expect(withoutFigure('Vestes et manteaux -30%', percent(30))).toBe('Vestes et manteaux');
    expect(withoutFigure('Fino al 40% di sconto su borse', percent(40))).toBe('Borse');
    // Nothing would be left, and another figure is not this promotion's.
    expect(withoutFigure('20% off', percent(20))).toBe('20% off');
    expect(withoutFigure('Extra 10% on 50% sale', percent(10))).toBe('50% sale');
    expect(
      withoutFigure('Free delivery over €40', {
        kind: 'free_delivery',
      } as never),
    ).toBe('Free delivery over €40');
  });

  it('converts shop-local times, across daylight saving', () => {
    expect(zonedTimeToUtc('2026-12-27T23:59', 'Europe/Madrid').toISOString()).toBe('2026-12-27T22:59:00.000Z');
    expect(zonedTimeToUtc('2026-07-01', 'Europe/Madrid').toISOString()).toBe('2026-06-30T22:00:00.000Z');
    expect(zonedTimeToUtc('2026-11-27T00:00', 'America/New_York').toISOString()).toBe('2026-11-27T05:00:00.000Z');
  });

  it('knows which links belong to a shop', () => {
    expect(belongsToSite('https://www.sephora.es/ofertas', 'sephora.es')).toBe(true);
    expect(belongsToSite('https://shop.mango.com/es/rebajas', 'shop.mango.com/es')).toBe(true);
    expect(belongsToSite('https://www2.hm.com/es_es/sale', 'www2.hm.com/es_es')).toBe(true);
    expect(belongsToSite('https://sephora.es.evil.com/', 'sephora.es')).toBe(false);
    expect(belongsToSite('https://notboots.com/', 'boots.com')).toBe(false);
    // ".com.au" is an ending like ".co.uk": two Australian shops are not one site.
    expect(belongsToSite('https://www.myer.com.au/c/offers', 'myer.com.au')).toBe(true);
    expect(belongsToSite('https://www.adairs.com.au/sale', 'myer.com.au')).toBe(false);
  });
});

describe('calendar', () => {
  it('follows the French decree', () => {
    expect(frenchSales(2025).winter.map((d) => d.toISOString().slice(0, 10))).toEqual(['2025-01-08', '2025-02-04']);
    expect(frenchSales(2025).summer.map((d) => d.toISOString().slice(0, 10))).toEqual(['2025-06-25', '2025-07-22']);
    expect(frenchSales(2026).winter[0].toISOString().slice(0, 10)).toBe('2026-01-07');
    expect(frenchSales(2027).winter[0].toISOString().slice(0, 10)).toBe('2027-01-06');
    expect(frenchSales(2027).summer[0].toISOString().slice(0, 10)).toBe('2027-06-23');
  });

  it('follows the Italian regions’ shared rule', () => {
    expect(italianSales(2025).winter.toISOString().slice(0, 10)).toBe('2025-01-04');
    expect(italianSales(2026).winter.toISOString().slice(0, 10)).toBe('2026-01-03');
    expect(italianSales(2027).winter.toISOString().slice(0, 10)).toBe('2027-01-05');
    expect(italianSales(2025).summer.toISOString().slice(0, 10)).toBe('2025-07-05');
  });

  it('keeps Germany’s old closing-sale Mondays and Australia’s retail year', () => {
    const start = new Date('2027-01-02T12:00:00Z');
    const german = calendarEvents('DE', start);
    expect(german.find((event) => event.key === 'winter_sales')).toMatchObject({ startsOn: '2027-01-25', endsOn: '2027-02-07', kind: 'expected' });
    expect(german.find((event) => event.key === 'summer_sales')).toMatchObject({ startsOn: '2027-07-26', endsOn: '2027-08-08' });
    const australian = calendarEvents('AU', start);
    expect(australian.find((event) => event.key === 'eofy_sales')).toMatchObject({
      startsOn: '2027-06-01',
      endsOn: '2027-06-30',
    });
    expect(australian.find((event) => event.key === 'click_frenzy')).toMatchObject({
      startsOn: '2027-11-09',
      endsOn: '2027-11-11',
      kind: 'expected',
    });
    // The seasons are the other way round there, so no "winter sales" in January.
    expect(australian.some((event) => event.key === 'winter_sales' || event.key === 'summer_sales')).toBe(false);
  });

  it('finds Black Friday', () => {
    expect(blackFriday(2026).toISOString().slice(0, 10)).toBe('2026-11-27');
    expect(blackFriday(2027).toISOString().slice(0, 10)).toBe('2027-11-26');
  });

  it('lists what is coming, soonest first, and labels what is only expected', () => {
    const events = calendarEvents('ES', now);
    expect(events.find((e) => e.startsOn >= '2026-12-22')).toMatchObject({ key: 'winter_sales', startsOn: '2027-01-07', endsOn: '2027-02-28', kind: 'expected' });
    expect(events.map((e) => e.startsOn)).toEqual(events.map((e) => e.startsOn).sort());
    expect(calendarEvents('FR', now).find((e) => e.key === 'winter_sales')).toMatchObject({ kind: 'official', startsOn: '2027-01-06', endsOn: '2027-02-02' });
    // Britain has no fixed seasons: January and summer are shown as expected, so the year is not empty after Boxing Day.
    const british = calendarEvents('GB', now);
    expect(british.find((e) => e.key === 'january_sales')).toMatchObject({ kind: 'expected', startsOn: '2027-01-01', endsOn: '2027-01-31' });
    expect(british.find((e) => e.key === 'summer_sales')).toMatchObject({ kind: 'expected', startsOn: '2027-06-19' });
  });
});

describe('two readings must agree', () => {
  it('keeps what both found and counts the rest as disputed', () => {
    const a = [extracted({ code: 'GLOW20', endsOn: '2026-12-27' }), extracted({ discountValue: 50, upTo: true })];
    const b = [extracted({ code: 'glow20', endsOn: '2026-12-27T23:59' }), extracted({ discountValue: 30 })];
    const result = agree(a, b);
    expect(result.agreed).toHaveLength(1);
    expect(result.agreed[0]).toMatchObject({ code: 'GLOW20', endsOn: '2026-12-27T23:59' });
    expect(result.disputed).toBe(2);
  });

  it('rejects a promotion when the readings differ on the end date', () => {
    const result = agree([extracted({ endsOn: '2026-12-27' })], [extracted({ endsOn: '2026-12-28' })]);
    expect(result.agreed).toEqual([]);
    expect(result.disputed).toBe(1);
  });
});

describe('the unattended run', () => {
  const pages = {
    [`${HOME}/robots.txt`]: 'User-agent: *\nDisallow: /cart',
    [HOME]: homeHtml('20% off everything with code GLOW20'),
    [SALE]: '<h1>20% off everything with code GLOW20 until 27 December. Minimum spend €40.</h1>',
  };
  const reader = () =>
    new FakeExtractor((request) =>
      request.url === SALE
        ? [extracted({ code: 'GLOW20', endsOn: '2026-12-27', minSpend: 40, evidence: '20% off everything with code GLOW20 until 27 December' })]
        : [extracted({ code: 'GLOW20', evidence: '20% off everything with code GLOW20' })],
    );

  it('finds the sale page, reads both pages twice and publishes one promotion', async () => {
    const fetcher = new FakeFetcher(pages);
    const extractor = reader();
    const { feed, report, state } = await run({ fetcher, extractor });

    expect(state.shopConfig['sephora-es']?.salePages).toEqual([SALE]);
    expect(extractor.calls).toHaveLength(4);
    expect(report).toMatchObject({ published: 1, refreshed: 0, candidates: 1, aiCalls: 4, dropped: [] });
    expect(report.aiCostUsd).toBeCloseTo(0.04);

    expect(feed.promotions).toHaveLength(1);
    expect(feed.promotions[0]).toMatchObject({
      shopId: 'sephora-es',
      type: 'code',
      code: 'GLOW20',
      codeRequired: true,
      discount: { kind: 'percent', value: 20, upTo: false, extra: false },
      // The home page gave no end date, the sale page did: end of that day in Madrid.
      endsAt: '2026-12-27T22:59:59.000Z',
      conditions: { minSpend: { value: 40, currency: 'EUR' } },
      status: 'live',
      // One source only: shown in the feed, but not yet confirmed and not pushed.
      verified: false,
    });
    expect(feed.promotions[0]).not.toHaveProperty('failedReports');
    expect(feed.events.length).toBeGreaterThan(0);
  });

  it('does not read an unchanged page again', async () => {
    const fetcher = new FakeFetcher(pages);
    const extractor = reader();
    const first = await run({ fetcher, extractor });
    const second = await run({ fetcher, extractor, state: first.state, now: later(15) });
    expect(extractor.calls).toHaveLength(4);
    expect(second.report).toMatchObject({ pagesUnchanged: 2, aiCalls: 0, published: 0, expired: 0 });
    expect(second.feed.promotions[0]?.lastCheckedAt).toBe(later(15).toISOString());
  });

  it('respects the schedule: nothing is fetched before a shop is due', async () => {
    const fetcher = new FakeFetcher(pages);
    const first = await run({ fetcher, extractor: reader() });
    const before = fetcher.requested.length;
    await run({ fetcher, extractor: reader(), state: first.state, now: later(5) });
    expect(fetcher.requested.length).toBe(before);
  });

  it('stays off pages that robots.txt closes', async () => {
    const fetcher = new FakeFetcher({ ...pages, [`${HOME}/robots.txt`]: 'User-agent: *\nDisallow: /' });
    const extractor = reader();
    const { report, feed } = await run({ fetcher, extractor });
    expect(fetcher.requested).toEqual([`${HOME}/robots.txt`]);
    expect(report.pagesBlockedByRobots).toBe(1);
    expect(extractor.calls).toHaveLength(0);
    expect(feed.promotions).toEqual([]);
  });

  it('drops a promotion the readers disagree on, and gives up after three tries', async () => {
    const fetcher = new FakeFetcher({ [HOME]: '<h1>Up to 50% off, or is it 30%</h1>' });
    const extractor = new FakeExtractor((request) =>
      request.pass === 'first'
        ? [extracted({ discountValue: 50, upTo: true, evidence: 'Up to 50% off' })]
        : [extracted({ discountValue: 30, evidence: '30%' })],
    );
    let state = emptyState('ES');
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const result = await run({ fetcher, extractor, state, now: later(attempt * 15) });
      expect(result.feed.promotions).toEqual([]);
      state = result.state;
    }
    // Three reads of two passes each, then the page is left alone until it changes.
    expect(extractor.calls).toHaveLength(6);
  });

  it('refuses what the AI made up: a code or figure that is not on the page', async () => {
    const fetcher = new FakeFetcher({ [HOME]: '<h1>20% off everything</h1>' });
    const invented = new FakeExtractor(() => [extracted({ code: 'SECRET50', evidence: '20% off everything' })]);
    const result = await run({ fetcher, extractor: invented });
    expect(result.feed.promotions).toEqual([]);
    expect(result.report.dropped[0]?.reason).toBe('code is not on the page');

    const wrongFigure = new FakeExtractor(() => [extracted({ discountValue: 25, evidence: '20% off everything' })]);
    const other = await run({ fetcher, extractor: wrongFigure });
    expect(other.report.dropped[0]?.reason).toBe('discount figure is not on the page');
  });

  it('refuses impossible values', async () => {
    const fetcher = new FakeFetcher({ [HOME]: '<h1>95% off everything until 1 December</h1><p>20% off everything</p>' });
    const extractor = new FakeExtractor(() => [
      extracted({ discountValue: 95, evidence: '95% off everything' }),
      extracted({ endsOn: '2026-12-01', evidence: '20% off everything' }),
    ]);
    const { report, feed } = await run({ fetcher, extractor });
    expect(feed.promotions).toEqual([]);
    expect(report.dropped.map((each) => each.reason).sort()).toEqual(['already ended', 'discount outside 5% to 90%']);
  });

  it('refuses standing welcome offers, codes that are only a number and prices from another country', async () => {
    const fetcher = new FakeFetcher({
      [HOME]:
        '<h1>10% off your first order</h1><p>15% off with code 355</p><p>25% off orders over $100</p><p>20% off everything</p>',
    });
    const extractor = new FakeExtractor(() => [
      extracted({
        discountValue: 10,
        newCustomersOnly: true,
        evidence: '10% off your first order',
      }),
      extracted({
        discountValue: 15,
        type: 'code',
        code: '355',
        evidence: '15% off with code 355',
      }),
      extracted({ discountValue: 25, evidence: '25% off orders over $100' }),
      extracted(),
    ]);
    const { feed, report } = await run({ fetcher, extractor });
    expect(feed.promotions.map((each) => each.discount)).toEqual([
      { kind: 'percent', value: 20, upTo: false, extra: false },
    ]);
    expect(report.dropped.map((each) => each.reason).sort()).toEqual([
      'code is only digits',
      'priced in another country’s currency',
      'standing offer for new customers',
    ]);
  });

  it('asks each shop for the page of its own country', async () => {
    const fetcher = new FakeFetcher(pages);
    await run({ fetcher, extractor: reader() });
    expect(fetcher.sent[HOME]?.['accept-language']).toBe('es-ES,es;q=0.9,en;q=0.2');
  });

  it('reads an unchanged page once more when the reading rules change, and drops at once what they leave out', async () => {
    const fetcher = new FakeFetcher({ [HOME]: '<h1>20% off televisions</h1>' });
    const before = new FakeExtractor(() => [extracted({ title: 'Televisions', evidence: '20% off televisions' })]);
    const first = await run({ fetcher, extractor: before });
    expect(first.feed.promotions).toHaveLength(1);

    // What an earlier version of the rules left behind.
    first.state.pages[HOME]!.rules = '1|beauty';
    const after = new FakeExtractor(() => []);
    const second = await run({
      fetcher,
      extractor: after,
      state: first.state,
      now: later(15),
    });
    expect(after.calls).toHaveLength(2);
    expect(second.feed.promotions).toEqual([]);

    const third = await run({
      fetcher,
      extractor: after,
      state: second.state,
      now: later(30),
    });
    expect(after.calls).toHaveLength(2);
    expect(third.report.pagesUnchanged).toBe(1);
  });

  it('holds a published promotion to the same rules as a new one', async () => {
    const fetcher = new FakeFetcher({ [HOME]: '<h1>20% off everything</h1>' });
    const extractor = new FakeExtractor(() => [extracted()]);
    const first = await run({ fetcher, extractor });
    // Published before sign-up offers were refused.
    Object.values(first.state.promotions)[0]!.conditions.newCustomersOnly = true;
    const second = await run({
      fetcher,
      extractor,
      state: first.state,
      now: later(15),
    });
    expect(second.feed.promotions).toEqual([]);
    expect(second.report.expired).toBe(1);
  });

  it('retires a promotion the shop no longer shows after about a day', async () => {
    const shown = new FakeFetcher({ [HOME]: '<h1>20% off everything</h1>' });
    const gone = new FakeFetcher({ [HOME]: '<h1>The new collection</h1>' });
    const reads = new FakeExtractor(() => [extracted()]);
    const nothing = new FakeExtractor(() => []);

    // Looked at once a day, it goes at the second look that does not show it.
    const daily = { websiteEveryMinutes: 24 * 60 };
    let state = (await run({ ...daily, fetcher: shown, extractor: reads })).state;
    const dayOne = await run({ ...daily, fetcher: gone, extractor: nothing, state, now: later(24 * 60) });
    expect(dayOne.feed.promotions).toHaveLength(1);
    const dayTwo = await run({ ...daily, fetcher: gone, extractor: nothing, state: dayOne.state, now: later(48 * 60) });
    expect(dayTwo.feed.promotions).toEqual([]);

    // Looked at more often, it takes a third look.
    state = (await run({ fetcher: shown, extractor: reads })).state;
    state = (await run({ fetcher: gone, extractor: nothing, state, now: later(15) })).state;
    const secondLook = await run({ fetcher: gone, extractor: nothing, state, now: later(30) });
    expect(secondLook.feed.promotions).toHaveLength(1);
    const thirdLook = await run({ fetcher: gone, extractor: nothing, state: secondLook.state, now: later(45) });
    expect(thirdLook.feed.promotions).toEqual([]);
  });

  it('files a promotion under the categories of its latest reading', async () => {
    const fetcher = new FakeFetcher({ [HOME]: '<h1>20% off everything</h1>' });
    const first = await run({
      fetcher,
      extractor: new FakeExtractor(() => [extracted({ categories: ['beauty'] })]),
    });
    expect(first.feed.promotions[0]?.categories).toEqual(['beauty']);
    fetcher.pages[HOME] = '<h1>20% off everything today</h1>';
    const home = {
      ...sephora,
      categories: [...sephora.categories, 'home' as const],
    };
    const second = await run({
      fetcher,
      shops: [home],
      extractor: new FakeExtractor(() => [extracted({ categories: ['home'] })]),
      state: first.state,
      now: later(15),
    });
    expect(second.feed.promotions[0]?.categories).toEqual(['home']);
  });

  it('retires a promotion when its end passes, and one without an end when the shop stops showing it', async () => {
    const fetcher = new FakeFetcher(pages);
    const dated = await run({ fetcher, extractor: reader() });
    const afterEnd = await run({ fetcher, extractor: reader(), state: dated.state, now: new Date('2026-12-28T00:00:00Z') });
    expect(afterEnd.feed.promotions).toEqual([]);
    expect(afterEnd.report.expired).toBe(1);

    const openEnded = new FakeFetcher({ [HOME]: '<h1>20% off everything</h1>' });
    const extractor = new FakeExtractor((request) => (request.text.includes('20%') ? [extracted()] : []));
    let result = await run({ fetcher: openEnded, extractor });
    expect(result.feed.promotions[0]?.endsAt).toBeNull();
    openEnded.pages[HOME] = '<h1>New collection</h1>';
    for (let check = 1; check <= 2; check += 1) {
      result = await run({ fetcher: openEnded, extractor, state: result.state, now: later(check * 15) });
      expect(result.feed.promotions).toHaveLength(1);
    }
    result = await run({ fetcher: openEnded, extractor, state: result.state, now: later(45) });
    expect(result.feed.promotions).toEqual([]);
  });

  it('keeps a promotion while its shop cannot be reached, and marks the coverage as limited', async () => {
    const fetcher = new FakeFetcher({ [HOME]: '<h1>20% off everything</h1>' });
    const extractor = new FakeExtractor(() => [extracted()]);
    let result = await run({ fetcher, extractor });
    fetcher.pages[HOME] = { status: 503 };
    for (let check = 1; check <= 3; check += 1) {
      result = await run({ fetcher, extractor, state: result.state, now: later(check * 15) });
    }
    expect(result.feed.promotions).toHaveLength(1);
    expect(result.feed.shops[0]?.limitedCoverage).toBe(true);
  });

  it('stops paying for AI at the daily cap, and starts again the next day', async () => {
    const fetcher = new FakeFetcher({ [HOME]: '<h1>20% off everything</h1>', 'https://zara.com/es': '<h1>20% off everything</h1>' });
    const extractor = new FakeExtractor(() => [extracted()], 0.6);
    const capped = await run({ fetcher, extractor, shops: [sephora, zara], dailyBudgetUsd: 1 });
    expect(capped.report).toMatchObject({ aiCalls: 2, budgetExhausted: true });
    expect(capped.feed.promotions).toHaveLength(1);
    expect(capped.feed.shops.some((shop) => shop.limitedCoverage)).toBe(false);

    const sameDay = await run({ fetcher, extractor, shops: [sephora, zara], dailyBudgetUsd: 1, state: capped.state, budget: capped.budget, now: later(15) });
    expect(sameDay.report.aiCalls).toBe(0);

    const nextDay = await run({ fetcher, extractor, shops: [sephora, zara], dailyBudgetUsd: 1, state: capped.state, budget: sameDay.budget, now: later(24 * 60) });
    expect(nextDay.feed.promotions).toHaveLength(2);
  });

  it('shares one daily cap between countries', async () => {
    const fetcher = new FakeFetcher({ [HOME]: '<h1>20% off everything</h1>', 'https://sephora.fr': '<h1>20% off everything</h1>' });
    const extractor = new FakeExtractor(() => [extracted()], 0.6);
    const spain = await run({ fetcher, extractor, dailyBudgetUsd: 1 });
    expect(spain.budget.spentUsd).toBeCloseTo(1.2);

    const sephoraFrance = shopsForCountry('FR').find((shop) => shop.id === 'sephora-fr')!;
    const france = await run({ country: 'FR', shops: [sephoraFrance], state: emptyState('FR'), fetcher, extractor, dailyBudgetUsd: 1, budget: spain.budget });
    expect(france.report).toMatchObject({ aiCalls: 0, budgetExhausted: true });
  });

  it('reads a shop website once a day unless told otherwise', async () => {
    const fetcher = new FakeFetcher({ [HOME]: '<h1>20% off everything</h1>' });
    const extractor = new FakeExtractor(() => [extracted()]);
    const first = await run({ fetcher, extractor, websiteEveryMinutes: undefined });
    const afterTwelveHours = await run({ fetcher, extractor, websiteEveryMinutes: undefined, state: first.state, now: later(12 * 60) });
    expect(afterTwelveHours.report.shopsChecked).toBe(0);
    const afterADay = await run({ fetcher, extractor, websiteEveryMinutes: undefined, state: afterTwelveHours.state, now: later(24 * 60) });
    expect(afterADay.report.shopsChecked).toBe(1);
  });

  describe('with a referee', () => {
    const fetcher = new FakeFetcher({ [HOME]: '<h1>Up to 50% off, and 20% off with code GLOW20</h1>' });
    const upTo50 = extracted({ discountValue: 50, upTo: true, evidence: 'Up to 50% off' });
    const glow20 = extracted({ code: 'GLOW20', evidence: '20% off with code GLOW20' });
    const invented = extracted({ discountValue: 30, evidence: '50% off' });

    it('does not call the referee when the two readings agree', async () => {
      const referee = new FakeExtractor(() => [upTo50]);
      const { report, feed } = await run({ fetcher, extractor: new FakeExtractor(() => [upTo50]), referee });
      expect(referee.calls).toHaveLength(0);
      expect(report).toMatchObject({ aiCalls: 2, refereeCalls: 0 });
      expect(feed.promotions).toHaveLength(1);
    });

    it('keeps what any two of the three readings agree on, then leaves the page alone', async () => {
      // Both find the 50%. Only the first finds the code, and only the second invents a 30%.
      const extractor = new FakeExtractor((request) => (request.pass === 'first' ? [upTo50, glow20] : [upTo50, invented]));
      const referee = new FakeExtractor(() => [upTo50, glow20], 0.07);
      const first = await run({ fetcher, extractor, referee });
      expect(referee.calls.map((call) => call.pass)).toEqual(['referee']);
      expect(first.report).toMatchObject({ aiCalls: 3, refereeCalls: 1, disagreements: 2 });
      expect(first.feed.promotions.map((promotion) => promotion.code).sort()).toEqual(['GLOW20', null]);
      expect(first.budget.spentUsd).toBeCloseTo(0.09);

      const again = await run({ fetcher, extractor, referee, state: first.state, budget: first.budget, now: later(15) });
      expect(again.report.aiCalls).toBe(0);
    });

    it('settles a page when one of the two readings failed', async () => {
      const extractor = new FakeExtractor((request) => {
        if (request.pass === 'second') throw new ExtractionFailed('No usable reading (refusal)', 0.01);
        return [upTo50];
      });
      const { report, feed } = await run({ fetcher, extractor, referee: new FakeExtractor(() => [upTo50]) });
      expect(report).toMatchObject({ refereeCalls: 1, sourceFailures: 0 });
      expect(feed.promotions).toHaveLength(1);
    });

    it('does not pay for a referee once the cap is reached', async () => {
      const extractor = new FakeExtractor((request) => (request.pass === 'first' ? [upTo50] : [invented]), 0.6);
      const referee = new FakeExtractor(() => [upTo50]);
      const { report, feed } = await run({ fetcher, extractor, referee, dailyBudgetUsd: 1 });
      expect(referee.calls).toHaveLength(0);
      expect(report.budgetExhausted).toBe(true);
      expect(feed.promotions).toEqual([]);
    });
  });

  it('builds the calendar even with no AI and no partner feed', async () => {
    const { feed, report } = await run({ fetcher: new FakeFetcher({ [HOME]: '<h1>20% off</h1>' }) });
    expect(report.aiCalls).toBe(0);
    expect(feed.promotions).toEqual([]);
    expect(feed.events.map((event) => event.key)).toContain('black_friday');
  });
});

describe('partner feed', () => {
  const awin = { publisherId: '123', accessToken: 'token' };
  const endpoint = 'POST https://api.awin.com/publisher/123/promotions';
  const promotion = (overrides: object = {}) => ({
    promotionId: 1,
    type: 'voucher',
    advertiser: { id: 77, name: 'Sephora ES', joined: true },
    title: '20% off everything with code GLOW20',
    description: 'Minimum spend 40€',
    startDate: '2026-12-18T00:00:00.000',
    endDate: '2026-12-27T23:59:00.000',
    url: 'https://www.sephora.es/ofertas',
    urlTracking: 'https://www.awin1.com/cread.php?awinmid=77&p=x',
    regions: { all: false, list: [{ name: 'Spain', countryCode: 'ES' }] },
    voucher: { code: 'GLOW20', exclusive: false },
    ...overrides,
  });

  it('publishes a verified promotion with the tracking link, without ever fetching that link', async () => {
    const fetcher = new FakeFetcher({ [endpoint]: JSON.stringify({ data: [promotion()] }), 'https://www.sephora.es/ofertas': 'ok' });
    const { feed } = await run({ fetcher, awin });
    expect(feed.promotions[0]).toMatchObject({
      code: 'GLOW20',
      verified: true,
      url: 'https://www.awin1.com/cread.php?awinmid=77&p=x',
      startsAt: '2026-12-18T00:00:00.000Z',
      endsAt: '2026-12-27T23:59:00.000Z',
      sources: [{ kind: 'partner_feed' }],
    });
    expect(fetcher.requested.some((url) => url.includes('awin1.com'))).toBe(false);
    expect(fetcher.posts[0]?.body).toMatchObject({ filters: { membership: 'joined', regionCodes: ['ES'] } });
  });

  it('merges the feed with the shop’s own page, and the feed’s dates win', async () => {
    const fetcher = new FakeFetcher({
      [endpoint]: JSON.stringify({ data: [promotion()] }),
      'https://www.sephora.es/ofertas': 'ok',
      [HOME]: '<h1>20% off everything with code GLOW20 until 28 December</h1>',
    });
    const extractor = new FakeExtractor(() => [extracted({ code: 'GLOW20', endsOn: '2026-12-28', evidence: '20% off everything with code GLOW20' })]);
    const { feed } = await run({ fetcher, awin, extractor });
    expect(feed.promotions).toHaveLength(1);
    expect(feed.promotions[0]?.sources.map((source) => source.kind).sort()).toEqual(['partner_feed', 'website']);
    expect(feed.promotions[0]?.endsAt).toBe('2026-12-27T23:59:00.000Z');
  });

  it('retries a link that does not open, then drops it after three tries', async () => {
    const fetcher = new FakeFetcher({ [endpoint]: JSON.stringify({ data: [promotion()] }) });
    let result = await run({ fetcher, awin });
    expect(result.report).toMatchObject({ published: 0, waitingForRetry: 1 });
    result = await run({ fetcher, awin, state: result.state, now: later(60) });
    expect(result.report.waitingForRetry).toBe(1);
    result = await run({ fetcher, awin, state: result.state, now: later(120) });
    expect(result.report.dropped[0]?.reason).toBe('link does not open');
    expect(result.state.pending).toEqual({});
  });

  it('skips hidden codes, other countries and shops outside the directory', async () => {
    const fetcher = new FakeFetcher({
      [endpoint]: JSON.stringify({
        data: [
          promotion({ voucher: { code: null } }),
          promotion({ promotionId: 2, regions: { all: false, list: [{ name: 'France', countryCode: 'FR' }] } }),
          promotion({ promotionId: 3, advertiser: { id: 9, name: 'Unknown Shop', joined: true } }),
        ],
      }),
    });
    const { report } = await run({ fetcher, awin });
    expect(report.candidates).toBe(0);
  });

  it('retires a promotion that leaves the feed', async () => {
    const fetcher = new FakeFetcher({ [endpoint]: JSON.stringify({ data: [promotion()] }), 'https://www.sephora.es/ofertas': 'ok' });
    let result = await run({ fetcher, awin });
    fetcher.pages[endpoint] = JSON.stringify({ data: [] });
    result = await run({ fetcher, awin, state: result.state, now: later(60) });
    expect(result.feed.promotions).toHaveLength(1);
    result = await run({ fetcher, awin, state: result.state, now: later(120) });
    expect(result.feed.promotions).toEqual([]);
  });
});

describe('user reports', () => {
  it('labels after two different users, hides after three, and ignores repeats', async () => {
    const fetcher = new FakeFetcher({ [HOME]: '<h1>20% off everything</h1>' });
    const extractor = new FakeExtractor(() => [extracted()]);
    const { state, feed } = await run({ fetcher, extractor });
    const id = feed.promotions[0]!.id;

    applyReport(state, id, 'ana', false);
    applyReport(state, id, 'ana', false);
    expect(Object.values(state.promotions)[0]).toMatchObject({ mayNotWork: false, status: 'live' });

    applyReport(state, id, 'bea', false);
    expect(Object.values(state.promotions)[0]).toMatchObject({ mayNotWork: true, recheck: true, status: 'live' });

    // The recheck reads the page again even though it has not changed.
    const recheck = await run({ fetcher, extractor, state, now: later(15) });
    expect(recheck.report.aiCalls).toBe(2);

    applyReport(recheck.state, id, 'carla', false);
    expect(Object.values(recheck.state.promotions)[0]?.status).toBe('hidden');
    const after = await run({ fetcher, extractor, state: recheck.state, now: later(30) });
    expect(after.feed.promotions).toEqual([]);
  });
});
