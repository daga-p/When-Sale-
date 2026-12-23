import { COUNTRIES, shopsForCountry, type Shop } from '@whensale/core';
import { describe, expect, it } from 'vitest';
import { matchShop } from './sources/awin';
import { AWIN_ADVERTISERS } from './sources/awin-advertisers';

const everyShop = new Map<string, Shop>(COUNTRIES.flatMap((country) => shopsForCountry(country)).map((shop) => [shop.id, shop]));
const advertiser = (id: number, name: string) => ({ id, name, joined: true });

describe('Awin programme numbers', () => {
  it('each point at a shop that is in the directory, and no shop is named twice', () => {
    const shopIds = Object.values(AWIN_ADVERTISERS);
    for (const shopId of shopIds) expect(everyShop.has(shopId), shopId).toBe(true);
    expect(new Set(shopIds).size).toBe(shopIds.length);
  });

  it('match a programme whose name is nothing like the shop’s', () => {
    const cases: [number, string, string][] = [
      [9357, 'Douglas_ES', 'douglas-es'],
      [129495, 'Bimbaylola_ES', 'bimba-y-lola-es'],
      [10699, 'Kiko ES', 'kiko-milano-es'],
      [13390, 'ETAM - affiliation FR', 'etam-fr'],
      [3090, 'very.co.uk', 'very-gb'],
      [2319, 'boohoo.com UK & IE', 'boohoo-gb'],
      [2041, 'Boots.com', 'boots-gb'],
      [29063, 'Cult Beauty Global', 'cult-beauty-gb'],
      [30347, 'lululemon (US)', 'lululemon-us'],
    ];
    for (const [id, name, shopId] of cases) {
      const shops = shopsForCountry(everyShop.get(shopId)!.country);
      expect(matchShop(advertiser(id, name), shops, {})?.id, name).toBe(shopId);
    }
  });

  it('keep a programme out of another country’s shop of the same name', () => {
    // "Sephora ES" has its own number. Its offers are not Sephora France's.
    expect(matchShop(advertiser(15694, 'Sephora ES'), shopsForCountry('FR'), {})).toBeNull();
    expect(matchShop(advertiser(15694, 'Sephora ES'), shopsForCountry('ES'), {})?.id).toBe('sephora-es');
  });

  it('still match by name when the number is not known, and let a stored number win', () => {
    const spain = shopsForCountry('ES');
    expect(matchShop(advertiser(999_999, 'Tous ES'), spain, {})?.id).toBe('tous-es');
    expect(matchShop(advertiser(15694, 'Sephora ES'), spain, { 'druni-es': { awinAdvertiserId: 15694 } })?.id).toBe('druni-es');
  });
});
