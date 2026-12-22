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
import { agree } from './extract/agree';
import { ExtractionFailed } from './extract/claude';
import { findSalePages, htmlToText } from './html';
import { DEFAULT_USER_AGENT } from './http';
import type { Candidate, CountryState, RunReport, SourceHealth, StoredPromotion } from './model';
import type { Extractor, Fetcher, Logger } from './ports';
import { RobotsCache } from './robots';
import { awinToCandidate, fetchAwinPromotions, type AwinConfig } from './sources/awin';
import { calendarEvents } from './sources/events';
import { addMinutes, localDate, sha256 } from './util';
import { checkCandidate } from './validate';

export interface RunOptions {
  country: CountryCode;
  now: Date;
  shops: Shop[];
  state: CountryState;
  fetcher: Fetcher;
  /** Without an extractor only partner feeds and the calendar are processed. */
  extractor?: Extractor;
  awin?: AwinConfig;
  /** The most the AI reading may cost per day, in US dollars. */
  dailyBudgetUsd?: number;
  userAgent?: string;
  /** Check every shop now, whatever the schedule says. */
  force?: boolean;
  log?: Logger;
}

export interface RunResult {
  state: CountryState;
  feed: CountryFeed;
  report: RunReport;
}

/** The 50 most popular shops are checked every 15 minutes, the rest hourly. */
const FAST_SHOPS = 50;
const FAST_MINUTES = 15;
const SLOW_MINUTES = 60;
const MAX_TRIES = 3;
/** A source that fails this many times in a row marks the shop's coverage as limited. */
const UNHEALTHY_AFTER = 3;
const AWIN = '__awin';

