import { shopsForCountry } from '@whensale/core';
import { describe, expect, it } from 'vitest';
import { emptyState } from './model';
import { runCountry } from './pipeline';
import { FakeExtractor, FakeFetcher, extracted } from './testing';

const now = new Date('2026-12-22T12:00:00Z');
const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
const sephora = shopsForCountry('ES').find((shop) => shop.id === 'sephora-es')!;
const pages = { 'https://sephora.es': '<h1>20% off everything</h1>' };

const busy = () =>
  new FakeExtractor(() => {
    throw new Error('529 overloaded');
  });
const working = () => new FakeExtractor(() => [extracted()]);

function run(overrides: Partial<Parameters<typeof runCountry>[0]> = {}) {
  return runCountry({ country: 'ES', now, shops: [sephora], state: emptyState('ES'), fetcher: new FakeFetcher(pages), ...overrides });
}

describe('a page whose reading failed', () => {
  it('is read again within the hour, not half a day later', async () => {
    const failed = await run({ extractor: busy() });
    expect(failed.report).toMatchObject({ shopsChecked: 1, sourceFailures: 1 });
    expect(failed.feed.promotions).toHaveLength(0);

    // Half an hour on it is too soon.
    const soon = await run({ extractor: working(), state: failed.state, now: later(30) });
    expect(soon.report.shopsChecked).toBe(0);

    const mended = await run({ extractor: working(), state: failed.state, now: later(60) });
    expect(mended.report).toMatchObject({ shopsChecked: 1, aiCalls: 2, published: 1 });
    expect(mended.feed.promotions).toHaveLength(1);

    // Settled, so the shop is back to twice a day.
    const settled = await run({ extractor: working(), state: mended.state, now: later(120) });
    expect(settled.report.shopsChecked).toBe(0);
  });

  it('is given up after three tries, until the page changes', async () => {
    let state = (await run({ extractor: busy() })).state;
    state = (await run({ extractor: busy(), state, now: later(60) })).state;
    const third = await run({ extractor: busy(), state, now: later(120) });
    expect(third.report.shopsChecked).toBe(1);

    // Three readings have failed. The fourth hour brings no fourth try.
    const extractor = busy();
    const fourth = await run({ extractor, state: third.state, now: later(180) });
    expect(fourth.report.shopsChecked).toBe(0);
    expect(extractor.calls).toHaveLength(0);

    // Half a day after the last try the shop is due as usual, and a changed page is read afresh.
    const changed = new FakeFetcher({ 'https://sephora.es': '<h1>20% off everything, this week only</h1>' });
    const afresh = await run({ extractor: working(), fetcher: changed, state: third.state, now: later(120 + 12 * 60) });
    expect(afresh.report).toMatchObject({ shopsChecked: 1, published: 1 });
  });

  it('gets three quick tries in all, even when the page differs on every visit', async () => {
    // The two readers never agree on this page, there is no third reader, and its text changes each time.
    const fetcher = new FakeFetcher({ ...pages });
    const split = () => new FakeExtractor((request) => (request.pass === 'first' ? [extracted()] : []));
    const visit = (number: number) => {
      fetcher.pages['https://sephora.es'] = `<h1>20% off everything</h1><p>Visitor number ${number}</p>`;
    };

    let state = emptyState('ES');
    for (let hour = 0; hour < 3; hour += 1) {
      visit(hour);
      const result = await run({ fetcher, extractor: split(), state, now: later(hour * 60) });
      expect(result.report).toMatchObject({ shopsChecked: 1, aiCalls: 2 });
      state = result.state;
    }

    // The fourth, fifth and sixth hour: no more readings, though the page has changed again.
    for (let hour = 3; hour < 6; hour += 1) {
      visit(hour);
      const extractor = split();
      const result = await run({ fetcher, extractor, state, now: later(hour * 60) });
      expect(result.report.shopsChecked).toBe(0);
      expect(extractor.calls).toHaveLength(0);
    }

    // Half a day after the last try the shop has its usual turn, and one turn only.
    visit(99);
    const usual = await run({ fetcher, extractor: split(), state, now: later(120 + 12 * 60) });
    expect(usual.report).toMatchObject({ shopsChecked: 1, aiCalls: 2 });
    const hourLater = await run({ fetcher, extractor: split(), state: usual.state, now: later(180 + 12 * 60) });
    expect(hourLater.report.shopsChecked).toBe(0);
  });
});
