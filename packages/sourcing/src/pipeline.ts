import {
  COUNTRY_INFO,
  phaseAt,
  type CountryCode,
  type CountryFeed,
  type Promotion,
  type PromotionSource,
  type Shop,
  type SourceKind,
} from '@whensale/core';
import { candidateFromExtraction, candidateKey } from './candidates';
import { agree, union } from './extract/agree';
import { ExtractionFailed, READER_RULES, ReaderUnavailable } from './extract/claude';
import { shopHistories } from './history';
import { findSalePages, htmlToText } from './html';
import { DEFAULT_USER_AGENT } from './http';
import type {
  Candidate,
  CountryState,
  DailyBudget,
  PendingReading,
  RunReport,
  SourceHealth,
  StoredPromotion,
} from './model';
import type {
  BatchExtractor,
  ExtractedPromotion,
  ExtractionRequest,
  Extractor,
  Fetcher,
  Logger,
  Mailbox,
  NewsletterEmail,
} from './ports';
import { RobotsCache } from './robots';
import { awinToCandidate, fetchAwinPromotions, type AwinConfig } from './sources/awin';
import { calendarEvents } from './sources/events';
import {
  NEWSLETTER_DAYS,
  NEWSLETTER_SHELF_DAYS,
  countryOfRecipients,
  emailToText,
  shopOfSender,
} from './sources/newsletter';
import { addMinutes, localDate, sha256 } from './util';
import { checkCandidate, faultOf } from './validate';

export interface RunOptions {
  country: CountryCode;
  now: Date;
  shops: Shop[];
  state: CountryState;
  fetcher: Fetcher;
  /** Without an extractor only partner feeds and the calendar are processed. */
  extractor?: Extractor;
  /**
   * A third reader that settles a page when the two readings differ or one of
   * them fails. Without it, such a page is simply read again later.
   */
  referee?: Extractor;
  /**
   * Takes the two readings of every text at the batch price. A text is then
   * handed over in one run and its readings are used by a later one, usually
   * the next. Only with an extractor, which reads at once what a batch failed
   * to give. Without this, every text is read at once.
   */
  batch?: BatchExtractor;
  awin?: AwinConfig;
  /** The inbox signed up to the shops' newsletters. Read only when there is an extractor. */
  mailbox?: Mailbox;
  /** The most the AI reading may cost per day, in US dollars, for all countries together. 3 by default. */
  dailyBudgetUsd?: number;
  /** What has been spent today so far, by every country. Pass the last run's `budget` back in. */
  budget?: DailyBudget;
  /** How long to leave a shop's website between checks. A day by default. */
  websiteEveryMinutes?: number;
  userAgent?: string;
  /** Check every shop now, whatever the schedule says. */
  force?: boolean;
  /**
   * The most shops to check in this pass. The others that are due stay due and
   * are counted in the report's `shopsLeft`, for a pass that follows at once.
   */
  maxShops?: number;
  /** Asked before each shop and each email. A true answer leaves the rest for a later pass. */
  shouldStop?: () => boolean;
  /** Told today's spending each time it grows, so it can be written down before the run ends. */
  onSpend?: (budget: DailyBudget) => void;
  log?: Logger;
}

export interface RunResult {
  state: CountryState;
  /** Today's spending after this run, to hand to the next run of any country. */
  budget: DailyBudget;
  feed: CountryFeed;
  report: RunReport;
}

/** Shop websites are read once a day: each changed page costs an AI reading. */
const WEBSITE_MINUTES = 24 * 60;
/** The partner feed costs nothing to read, so it is read hourly. */
const PARTNER_FEED_MINUTES = 60;
/** A candidate that failed a passing check waits this long, times the number of tries. */
const RETRY_MINUTES = 15;
const MAX_TRIES = 3;
/** A shop with a page whose reading failed or stayed unsettled is looked at again this soon. */
const REREAD_MINUTES = 60;
/** This many texts waiting to be handed to the batch readers go out without waiting for the end of the run. */
const HAND_OVER_AT = 100;
/** A text that could not be handed over for this long is let go, and its page is fetched afresh. */
const HAND_OVER_WITHIN_MS = 24 * 3_600_000;
/** A source that fails this many times in a row marks the shop's coverage as limited. */
const UNHEALTHY_AFTER = 3;
const AWIN = '__awin';
const MAILBOX = '__mailbox';
const DAY_MS = 86_400_000;
/**
 * Sent with every request for a shop's page, so a shop that serves several
 * countries answers with the page for this one and in its language.
 */
const ACCEPT_LANGUAGE: Record<CountryCode, string> = {
  ES: 'es-ES,es;q=0.9,en;q=0.2',
  FR: 'fr-FR,fr;q=0.9,en;q=0.2',
  IT: 'it-IT,it;q=0.9,en;q=0.2',
  DE: 'de-DE,de;q=0.9,en;q=0.2',
  GB: 'en-GB,en;q=0.9',
  US: 'en-US,en;q=0.9',
  AU: 'en-AU,en;q=0.9',
};

