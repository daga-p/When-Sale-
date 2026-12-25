import { describe, expect, it } from 'vitest';
import { logoUrl } from './logo';

describe('shop logos', () => {
  it('fills a shop’s domain, id and size into the address', () => {
    expect(logoUrl('mango-es', 44, 'https://logos.example/{domain}/{size}.png?shop={id}')).toBe(
      'https://logos.example/mango.com/256.png?shop=mango-es',
    );
    // A small avatar asks for the small picture.
    expect(logoUrl('h-and-m-gb', 30, 'https://logos.example/{domain}/{size}.png')).toBe('https://logos.example/hm.com/128.png');
    expect(logoUrl('next-gb', 30, 'https://logos.example/{domain}')).toBe('https://logos.example/next.co.uk');
  });

  it('gives no address when logos are off or the shop is unknown', () => {
    expect(logoUrl('zara-es', 44, '')).toBeNull();
    expect(logoUrl('no-such-shop', 44, 'https://logos.example/{domain}')).toBeNull();
  });
});
