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
