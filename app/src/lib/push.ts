import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { getCalendars } from 'expo-localization';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import type { CountryCode, Language } from '@whensale/core';
import { BASE_URL, USE_SAMPLE } from '@/data/feed';
import { currentLanguage } from '@/i18n';
import { shopsWithAlerts, useSettings, type AlertPreferences } from '@/state/store';

/**
 * Alerts from the server. The phone tells the server where to send them, in
 * which language, for which shops and which of the three kinds. That is all
 * the server ever learns: no name, no account, no location.
 */

const native = Platform.OS === 'ios' || Platform.OS === 'android';
const SAVED_KEY = 'whensale.push';
/** The server lets go of a phone it has not heard from for half a year, so say hello now and then. */
const REFRESH_AFTER_MS = 7 * 86_400_000;
const TIMEOUT_MS = 15_000;

if (native) {
  // An alert that arrives while the app is open is shown like any other.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

interface Saved {
  token: string;
  /** What the server was last told, to tell it again only when something changed. */
  sent: string;
  at: number;
}

async function readSaved(): Promise<Saved | null> {
  try {
    const stored = await AsyncStorage.getItem(SAVED_KEY);
    return stored ? (JSON.parse(stored) as Saved) : null;
  } catch {
    return null;
  }
}

async function send(method: 'PUT' | 'DELETE', body: unknown): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${BASE_URL}/devices`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** The address Expo's push service knows this phone by. Null when alerts are not allowed, or on a simulator. */
async function pushToken(): Promise<string | null> {
  try {
    if (!(await Notifications.getPermissionsAsync()).granted) return null;
    const projectId: unknown = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (typeof projectId !== 'string') return null;
    return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  } catch {
    return null;
  }
}

export interface Wishes {
  country: CountryCode;
  language: Language;
  /** The shops to hear about: the followed ones whose alerts are on. */
  followed: readonly string[];
  alerts: AlertPreferences;
}

let busy: Promise<void> = Promise.resolve();

/**
 * Tells the server what this phone wants to hear about, or that it wants to
 * hear nothing any more. Quietly: with no connection it is tried again the
 * next time the app is opened or something changes.
 */
export function syncAlerts(wishes: Wishes): Promise<void> {
  if (!native || USE_SAMPLE) return Promise.resolve();
  // One after the other, so an older wish never lands after a newer one.
  busy = busy.then(async () => {
    const saved = await readSaved();
    const wanted = wishes.alerts.saleStarts || wishes.alerts.endingSoon || wishes.alerts.newCode;
    const token = wanted && wishes.followed.length > 0 ? await pushToken() : null;

    if (!token) {
      // Alerts are off, or no longer allowed: take this phone off the server's list.
      if (saved && (await send('DELETE', { token: saved.token }))) await AsyncStorage.removeItem(SAVED_KEY);
      return;
    }

    const registration = {
      token,
      country: wishes.country,
      language: wishes.language,
      timeZone: getCalendars()[0]?.timeZone ?? undefined,
      followed: [...wishes.followed].sort(),
      alerts: wishes.alerts,
    };
    const sent = JSON.stringify(registration);
    if (saved && saved.sent === sent && Date.now() - saved.at < REFRESH_AFTER_MS) return;
    if (saved && saved.token !== token) await send('DELETE', { token: saved.token });
    if (await send('PUT', registration)) {
      await AsyncStorage.setItem(SAVED_KEY, JSON.stringify({ token, sent, at: Date.now() } satisfies Saved));
    }
  });
  return busy;
}

/**
 * Keeps the server up to date with the choices made in the app: at start,
 * whenever the app comes back to the front, and a moment after a choice changes.
 */
export function useAlertsSync(ready: boolean): void {
  const country = useSettings((state) => state.country);
  const followed = useSettings((state) => state.followed);
  const muted = useSettings((state) => state.mutedShops);
  const alerts = useSettings((state) => state.alerts);
  const chosenLanguage = useSettings((state) => state.language);
  const onboarded = useSettings((state) => state.onboarded);

  useEffect(() => {
    if (!ready || !onboarded || !country) return;
    const sync = () =>
      void syncAlerts({ country, language: currentLanguage(), followed: shopsWithAlerts(followed, muted), alerts });
    // A moment's wait, so following five shops in a row is told once.
    const timer = setTimeout(sync, 2_000);
    // Coming back from the phone's settings may have changed the permission.
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, [ready, onboarded, country, followed, muted, alerts, chosenLanguage]);
}

/** Opens the page an alert or a reminder points to when it is tapped. */
export function useAlertTaps(ready: boolean): void {
  useEffect(() => {
    if (!native || !ready) return;
    let handled: string | null = null;
    const open = (response: Notifications.NotificationResponse) => {
      if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      const id = response.notification.request.identifier;
      if (handled === id) return;
      handled = id;
      const url: unknown = response.notification.request.content.data?.url;
      // Only pages of the app itself, never an address from outside.
      if (typeof url === 'string' && /^\/[a-z]/.test(url)) router.push(url as Href);
    };
    // The tap that opened the app, if one did.
    try {
      const first = Notifications.getLastNotificationResponse();
      if (first) {
        open(first);
        Notifications.clearLastNotificationResponse();
      }
    } catch {
      // Not every build can say. Taps from now on still work.
    }
    const listener = Notifications.addNotificationResponseReceivedListener(open);
    return () => listener.remove();
  }, [ready]);
}
