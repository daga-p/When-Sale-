import { describe, expect, it } from 'vitest';
import { allShops, shopDomain } from '@whensale/core';
import { BRANDFETCH, logoFor, logoUrl, ODD_LOGOS, OWN_LOGO_DOMAINS } from './logo';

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

  it('draws a shop whose icon does not suit a circle another way', () => {
    const odd = {
      'crateandbarrel.com': 'letter',
      'hm.com': { zoom: 1.6 },
      'sephora.es': { from: 'sephora.com' },
    } as const;
    expect(logoFor('crate-and-barrel-us', 44, BRANDFETCH, odd)).toBeNull();
    expect(logoFor('h-and-m-gb', 44, BRANDFETCH, odd)).toEqual({ url: logoUrl('h-and-m-gb', 44, BRANDFETCH), zoom: 1.6 });
    expect(logoFor('sephora-es', 44, BRANDFETCH, odd)).toEqual({
      url: 'https://cdn.brandfetch.io/domain/sephora.com/w/256/h/256/fallback/404/icon.png?c=1idTqT_HsUMhBww5A2A',
      zoom: 1,
    });
    expect(logoFor('zara-es', 44, BRANDFETCH, odd)?.zoom).toBe(1);
  });

  it('gives a shop under a sister brand’s address its own logo', () => {
    expect(logoUrl('gap-us', 44, 'https://logos.example/{domain}')).toBe('https://logos.example/gap.com');
    expect(logoUrl('old-navy-us', 44, 'https://logos.example/{domain}')).toBe('https://logos.example/oldnavy.com');
    expect(logoUrl('banana-republic-us', 44, 'https://logos.example/{domain}')).toBe(
      'https://logos.example/bananarepublic.com',
    );
    const ids = new Set(allShops().map((shop) => shop.id));
    expect(Object.keys(OWN_LOGO_DOMAINS).filter((id) => !ids.has(id))).toEqual([]);

    // No two different shops of a country may end up asking for the same logo.
    const asked = new Map<string, string>();
    for (const shop of allShops()) {
      const url = logoUrl(shop.id, 44, 'https://logos.example/{domain}')!;
      const key = `${shop.country}|${url}`;
      expect(asked.get(key) ?? shop.name, key).toBe(shop.name);
      asked.set(key, shop.name);
    }
  });

  it('lists only shops of the directory, and draws none so large that it would be cut', () => {
    const known = new Set(allShops().map(shopDomain));
    expect(Object.keys(ODD_LOGOS).filter((domain) => !known.has(domain))).toEqual([]);
    for (const [domain, odd] of Object.entries(ODD_LOGOS)) {
      if (odd === 'letter') continue;
      if ('zoom' in odd) expect(odd.zoom, domain).toBeGreaterThan(1);
      if ('zoom' in odd) expect(odd.zoom, domain).toBeLessThanOrEqual(1.6);
      // A borrowed icon comes from a shop that shows its own.
      if ('from' in odd) expect(known.has(odd.from) && !(odd.from in ODD_LOGOS), domain).toBe(true);
    }
  });

  it('shows the initial for a shop whose icon is another company’s or cannot be read', () => {
    expect(logoUrl('net-a-porter-gb', 44, BRANDFETCH)).toBeNull();
    expect(logoUrl('zara-es', 44, BRANDFETCH)).not.toBeNull();
    // The list is about Brandfetch's icons only.
    expect(logoUrl('net-a-porter-gb', 44, 'https://logos.example/{domain}')).toBe('https://logos.example/net-a-porter.com');
  });

  it('gives no address when logos are off or the shop is unknown', () => {
    expect(logoUrl('zara-es', 44, '')).toBeNull();
    expect(logoUrl('no-such-shop', 44, 'https://logos.example/{domain}')).toBeNull();
  });
});
