import { shopsForCountry } from '@whensale/core';
import { describe, expect, it } from 'vitest';
import { ReaderUnavailable } from './extract/claude';
import { emptyState, type CountryState } from './model';
import { runCountryInPasses, type PassesOptions } from './passes';
import type { RunResult } from './pipeline';
import { FakeExtractor, FakeFetcher, FakeMailbox, extracted, newsletter } from './testing';

const start = new Date('2026-12-22T12:00:00Z');
const shops = shopsForCountry('ES').slice(0, 5);
const home = (index: number) => `https://${shops[index]!.website}`;
const pages = Object.fromEntries(shops.map((_, index) => [home(index), '<h1>20% off everything</h1>']));
const reader = () => new FakeExtractor(() => [extracted()]);

/** A run in passes that keeps what `afterPass` was given, as the server's disk would. */
function run(overrides: Partial<PassesOptions> = {}) {
  const kept: RunResult[] = [];
  let minute = 0;
  const done = runCountryInPasses({
    country: 'ES',
    // Each pass starts a minute after the one before.
    now: () => new Date(start.getTime() + (minute += 1) * 60_000),
    shops,
    state: emptyState('ES'),
    fetcher: new FakeFetcher(pages),
    extractor: reader(),
    shopsPerPass: 2,
    afterPass: (result) => {
      kept.push(result);
    },
    ...overrides,
  });
  return { done, kept };
}

describe('a run in passes', () => {
  it('checks every shop that is due, a few at a time, and keeps each pass as it ends', async () => {
    const { done, kept } = run();
    const result = await done;

    // Five shops, two per pass.
    expect(kept.map((pass) => pass.report.shopsChecked)).toEqual([2, 2, 1]);
    expect(kept.map((pass) => pass.report.shopsLeft)).toEqual([3, 1, 0]);
    // The feed grows with every pass, so the first promotions are out long before the last.
    expect(kept.map((pass) => pass.feed.promotions.length)).toEqual([2, 4, 5]);
    expect(result.report).toMatchObject({ shopsChecked: 5, shopsLeft: 0, published: 5, aiCalls: 10 });
    expect(result.report.aiCostUsd).toBeCloseTo(0.1);
    expect(result.budget.spentUsd).toBeCloseTo(0.1);
    expect(result.feed.promotions).toHaveLength(5);
  });

  it('picks up after the last pass that was kept when the run is cut off', async () => {
    // The server is stopped while the second pass is being saved.
    let saved: CountryState | undefined;
    const first = run({
      afterPass: (result) => {
        if (result.report.shopsLeft < 3) throw new Error('stopped');
        saved = result.state;
      },
    });
    await expect(first.done).rejects.toThrow('stopped');
    expect(saved).toBeDefined();

    // Started again an hour later with what was on disk: only the three shops not kept are read.
    const fetcher = new FakeFetcher(pages);
    const extractor = reader();
    const again = run({ state: saved, fetcher, extractor, now: () => new Date(start.getTime() + 3_600_000) });
    const result = await again.done;
    expect(fetcher.requested).not.toContain(home(0));
    expect(fetcher.requested).not.toContain(home(1));
    expect(extractor.calls).toHaveLength(6);
    expect(result.report).toMatchObject({ shopsChecked: 3, shopsLeft: 0 });
    expect(result.feed.promotions).toHaveLength(5);
  });

  it('ends after the shop in hand when asked to stop, and leaves the rest due', async () => {
    const extractor = reader();
    // The request to stop arrives while the first shop is being read.
    const { done, kept } = run({ extractor, shouldStop: () => extractor.calls.length > 0 });
    const result = await done;

    expect(kept).toHaveLength(1);
    expect(result.report).toMatchObject({ shopsChecked: 1, shopsLeft: 4 });
    expect(result.feed.promotions).toHaveLength(1);
    expect(result.state.health[shops[1]!.id]?.website).toBeUndefined();
  });

  it('does not go round in circles when the reader cannot be used', async () => {
    const extractor = new FakeExtractor(() => {
      throw new ReaderUnavailable('claude-haiku-5-5 cannot be used: the API key was refused (401)');
    });
    const { done, kept } = run({ extractor });
    const result = await done;

    expect(kept).toHaveLength(1);
    expect(extractor.calls).toHaveLength(2);
    expect(result.report.readerUnavailable).toBe(true);
  });

  it('checks every shop in one pass when forced', async () => {
    const { done, kept } = run({ force: true });
    const result = await done;

    expect(kept).toHaveLength(1);
    expect(result.report).toMatchObject({ shopsChecked: 5, shopsLeft: 0 });
  });

  it('opens the newsletter inbox once, not once per pass', async () => {
    let opened = 0;
    const mailbox = new FakeMailbox([newsletter()]);
    const receivedSince = mailbox.receivedSince.bind(mailbox);
    mailbox.receivedSince = (since) => {
      opened += 1;
      return receivedSince(since);
    };
    const { done, kept } = run({ mailbox });
    await done;

    expect(kept.length).toBeGreaterThan(1);
    expect(opened).toBe(1);
  });
});
