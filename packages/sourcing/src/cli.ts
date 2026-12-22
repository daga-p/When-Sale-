import { COUNTRIES, shopsForCountry, type CountryCode } from '@whensale/core';
import { ClaudeExtractor, READER_MODEL, REFEREE_MODEL } from './extract/claude';
import { HttpFetcher } from './http';
import { FolderMailbox } from './mail/folder';
import { ImapMailbox } from './mail/imap';
import type { Mailbox } from './ports';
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

/** The newsletter inbox: an IMAP account, or a folder of saved .eml files. Neither is required. */
function newsletterInbox(): Mailbox | undefined {
  const { WHENSALE_IMAP_HOST: host, WHENSALE_IMAP_USER: user, WHENSALE_IMAP_PASSWORD: password } = process.env;
  if (host && user && password) {
    return new ImapMailbox({
      host,
      user,
      password,
      port: process.env.WHENSALE_IMAP_PORT ? Number(process.env.WHENSALE_IMAP_PORT) : undefined,
      folder: process.env.WHENSALE_IMAP_FOLDER || undefined,
    });
  }
  return process.env.WHENSALE_EMAIL_DIR ? new FolderMailbox(process.env.WHENSALE_EMAIL_DIR) : undefined;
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
  const readerModel = process.env.WHENSALE_EXTRACT_MODEL || READER_MODEL;
  const refereeModel = process.env.WHENSALE_REFEREE_MODEL || REFEREE_MODEL;
  const extractor = useAi ? new ClaudeExtractor({ model: readerModel }) : undefined;
  // A referee that is the same model as the reader would add cost and no second opinion.
  const referee =
    useAi && refereeModel !== 'none' && refereeModel !== readerModel
      ? new ClaudeExtractor({ model: refereeModel })
      : undefined;
  const checkHours = Number(process.env.WHENSALE_CHECK_HOURS ?? 12);
  const mailbox = useAi ? newsletterInbox() : undefined;
  let budget = await store.loadBudget();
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
      referee,
      awin,
      mailbox,
      dailyBudgetUsd: Number(process.env.WHENSALE_DAILY_BUDGET_USD ?? 10),
      budget,
      websiteEveryMinutes: checkHours * 60,
      force: process.argv.includes('--force'),
      log: (message) => console.log(`[${country}] ${message}`),
    });
    budget = result.budget;
    await store.save(result.state);
    await store.saveBudget(budget);
    await store.publish(result.feed);
    const { dropped, ...summary } = result.report;
    for (const each of dropped) console.log(`[${country}] dropped ${each.key}: ${each.reason}`);
    console.log(JSON.stringify({ ...summary, dropped: dropped.length, feed: store.feedPath(country) }, null, 2));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
