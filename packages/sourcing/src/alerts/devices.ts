import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { COUNTRIES, shopsForCountry, type AlertSwitches, type CountryCode, type Language } from '@whensale/core';

/**
 * A phone that asked for alerts. This is everything the server knows about
 * it: where to send, in which language, which shops, and when it last heard
 * from us. No name, no account, no location beyond the country chosen in the app.
 */
export interface Device {
  /** The address Expo's push service gave the app on this phone. */
  token: string;
  country: CountryCode;
  language: Language;
  /** The phone's time zone, so nothing is sent at night. */
  timeZone: string;
  followed: string[];
  alerts: AlertSwitches;
  /** Everything due up to this moment has been sent, or was let go. */
  cursor: string;
  lastSentAt: string | null;
  updatedAt: string;
}

/** A notification handed to Expo whose fate is not yet known. */
export interface PendingTicket {
  id: string;
  token: string;
  sentAt: string;
}

export interface Registration {
  token: string;
  country: CountryCode;
  language: Language;
  timeZone: string;
  followed: string[];
  alerts: AlertSwitches;
}

const LANGUAGES: readonly Language[] = ['en', 'es', 'fr', 'it', 'de'];
const TOKEN = /^Expo(?:nent)?PushToken\[[A-Za-z0-9_:-]{8,200}\]$/;
/** Where each country keeps its clocks, for a phone that named no time zone we know. */
const HOME_ZONE: Record<CountryCode, string> = {
  ES: 'Europe/Madrid',
  FR: 'Europe/Paris',
  IT: 'Europe/Rome',
  DE: 'Europe/Berlin',
  GB: 'Europe/London',
  US: 'America/New_York',
  AU: 'Australia/Sydney',
};
/** A phone that has not been heard from for this long has dropped the app, or its alerts. */
const FORGET_AFTER_MS = 180 * 86_400_000;

