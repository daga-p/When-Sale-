import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Category, CountryCode, Language, SavedSnapshot } from '@whensale/core';
import { setLanguage as speak } from '@/i18n';
import type { Praise } from '@/lib/rating-time';

export type Appearance = 'system' | 'light' | 'dark';

export interface AlertPreferences {
  saleStarts: boolean;
  endingSoon: boolean;
  newCode: boolean;
}

interface Settings {
  onboarded: boolean;
  /** null until the first launch has read the phone's region. */
  country: CountryCode | null;
  categories: Category[];
  followed: string[];
  /** Followed shops whose alerts were switched off on the shop's own page. */
  mutedShops: string[];
  saved: string[];
  /** What is kept about each saved promotion, so it can still be shown after it ends. */
  savedInfo: Record<string, SavedSnapshot>;
  /** The latest searches, newest first. */
  recentSearches: string[];
  /** Promotions with a reminder, and the id of the scheduled notification when there is one. */
  reminders: Record<string, string | null>;
  /** The answer to "Did it work?" per promotion. */
  votes: Record<string, 'worked' | 'failed'>;
  alerts: AlertPreferences;
  /** When the alerts list was last opened. What came up since shows as new. */
  alertsSeenAt: string | null;
  appearance: Appearance;
  /** The language chosen in Settings. null follows the phone. */
  language: Language | null;
  /** What decides when a rating is asked for. Kept on the phone, like everything here. */
  praise: Praise;
}

interface Actions {
  setCountry(country: CountryCode): void;
  toggleCategory(category: Category): void;
  toggleFollow(shopId: string): void;
  /** Follows these shops too; the ones already followed stay as they are. */
  followAll(shopIds: readonly string[]): void;
  /** Switches the alerts of one followed shop off, or back on. */
  toggleShopAlerts(shopId: string): void;
  /** Saves a promotion, or removes it when it is saved already. */
  toggleSaved(snapshot: SavedSnapshot): void;
  removeSaved(promotionIds: readonly string[]): void;
  /** Records when saved promotions were found to be over. */
  noteEnded(endedAt: Readonly<Record<string, string>>): void;
  addRecentSearch(query: string): void;
  clearRecentSearches(): void;
  setReminder(promotionId: string, notificationId: string | null): void;
  clearReminder(promotionId: string): void;
  vote(promotionId: string, answer: 'worked' | 'failed'): void;
  setAlert(key: keyof AlertPreferences, value: boolean): void;
  markAlertsSeen(at: Date): void;
  setAppearance(appearance: Appearance): void;
  setLanguage(language: Language | null): void;
  noteGoodMoment(at: Date): void;
  noteRatingAsked(at: Date): void;
  finishOnboarding(): void;
}

/** The followed shops that may send alerts: all of them but the ones switched off on their own page. */
export function shopsWithAlerts(followed: readonly string[], muted: readonly string[]): string[] {
  return muted.length === 0 ? [...followed] : followed.filter((id) => !muted.includes(id));
}

/** How many recent searches are kept. */
const RECENT_SEARCHES = 6;

function toggled<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item];
}

export const useSettings = create<Settings & Actions>()(
  persist(
    (set) => ({
      onboarded: false,
      country: null,
      categories: [],
      followed: [],
      mutedShops: [],
      saved: [],
      savedInfo: {},
      recentSearches: [],
      reminders: {},
      votes: {},
      // As in the approved design: the two alerts everyone wants are on, the busier one is offered.
      alerts: { saleStarts: true, endingSoon: true, newCode: false },
      alertsSeenAt: null,
      appearance: 'system',
      language: null,
      praise: { moments: 0, firstAt: null, askedAt: null },

      // Shops belong to one country, so follows start again when the country changes.
      setCountry: (country) =>
        set((state) => (state.country === country ? state : { country, followed: [], mutedShops: [] })),
      toggleCategory: (category) => set((state) => ({ categories: toggled(state.categories, category) })),
      // A shop that is followed afresh starts with its alerts on.
      toggleFollow: (shopId) =>
        set((state) => ({
          followed: toggled(state.followed, shopId),
          mutedShops: state.mutedShops.filter((id) => id !== shopId),
        })),
      followAll: (shopIds) =>
        set((state) => ({ followed: [...state.followed, ...shopIds.filter((id) => !state.followed.includes(id))] })),
      toggleShopAlerts: (shopId) => set((state) => ({ mutedShops: toggled(state.mutedShops, shopId) })),
      toggleSaved: (snapshot) =>
        set((state) => {
          const { [snapshot.id]: _known, ...others } = state.savedInfo;
          return state.saved.includes(snapshot.id)
            ? { saved: state.saved.filter((id) => id !== snapshot.id), savedInfo: others }
            : { saved: [...state.saved, snapshot.id], savedInfo: { ...others, [snapshot.id]: snapshot } };
        }),
      removeSaved: (promotionIds) =>
        set((state) => ({
          saved: state.saved.filter((id) => !promotionIds.includes(id)),
          savedInfo: Object.fromEntries(Object.entries(state.savedInfo).filter(([id]) => !promotionIds.includes(id))),
        })),
      noteEnded: (endedAt) =>
        set((state) => {
          const savedInfo = { ...state.savedInfo };
          for (const [id, at] of Object.entries(endedAt)) {
            const snapshot = savedInfo[id];
            if (snapshot && !snapshot.endedAt) savedInfo[id] = { ...snapshot, endedAt: at };
          }
          return { savedInfo };
        }),
      addRecentSearch: (query) =>
        set((state) => {
          const text = query.trim();
          if (text.length < 2) return state;
          const others = state.recentSearches.filter((entry) => entry.toLowerCase() !== text.toLowerCase());
          return { recentSearches: [text, ...others].slice(0, RECENT_SEARCHES) };
        }),
      clearRecentSearches: () => set({ recentSearches: [] }),
      setReminder: (promotionId, notificationId) =>
        set((state) => ({ reminders: { ...state.reminders, [promotionId]: notificationId } })),
      clearReminder: (promotionId) =>
        set((state) => {
          const { [promotionId]: _removed, ...reminders } = state.reminders;
          return { reminders };
        }),
      vote: (promotionId, answer) => set((state) => ({ votes: { ...state.votes, [promotionId]: answer } })),
      setAlert: (key, value) => set((state) => ({ alerts: { ...state.alerts, [key]: value } })),
      markAlertsSeen: (at) => set({ alertsSeenAt: at.toISOString() }),
      setAppearance: (appearance) => set({ appearance }),
      setLanguage: (language) => {
        // The words change first, so the screens drawn for the new choice already use them.
        speak(language);
        set({ language });
      },
      noteGoodMoment: (at) =>
        set((state) => ({
          praise: {
            ...state.praise,
            moments: state.praise.moments + 1,
            firstAt: state.praise.firstAt ?? at.toISOString(),
          },
        })),
      noteRatingAsked: (at) => set((state) => ({ praise: { ...state.praise, askedAt: at.toISOString() } })),
      finishOnboarding: () => set({ onboarded: true }),
    }),
    {
      name: 'whensale.settings',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      // Runs once the saved choices are read, and before the first screen is drawn.
      onRehydrateStorage: () => (state) => speak(state?.language ?? null),
    },
  ),
);
