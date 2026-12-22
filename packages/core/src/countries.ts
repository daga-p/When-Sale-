import type { CountryCode, Currency, Language } from './types';

export interface CountryInfo {
  code: CountryCode;
  /** English name, for logs and tooling. The app shows a translated name. */
  name: string;
  currency: Currency;
  language: Language;
  /** Used when a shop announces a date without a time zone. */
  timeZone: string;
}

export const COUNTRY_INFO: Record<CountryCode, CountryInfo> = {
  ES: { code: 'ES', name: 'Spain', currency: 'EUR', language: 'es', timeZone: 'Europe/Madrid' },
  FR: { code: 'FR', name: 'France', currency: 'EUR', language: 'fr', timeZone: 'Europe/Paris' },
  IT: { code: 'IT', name: 'Italy', currency: 'EUR', language: 'it', timeZone: 'Europe/Rome' },
  GB: { code: 'GB', name: 'United Kingdom', currency: 'GBP', language: 'en', timeZone: 'Europe/London' },
  US: { code: 'US', name: 'United States', currency: 'USD', language: 'en', timeZone: 'America/New_York' },
};

/** Picks the launch country for a device region, or null when the region is not covered yet. */
export function countryForRegion(region: string | null | undefined): CountryCode | null {
  const code = (region ?? '').toUpperCase();
  if (code === 'UK') return 'GB';
  return code in COUNTRY_INFO ? (code as CountryCode) : null;
}
