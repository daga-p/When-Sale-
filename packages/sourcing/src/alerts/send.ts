import { alertEvents, shopsForCountry, type CountryCode, type CountryFeed, type Shop } from '@whensale/core';
import type { Device, DeviceBook } from './devices';
import type { PushMessage, PushService } from './push';
import { alertMessage } from './words';

const HOUR = 3_600_000;
/** Nothing is sent from this hour of the evening until that hour of the morning, by the phone's own clock. */
const QUIET_FROM = 22;
const QUIET_UNTIL = 8;
/** At least this long between two notifications to one phone. What comes up meanwhile is told together. */
const LEAST_GAP_MS = 3 * HOUR;
/** News older than this is not worth a notification any more. */
const STALE_AFTER_MS = 24 * HOUR;
/** Expo knows what became of a notification about a quarter of an hour after it was sent. */
const RECEIPT_AFTER_MS = 15 * 60_000;

export interface SendAlertsOptions {
  book: DeviceBook;
  /** The feed as published for a country, or null when there is none yet. */
  feed: (country: CountryCode) => Promise<CountryFeed | null>;
  push: PushService;
  now: Date;
  /** Only promotions from a partner feed or confirmed by two sources. */
  verifiedOnly?: boolean;
  /** How many notifications are handed over in one go. */
  batch?: number;
}

export interface AlertsReport {
  phones: number;
  sent: number;
  /** Phones with something owed that wait for the morning or for the gap to pass. */
  waiting: number;
  /** Phones let go because the push service says the app is gone from them. */
  gone: number;
  failed: number;
}

function hourAt(now: Date, timeZone: string): number {
  try {
    return Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(now));
  } catch {
    return now.getUTCHours();
  }
}

export function isQuietHour(now: Date, timeZone: string): boolean {
  const hour = hourAt(now, timeZone);
  return hour >= QUIET_FROM || hour < QUIET_UNTIL;
}

function mayHear(device: Device, now: Date): boolean {
  if (isQuietHour(now, device.timeZone)) return false;
  return !device.lastSentAt || now.getTime() - Date.parse(device.lastSentAt) >= LEAST_GAP_MS;
}

/**
 * Sends each phone the one notification it is owed, if any, and settles what
 * became of earlier ones. A phone hears nothing at night and never twice
 * within three hours: what comes up meanwhile stays owed and is told together.
 * A phone the push service could not be reached for stays owed too.
 */
export async function sendAlerts(options: SendAlertsOptions): Promise<AlertsReport> {
  const { book, push, now } = options;
  const report: AlertsReport = { phones: book.size, sent: 0, waiting: 0, gone: 0, failed: 0 };

  // What became of the notifications of earlier turns.
  const asked = book.takeTickets(new Date(now.getTime() - RECEIPT_AFTER_MS));
  if (asked.length > 0) {
    try {
      const receipts = await push.receipts(asked.map((ticket) => ticket.id));
      for (const ticket of asked) {
        if (receipts[ticket.id]?.details?.error === 'DeviceNotRegistered') {
          book.remove(ticket.token);
          report.gone += 1;
        }
      }
    } catch {
      // Not worth asking twice: a phone that is gone shows up again with its next notification.
    }
  }

  const feeds = new Map<CountryCode, CountryFeed | null>();
  const shops = new Map<CountryCode, Map<string, Shop>>();
  const due: { device: Device; message: PushMessage }[] = [];
  const floor = now.getTime() - STALE_AFTER_MS;

  for (const device of book.all()) {
    if (!feeds.has(device.country)) {
      feeds.set(device.country, await options.feed(device.country));
      shops.set(device.country, new Map(shopsForCountry(device.country).map((shop) => [shop.id, shop])));
    }
    const feed = feeds.get(device.country);
    if (!feed) continue;
    const since = new Date(Math.max(Date.parse(device.cursor), floor));
    const events = alertEvents(feed, new Set(device.followed), device.alerts, since, now, {
      verifiedOnly: options.verifiedOnly,
    });
    if (events.length === 0) {
      book.settle(device.token, now, false);
      continue;
    }
    if (!mayHear(device, now)) {
      report.waiting += 1;
      continue;
    }
    const message = alertMessage(events, shops.get(device.country)!, device);
    if (!message) continue;
    due.push({
      device,
      message: {
        to: device.token,
        title: message.title,
        body: message.body,
        data: { url: message.url },
        sound: 'default',
        ttl: 12 * 3600,
      },
    });
  }

  const size = options.batch ?? 100;
  for (let i = 0; i < due.length; i += size) {
    const group = due.slice(i, i + size);
    let tickets;
    try {
      tickets = await push.send(group.map((entry) => entry.message));
    } catch {
      // The service was not reached. These phones stay owed until the next turn.
      report.failed += group.length;
      continue;
    }
    group.forEach(({ device }, index) => {
      const ticket = tickets[index];
      if (ticket?.status === 'ok') {
        if (ticket.id) book.addTicket({ id: ticket.id, token: device.token, sentAt: now.toISOString() });
        book.settle(device.token, now, true);
        report.sent += 1;
      } else if (ticket?.details?.error === 'DeviceNotRegistered') {
        book.remove(device.token);
        report.gone += 1;
      } else {
        // Refused for a reason that trying again will not mend.
        book.settle(device.token, now, false);
        report.failed += 1;
      }
    });
  }

  report.gone += book.forgetSilent(now);
  report.phones = book.size;
  await book.save();
  return report;
}