/** Notes that a source was tried. `ok` is null while the outcome is still open: its readings are not back yet. */
function touch(state: CountryState, shopId: string, kind: SourceKind, now: string, ok: boolean | null): void {
  const shop = (state.health[shopId] ??= {});
  const health: SourceHealth = shop[kind] ?? { lastSuccessAt: null, lastTriedAt: null, consecutiveFailures: 0 };
  health.lastTriedAt = now;
  if (ok === null) {
    // Neither a success nor a failure yet.
  } else if (ok) {
    health.lastSuccessAt = now;
    health.consecutiveFailures = 0;
  } else {
    health.consecutiveFailures += 1;
  }
  shop[kind] = health;
}

function isDue(state: CountryState, shopId: string, kind: SourceKind, minutes: number, now: Date): boolean {
  const last = state.health[shopId]?.[kind]?.lastTriedAt;
  return !last || now.getTime() - Date.parse(last) >= minutes * 60_000 - 5_000;
}

/**
 * True while one of the shop's pages waits for another reading: the last one
 * failed, or the two readers differed and nobody settled it. Such a shop is
 * looked at again within the hour and not a day later, so a fault that
 * passes (a busy service, a key put right) does not leave a shop empty all day.
 * A page is given up after three tries, until it changes.
 */
function hasPageToReadAgain(state: CountryState, shop: Shop): boolean {
  const urls = [`https://${shop.website}`, ...(state.shopConfig[shop.id]?.salePages ?? [])];
  return urls.some((url) => {
    const tries = state.pages[url]?.disagreements ?? 0;
    return tries > 0 && tries < MAX_TRIES;
  });
}

function sameDay(a: string | null, b: string | null): boolean {
  return (a?.slice(0, 10) ?? null) === (b?.slice(0, 10) ?? null);
}

/**
 * Settles the dates of a promotion from what each source says. A partner feed
 * is the shop's own statement and wins. Otherwise sources must agree on the
 * day: when they do not, the date is shown as "not announced", never picked.
 */
function settleDates(promotion: StoredPromotion): void {
  const partner = promotion.dates.partner_feed;
  if (partner) {
    promotion.startsAt = partner.startsAt;
    promotion.endsAt = partner.endsAt;
    return;
  }
  const all = Object.values(promotion.dates);
  const first = all[0];
  if (!first) return;
  promotion.startsAt = all.every((each) => sameDay(each.startsAt, first.startsAt)) ? first.startsAt : null;
  promotion.endsAt = all.every((each) => sameDay(each.endsAt, first.endsAt)) ? first.endsAt : null;
}

/** Folds a checked candidate into what is already known about the same promotion. */
function upsert(state: CountryState, key: string, candidate: Candidate, now: string): 'published' | 'refreshed' {
  const existing = state.promotions[key];
  const kind = candidate.source.kind;
  const fromPartner = kind === 'partner_feed';
  if (!existing || existing.status === 'expired') {
    if (existing) {
      // Keep the ended promotion for the shop's sale history, under its own key.
      const archiveKey = `${key}#${existing.id}`;
      state.promotions[archiveKey] = { ...existing, key: archiveKey };
    }
    state.promotions[key] = {
      key,
      id: sha256(`${key}|${now}`).slice(0, 16),
      shopId: candidate.shopId,
      country: candidate.country,
      type: candidate.type,
      title: candidate.title,
      discount: candidate.discount,
      code: candidate.code,
      codeRequired: candidate.codeRequired,
      startsAt: candidate.startsAt,
      endsAt: candidate.endsAt,
      conditions: candidate.conditions,
      channels: candidate.channels,
      categories: candidate.categories,
      url: candidate.trackingUrl ?? candidate.url,
      sources: [candidate.source],
      verified: fromPartner,
      firstSeenAt: now,
      lastCheckedAt: now,
      status: 'live',
      mayNotWork: false,
      misses: 0,
      failedReports: [],
      workedReports: 0,
      pushEligible: fromPartner,
      dates: { [kind]: { startsAt: candidate.startsAt, endsAt: candidate.endsAt } },
    };
    return 'published';
  }

  const hasPartner = fromPartner || existing.sources.some((source) => source.kind === 'partner_feed');
  existing.sources = [...existing.sources.filter((source) => source.kind !== kind), candidate.source];
  existing.dates[kind] = { startsAt: candidate.startsAt, endsAt: candidate.endsAt };
  settleDates(existing);
  if (fromPartner || !hasPartner) {
    if (fromPartner || existing.sources.length === 1) existing.title = candidate.title;
    existing.conditions = { ...existing.conditions, ...candidate.conditions };
    existing.channels = [...new Set([...existing.channels, ...candidate.channels])];
    // The latest reading decides, so a shop that gains a category sees its promotions filed there too.
    existing.categories = candidate.categories;
  }
  if (candidate.trackingUrl) existing.url = candidate.trackingUrl;
  const kinds = new Set(existing.sources.map((source) => source.kind));
  existing.verified = kinds.has('partner_feed') || kinds.size >= 2;
  existing.pushEligible = existing.verified && !existing.mayNotWork;
  existing.lastCheckedAt = now;
  existing.misses = 0;
  return 'refreshed';
}

/**
 * One shop can show the same offer on two pages, say a banner on the home page
 * and the full terms on the sale page. They are one sighting: dates one page
 * leaves out are taken from the other, and dates that clash are left out.
 */
