import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { CountryCode, CountryFeed } from '@whensale/core';
import { DeviceBook } from './alerts/devices';
import { expoPush } from './alerts/push';
import { sendAlerts } from './alerts/send';
import { createEngine } from './engine';
import { createFeedServer, type ServerStatus } from './server/feeds';
import { startSchedule } from './server/schedule';

/**
 * The server: runs the sourcing engine on a schedule and serves the feeds it
 * publishes. One process, no person needed.
 *
 *   npm run serve
 *
 * It needs a folder that survives restarts for its state: WHENSALE_DATA_DIR, or
 * the volume a host such as Railway mounts (RAILWAY_VOLUME_MOUNT_PATH). Without
 * one it still runs, but with the AI reading switched off: after a restart it
 * would have forgotten both what it already read and what it already spent
 * today, and would pay for all of it again.
 */
const env = process.env;
const log = (line: string) => console.log(line);

const lastingDir = env.WHENSALE_DATA_DIR || env.RAILWAY_VOLUME_MOUNT_PATH || '';
const dataDir = lastingDir || mkdtempSync(path.join(tmpdir(), 'whensale-'));
const wantsAi = env.WHENSALE_AI !== 'off' && Boolean(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN);
const useAi = wantsAi && Boolean(lastingDir);

if (!lastingDir) {
  log('No lasting data folder is set (WHENSALE_DATA_DIR or a mounted volume). The AI reading stays off until there is one.');
} else if (!wantsAi) {
  log('The AI reading is off: no ANTHROPIC_API_KEY is set. Only the sale calendar and the partner feed are published.');
}

const numberSetting = (value: string | undefined, fallback: number, least: number) => {
  const parsed = value === undefined || value.trim() === '' ? Number.NaN : Number(value);
  return Number.isFinite(parsed) && parsed >= least ? parsed : fallback;
};

// The readings are taken at the batch price unless WHENSALE_BATCH says off.
const engine = createEngine({ dataDir, useAi, batchReading: env.WHENSALE_BATCH !== 'off', env, log });
const onOff = (on: boolean) => (on ? 'on' : 'off');
// Said once, so that a source left off by a missing setting is seen in the log and not guessed at.
log(
  `Sources: AI reading ${onOff(engine.sources.aiReading)}${engine.sources.batchReading ? ' (at the batch price)' : ''}, partner feed ${onOff(engine.sources.partnerFeed)}, ` +
    `newsletter inbox ${onOff(engine.sources.newsletters)}` +
    (engine.sources.newsletters || !useAi
      ? '.'
      : ` (needs ${['WHENSALE_IMAP_HOST', 'WHENSALE_IMAP_USER', 'WHENSALE_IMAP_PASSWORD'].filter((name) => !env[name]).join(', ') || 'WHENSALE_IMAP_HOST, WHENSALE_IMAP_USER and WHENSALE_IMAP_PASSWORD'}).`),
);
const status: ServerStatus = {
  startedAt: new Date().toISOString(),
  running: false,
  lastFinishedAt: null,
  lastFailed: [],
};
let stopping = false;

// The phones that asked for alerts. They are only taken on where they outlive a restart.
const devices = lastingDir ? new DeviceBook({ file: path.join(dataDir, 'state', 'devices.json') }) : null;
if (devices) {
  try {
    await devices.load();
  } catch (error) {
    log(`alerts: the list of phones could not be read (${error instanceof Error ? error.message : String(error)}). Starting with none.`);
  }
}
const push = expoPush({ accessToken: env.EXPO_ACCESS_TOKEN });
const alertsOn = env.WHENSALE_ALERTS !== 'off';
const confirmedOnly = env.WHENSALE_ALERTS === 'confirmed';
log(
  devices
    ? `Alerts: ${alertsOn ? `on, for ${confirmedOnly ? 'confirmed promotions only' : 'every promotion in the feed'}` : 'off'}, ${devices.size} phone(s).`
    : 'Alerts: off, because phones are only taken on with a lasting data folder.',
);
const publishedFeed = async (country: CountryCode): Promise<CountryFeed | null> => {
  try {
    return JSON.parse(await readFile(path.join(dataDir, 'feed', `${country.toLowerCase()}.json`), 'utf8')) as CountryFeed;
  } catch {
    return null;
  }
};

// Each turn checks what is due. A shop's website comes up once a day
// (WHENSALE_CHECK_HOURS); the turns in between only retire what has ended and
// pick up new newsletters and the partner feed, which cost little or nothing.
const schedule = startSchedule({
  everyMinutes: numberSetting(env.WHENSALE_TICK_MINUTES, 60, 5),
  async task() {
    status.running = true;
    try {
      const outcomes = await engine.runOnce({
        shouldStop: () => stopping,
        // Said as each country ends, so the log shows how far a long run has come.
        onCountry: (outcome) => {
          if (!outcome.ok) {
            log(`[${outcome.country}] run failed: ${outcome.error.message}`);
            return;
          }
          const { dropped, startedAt, ...summary } = outcome.report;
          log(`[${outcome.country}] done ${JSON.stringify({ ...summary, dropped: dropped.length })}`);
        },
      });
      status.lastFailed = outcomes.filter((outcome) => !outcome.ok).map((outcome) => outcome.country);
      if (devices && alertsOn && !stopping) {
        // Counts only: nothing about a phone is ever written to the log.
        const report = await sendAlerts({ book: devices, feed: publishedFeed, push, now: new Date(), verifiedOnly: confirmedOnly });
        if (report.phones > 0 || report.gone > 0) log(`alerts: ${JSON.stringify(report)}`);
      }
    } finally {
      status.running = false;
      status.lastFinishedAt = new Date().toISOString();
    }
  },
  onError: (error) => log(`run failed: ${error instanceof Error ? error.message : String(error)}`),
});

const server = createFeedServer({
  feedDir: path.join(dataDir, 'feed'),
  status: () => status,
  devices: devices ?? undefined,
});
// A server that cannot listen is of no use: end, so the host starts it again or reports it.
server.on('error', (error) => {
  log(`The server could not start: ${error.message}`);
  process.exit(1);
});
const port = numberSetting(env.PORT, 8080, 1);
// No address given: Node listens on every interface, IPv6 and IPv4 alike.
server.listen(port, () => log(`Serving feeds on port ${port} from ${lastingDir ? 'the lasting data folder' : 'a temporary folder'}.`));

// A host stops the server with a signal before each new deployment. Stop taking
// requests, let the shop that is being read finish if there is time, and go.
const shutdown = (signal: string) => {
  if (stopping) return;
  stopping = true;
  log(`${signal} received, shutting down.`);
  server.close();
  server.closeIdleConnections();
  // State is saved every few shops and spending as it happens, so a run cut short here loses a few shops' reading at most.
  setTimeout(() => process.exit(0), 20_000).unref();
  void schedule.stop().finally(() => process.exit(0));
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// One bad page or one dropped connection must never take the feeds offline.
process.on('unhandledRejection', (reason) => log(`unhandled: ${reason instanceof Error ? reason.message : String(reason)}`));
process.on('uncaughtException', (error) => log(`uncaught: ${error.message}`));
