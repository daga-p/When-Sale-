import { shopsForCountry } from '@whensale/core';
import { describe, expect, it } from 'vitest';
import { ReaderUnavailable } from './extract/claude';
import { emptyState } from './model';
import { runCountry } from './pipeline';
import { FakeExtractor, FakeFetcher, FakeMailbox, extracted, newsletter } from './testing';

const now = new Date('2026-12-22T12:00:00Z');
const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
const sephora = shopsForCountry('ES').find((shop) => shop.id === 'sephora-es')!;
const zara = shopsForCountry('ES').find((shop) => shop.id === 'zara-es')!;
const SEPHORA = 'https://sephora.es';
const ZARA = 'https://zara.com/es';
const pages = { [SEPHORA]: '<h1>20% off everything</h1>', [ZARA]: '<h1>20% off everything</h1>' };

const wrongKey = () =>
  new FakeExtractor(() => {
    throw new ReaderUnavailable('claude-haiku-5-5 cannot be used: the API key was refused (401)');
  });

function run(overrides: Partial<Parameters<typeof runCountry>[0]> = {}) {
  return runCountry({ country: 'ES', now, shops: [sephora, zara], state: emptyState('ES'), fetcher: new FakeFetcher(pages), ...overrides });
}

describe('a reader that cannot be used at all', () => {
  it('stops the reading at the first page and leaves every shop due', async () => {
    const fetcher = new FakeFetcher(pages);
    const lines: string[] = [];
    const extractor = wrongKey();
    const broken = await run({ fetcher, extractor, log: (line) => lines.push(line) });

    expect(broken.report).toMatchObject({ readerUnavailable: true, sourceFailures: 0, aiCostUsd: 0 });
    // One page was tried, by the two readers. The second shop was not even fetched.
    expect(extractor.calls).toHaveLength(2);
    expect(fetcher.requested).not.toContain(ZARA);
    expect(lines.filter((line) => line.includes('reading stopped'))).toHaveLength(1);
    expect(broken.state.health[sephora.id]?.website).toBeUndefined();
    expect(broken.state.pages[SEPHORA]?.hash).toBeNull();
    expect(broken.feed.shops.some((shop) => shop.limitedCoverage)).toBe(false);

    // With the key put right, the very next run reads everything. Nothing waits half a day.
    const mended = await run({ extractor: new FakeExtractor(() => [extracted()]), state: broken.state, now: later(60) });
    expect(mended.report).toMatchObject({ readerUnavailable: false, shopsChecked: 2, aiCalls: 4 });
    expect(mended.feed.promotions).toHaveLength(2);
  });

  it('keeps what is already published', async () => {
    const good = await run({ extractor: new FakeExtractor(() => [extracted()]) });
    expect(good.feed.promotions).toHaveLength(2);

    // Half a day later the pages have changed and the key has stopped working.
    const changed = new FakeFetcher({ [SEPHORA]: '<h1>30% off everything</h1>', [ZARA]: '<h1>30% off everything</h1>' });
    const broken = await run({ fetcher: changed, extractor: wrongKey(), state: good.state, now: later(12 * 60) });
    expect(broken.report.readerUnavailable).toBe(true);
    expect(broken.report.expired).toBe(0);
    expect(broken.feed.promotions).toHaveLength(2);
  });

  it('leaves the newsletters for the next run too', async () => {
    const mailbox = new FakeMailbox([newsletter()]);
    const broken = await run({ shops: [zara], fetcher: new FakeFetcher({}), extractor: wrongKey(), mailbox });
    expect(broken.report).toMatchObject({ readerUnavailable: true, emailsRead: 0 });
    expect(Object.keys(broken.state.emails ?? {})).toHaveLength(0);
  });

  it('carries on without the referee when only the referee cannot be used', async () => {
    const lines: string[] = [];
    // The two readers never agree, so every page asks for the referee.
    const extractor = new FakeExtractor((request) => (request.pass === 'first' ? [extracted()] : []));
    const referee = new FakeExtractor(() => {
      throw new ReaderUnavailable('claude-opus-5-6 cannot be used: the API key is not allowed to (403)');
    });
    const result = await run({ extractor, referee, log: (line) => lines.push(line) });

    expect(result.report).toMatchObject({ readerUnavailable: false, shopsChecked: 2 });
    // Asked once, then left alone for the rest of the run.
    expect(referee.calls).toHaveLength(1);
    expect(lines.filter((line) => line.includes('referee is left out'))).toHaveLength(1);
    expect(result.state.health[zara.id]?.website?.lastTriedAt).toBe(now.toISOString());
  });
});
