import type { RunReport } from './model';
import { runCountry, type RunOptions, type RunResult } from './pipeline';

export interface PassesOptions extends Omit<RunOptions, 'now' | 'maxShops'> {
  /** The time, asked at the start of each pass. */
  now: () => Date;
  /** How many shops one pass checks before its work is kept. */
  shopsPerPass: number;
  /** Given each pass's result as soon as it ends, to save the state and publish the feed. */
  afterPass: (result: RunResult) => Promise<void> | void;
}

/** One report for several passes: counts are added up, levels are taken from the last pass. */
function addUp(sum: RunReport | undefined, pass: RunReport): RunReport {
  if (!sum) return pass;
  return {
    country: sum.country,
    startedAt: sum.startedAt,
    shopsChecked: sum.shopsChecked + pass.shopsChecked,
    shopsLeft: pass.shopsLeft,
    pagesFetched: sum.pagesFetched + pass.pagesFetched,
    pagesUnchanged: sum.pagesUnchanged + pass.pagesUnchanged,
    pagesBlockedByRobots: sum.pagesBlockedByRobots + pass.pagesBlockedByRobots,
    emailsFound: sum.emailsFound + pass.emailsFound,
    emailsRead: sum.emailsRead + pass.emailsRead,
    emailsSkipped: sum.emailsSkipped + pass.emailsSkipped,
    sourceFailures: sum.sourceFailures + pass.sourceFailures,
    candidates: sum.candidates + pass.candidates,
    published: sum.published + pass.published,
    refreshed: sum.refreshed + pass.refreshed,
    waitingForRetry: pass.waitingForRetry,
    dropped: [...sum.dropped, ...pass.dropped],
    disagreements: sum.disagreements + pass.disagreements,
    expired: sum.expired + pass.expired,
    aiCalls: sum.aiCalls + pass.aiCalls,
    refereeCalls: sum.refereeCalls + pass.refereeCalls,
    readingsWaiting: pass.readingsWaiting,
    aiCostUsd: sum.aiCostUsd + pass.aiCostUsd,
    budgetExhausted: sum.budgetExhausted || pass.budgetExhausted,
    readerUnavailable: sum.readerUnavailable || pass.readerUnavailable,
  };
}

/**
 * A country's run in short passes of a few shops each. Every pass is a whole
 * run of its own, and its state and feed are handed over as soon as it ends.
 * So a server that is stopped halfway, as it is before each new deployment,
 * loses the reading of a few shops at most and not of the whole country, and
 * a country's first promotions are published minutes before its last.
 */
export async function runCountryInPasses(options: PassesOptions): Promise<RunResult> {
  const { now, shopsPerPass, afterPass, ...rest } = options;
  // With `force` every shop is always due, so passes would never come to an end.
  const maxShops = rest.force ? undefined : Math.max(1, Math.floor(shopsPerPass));
  let state = rest.state;
  let budget = rest.budget;
  let report: RunReport | undefined;
  let left = Infinity;

  for (let pass = 0; ; pass += 1) {
    const result = await runCountry({
      ...rest,
      now: now(),
      state,
      budget,
      maxShops,
      // The inbox is opened once per run, not once per pass.
      mailbox: pass === 0 ? rest.mailbox : undefined,
    });
    await afterPass(result);
    ({ state, budget } = result);
    report = addUp(report, result.report);

    const stillLeft = result.report.shopsLeft;
    // A reader that cannot be used leaves its shops due, so another pass would only repeat this one.
    const done = stillLeft === 0 || stillLeft >= left || result.report.readerUnavailable || rest.shouldStop?.();
    if (done) return { ...result, report };
    left = stillLeft;
  }
}
