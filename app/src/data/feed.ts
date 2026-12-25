import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { create } from 'zustand';
import { shopsForCountry, type CountryCode, type CountryFeed } from '@whensale/core';
import { useSettings } from '@/state/store';
import { sampleFeed } from './sample';

/** The server that runs the sourcing engine and publishes its feeds. */
const LIVE_FEED_URL = 'https://whensalesourcing-production.up.railway.app';

/**
 * Where the feeds are read from: one document per country at {base}/feed/{cc}.json.
 * EXPO_PUBLIC_FEED_BASE_URL points the app at another server, such as one on
 * your own computer.
 */
export const BASE_URL = (process.env.EXPO_PUBLIC_FEED_BASE_URL || LIVE_FEED_URL).replace(/\/+$/, '');

/**
 * The made-up sample feed is for screenshots and for working on a screen that
 * needs something on it. It is only ever shown when asked for by name, so no
 * build can show invented promotions by accident.
 */
export const USE_SAMPLE = process.env.EXPO_PUBLIC_SAMPLE_FEED === '1';

const STALE_AFTER_MS = 10 * 60_000;
const TIMEOUT_MS = 15_000;

export type FeedSource = 'live' | 'cache' | 'sample' | 'none';

interface Entry {
  feed: CountryFeed;
  source: FeedSource;
  loadedAt: number;
}

interface FeedStore {
  entries: Partial<Record<CountryCode, Entry>>;
  loading: Partial<Record<CountryCode, boolean>>;
  failed: Partial<Record<CountryCode, boolean>>;
  load(country: CountryCode, force?: boolean): Promise<void>;
}

/** Before any feed has arrived: the built-in shop directory and nothing on sale. */
function emptyFeed(country: CountryCode): CountryFeed {
  return {
    version: 1,
    country,
    generatedAt: new Date(0).toISOString(),
    shops: shopsForCountry(country),
    promotions: [],
    events: [],
  };
}

function isFeed(value: unknown, country: CountryCode): value is CountryFeed {
  if (typeof value !== 'object' || value === null) return false;
  const feed = value as Partial<CountryFeed>;
  return (
    feed.version === 1 &&
    feed.country === country &&
    Array.isArray(feed.shops) &&
    Array.isArray(feed.promotions) &&
    Array.isArray(feed.events)
  );
}

const cacheKey = (country: CountryCode) => `whensale.feed.${country}`;

async function readCache(country: CountryCode): Promise<CountryFeed | null> {
  try {
    const stored = await AsyncStorage.getItem(cacheKey(country));
    const parsed: unknown = stored ? JSON.parse(stored) : null;
    return isFeed(parsed, country) ? parsed : null;
  } catch {
    return null;
  }
}

async function fetchFeed(country: CountryCode): Promise<CountryFeed> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${BASE_URL}/feed/${country.toLowerCase()}.json`, {
      signal: controller.signal,
      headers: { accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`Feed answered ${response.status}`);
    const body: unknown = await response.json();
    if (!isFeed(body, country)) throw new Error('Feed has an unexpected shape');
    return body;
  } finally {
    clearTimeout(timer);
  }
}

const useFeedStore = create<FeedStore>()((set, get) => ({
  entries: {},
  loading: {},
  failed: {},

  async load(country, force = false) {
    const state = get();
    if (state.loading[country]) return;
    const current = state.entries[country];
    if (!force && current && Date.now() - current.loadedAt < STALE_AFTER_MS) return;

    const put = (feed: CountryFeed, source: FeedSource) =>
      set((previous) => ({
        entries: { ...previous.entries, [country]: { feed, source, loadedAt: Date.now() } },
      }));

    set((previous) => ({ loading: { ...previous.loading, [country]: true } }));
    let failed = false;
    try {
      if (USE_SAMPLE) {
        put(sampleFeed(country), 'sample');
      } else {
        // Show the last feed straight away, then replace it with the fresh one.
        if (!current) {
          const cached = await readCache(country);
          if (cached) put(cached, 'cache');
        }
        const fresh = await fetchFeed(country);
        put(fresh, 'live');
        AsyncStorage.setItem(cacheKey(country), JSON.stringify(fresh)).catch(() => undefined);
      }
    } catch {
      failed = true;
    }
    set((previous) => ({
      loading: { ...previous.loading, [country]: false },
      failed: { ...previous.failed, [country]: failed },
    }));
  },
}));

export interface FeedState {
  feed: CountryFeed;
  source: FeedSource;
  loading: boolean;
  /** The last refresh failed. Whatever was loaded before is still shown. */
  failed: boolean;
  refresh(): Promise<void>;
}

const empty = new Map<CountryCode, CountryFeed>();

/** The feed of the country chosen in the app, loaded and kept fresh. */
export function useFeed(): FeedState {
  const country = useSettings((state) => state.country) ?? 'GB';
  const entry = useFeedStore((state) => state.entries[country]);
  const loading = useFeedStore((state) => state.loading[country] ?? false);
  const failed = useFeedStore((state) => state.failed[country] ?? false);
  const load = useFeedStore((state) => state.load);

  useEffect(() => {
    void load(country);
  }, [country, load]);

  let fallback = empty.get(country);
  if (!fallback) {
    fallback = emptyFeed(country);
    empty.set(country, fallback);
  }

  return {
    feed: entry?.feed ?? fallback,
    source: entry?.source ?? 'none',
    loading,
    failed,
    refresh: () => load(country, true),
  };
}