function combineSightings(candidates: Candidate[]): Candidate[] {
  const combined = new Map<string, Candidate>();
  for (const candidate of candidates) {
    const id = `${candidateKey(candidate)}|${candidate.source.kind}`;
    const earlier = combined.get(id);
    if (!earlier) {
      combined.set(id, candidate);
      continue;
    }
    const pick = (a: string | null, b: string | null) => (a && b ? (sameDay(a, b) ? a : null) : (a ?? b));
    const richer = candidate.endsAt && !earlier.endsAt ? candidate : earlier;
    combined.set(id, {
      ...richer,
      startsAt: pick(earlier.startsAt, candidate.startsAt),
      endsAt: pick(earlier.endsAt, candidate.endsAt),
      conditions: { ...earlier.conditions, ...candidate.conditions },
    });
  }
  return [...combined.values()];
}

export function toPublic(stored: StoredPromotion): Promotion {
  const { key, misses, failedReports, workedReports, pushEligible, recheck, dates, ...promotion } = stored;
  void key, misses, failedReports, workedReports, pushEligible, recheck, dates;
  return promotion;
}

/** Builds the document the app downloads for one country. */
export function buildFeed(state: CountryState, shops: Shop[], now: Date): CountryFeed {
  const promotions = Object.values(state.promotions)
    .filter((promotion) => promotion.status === 'live' || promotion.status === 'upcoming')
    .map(toPublic)
    .sort((a, b) => a.id.localeCompare(b.id));
  const histories = shopHistories(Object.values(state.promotions), now);
  return {
    version: 1,
    country: state.country,
    generatedAt: now.toISOString(),
    shops: shops.map((shop) => {
      const health = Object.values(state.health[shop.id] ?? {});
      const limited = health.some((source) => source.consecutiveFailures >= UNHEALTHY_AFTER);
      const history = histories.get(shop.id);
      return { ...shop, ...(limited && { limitedCoverage: true }), ...(history && { history }) };
    }),
    promotions,
    events: state.events,
  };
}

/**
 * One unattended pass over a country: collect from every source that is due,
 * read and check what was found, publish what passes, retry or drop the rest,
 * and retire what has ended. Nothing waits for a person.
 */
