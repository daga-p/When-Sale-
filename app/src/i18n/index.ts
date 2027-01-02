import { getLocales } from 'expo-localization';
import type { Language } from '@whensale/core';
import { de } from './de';
import { en, type StringKey, type Strings } from './en';
import { enUS } from './en-us';
import { es } from './es';
import { fr } from './fr';
import { it } from './it';
import { pluralForm } from './plural';

const STRINGS: Record<Language, Strings> = { en, es, fr, it, de };

function deviceLocale(): { language: Language; tag: string; region: string | null } {
  const locale = getLocales()[0];
  const code = locale?.languageCode ?? 'en';
  const language = (code in STRINGS ? code : 'en') as Language;
  // Dates follow the app's language, so a Polish phone gets English words and English dates.
  const tag = language === code && locale?.languageTag ? locale.languageTag : language;
  return { language, tag, region: locale?.regionCode ?? null };
}

const device = deviceLocale();

/** The phone's own language, or English when the app does not speak it. */
export const deviceLanguage: Language = device.language;
export const deviceRegion: string | null = device.region;

let language: Language = device.language;
let tag: string = device.tag;

/**
 * Switches the app to a language chosen in Settings. null follows the phone.
 * Screens that are already drawn keep their words until they are drawn again.
 */
export function setLanguage(choice: Language | null): void {
  language = choice ?? device.language;
  // A chosen language that is not the phone's own has no region to borrow.
  tag = language === device.language ? device.tag : language;
}

export function currentLanguage(): Language {
  return language;
}

/** BCP 47 tag for dates and numbers: "es-ES", "en-GB". */
export function localeTag(): string {
  return tag;
}

type Values = Record<string, string | number>;

function fill(template: string, values?: Values): string {
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}

/** A string in the app's language. A phone set to the United States gets American spelling. */
export function t(key: StringKey, values?: Values): string {
  const american = language === 'en' && device.region === 'US' ? enUS[key] : undefined;
  return fill(american ?? STRINGS[language][key] ?? en[key], values);
}

type PluralBase = {
  [Key in StringKey]: Key extends `${infer Base}_other` ? Base : never;
}[StringKey];

/** A counted string: "1 shop", "4 shops". Every language of the app needs only one and other. */
export function tn(base: PluralBase, count: number, values?: Values): string {
  return t(`${base}_${pluralForm(language, count)}` as StringKey, { count, ...values });
}

/** Looks up a key built at run time, such as an event name from the feed. */
export function tDynamic(key: string, fallback: StringKey): string {
  return key in en ? t(key as StringKey) : t(fallback);
}

/**
 * What a sale season is called. Its name in the feed says that it begins,
 * which is true on its first day only: a season that is running has a name of
 * its own where there is one.
 */
export function eventTitle(key: string, running = false): string {
  const begins = `event_${key}`;
  const runs = `${begins}_on`;
  if (running && runs in en) return t(runs as StringKey);
  return tDynamic(begins, 'event_generic');
}
