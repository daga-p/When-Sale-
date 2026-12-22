import { getLocales } from 'expo-localization';
import type { Language } from '@whensale/core';
import { en, type StringKey, type Strings } from './en';
import { es } from './es';
import { fr } from './fr';
import { it } from './it';

const STRINGS: Record<Language, Strings> = { en, es, fr, it };

function deviceLocale(): { language: Language; tag: string; region: string | null } {
  const locale = getLocales()[0];
  const code = locale?.languageCode ?? 'en';
  const language = (code in STRINGS ? code : 'en') as Language;
  // Dates follow the app's language, so a German phone gets English words and English dates.
  const tag = language === code && locale?.languageTag ? locale.languageTag : language;
  return { language, tag, region: locale?.regionCode ?? null };
}

const device = deviceLocale();

export const language: Language = device.language;
/** BCP 47 tag for dates and numbers: "es-ES", "en-GB". */
export const localeTag: string = device.tag;
export const deviceRegion: string | null = device.region;

type Values = Record<string, string | number>;

function fill(template: string, values?: Values): string {
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}

/** A string in the phone's language. */
export function t(key: StringKey, values?: Values): string {
  return fill(STRINGS[language][key] ?? en[key], values);
}

type PluralBase = {
  [Key in StringKey]: Key extends `${infer Base}_other` ? Base : never;
}[StringKey];

const pluralRules = new Intl.PluralRules(language);

/** A counted string: "1 shop", "4 shops". All four languages need only one and other. */
export function tn(base: PluralBase, count: number, values?: Values): string {
  const form = pluralRules.select(count) === 'one' ? 'one' : 'other';
  return t(`${base}_${form}` as StringKey, { count, ...values });
}

/** Looks up a key built at run time, such as an event name from the feed. */
export function tDynamic(key: string, fallback: StringKey): string {
  return key in en ? t(key as StringKey) : t(fallback);
}