function knownZone(zone: unknown): zone is string {
  if (typeof zone !== 'string' || zone.length === 0 || zone.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

const shopIds = new Map<CountryCode, Set<string>>();
function shopsOf(country: CountryCode): Set<string> {
  let ids = shopIds.get(country);
  if (!ids) {
    ids = new Set(shopsForCountry(country).map((shop) => shop.id));
    shopIds.set(country, ids);
  }
  return ids;
}

/**
 * Reads what a phone sent. Anything that is not exactly what the app sends is
 * turned away: the address is open to the whole internet.
 */
export function readRegistration(value: unknown): Registration | null {
  if (typeof value !== 'object' || value === null) return null;
  const body = value as Record<string, unknown>;
  const { token, country, language, alerts, followed } = body;
  if (typeof token !== 'string' || !TOKEN.test(token)) return null;
  if (typeof country !== 'string' || !(COUNTRIES as readonly string[]).includes(country)) return null;
  if (typeof language !== 'string' || !(LANGUAGES as readonly string[]).includes(language)) return null;
  if (typeof alerts !== 'object' || alerts === null) return null;
  if (!Array.isArray(followed) || followed.length > 1000) return null;
  const switches = alerts as Record<string, unknown>;
  const known = shopsOf(country as CountryCode);
  return {
    token,
    country: country as CountryCode,
    language: language as Language,
    timeZone: knownZone(body.timeZone) ? body.timeZone : HOME_ZONE[country as CountryCode],
    // Only shops of the directory are kept, each once.
    followed: [...new Set(followed.filter((id): id is string => typeof id === 'string' && known.has(id)))],
    alerts: {
      saleStarts: switches.saleStarts === true,
      endingSoon: switches.endingSoon === true,
      newCode: switches.newCode === true,
    },
  };
}

export function readToken(value: unknown): string | null {
  const token = typeof value === 'object' && value !== null ? (value as Record<string, unknown>).token : null;
  return typeof token === 'string' && TOKEN.test(token) ? token : null;
}

interface Saved {
  version: 1;
  devices: Device[];
  tickets: PendingTicket[];
}

export interface DeviceBookOptions {
  /** The file the phones are kept in. Without one they are only remembered until the next restart. */
  file?: string;
  /** No more phones than this are taken on. */
  most?: number;
}

/** The phones that asked for alerts, kept in one file that outlives restarts. */
export class DeviceBook {
  private readonly devices = new Map<string, Device>();
  private tickets: PendingTicket[] = [];
  private readonly file: string | undefined;
  private readonly most: number;
  private changed = false;
  private writing: Promise<void> = Promise.resolve();

  constructor(options: DeviceBookOptions = {}) {
    this.file = options.file;
    this.most = options.most ?? 200_000;
  }

  async load(): Promise<void> {
    if (!this.file) return;
    let saved: Saved;
    try {
      saved = JSON.parse(await readFile(this.file, 'utf8')) as Saved;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
      throw error;
    }
    for (const device of saved.devices ?? []) this.devices.set(device.token, device);
    this.tickets = saved.tickets ?? [];
  }

  get size(): number {
    return this.devices.size;
  }

  all(): Device[] {
    return [...this.devices.values()];
  }

  /**
   * Takes a phone on, or brings what is known about it up to date. A phone
   * with every switch off is let go. Returns false when the book is full.
   */
  register(registration: Registration, now: Date): boolean {
    const { alerts } = registration;
    if (!alerts.saleStarts && !alerts.endingSoon && !alerts.newCode) {
      this.remove(registration.token);
      return true;
    }
    const known = this.devices.get(registration.token);
    if (!known && this.devices.size >= this.most) return false;
    const at = now.toISOString();
    this.devices.set(registration.token, {
      ...registration,
      // A new phone, or one that moved to another country, is owed nothing from before.
      cursor: known && known.country === registration.country ? known.cursor : at,
      lastSentAt: known?.lastSentAt ?? null,
      updatedAt: at,
    });
    this.changed = true;
    return true;
  }

  remove(token: string): void {
    if (this.devices.delete(token)) this.changed = true;
    const kept = this.tickets.filter((ticket) => ticket.token !== token);
    if (kept.length !== this.tickets.length) {
      this.tickets = kept;
      this.changed = true;
    }
  }

  /** Notes that a phone was sent everything due up to now, or that nothing was due. */
  settle(token: string, now: Date, sent: boolean): void {
    const device = this.devices.get(token);
    if (!device) return;
    device.cursor = now.toISOString();
    if (sent) device.lastSentAt = device.cursor;
    this.changed = true;
  }

  addTicket(ticket: PendingTicket): void {
    this.tickets.push(ticket);
    this.changed = true;
  }

  /** Takes out the tickets that are old enough to ask Expo about. */
  takeTickets(olderThan: Date): PendingTicket[] {
    const limit = olderThan.toISOString();
    const due = this.tickets.filter((ticket) => ticket.sentAt <= limit);
    if (due.length > 0) {
      this.tickets = this.tickets.filter((ticket) => ticket.sentAt > limit);
      this.changed = true;
    }
    return due;
  }

  /** Lets go of phones that have not been heard from for half a year. */
  forgetSilent(now: Date): number {
    const limit = new Date(now.getTime() - FORGET_AFTER_MS).toISOString();
    let forgotten = 0;
    for (const device of this.all()) {
      if (device.updatedAt < limit) {
        this.remove(device.token);
        forgotten += 1;
      }
    }
    return forgotten;
  }

  /** Writes the book down if it changed. One write after the other, each to a temporary file first. */
  save(): Promise<void> {
    const file = this.file;
    if (!file || !this.changed) return this.writing;
    this.changed = false;
    this.writing = this.writing
      .then(async () => {
        const saved: Saved = { version: 1, devices: this.all(), tickets: this.tickets };
        await mkdir(path.dirname(file), { recursive: true });
        const temporary = `${file}.tmp`;
        await writeFile(temporary, `${JSON.stringify(saved)}\n`, { mode: 0o600 });
        await rename(temporary, file);
      })
      .catch(() => {
        // Tried again with the next change.
        this.changed = true;
      });
    return this.writing;
  }
}
