import type { Language } from '@whensale/core';

export type PluralForm = 'one' | 'other';

/**
 * Which form a count takes. Written out because the iPhone JavaScript engine
 * (Hermes) has no built-in plural rules. French counts zero as singular ("0 jour");
 * English, Spanish, Italian and German do not.
 */
export function pluralForm(language: Language, count: number): PluralForm {
  if (language === 'fr') return count >= 0 && count < 2 ? 'one' : 'other';
  return count === 1 ? 'one' : 'other';
}
