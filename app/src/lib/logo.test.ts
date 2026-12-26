import { describe, expect, it } from 'vitest';
import { allShops, shopDomain } from '@whensale/core';
import { BRANDFETCH, logoFor, logoUrl, ODD_LOGOS } from './logo';

describe('shop logos', () => {
  it('fills a shop’s domain, id and size into the address', () => {
    expect(logoUrl('mango-es', 44, 'https://logos.example/{domain}/{size}.png?shop={id}')).toBe(
      'https://logos.example/mango.com/256.png?shop=mango-es',
    );
    // A small avatar asks for the small picture.
    expect(logoUrl('h-and-m-gb', 30, 'https://logos.example/{domain}/{size}.png')).toBe('https://logos.example/hm.com/128.png');
    expect(logoUrl('next-gb', 30, 'https://logos.example/{domain}')).toBe('https://logos.example/next.co.uk');
  });

  it('asks Brandfetch for a square icon by the shop’s domain', () => {
    expect(logoUrl('zara-es', 44, BRANDFETCH)).toBe(
      'https://cdn.brandfetch.io/domain/zara.com/w/256/h/256/fallback/404/icon.png?c=1idTqT_HsUMhBww5A2A',
    );
    expect(logoUrl('zara-es', 44)).toBe(logoUrl('zara-es', 44, BRANDFETCH));
  });

  it('draws a shop whose icon does not suit a circle with its symbol, or leaves it its initial', () => {
    const odd = { 'ikea.com': 'symbol', 'crateandbarrel.com': 'letter' } as const;
    expect(logoFor('ikea-es', 44, BRANDFETCH, odd)).toEqual({
      url: 'https://cdn.brandfetch.io/domain/ikea.com/w/256/h/256/fallback/404/symbol.png?c=1idTqT_HsUMhBww5A2A',
      mark: 'symbol',
    });
    expect(logoFor('crate-and-barrel-us', 44, BRANDFETCH, odd)).toBeNull();
    expect(logoFor('zara-es', 44, BRANDFETCH, odd)?.mark).toBe('icon');
    // Another service has one picture per shop, so there is no symbol to ask for.
    expect(logoFor('ikea-es', 44, 'https://logos.example/{domain}', odd)).toEqual({ url: 'https://logos.example/ikea.com', mark: 'icon' });
  });

  it('lists only shops that are in the directory', () => {
    const known = new Set(allShops().map(shopDomain));
    expect(Object.keys(ODD_LOGOS).filter((domain) => !known.has(domain))).toEqual([]);
  });

  it('gives no address when logos are off or the shop is unknown', () => {
    expect(logoUrl('zara-es', 44, '')).toBeNull();
    expect(logoUrl('no-such-shop', 44, 'https://logos.example/{domain}')).toBeNull();
  });
});
