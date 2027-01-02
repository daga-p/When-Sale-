import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  COUNTRIES,
  daysBetween,
  discountLabel,
  escapeHtml,
  eventName,
  renderCountryPage,
  renderHub,
  safeLink,
  shopsWithOffers,
  todayIn,
  upcomingEvents,
} from './build-sales-pages.mjs';

const SPAIN = COUNTRIES.find((country) => country.code === 'ES');
const TODAY = '2026-12-26';

function promotion(overrides = {}) {
  return {
    id: 'p1',
    shopId: 'second-es',
    country: 'ES',
    type: 'sale',
    title: 'Abrigos',
    discount: { kind: 'percent', value: 30, upTo: false, extra: false },
    code: null,
    codeRequired: false,
    startsAt: null,
    endsAt: null,
    conditions: {},
    channels: ['online'],
    categories: ['fashion'],
    url: 'https://second.example/rebajas',
    sources: [],
    verified: false,
    firstSeenAt: '2026-12-24T10:00:00.000Z',
    lastCheckedAt: '2026-12-26T07:00:00.000Z',
    status: 'live',
    mayNotWork: false,
    ...overrides,
  };
}

function feed(promotions = [promotion()]) {
  return {
    version: 1,
    country: 'ES',
    generatedAt: '2026-12-26T08:00:00.000Z',
    shops: [
      { id: 'second-es', brandId: 'second', name: 'Second', country: 'ES', categories: ['fashion'], website: 'second.example', rank: 2 },
      { id: 'first-es', brandId: 'first', name: 'First & Co', country: 'ES', categories: ['beauty'], website: 'first.example', rank: 1 },
    ],
    promotions,
    events: [
      { id: 'black_friday-es-2026-11-27', country: 'ES', key: 'black_friday', kind: 'fixed', startsOn: '2026-11-27', endsOn: null },
      { id: 'summer_sales-es-2027-07-01', country: 'ES', key: 'summer_sales', kind: 'expected', startsOn: '2027-07-01', endsOn: null },
      { id: 'winter_sales-es-2027-01-07', country: 'ES', key: 'winter_sales', kind: 'expected', startsOn: '2027-01-07', endsOn: null },
    ],
  };
}

test('dates that have passed are left out and the rest come soonest first', () => {
  assert.deepEqual(
    upcomingEvents(feed(), TODAY).map((event) => event.key),
    ['winter_sales', 'summer_sales'],
  );
});

test('a sale period that is still running stays in the calendar', () => {
  const running = feed();
  running.events = [{ id: 'w', country: 'ES', key: 'winter_sales', kind: 'official', startsOn: '2026-12-20', endsOn: '2027-01-10' }];
  assert.equal(upcomingEvents(running, TODAY).length, 1);
  assert.match(renderCountryPage(running, SPAIN, TODAY), /en curso, hasta el 10 de enero/);
});

test('days are counted in whole days', () => {
  assert.equal(daysBetween('2026-12-26', '2027-01-07'), 12);
  assert.equal(todayIn('Europe/Madrid', new Date('2026-12-26T23:30:00Z')), '2026-12-27');
  assert.equal(todayIn('America/New_York', new Date('2026-12-27T03:30:00Z')), '2026-12-26');
});

test('the headline says only what the shop claimed', () => {
  assert.equal(discountLabel({ kind: 'percent', value: 50, upTo: true, extra: false }, SPAIN), 'hasta −50%');
  assert.equal(discountLabel({ kind: 'percent', value: 10, upTo: false, extra: true }, SPAIN), '−10% extra');
  assert.equal(discountLabel({ kind: 'multi_buy', buy: 3, pay: 2 }, SPAIN), '3x2');
  assert.equal(discountLabel({ kind: 'free_delivery' }, SPAIN), 'Envío gratis');
  assert.equal(discountLabel(null, SPAIN), 'Oferta');
});

