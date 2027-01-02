import { describe, expect, it } from 'vitest';
import { de } from './de';
import { en, type StringKey } from './en';
import { es } from './es';
import { fr } from './fr';
import { it as italian } from './it';

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
const lines = (text: string) => text.split('\n').length;

describe('translations', () => {
  const languages = { es, fr, it: italian, de };
  const keys = Object.keys(en) as StringKey[];

  for (const [code, strings] of Object.entries(languages)) {
    it(`${code} fills in every string`, () => {
      for (const key of keys) expect(strings[key], key).toBeTruthy();
    });

    it(`${code} uses the same placeholders as English`, () => {
      for (const key of keys) expect(placeholders(strings[key]), key).toEqual(placeholders(en[key]));
    });

    it(`${code} keeps headline line breaks`, () => {
      for (const key of keys) expect(lines(strings[key]), key).toBe(lines(en[key]));
    });
  }

  it('names a running season only where the season has a name for its start', () => {
    for (const key of keys) {
      if (/^event_.+_on$/.test(key)) expect(keys).toContain(key.replace(/_on$/, ''));
    }
    // The running name drops the verb, so it is the shorter of the two.
    for (const strings of [en, ...Object.values(languages)]) {
      expect(strings.event_winter_sales_on.length).toBeLessThan(strings.event_winter_sales.length);
      expect(strings.event_summer_sales_on.length).toBeLessThan(strings.event_summer_sales.length);
    }
  });

  it('gives every counted string both a singular and a plural', () => {
    for (const key of keys) {
      if (key.endsWith('_one')) expect(keys).toContain(key.replace(/_one$/, '_other'));
      if (key.endsWith('_other')) expect(keys).toContain(key.replace(/_other$/, '_one'));
    }
  });
});
