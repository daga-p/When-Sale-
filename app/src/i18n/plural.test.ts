import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pluralForm } from './plural';

describe('plural forms', () => {
  for (const language of ['en', 'es', 'fr', 'it'] as const) {
    it(`${language} matches the standard rules for whole numbers`, () => {
      const standard = new Intl.PluralRules(language);
      for (let count = 0; count <= 500; count += 1) {
        const expected = standard.select(count) === 'one' ? 'one' : 'other';
        expect(pluralForm(language, count), `${language} ${count}`).toBe(expected);
      }
    });
  }

  it('counts zero as singular only in French', () => {
    expect(pluralForm('fr', 0)).toBe('one');
    expect(pluralForm('en', 0)).toBe('other');
    expect(pluralForm('es', 0)).toBe('other');
    expect(pluralForm('it', 0)).toBe('other');
  });
});

/** Parts of Intl that Node and browsers have and the iPhone engine (Hermes) does not. */
const MISSING_ON_IPHONE = /\bIntl\.(PluralRules|RelativeTimeFormat|ListFormat|DisplayNames|Segmenter|Locale|DurationFormat)\b/;

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('code that runs on the phone', () => {
  it('uses no Intl feature the iPhone engine lacks', () => {
    const roots = [join(__dirname, '..'), join(__dirname, '../../../packages/core/src')];
    const offenders = roots
      .flatMap(sourceFiles)
      .filter((path) => MISSING_ON_IPHONE.test(readFileSync(path, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
