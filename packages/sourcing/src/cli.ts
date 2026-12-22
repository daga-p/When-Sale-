import { COUNTRIES, shopsForCountry, type CountryCode } from '@whensale/core';
import { ClaudeExtractor } from './extract/claude';
import { HttpFetcher } from './http';
import { runCountry } from './pipeline';
import { FileStore } from './store/file';

/**
 * Runs the sourcing engine once.
 *
 *   npm run source -- --country ES --shops 10
 *
 * Reads ANTHROPIC_API_KEY (or an `ant auth login` profile) for the AI reading,
 * and AWIN_PUBLISHER_ID with AWIN_ACCESS_TOKEN for the partner feed. Both are
 * optional: without them the run still builds the sale calendar.
 */
function argument(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main(): Promise<void> {
  const wanted = argument('country')?.toUpperCase();
  const countries = wanted ? [wanted as CountryCode] : [...COUNTRIES];
  for (const country of countries) {
    if (!COUNTRIES.includes(country)) throw new Error(`Unknown country ${country}. Use one of ${COUNTRIES.join(', ')}.`);
  }
  const limit = Number(argument('shops') ?? Infinity);
  const store = new FileStore(argument('data') ?? process.env.WHENSALE_DATA_DIR ?? '.sourcing-data');
  const fetcher = new HttpFetcher();
  const useAi = !process.argv.includes('--no-ai');
  const extractor = useAi ? new ClaudeExtractor() : undefined;
  const awin =
    process.env.AWIN_PUBLISHER_ID && process.env.AWIN_ACCESS_TOKEN
      ? { publisherId: process.env.AWIN_PUBLISHER_ID, accessToken: process.env.AWIN_ACCESS_TOKEN }
      : undefined;

  for (const country of countries) {
    const shops = shopsForCountry(country).slice(0, limit);
    const result = await runCountry({
      country,
      now: new Date(),
      shops,
      state: await store.load(country),
      fetcher,
      extractor,
      awin,
      dailyBudgetUsd: Number(process.env.WHENSALE_DAILY_BUDGET_USD ?? 20),
      force: process.argv.includes('--force'),
      log: (message) => console.log(`[${country}] ${message}`),
    });
    await store.save(result.state);
    await store.publish(result.feed);
    const { dropped, ...summary } = result.report;
    console.log(JSON.stringify({ ...summary, dropped: dropped.length, feed: store.feedPath(country) }, null, 2));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
