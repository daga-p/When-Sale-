import { COUNTRIES, shopsForCountry, type CountryCode } from '@whensale/core';
import { ClaudeBatchExtractor, ClaudeExtractor, READER_MODEL, REFEREE_MODEL } from './extract/claude';
import { HttpFetcher } from './http';
import { FolderMailbox } from './mail/folder';
import { ImapMailbox } from './mail/imap';
import type { DailyBudget, RunReport } from './model';
import type { Mailbox } from './ports';
import { runCountryInPasses } from './passes';
import { FileStore } from './store/file';

type Environment = Record<string, string | undefined>;

export interface EngineOptions {
  /** Where feeds and state are kept. */
  dataDir: string;
  /** Without the AI reading only partner feeds and the sale calendar are processed. */
  useAi: boolean;
  /**
   * Take the two readings of each text at the batch price: half the cost, and
   * the readings come some hours later. It keeps the texts that wait in the
   * state, so it is only for a state that stays private.
   */
  batchReading?: boolean;
  /** The settings, as environment variables. See the README for the list. */
  env: Environment;
  log?: (line: string) => void;
}

export interface OnceOptions {
  countries?: readonly CountryCode[];
  /** Only this many shops per country, most popular first. */
  shopLimit?: number;
  /** Check every shop now, whatever the schedule says. */
  force?: boolean;
  /** Asked before each shop. A true answer ends the run early, keeping what was read so far. */
  shouldStop?: () => boolean;
  /** Told how each country went as soon as it ends, without waiting for the others. */
  onCountry?: (outcome: CountryOutcome) => void;
}

export type CountryOutcome =
  | { country: CountryCode; ok: true; report: RunReport; feedPath: string }
  | { country: CountryCode; ok: false; error: Error };

export interface Engine {
  store: FileStore;
  /** Which sources the settings switch on. Said once at the start, so a missing setting shows in the log. */
  sources: { aiReading: boolean; batchReading: boolean; partnerFeed: boolean; newsletters: boolean };
  /** One pass over the countries, one after the other. A country that fails does not stop the others. */
  runOnce(options?: OnceOptions): Promise<CountryOutcome[]>;
}

/** The newsletter inbox: an IMAP account, or a folder of saved .eml files. Neither is required. */
function newsletterInbox(env: Environment): Mailbox | undefined {
  const { WHENSALE_IMAP_HOST: host, WHENSALE_IMAP_USER: user, WHENSALE_IMAP_PASSWORD: password } = env;
  if (host && user && password) {
    return new ImapMailbox({
      host,
      user,
      password,
      port: env.WHENSALE_IMAP_PORT ? Number(env.WHENSALE_IMAP_PORT) : undefined,
      folder: env.WHENSALE_IMAP_FOLDER || undefined,
    });
  }
  return env.WHENSALE_EMAIL_DIR ? new FolderMailbox(env.WHENSALE_EMAIL_DIR) : undefined;
}

/**
 * A country's state is saved and its feed published after every few shops, so
 * a restart in the middle of a run costs the reading of these few at most.
 */
const SHOPS_PER_PASS = 5;
/** The most the AI reading may cost per day, for all countries together, unless a setting says otherwise. */
const DAILY_BUDGET_USD = 3;

/** A number from a setting. An empty or unreadable value counts as not set. */
function numberSetting(value: string | undefined, fallback: number): number {
  const parsed = value === undefined || value.trim() === '' ? Number.NaN : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

/**
 * The engine as the command line and the server both run it: the same sources,
 * the same models and one daily budget, all taken from the settings.
 */
export function createEngine(options: EngineOptions): Engine {
  const { env, useAi } = options;
  const log = options.log ?? (() => {});
  const store = new FileStore(options.dataDir);
  const fetcher = new HttpFetcher();
  const readerModel = env.WHENSALE_EXTRACT_MODEL || READER_MODEL;
  const refereeModel = env.WHENSALE_REFEREE_MODEL || REFEREE_MODEL;
  const extractor = useAi ? new ClaudeExtractor({ model: readerModel }) : undefined;
  const batch = useAi && options.batchReading ? new ClaudeBatchExtractor({ model: readerModel }) : undefined;
  // The referee reads under its own instructions, so it is a third opinion even when it is the same model.
  const referee = useAi && refereeModel !== 'none' ? new ClaudeExtractor({ model: refereeModel }) : undefined;
  const mailbox = useAi ? newsletterInbox(env) : undefined;
  const awin =
    env.AWIN_PUBLISHER_ID && env.AWIN_ACCESS_TOKEN
      ? { publisherId: env.AWIN_PUBLISHER_ID, accessToken: env.AWIN_ACCESS_TOKEN }
      : undefined;
  const checkHours = numberSetting(env.WHENSALE_CHECK_HOURS, 24);
  const dailyBudgetUsd = numberSetting(env.WHENSALE_DAILY_BUDGET_USD, DAILY_BUDGET_USD);

  // Spending is written down as it happens, one write after the other, so a run
  // that is cut short cannot make the daily cap forget what was already spent.
  let writing: Promise<void> = Promise.resolve();
  const noteSpending = (budget: DailyBudget) => {
    writing = writing.then(() => store.saveBudget(budget)).catch(() => undefined);
  };

  return {
    store,
    sources: {
      aiReading: Boolean(extractor),
      batchReading: Boolean(batch),
      partnerFeed: Boolean(awin),
      newsletters: Boolean(mailbox),
    },
    async runOnce(once = {}) {
      const outcomes: CountryOutcome[] = [];
      for (const country of once.countries ?? COUNTRIES) {
        if (once.shouldStop?.()) break;
        let outcome: CountryOutcome;
        try {
          const result = await runCountryInPasses({
            country,
            now: () => new Date(),
            shops: shopsForCountry(country).slice(0, once.shopLimit ?? Infinity),
            state: await store.load(country),
            fetcher,
            extractor,
            referee,
            batch,
            awin,
            mailbox,
            dailyBudgetUsd,
            budget: await writing.then(() => store.loadBudget()),
            websiteEveryMinutes: checkHours * 60,
            force: once.force,
            shouldStop: once.shouldStop,
            onSpend: noteSpending,
            log: (message) => log(`[${country}] ${message}`),
            shopsPerPass: SHOPS_PER_PASS,
            afterPass: async (pass) => {
              await store.save(pass.state);
              noteSpending(pass.budget);
              await writing;
              await store.publish(pass.feed);
            },
          });
          outcome = { country, ok: true, report: result.report, feedPath: store.feedPath(country) };
        } catch (error) {
          outcome = { country, ok: false, error: error instanceof Error ? error : new Error(String(error)) };
        }
        outcomes.push(outcome);
        once.onCountry?.(outcome);
      }
      return outcomes;
    },
  };
}
