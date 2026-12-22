import { createHash } from 'node:crypto';

export function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

function offsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Turns a wall-clock time in a time zone ("2026-12-27T23:59") into the moment it names. */
export function zonedTimeToUtc(local: string, timeZone: string): Date {
  const normalised = local.length === 10 ? `${local}T00:00:00` : local.length === 16 ? `${local}:00` : local;
  const naive = new Date(`${normalised}Z`);
  if (Number.isNaN(naive.getTime())) throw new Error(`Not a date: ${local}`);
  let result = new Date(naive.getTime() - offsetMs(naive, timeZone));
  const corrected = new Date(naive.getTime() - offsetMs(result, timeZone));
  if (corrected.getTime() !== result.getTime()) result = corrected;
  return result;
}

/** Today's date ("YYYY-MM-DD") as people in a time zone see it. */
export function localDate(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\d?\./, '');
  } catch {
    return null;
  }
}

/** True when a link lives on the shop's own site, including its subdomains. */
export function belongsToSite(url: string, website: string): boolean {
  const host = hostOf(url);
  const site = hostOf(`https://${website}`);
  if (!host || !site) return false;
  const registrable = (name: string) => name.split('.').slice(name.endsWith('.co.uk') ? -3 : -2).join('.');
  return host === site || registrable(host) === registrable(site);
}

export function addMinutes(iso: string | Date, minutes: number): string {
  const base = typeof iso === 'string' ? Date.parse(iso) : iso.getTime();
  return new Date(base + minutes * 60_000).toISOString();
}

/** Lower-cases, strips accents and squeezes whitespace, for "is this text on the page" checks. */
export function normaliseText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/[’‘]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