export async function runCountry(options: RunOptions): Promise<RunResult> {
  const { country, now, shops, fetcher, extractor } = options;
  const state: CountryState = structuredClone(options.state);
  const log = options.log ?? (() => {});
  const nowIso = now.toISOString();
  const info = COUNTRY_INFO[country];
  const today = localDate(now, info.timeZone);
  const budgetCap = options.dailyBudgetUsd ?? 3;
  const websiteMinutes = options.websiteEveryMinutes ?? WEBSITE_MINUTES;
  // A promotion its shop no longer shows goes after about a day: at the second daily look, or the third of more frequent ones.
  const websiteMisses = websiteMinutes >= 24 * 60 ? 2 : 3;
  const maxShops = options.maxShops ?? Infinity;
  const robots = new RobotsCache(fetcher, options.userAgent ?? DEFAULT_USER_AGENT);
  const shopById = new Map(shops.map((shop) => [shop.id, shop]));

  const report: RunReport = {
    country,
    startedAt: nowIso,
    shopsChecked: 0,
    shopsLeft: 0,
    pagesFetched: 0,
    pagesUnchanged: 0,
    pagesBlockedByRobots: 0,
    emailsFound: 0,
    emailsRead: 0,
    emailsSkipped: 0,
    sourceFailures: 0,
    candidates: 0,
    published: 0,
    refreshed: 0,
    waitingForRetry: 0,
    dropped: [],
    disagreements: 0,
    expired: 0,
    aiCalls: 0,
    refereeCalls: 0,
    readingsWaiting: 0,
    aiCostUsd: 0,
    budgetExhausted: false,
    readerUnavailable: false,
  };

  const utcDay = nowIso.slice(0, 10);
  const budget: DailyBudget =
    options.budget?.day === utcDay ? { ...options.budget } : { day: utcDay, spentUsd: 0 };
  /**
   * Also takes a negative amount: a bill that came in under what was set aside
   * for it. `day` is the day the money was set aside on. The correction of an
   * earlier day's reckoning is reported, and leaves today's cap alone.
   */
  const spend = (usd: number, day = utcDay) => {
    report.aiCostUsd += usd;
    if (day !== budget.day) return;
    budget.spentUsd = Math.max(0, budget.spentUsd + usd);
    if (usd !== 0) options.onSpend?.({ ...budget });
  };
  /** Close to the cap, only the most popular shops are still read. At the cap, none are. */
  const mayRead = (shop: Shop) => {
    if (budget.spentUsd >= budgetCap) {
      report.budgetExhausted = true;
      return false;
    }
    return budget.spentUsd < budgetCap * 0.8 || shop.rank <= 20;
  };

  /**
   * Set when the reader turns out to be unusable: a wrong key, no credit. What
   * is left of the reading is then put off, and nothing is marked as tried, so
   * the next run picks it all up again once the reader works.
   */
  let readerDown = false;
  let refereeDown = false;
  const giveUpReading = (error: ReaderUnavailable) => {
    readerDown = true;
    report.readerUnavailable = true;
    log(`reading stopped for this run: ${error.message}`);
  };

  type Reading = { ok: true; promotions: ExtractedPromotion[] } | { ok: false; error: unknown };
  type Settled = { agreed: ExtractedPromotion[]; disputed: number; refereed: boolean };

  /** One reading taken at once, with its cost counted whether or not it gave anything. */
  const readNow = async (request: Omit<ExtractionRequest, 'pass'>, pass: 'first' | 'second'): Promise<Reading> => {
    report.aiCalls += 1;
    try {
      const result = await extractor!.extract({ ...request, pass });
      spend(result.costUsd);
      return { ok: true, promotions: result.promotions };
    } catch (error) {
      if (error instanceof ExtractionFailed) spend(error.costUsd);
      return { ok: false, error };
    }
  };

  /**
   * Settles the two readings of one text. What they do not settle goes to the
   * referee, whose reading counts as a third: a promotion is kept when any two
   * of the three agree. Throws when no reading could be used.
   */
  const settle = async (
    request: Omit<ExtractionRequest, 'pass'>,
    label: string,
    taken: Reading[],
  ): Promise<Settled> => {
    const { shop } = request;
    const readings = taken.flatMap((reading) => (reading.ok ? [reading.promotions] : []));
    const failure = taken.find((reading) => !reading.ok);
    const down = taken.find((reading) => !reading.ok && reading.error instanceof ReaderUnavailable);
    if (down && !down.ok) throw down.error;
    const [first, second] = readings;

    let agreed: ExtractedPromotion[] = [];
    let disputed = 0;
    if (first && second) ({ agreed, disputed } = agree(first, second));
    report.disagreements += disputed;
    if (disputed > 0) log(`${shop.id}: the two readings of ${label} differ on ${disputed} promotion(s)`);

    let refereed = false;
    if (first && (disputed > 0 || failure) && options.referee && !refereeDown && mayRead(shop)) {
      report.aiCalls += 1;
      report.refereeCalls += 1;
      try {
        const third = await options.referee.extract({ ...request, pass: 'referee' });
        spend(third.costUsd);
        agreed = union(agreed, ...readings.map((reading) => agree(third.promotions, reading).agreed));
        refereed = true;
      } catch (error) {
        if (error instanceof ExtractionFailed) spend(error.costUsd);
        if (error instanceof ReaderUnavailable) {
          // The two readers still work. Only the third opinion is done without for the rest of this run.
          refereeDown = true;
          log(`the referee is left out of this run: ${error.message}`);
        } else {
          log(`${shop.id}: the referee reading of ${label} failed (${(error as Error).message})`);
        }
      }
    }
    if (!refereed && failure && !failure.ok) throw failure.error;
    return { agreed, disputed, refereed };
  };

  /** Two independent readings of one text, taken at once, and settled. */
  const readTwice = async (request: Omit<ExtractionRequest, 'pass'>, label: string) =>
    settle(request, label, await Promise.all([readNow(request, 'first'), readNow(request, 'second')]));

  const candidates: Candidate[] = [];
  /** Keys that some source showed in this run. */
  const seen = new Set<string>();
  /** Keys that a page showed under earlier reading rules and no longer shows under today's. */
  const ruledOut = new Set<string>();
  /** Sources that were read in full this run, so "not seen" really means "gone". */
  const websiteChecked = new Set<string>();
  let partnerChecked = false;

  /**
   * What the reading of a page means for the page and for this run, whichever
   * way the reading was taken. `seenAt` is when the page was fetched.
   */
  const takePageReading = async (
    visit: { shop: Shop; url: string; text: string; hash: string; rules: string; seenAt: string },
    read: () => Promise<Settled>,
  ): Promise<'read' | 'failed' | 'down'> => {
    const { shop, url, text, hash, rules } = visit;
    const page = (state.pages[url] ??= { hash: null, checkedAt: nowIso, promotionKeys: [], disagreements: 0 });
    const sameRules = page.rules === rules;
    try {
      const { agreed, disputed, refereed } = await read();

      const found = agreed.map((promotion) => candidateFromExtraction(promotion, shop, url, text, visit.seenAt));
      candidates.push(...found);
      log(`${shop.id}: read ${url}, ${found.length} promotion(s)${refereed ? ', settled by the referee' : ''}`);
      // Once the referee has ruled, the page is settled until it changes. Without
      // a ruling, a page the readings differ on is read again, up to three times.
      const open = refereed ? 0 : disputed;
      // Counted whether or not the page changed in between: a page that differs on
      // every visit would otherwise start its three quick tries afresh each hour.
      page.disagreements = open > 0 ? page.disagreements + 1 : 0;
      page.hash = hash;
      const keys = found.map(candidateKey);
      // The first settled reading under new rules decides what the old ones let through, without waiting for
      // the usual misses. A reading the readers still differ on decides nothing: the usual misses apply.
      if (!sameRules && open === 0) for (const key of page.promotionKeys) if (!keys.includes(key)) ruledOut.add(key);
      page.rules = rules;
      page.promotionKeys = keys;
      return 'read';
    } catch (error) {
      if (error instanceof ReaderUnavailable) {
        // Not this page's fault. It keeps its old hash and is read on a later run.
        giveUpReading(error);
        for (const key of page.promotionKeys) seen.add(key);
        return 'down';
      }
      report.sourceFailures += 1;
      page.disagreements += 1;
      page.hash = hash;
      page.rules = rules;
      for (const key of page.promotionKeys) seen.add(key);
      log(`${shop.id}: reading ${url} failed (${(error as Error).message})`);
      return 'failed';
    }
  };

  /** The same for one of a shop's emails. One that could not be read is not marked, so a later run tries again. */
  const takeEmailReading = async (
    email: { shop: Shop; text: string; mark: string; receivedAt: string },
    read: (label: string) => Promise<Settled>,
  ): Promise<void> => {
    const { shop, receivedAt } = email;
    // Named by its day, never by its subject: a subject can carry a person's name and the log may be public.
    const label = `a newsletter of ${receivedAt.slice(0, 10)}`;
    try {
      const { agreed } = await read(label);
      const found = agreed.map((promotion) =>
        candidateFromExtraction(promotion, shop, `https://${shop.website}`, email.text, receivedAt, 'newsletter'),
      );
      candidates.push(...found);
      (state.emails ??= {})[email.mark] = receivedAt;
      report.emailsRead += 1;
      log(`${shop.id}: read ${label}, ${found.length} promotion(s)`);
    } catch (error) {
      if (error instanceof ReaderUnavailable) {
        giveUpReading(error);
        return;
      }
      report.sourceFailures += 1;
      log(`${shop.id}: reading ${label} failed (${(error as Error).message})`);
    }
  };

  // The batch readers are only used with a reader that can step in for them.
  const batch = extractor ? options.batch : undefined;
  // Texts left waiting by a run that read by batch are of no use to one that does not.
  if (!batch) delete state.readings;
  const waitingFor: Record<string, PendingReading> = batch ? (state.readings ??= {}) : {};
  const ask = (request: Omit<ExtractionRequest, 'pass'>, part: Pick<PendingReading, 'page' | 'email'>) => {
    const reservedUsd =
      batch!.estimateUsd({ ...request, pass: 'first' }) + batch!.estimateUsd({ ...request, pass: 'second' });
    const job: PendingReading = {
      id: sha256(`${request.url}|${nowIso}|${sha256(request.text)}`).slice(0, 24),
      shopId: request.shop.id,
      url: request.url,
      text: request.text,
      today: request.today,
      createdAt: nowIso,
      reservedUsd,
      ...part,
    };
    waitingFor[job.id] = job;
    report.aiCalls += 2;
    // Counted now, so the daily cap holds before the bill is known. The bill corrects it.
    spend(reservedUsd);
    return job;
  };

  /** Takes a text that was never handed over off the list, with what was set aside for it. */
  const letGo = (job: PendingReading) => {
    delete waitingFor[job.id];
    spend(-job.reservedUsd, job.createdAt.slice(0, 10));
  };
  const requestOf = (job: PendingReading, shop: Shop): Omit<ExtractionRequest, 'pass'> => ({
    shop,
    url: job.url,
    text: job.text,
    today: job.today,
    ...(job.email ? { medium: 'newsletter' as const } : {}),
  });

  // 0. Readings asked for at the batch price by an earlier run, as far as they are back.
  if (batch) {
    const batches = new Map<string, PendingReading[]>();
    for (const job of Object.values(waitingFor)) {
      if (job.batchId) {
        batches.set(job.batchId, [...(batches.get(job.batchId) ?? []), job]);
      } else if (!shopById.has(job.shopId) || now.getTime() - Date.parse(job.createdAt) > HAND_OVER_WITHIN_MS) {
        letGo(job);
      }
    }
    /** Shops with a page reading back in this run, and whether each of them went well and covered the whole shop. */
    const back = new Map<string, boolean>();
    for (const [batchId, jobs] of batches) {
      if (readerDown || options.shouldStop?.()) break;
      let outcomes: Awaited<ReturnType<BatchExtractor['collect']>>;
      try {
        outcomes = await batch.collect(batchId);
      } catch (error) {
        if (error instanceof ReaderUnavailable) giveUpReading(error);
        else {
          report.sourceFailures += 1;
          log(`could not ask after a batch of readings (${(error as Error).message})`);
        }
        continue;
      }
      if (!outcomes) continue;
      log(`the readings of ${jobs.length} text(s) asked for at the batch price are back`);

      for (const job of jobs) {
        delete waitingFor[job.id];
        const both = [outcomes.get(`${job.id}-1`), outcomes.get(`${job.id}-2`)];
        // The bill takes the place of what was set aside.
        const billUsd = both.reduce((sum, outcome) => sum + (outcome?.costUsd ?? 0), 0);
        spend(billUsd - job.reservedUsd, job.createdAt.slice(0, 10));
        // The shop has left the directory since.
        const shop = shopById.get(job.shopId);
        if (!shop) continue;

        const request = requestOf(job, shop);
        const read = async (label: string): Promise<Settled> => {
          const taken: Reading[] = [];
          for (const [index, pass] of (['first', 'second'] as const).entries()) {
            const outcome = both[index];
            if (outcome?.ok) {
              taken.push({ ok: true, promotions: outcome.promotions });
              continue;
            }
            const reason = outcome?.reason ?? 'no reading came back';
            // A reading the batch did not give is taken at once, at the usual price, so a batch
            // that goes wrong costs a little more and never leaves a shop unread.
            if (!readerDown && mayRead(shop)) {
              log(`${shop.id}: the batch gave no ${pass} reading of ${label} (${reason}). Reading it now.`);
              taken.push(await readNow(request, pass));
            } else {
              taken.push({ ok: false, error: new Error(reason) });
            }
          }
          return settle(request, label, taken);
        };

        if (job.email) {
          await takeEmailReading({ shop, text: job.text, ...job.email }, read);
        } else if (job.page) {
          const { hash, rules, wholeShop } = job.page;
          const visit = { shop, url: job.url, text: job.text, hash, rules, seenAt: job.createdAt };
          const went = await takePageReading(visit, () => read(job.url));
          back.set(shop.id, (back.get(shop.id) ?? true) && went === 'read' && wholeShop);
          const health = state.health[shop.id]?.website;
          if (went === 'failed' && health) health.consecutiveFailures += 1;
          // A reading cut short by a reader that cannot be used leaves the shop due, as it does on a visit.
          if (went === 'down' && health) health.lastTriedAt = null;
        }
      }
    }
    // A shop whose every page has now been read was read in full, a few hours after it was fetched.
    for (const [shopId, well] of back) {
      const shop = shopById.get(shopId)!;
      const more = Object.values(waitingFor).some((job) => job.page && job.shopId === shopId);
      if (!well || more || hasPageToReadAgain(state, shop)) continue;
      websiteChecked.add(shopId);
      const health = state.health[shopId]?.website;
      if (health) {
        health.lastSuccessAt = nowIso;
        health.consecutiveFailures = 0;
      }
      for (const url of [`https://${shop.website}`, ...(state.shopConfig[shopId]?.salePages ?? [])]) {
        for (const key of state.pages[url]?.promotionKeys ?? []) seen.add(key);
      }
    }
  }

  // 1. Partner feed, hourly.
  if (options.awin && (options.force || isDue(state, AWIN, 'partner_feed', PARTNER_FEED_MINUTES, now))) {
    try {
      const promotions = await fetchAwinPromotions(fetcher, options.awin, country);
      for (const promotion of promotions) {
        const candidate = awinToCandidate(promotion, country, shops, state.shopConfig, nowIso);
        if (candidate) candidates.push(candidate);
      }
      partnerChecked = true;
      touch(state, AWIN, 'partner_feed', nowIso, true);
      log(`awin ${country}: ${promotions.length} promotions`);
    } catch (error) {
      report.sourceFailures += 1;
      touch(state, AWIN, 'partner_feed', nowIso, false);
      log(`awin ${country}: failed (${(error as Error).message})`);
    }
  }

  // 2. Shop websites.
  for (const shop of shops) {
    if (readerDown) break;
    const due =
      options.force ||
      isDue(state, shop.id, 'website', websiteMinutes, now) ||
      (hasPageToReadAgain(state, shop) && isDue(state, shop.id, 'website', REREAD_MINUTES, now));
    if (!due) continue;
    if (report.shopsChecked >= maxShops || options.shouldStop?.()) {
      report.shopsLeft += 1;
      continue;
    }
    report.shopsChecked += 1;

    // A user-report recheck forgets what the pages looked like, which forces a fresh read.
    const flagged = Object.values(state.promotions).filter((p) => p.shopId === shop.id && p.recheck);
    for (const promotion of flagged) {
      promotion.recheck = false;
      for (const source of promotion.sources) {
        const page = state.pages[source.url];
        if (page) page.hash = null;
      }
    }

    const home = `https://${shop.website}`;
    const config = (state.shopConfig[shop.id] ??= {});
    const queue = [home, ...(config.salePages ?? [])];
    let failed = false;
    let skipped = false;
    /** Pages whose readings were asked for in this visit, and whether any page is waiting for its readings. */
    const asked: PendingReading[] = [];
    let awaiting = false;

    for (let index = 0; index < queue.length; index += 1) {
      if (readerDown) break;
      const url = queue[index]!;
      if (!(await robots.allows(url).catch(() => false))) {
        report.pagesBlockedByRobots += 1;
        failed = true;
        continue;
      }
      let html: string;
      try {
        const result = await fetcher.get(url, {
          'accept-language': ACCEPT_LANGUAGE[country],
        });
        if (!result.ok) throw new Error(`status ${result.status}`);
        html = result.text;
        report.pagesFetched += 1;
      } catch (error) {
        report.sourceFailures += 1;
        failed = true;
        log(`${shop.id}: could not fetch ${url} (${(error as Error).message})`);
        continue;
      }

      // First visit: find the shop's sale pages from its home page and read them in this run too.
      let text: string;
      try {
        if (index === 0 && config.salePages === undefined) {
          config.salePages = findSalePages(html, url);
          queue.push(...config.salePages);
        }
        text = htmlToText(html);
      } catch (error) {
        // One odd page must never end the run for every other shop.
        report.sourceFailures += 1;
        failed = true;
        log(`${shop.id}: could not make sense of ${url} (${(error as Error).message})`);
        continue;
      }

      const hash = sha256(text);
      const page = (state.pages[url] ??= { hash: null, checkedAt: nowIso, promotionKeys: [], disagreements: 0 });
      page.checkedAt = nowIso;

      // A page is read again when its words change, and once when the reading rules or the shop's categories do.
      const rules = `${READER_RULES}|${shop.categories.join(',')}`;
      const sameRules = page.rules === rules;
      const unchanged = page.hash === hash && sameRules;
      if (unchanged && (page.disagreements === 0 || page.disagreements >= MAX_TRIES)) {
        report.pagesUnchanged += 1;
        for (const key of page.promotionKeys) seen.add(key);
        continue;
      }
      if (!extractor || !mayRead(shop)) {
        // Not read this time. The page keeps its old hash, so it is read on a later run.
        skipped = true;
        for (const key of page.promotionKeys) seen.add(key);
        continue;
      }

      if (batch) {
        // Its readings are asked for at the batch price and used by a later run. Until then the page counts as not read.
        const waiting = Object.values(waitingFor).find((job) => job.page && job.url === url);
        // A text that was never handed over gives way to the page as it is now.
        if (waiting && !waiting.batchId) letGo(waiting);
        if (!waiting?.batchId) {
          asked.push(ask({ shop, url, text, today }, { page: { hash, rules, wholeShop: false } }));
        }
        awaiting = true;
        for (const key of page.promotionKeys) seen.add(key);
        continue;
      }

      const went = await takePageReading({ shop, url, text, hash, rules, seenAt: nowIso }, () =>
        readTwice({ shop, url, text, today }, url),
      );
      if (went === 'failed') failed = true;
    }

    // A shop whose reading was cut short is not marked as tried: it is due again on the next run.
    if (readerDown) break;
    // Pages skipped to save budget are not the shop's fault, so they do not count against its health.
    for (const job of asked) job.page!.wholeShop = !failed && !skipped;
    // While readings are on their way the visit is neither a success nor a failure yet.
    touch(state, shop.id, 'website', nowIso, failed ? false : awaiting ? null : true);
    if (!failed && !skipped && !awaiting) websiteChecked.add(shop.id);
  }

  // 3. Newsletters: the shops' own emails, for what their websites do not show a crawler.
  if (options.mailbox && extractor && !readerDown && !options.shouldStop?.()) {
    const dealtWith = (state.emails ??= {});
    const since = new Date(now.getTime() - NEWSLETTER_DAYS * DAY_MS);
    for (const [id, receivedAt] of Object.entries(dealtWith)) {
      if (Date.parse(receivedAt) < since.getTime() - DAY_MS) delete dealtWith[id];
    }
    let inbox: NewsletterEmail[] = [];
    try {
      inbox = await options.mailbox.receivedSince(since);
      touch(state, MAILBOX, 'newsletter', nowIso, true);
    } catch (error) {
      report.sourceFailures += 1;
      touch(state, MAILBOX, 'newsletter', nowIso, false);
      log(`newsletters: could not open the inbox (${(error as Error).message})`);
    }
    inbox.sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));

    // Emails that are not a shop's newsletter may be private, so nothing about
    // them is logged or kept: no sender, no subject, and only a hash of the id.
    const unread: Record<string, number> = {};
    let waiting = 0;
    for (const email of inbox) {
      if (readerDown || options.shouldStop?.()) break;
      // The number sets these marks apart from older ones, which were also given to
      // emails whose check had only failed for the moment, or was made as of the wrong day.
      const mark = sha256(`3:${email.id}`).slice(0, 16);
      const signedUpFor = countryOfRecipients(email.to);
      // Another country's run deals with its own emails.
      if (signedUpFor && signedUpFor !== country) continue;
      if (signedUpFor) report.emailsFound += 1;
      if (dealtWith[mark]) continue;
      // Its readings are on their way.
      if (Object.values(waitingFor).some((job) => job.email?.mark === mark)) continue;
      const shop = signedUpFor ? shopOfSender(email.from, shops, state.shopConfig) : undefined;
      if (!shop || !email.authenticated) {
        // Nothing is ever published from an email that cannot be tied to a shop and proven genuine.
        // The reason is given only for a sender that is a shop: it names the domains that signed the email.
        const why = !signedUpFor
          ? 'not sent to a country address'
          : !shop
            ? 'sender is not a shop in the directory'
            : `not proven to come from ${shop.id}: ${email.unproven?.why ?? 'no reason given'}`;
        unread[why] = (unread[why] ?? 0) + 1;
        // An email whose check could not be made is looked at again by the next run.
        if (signedUpFor && !(shop && email.unproven?.retry)) dealtWith[mark] = email.receivedAt;
        report.emailsSkipped += 1;
        continue;
      }
      // Left for a later run when the budget is nearly spent.
      if (!mayRead(shop)) {
        waiting += 1;
        continue;
      }

      const text = emailToText(email);
      const request = {
        shop,
        url: `https://${shop.website}`,
        text,
        today: localDate(new Date(email.receivedAt), info.timeZone),
        medium: 'newsletter' as const,
      };
      if (batch) {
        // Marked as dealt with only when its readings are back.
        ask(request, { email: { mark, receivedAt: email.receivedAt } });
        continue;
      }
      await takeEmailReading({ shop, text, mark, receivedAt: email.receivedAt }, (label) => readTwice(request, label));
    }
    for (const [why, count] of Object.entries(unread)) log(`newsletters: left ${count} email(s) unread (${why})`);
    if (waiting > 0) log(`newsletters: left ${waiting} email(s) for a later run (today's reading budget is spent)`);
  }

  // 3b. The texts that wait for a reading go to the batch readers in one lot: at
  // the end of a country's run, or sooner when there are many.
  if (batch && !readerDown) {
    const unsent = Object.values(waitingFor).filter((job) => !job.batchId && shopById.has(job.shopId));
    if (unsent.length > 0 && (report.shopsLeft === 0 || unsent.length >= HAND_OVER_AT)) {
      try {
        const batchId = await batch.submit(
          unsent.flatMap((job) => {
            const request = requestOf(job, shopById.get(job.shopId)!);
            return [
              { id: `${job.id}-1`, request: { ...request, pass: 'first' as const } },
              { id: `${job.id}-2`, request: { ...request, pass: 'second' as const } },
            ];
          }),
        );
        for (const job of unsent) job.batchId = batchId;
        log(`handed ${unsent.length} text(s) to the batch readers`);
      } catch (error) {
        // The texts stay on the list, and the next run hands them over.
        if (error instanceof ReaderUnavailable) giveUpReading(error);
        else {
          report.sourceFailures += 1;
          log(`could not hand ${unsent.length} text(s) to the batch readers (${(error as Error).message})`);
        }
      }
    }
  }
  report.readingsWaiting = Object.keys(waitingFor).length;

  // 4. Candidates that failed a passing check earlier and are due another try.
  const fresh = new Set(candidates.map(candidateKey));
  for (const pending of Object.values(state.pending)) {
    if (fresh.has(pending.key)) continue;
    if (Date.parse(pending.nextTryAt) <= now.getTime()) candidates.push(pending.candidate);
    else report.waitingForRetry += 1;
  }

  // 5. Check, then publish, retry or drop.
  const sightings = combineSightings(candidates);
  report.candidates = sightings.length;
  const linkChecks = new Map<string, Promise<boolean>>();
  const linkOpens = (url: string) => {
    let check = linkChecks.get(url);
    if (!check) {
      check = (async () => {
        // A link the crawler may not visit cannot be checked. The partner's word stands.
        if (!(await robots.allows(url).catch(() => false))) return true;
        const result = await fetcher.get(url);
        return result.ok;
      })().catch(() => false);
      linkChecks.set(url, check);
    }
    return check;
  };

  for (const candidate of sightings) {
    const key = candidateKey(candidate);
    seen.add(key);
    let verdict = checkCandidate(candidate, shopById.get(candidate.shopId), now);
    // Pages read in this run are known to open. Partner links are opened once to make sure.
    if (verdict.ok && candidate.source.kind === 'partner_feed' && !(await linkOpens(candidate.url))) {
      verdict = { ok: false, reason: 'link does not open', permanent: false };
    }

    if (verdict.ok) {
      delete state.pending[key];
      const stored = { ...candidate };
      delete stored.grounding;
      report[upsert(state, key, stored, nowIso)] += 1;
      continue;
    }

    const attempts = (state.pending[key]?.attempts ?? 0) + 1;
    if (verdict.permanent || attempts >= MAX_TRIES) {
      delete state.pending[key];
      report.dropped.push({ key, reason: verdict.reason });
      log(`dropped ${key}: ${verdict.reason}`);
    } else {
      const kept = { ...candidate };
      delete kept.grounding;
      state.pending[key] = {
        key,
        candidate: kept,
        attempts,
        lastReason: verdict.reason,
        nextTryAt: addMinutes(now, RETRY_MINUTES * attempts),
      };
      report.waitingForRetry += 1;
    }
  }

  // 6. Retire what has ended, and what the shop no longer shows.
  for (const promotion of Object.values(state.promotions)) {
    if (promotion.status === 'expired' || promotion.status === 'hidden') continue;
    if (seen.has(promotion.key)) {
      promotion.lastCheckedAt = nowIso;
      promotion.misses = 0;
    } else {
      const kinds = promotion.sources.map((source) => source.kind);
      const allSourcesChecked = kinds.every((kind) =>
        kind === 'partner_feed' ? partnerChecked : kind === 'website' ? websiteChecked.has(promotion.shopId) : false,
      );
      if (allSourcesChecked) promotion.misses += 1;
      if (ruledOut.has(promotion.key) && kinds.every((kind) => kind === 'website')) promotion.misses = websiteMisses;
    }
    const gone =
      promotion.misses >= (promotion.sources.some((s) => s.kind === 'partner_feed') ? 2 : websiteMisses) ||
      // Held to today's rules on every run, so what an earlier version of them let through does not stay.
      (promotion.sources.every((s) => s.kind !== 'partner_feed') && faultOf(promotion) !== null);
    // An email cannot be checked again like a page, so an offer it gave no end date for is shown for a week.
    const lastEmailAt = Math.max(...promotion.sources.map((source) => Date.parse(source.seenAt)));
    const stale =
      !promotion.endsAt &&
      promotion.sources.length > 0 &&
      promotion.sources.every((source) => source.kind === 'newsletter') &&
      now.getTime() - lastEmailAt > NEWSLETTER_SHELF_DAYS * DAY_MS;
    const phase = phaseAt(promotion, now);
    if (phase === 'ended' || gone || stale) {
      promotion.status = 'expired';
      report.expired += 1;
    } else {
      promotion.status = phase === 'upcoming' ? 'upcoming' : 'live';
    }
  }

  // 7. The calendar of big retail dates.
  state.events = calendarEvents(country, now);

  return { state, budget, feed: buildFeed(state, shops, now), report };
}