test('shops come most popular first and only with offers that can be shown', () => {
  const listed = shopsWithOffers(
    feed([
      promotion({ id: 'a' }),
      promotion({ id: 'b', shopId: 'first-es', discount: { kind: 'free_delivery' } }),
      promotion({ id: 'c', shopId: 'first-es', discount: { kind: 'percent', value: 20, upTo: false, extra: false } }),
      promotion({ id: 'd', shopId: 'first-es', status: 'expired' }),
      promotion({ id: 'e', shopId: 'first-es', mayNotWork: true }),
      promotion({ id: 'f', shopId: 'first-es', endsAt: '2026-12-20T22:59:59.000Z' }),
    ]),
    TODAY,
    'Europe/Madrid',
  );
  assert.deepEqual(listed.map((each) => each.shop.id), ['first-es', 'second-es']);
  assert.deepEqual(listed[0].offers.map((offer) => offer.id), ['c', 'b']);
});

test('words from a feed cannot become markup, and only https links are kept', () => {
  assert.equal(escapeHtml('<b>"A&B"</b>'), '&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt;');
  assert.equal(safeLink('https://shop.example/a?b=1'), 'https://shop.example/a?b=1');
  assert.equal(safeLink('javascript:alert(1)'), null);
  assert.equal(safeLink('http://shop.example/'), null);
  assert.equal(safeLink(null), null);

  const page = renderCountryPage(
    feed([promotion({ title: '<script>alert(1)</script>', code: '"><img src=x>', url: 'javascript:alert(1)' })]),
    SPAIN,
    TODAY,
  );
  assert.ok(!page.includes('<script>alert(1)</script>'));
  assert.ok(!page.includes('<img src=x>'));
  assert.ok(!page.includes('javascript:'));
  assert.ok(page.includes('First &amp; Co') === false, 'a shop with no offers is not listed');
});

test('a country page names its dates, its offers and the app', () => {
  const page = renderCountryPage(
    feed([promotion({ code: 'ABRIGO30', endsAt: '2026-12-31T22:59:59.000Z', conditions: { minSpend: { value: 49, currency: 'EUR' } } })]),
    SPAIN,
    TODAY,
  );
  assert.match(page, /<html lang="es-ES">/);
  assert.match(page, /<link rel="canonical" href="https:\/\/whensale\.net\/es\/rebajas\/">/);
  assert.match(page, /jueves, 7 de enero de 2027/);
  assert.match(page, /en 12 días/);
  assert.match(page, /Hoy: 1 oferta en 1 tienda/);
  assert.match(page, /Código: ABRIGO30/);
  assert.match(page, /Hasta el 31 de diciembre/);
  assert.match(page, /Compra mínima de 49\s€/);
  assert.match(page, /rel="sponsored nofollow noopener"/);
  assert.match(page, /href="https:\/\/apps\.apple\.com\/app\/id6852205105">Descargar en el App Store/);
});

test('a country with nothing on still gets its calendar', () => {
  const page = renderCountryPage(feed([]), SPAIN, TODAY);
  assert.match(page, /Hoy no se han encontrado ofertas/);
  assert.match(page, /Empiezan las rebajas de invierno/);
});

test('the overview links to every country page', () => {
  const hub = renderHub(
    COUNTRIES.map((country) => ({ country, feed: country.code === 'ES' ? feed() : null, day: TODAY })),
    TODAY,
  );
  for (const country of COUNTRIES) assert.ok(hub.includes(`href="../${country.path}/"`));
  assert.match(hub, /Winter sales begin, <time datetime="2027-01-07">7 January 2027<\/time>/);
});

test('a season that is running is no longer said to begin', () => {
  const winter = { key: 'winter_sales', startsOn: '2027-01-07', endsOn: '2027-02-28' };
  assert.equal(eventName(winter, '2027-01-06', 'es'), 'Empiezan las rebajas de invierno');
  assert.equal(eventName(winter, '2027-01-07', 'es'), 'Empiezan las rebajas de invierno');
  assert.equal(eventName(winter, '2027-01-08', 'es'), 'Rebajas de invierno');
  assert.equal(eventName(winter, '2027-01-20', 'fr'), 'Soldes d’hiver');
  // A date with one name all year keeps it.
  assert.equal(eventName({ key: 'black_friday', startsOn: '2027-11-26', endsOn: '2027-11-29' }, '2027-11-27', 'de'), 'Black Friday');
  assert.equal(eventName({ key: 'something_new', startsOn: '2027-03-01', endsOn: null }, '2027-03-02', 'en'), 'Sale season');
});
