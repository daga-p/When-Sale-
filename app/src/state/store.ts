import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Category, CountryCode } from '@whensale/core';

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
  saved: string[];
  /** Promotions with a reminder, and the id of the scheduled notification when there is one. */
  reminders: Record<string, string | null>;
  /** The answer to "Did it work?" per promotion. */
  votes: Record<string, 'worked' | 'failed'>;
  alerts: AlertPreferences;
  appearance: Appearance;
}

interface Actions {
  setCountry(country: CountryCode): void;
  toggleCategory(category: Category): void;
  toggleFollow(shopId: string): void;
  toggleSaved(promotionId: string): void;
  setReminder(promotionId: string, notificationId: string | null): void;
  clearReminder(promotionId: string): void;
  vote(promotionId: string, answer: 'worked' | 'failed'): void;
  setAlert(key: keyof AlertPreferences, value: boolean): void;
  setAppearance(appearance: Appearance): void;
  finishOnboarding(): void;
}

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
      saved: [],
      reminders: {},
      votes: {},
      // As in the approved design: the two alerts everyone wants are on, the busier one is offered.
      alerts: { saleStarts: true, endingSoon: true, newCode: false },
      appearance: 'system',

      // Shops belong to one country, so follows start again when the country changes.
      setCountry: (country) =>
        set((state) => (state.country === country ? state : { country, followed: [] })),
      toggleCategory: (category) => set((state) => ({ categories: toggled(state.categories, category) })),
      toggleFollow: (shopId) => set((state) => ({ followed: toggled(state.followed, shopId) })),
      toggleSaved: (promotionId) => set((state) => ({ saved: toggled(state.saved, promotionId) })),
      setReminder: (promotionId, notificationId) =>
        set((state) => ({ reminders: { ...state.reminders, [promotionId]: notificationId } })),
      clearReminder: (promotionId) =>
        set((state) => {
          const { [promotionId]: _removed, ...reminders } = state.reminders;
          return { reminders };
        }),
      vote: (promotionId, answer) => set((state) => ({ votes: { ...state.votes, [promotionId]: answer } })),
      setAlert: (key, value) => set((state) => ({ alerts: { ...state.alerts, [key]: value } })),
      setAppearance: (appearance) => set({ appearance }),
      finishOnboarding: () => set({ onboarded: true }),
    }),
    {
      name: 'whensale.settings',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