function touch(state: CountryState, shopId: string, kind: SourceKind, now: string, ok: boolean): void {
  const shop = (state.health[shopId] ??= {});
  const health: SourceHealth = shop[kind] ?? { lastSuccessAt: null, lastTriedAt: null, consecutiveFailures: 0 };
  health.lastTriedAt = now;
  if (ok) {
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
  return {
    version: 1,
    country: state.country,
    generatedAt: now.toISOString(),
    shops: shops.map((shop) => {
      const health = Object.values(state.health[shop.id] ?? {});
      const limited = health.some((source) => source.consecutiveFailures >= UNHEALTHY_AFTER);
      return limited ? { ...shop, limitedCoverage: true } : shop;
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
  const budgetCap = options.dailyBudgetUsd ?? 20;
  const robots = new RobotsCache(fetcher, options.userAgent ?? DEFAULT_USER_AGENT);
  const shopById = new Map(shops.map((shop) => [shop.id, shop]));

  const report: RunReport = {
    country,
    startedAt: nowIso,
    shopsChecked: 0,
    pagesFetched: 0,
    pagesUnchanged: 0,
    pagesBlockedByRobots: 0,
    sourceFailures: 0,
    candidates: 0,
    published: 0,
    refreshed: 0,
    waitingForRetry: 0,
    dropped: [],
    disagreements: 0,
    expired: 0,
    aiCalls: 0,
    aiCostUsd: 0,
    budgetExhausted: false,
  };

  const utcDay = nowIso.slice(0, 10);
  if (state.budget.day !== utcDay) state.budget = { day: utcDay, spentUsd: 0 };
  const spend = (usd: number) => {
    state.budget.spentUsd += usd;
    report.aiCostUsd += usd;
  };
  /** Close to the cap, only the most popular shops are still read. At the cap, none are. */
  const mayRead = (shop: Shop) => {
    if (state.budget.spentUsd >= budgetCap) {
      report.budgetExhausted = true;
      return false;
    }
    return state.budget.spentUsd < budgetCap * 0.8 || shop.rank <= 20;
  };

  const candidates: Candidate[] = [];
  /** Keys that some source showed in this run. */
  const seen = new Set<string>();
  /** Sources that were read in full this run, so "not seen" really means "gone". */
  const websiteChecked = new Set<string>();
  let partnerChecked = false;

  // 1. Partner feed, hourly.
  if (options.awin && (options.force || isDue(state, AWIN, 'partner_feed', SLOW_MINUTES, now))) {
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
    const minutes = shop.rank <= FAST_SHOPS ? FAST_MINUTES : SLOW_MINUTES;
    if (!options.force && !isDue(state, shop.id, 'website', minutes, now)) continue;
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

    for (let index = 0; index < queue.length; index += 1) {
      const url = queue[index]!;
      if (!(await robots.allows(url).catch(() => false))) {
        report.pagesBlockedByRobots += 1;
        failed = true;
        continue;
      }
      let html: string;
      try {
        const result = await fetcher.get(url);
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
      if (index === 0 && config.salePages === undefined) {
        config.salePages = findSalePages(html, url);
        queue.push(...config.salePages);
      }

      const text = htmlToText(html);
      const hash = sha256(text);
      const page = (state.pages[url] ??= { hash: null, checkedAt: nowIso, promotionKeys: [], disagreements: 0 });
      page.checkedAt = nowIso;

      const unchanged = page.hash === hash;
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

      try {
        const request = { shop, url, text, today };
        report.aiCalls += 2;
        const [first, second] = await Promise.allSettled([
          extractor.extract({ ...request, pass: 'first' }),
          extractor.extract({ ...request, pass: 'second' }),
        ]);
        for (const reading of [first, second]) {
          if (reading.status === 'fulfilled') spend(reading.value.costUsd);
          else if (reading.reason instanceof ExtractionFailed) spend(reading.reason.costUsd);
        }
        if (first.status === 'rejected') throw first.reason;
        if (second.status === 'rejected') throw second.reason;

        const { agreed, disputed } = agree(first.value.promotions, second.value.promotions);
        report.disagreements += disputed;
        const found = agreed.map((promotion) => candidateFromExtraction(promotion, shop, url, text, nowIso));
        candidates.push(...found);
        page.disagreements = unchanged && disputed > 0 ? page.disagreements + 1 : disputed > 0 ? 1 : 0;
        page.hash = hash;
        page.promotionKeys = found.map(candidateKey);
        if (disputed > 0) log(`${shop.id}: the two readings of ${url} differ on ${disputed} promotion(s)`);
      } catch (error) {
        report.sourceFailures += 1;
        failed = true;
        page.disagreements = unchanged ? page.disagreements + 1 : 1;
        page.hash = hash;
        for (const key of page.promotionKeys) seen.add(key);
        log(`${shop.id}: reading ${url} failed (${(error as Error).message})`);
      }
    }

    // Pages skipped to save budget are not the shop's fault, so they do not count against its health.
    touch(state, shop.id, 'website', nowIso, !failed);
    if (!failed && !skipped) websiteChecked.add(shop.id);
  }

  // 3. Candidates that failed a passing check earlier and are due another try.
  const fresh = new Set(candidates.map(candidateKey));
  for (const pending of Object.values(state.pending)) {
    if (fresh.has(pending.key)) continue;
    if (Date.parse(pending.nextTryAt) <= now.getTime()) candidates.push(pending.candidate);
    else report.waitingForRetry += 1;
  }

  // 4. Check, then publish, retry or drop.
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
        nextTryAt: addMinutes(now, FAST_MINUTES * attempts),
      };
      report.waitingForRetry += 1;
    }
  }

  // 5. Retire what has ended, and what the shop no longer shows.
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
    }
    const gone = promotion.misses >= (promotion.sources.some((s) => s.kind === 'partner_feed') ? 2 : 3);
    const phase = phaseAt(promotion, now);
    if (phase === 'ended' || gone) {
      promotion.status = 'expired';
      report.expired += 1;
    } else {
      promotion.status = phase === 'upcoming' ? 'upcoming' : 'live';
    }
  }

  // 6. The calendar of big retail dates.
  state.events = calendarEvents(country, now);

  return { state, feed: buildFeed(state, shops, now), report };
}
