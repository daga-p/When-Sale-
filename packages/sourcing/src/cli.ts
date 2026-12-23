import { COUNTRIES, type CountryCode } from '@whensale/core';
import { createEngine } from './engine';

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
  const engine = createEngine({
    dataDir: argument('data') ?? process.env.WHENSALE_DATA_DIR ?? '.sourcing-data',
    useAi: !process.argv.includes('--no-ai'),
    env: process.env,
    log: (line) => console.log(line),
  });
  const outcomes = await engine.runOnce({
    countries,
    shopLimit: Number(argument('shops') ?? Infinity),
    force: process.argv.includes('--force'),
  });
  for (const outcome of outcomes) {
    if (!outcome.ok) {
      console.error(outcome.error);
      process.exitCode = 1;
      continue;
    }
    const { dropped, ...summary } = outcome.report;
    for (const each of dropped) console.log(`[${outcome.country}] dropped ${each.key}: ${each.reason}`);
    console.log(JSON.stringify({ ...summary, dropped: dropped.length, feed: outcome.feedPath }, null, 2));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
