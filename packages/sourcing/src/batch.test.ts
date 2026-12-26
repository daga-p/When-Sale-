import { shopsForCountry } from '@whensale/core';
import { describe, expect, it } from 'vitest';
import { emptyState } from './model';
import { runCountryInPasses } from './passes';
import { runCountry } from './pipeline';
import { FakeBatchExtractor, FakeExtractor, FakeFetcher, FakeMailbox, extracted, newsletter } from './testing';

const now = new Date('2026-12-22T12:00:00Z');
const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
const DAY = 24 * 60;
const [zara, mango] = shopsForCountry('ES');
const HOME = `https://${zara!.website}`;
const shown = { [HOME]: '<h1>20% off everything</h1>' };

/** Readers that would answer at once. In these tests they are only meant to step in. */
const atOnce = () => new FakeExtractor(() => [extracted()]);
const byBatch = () => new FakeBatchExtractor(() => [extracted()]);

function run(overrides: Partial<Parameters<typeof runCountry>[0]> = {}) {
  return runCountry({
    country: 'ES',
    now,
    shops: [zara!],
    state: emptyState('ES'),
    fetcher: new FakeFetcher(shown),
    extractor: atOnce(),
    ...overrides,
  });
}

describe('reading at the batch price', () => {
  it('hands a page over in one run and uses its readings in a later one', async () => {
    const extractor = atOnce();
    const batch = byBatch();
    const asked = await run({ extractor, batch });

    // Both readings of the page went out together. Nothing was read at once, and nothing is published yet.
    expect(batch.batches).toHaveLength(1);
    expect(batch.batches[0]!.map(({ request }) => request.pass)).toEqual(['first', 'second']);
    expect(extractor.calls).toHaveLength(0);
    expect(asked.report).toMatchObject({ shopsChecked: 1, aiCalls: 2, published: 0, readingsWaiting: 1 });
    expect(asked.feed.promotions).toHaveLength(0);
    // What the readings are reckoned to cost counts against the cap at once.
    expect(asked.budget.spentUsd).toBeCloseTo(0.02);

    const back = await run({ extractor, batch, state: asked.state, budget: asked.budget, now: later(60) });
    // The shop is not fetched again. Its readings are back, and the bill takes the place of the reckoning.
    expect(back.report).toMatchObject({ shopsChecked: 0, published: 1, readingsWaiting: 0 });
    expect(back.feed.promotions).toHaveLength(1);
    expect(back.budget.spentUsd).toBeCloseTo(0.01);
    expect(back.report.aiCostUsd).toBeCloseTo(-0.01);
    expect(extractor.calls).toHaveLength(0);
    expect(back.state.health[zara!.id]?.website).toMatchObject({
      lastSuccessAt: later(60).toISOString(),
      consecutiveFailures: 0,
    });
    // The promotion was seen when the page was fetched, not when its reading came back.
    expect(Object.values(back.state.promotions)[0]!.sources[0]!.seenAt).toBe(now.toISOString());

    // Read and settled: a day on, the unchanged page costs nothing.
    const nextDay = await run({ extractor, batch, state: back.state, now: later(DAY) });
    expect(nextDay.report).toMatchObject({ shopsChecked: 1, pagesUnchanged: 1, aiCalls: 0, readingsWaiting: 0 });
    expect(batch.batches).toHaveLength(1);
  });

  it('waits while the batch is still in the works, without asking twice for the same page', async () => {
    const batch = byBatch();
    const asked = await run({ batch });
    batch.ready = false;

    const waiting = await run({ batch, state: asked.state, now: later(60) });
    expect(waiting.report).toMatchObject({ shopsChecked: 0, published: 0, readingsWaiting: 1 });

    // Even a forced look at the shop does not hand the page over a second time.
    const forced = await run({ batch, state: waiting.state, now: later(120), force: true });
    expect(forced.report).toMatchObject({ shopsChecked: 1, aiCalls: 0, readingsWaiting: 1 });
    expect(batch.batches).toHaveLength(1);

    batch.ready = true;
    const back = await run({ batch, state: forced.state, now: later(180) });
    expect(back.feed.promotions).toHaveLength(1);
  });

  it('takes at once a reading the batch did not give', async () => {
    const extractor = atOnce();
    const batch = new FakeBatchExtractor((request) => {
      if (request.pass === 'second') throw new Error('the request expired');
      return [extracted()];
    });
    const asked = await run({ extractor, batch });
    const lines: string[] = [];
    const back = await run({ extractor, batch, state: asked.state, now: later(60), log: (line) => lines.push(line) });

    expect(extractor.calls.map((call) => call.pass)).toEqual(['second']);
    expect(back.report).toMatchObject({ published: 1, sourceFailures: 0, readingsWaiting: 0 });
    expect(lines.join('\n')).toContain('the batch gave no second reading');
  });

  it('reads everything at once when the batch is no longer known', async () => {
    const extractor = atOnce();
    const batch = byBatch();
    const asked = await run({ extractor, batch });
    // Another service, which never heard of the batch.
    const back = await run({ extractor, batch: byBatch(), state: asked.state, now: later(60) });

    expect(extractor.calls.map((call) => call.pass)).toEqual(['first', 'second']);
    expect(back.feed.promotions).toHaveLength(1);
  });

  it('sends what the two readings differ on to the referee at once', async () => {
    const batch = new FakeBatchExtractor((request) =>
      request.pass === 'first' ? [extracted()] : [extracted({ discountValue: 30, evidence: '30% off everything' })],
    );
    const referee = new FakeExtractor(() => [extracted()]);
    const asked = await run({ batch, referee });
    expect(referee.calls).toHaveLength(0);

    const back = await run({ batch, referee, state: asked.state, now: later(60) });
    expect(referee.calls).toHaveLength(1);
    expect(back.report).toMatchObject({ disagreements: 2, refereeCalls: 1, published: 1 });
  });

  it('keeps to the daily cap by what the readings are reckoned to cost', async () => {
    const pages = { ...shown, [`https://${mango!.website}`]: '<h1>30% off coats</h1>' };
    const batch = new FakeBatchExtractor(() => [extracted()], 0.005, 0.02);
    const result = await run({ shops: [zara!, mango!], fetcher: new FakeFetcher(pages), batch, dailyBudgetUsd: 0.03 });

    // The first page takes 0.04 of the 0.03 there is. The second is left for another day.
    expect(batch.batches[0]).toHaveLength(2);
    expect(result.report).toMatchObject({ aiCalls: 2, readingsWaiting: 1, budgetExhausted: true });
  });

  it('counts a shop as read in full once its readings are back, so what it no longer shows goes in time', async () => {
    const batch = byBatch();
    let state = (await run({ batch })).state;
    state = (await run({ batch, state, now: later(60) })).state;
    expect(Object.values(state.promotions)).toHaveLength(1);

    // The next day the page shows something else, and its readings find nothing.
    batch.script = () => [];
    const gone = new FakeFetcher({ [HOME]: '<h1>The new collection</h1>' });
    const dayOne = await run({ batch, fetcher: gone, state, now: later(DAY) });
    // Not known yet: the promotion stays as it is.
    expect(Object.values(dayOne.state.promotions)[0]).toMatchObject({ status: 'live', misses: 0 });
    const dayOneBack = await run({ batch, fetcher: gone, state: dayOne.state, now: later(DAY + 60) });
    expect(Object.values(dayOneBack.state.promotions)[0]).toMatchObject({ status: 'live', misses: 1 });

    // The day after, the unchanged page is the second look that does not show it.
    const dayTwo = await run({ batch, fetcher: gone, state: dayOneBack.state, now: later(2 * DAY) });
    expect(dayTwo.feed.promotions).toEqual([]);
  });

  it('marks a newsletter as dealt with only when its readings are back', async () => {
    const offer = extracted({ discountValue: 50, upTo: true, evidence: 'Rebajas hasta 50%' });
    const batch = new FakeBatchExtractor((request) => (request.medium === 'newsletter' ? [offer] : []));
    const mailbox = new FakeMailbox([newsletter()]);
    const quiet = new FakeFetcher({ [HOME]: '<h1>The new collection</h1>' });
    const asked = await run({ batch, mailbox, fetcher: quiet, now: later(60) });
    expect(asked.report).toMatchObject({ emailsFound: 1, emailsRead: 0 });
    expect(asked.state.emails).toEqual({});
    // The page and the email went out in one lot.
    expect(batch.batches).toHaveLength(1);
    expect(batch.batches[0]).toHaveLength(4);

    // Still in the works an hour on: the email is neither read twice nor handed over twice.
    batch.ready = false;
    const waiting = await run({ batch, mailbox, fetcher: quiet, state: asked.state, now: later(120) });
    expect(waiting.report).toMatchObject({ emailsRead: 0, aiCalls: 0, readingsWaiting: 2 });

    batch.ready = true;
    const back = await run({ batch, mailbox, fetcher: quiet, state: waiting.state, now: later(180) });
    expect(back.report).toMatchObject({ emailsRead: 1, readingsWaiting: 0 });
    expect(Object.keys(back.state.emails ?? {})).toHaveLength(1);
    expect(back.feed.promotions.map((promotion) => promotion.sources[0]!.kind)).toEqual(['newsletter']);
  });

  it('hands a country over in one lot at the end of a run in passes', async () => {
    const pages = { ...shown, [`https://${mango!.website}`]: '<h1>30% off coats</h1>' };
    const batch = byBatch();
    let minute = 0;
    const result = await runCountryInPasses({
      country: 'ES',
      now: () => later((minute += 1)),
      shops: [zara!, mango!],
      state: emptyState('ES'),
      fetcher: new FakeFetcher(pages),
      extractor: atOnce(),
      batch,
      shopsPerPass: 1,
      afterPass: () => {},
    });

    expect(batch.batches).toHaveLength(1);
    expect(batch.batches[0]).toHaveLength(4);
    expect(result.report).toMatchObject({ shopsChecked: 2, aiCalls: 4, readingsWaiting: 2 });
  });

  it('drops the texts that wait when a run does not read by batch', async () => {
    const asked = await run({ batch: byBatch() });
    expect(Object.keys(asked.state.readings ?? {})).toHaveLength(1);

    // A day on the page is read at once, as it always was.
    const extractor = atOnce();
    const plain = await run({ extractor, state: asked.state, now: later(DAY) });
    expect(plain.state.readings).toBeUndefined();
    expect(extractor.calls).toHaveLength(2);
    expect(plain.feed.promotions).toHaveLength(1);
  });
});
