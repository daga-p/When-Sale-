import { describe, expect, it } from 'vitest';
import { buildToday, COUNTRIES, phaseAt } from '@whensale/core';
import { sampleFeed } from './sample';

const now = new Date('2026-12-22T12:00:00Z');

describe('sample feed', () => {
  for (const country of COUNTRIES) {
    it(`fills the Today screen for ${country}`, () => {
      const feed = sampleFeed(country, now);
      const shopIds = new Set(feed.shops.map((shop) => shop.id));
      expect(feed.promotions.length).toBeGreaterThanOrEqual(6);
      for (const promotion of feed.promotions) {
        expect(shopIds.has(promotion.shopId), promotion.id).toBe(true);
        expect(promotion.status).toBe(phaseAt(promotion, now) === 'upcoming' ? 'upcoming' : 'live');
      }
      expect(new Set(feed.promotions.map((promotion) => promotion.id)).size).toBe(feed.promotions.length);

      const followed = new Set(feed.promotions.slice(0, 5).map((promotion) => promotion.shopId));
      const today = buildToday(feed, followed, new Set(), { category: null }, now);
      expect(today.hero).not.toBeNull();
      // Zara, Sephora and Mango have something on: three tiles, however many offers each has.
      expect(today.shops.length).toBe(3);
      expect(today.shops[0]!.more).toBeGreaterThan(0);
      expect(today.startingSoon.length).toBe(2);
      expect(today.popular.length).toBeGreaterThan(0);
    });
  }
});
