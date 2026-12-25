import { Alert, Linking, Platform } from 'react-native';
import type { CalendarEvent, Promotion, Shop } from '@whensale/core';
import { t, tDynamic } from '@/i18n';
import { offerLine } from '@/lib/format';
import { cancelReminder, reminderTime, scheduleReminder } from '@/lib/reminders';
import { useSettings } from './store';

/**
 * A bell that could not be given a notification goes off again, and says why:
 * the phone does not let the app send alerts. A browser has no notifications
 * at all, so there the bell keeps its state.
 */
function notScheduled(key: string): void {
  if (Platform.OS === 'web') return;
  useSettings.getState().clearReminder(key);
  Alert.alert(t('alertsOffNote'), undefined, [
    { text: t('notNow'), style: 'cancel' },
    { text: t('openPhoneSettings'), onPress: () => void Linking.openSettings().catch(() => undefined) },
  ]);
}

/**
 * The bell on a promotion. Turning it on schedules a reminder on the phone:
 * at the start of a sale that has not begun, or a day before a live one ends.
 */
export function useReminder(promotion: Promotion, shop: Shop | undefined): { on: boolean; toggle: () => void } {
  const notificationId = useSettings((state) => state.reminders[promotion.id]);
  const setReminder = useSettings((state) => state.setReminder);
  const clearReminder = useSettings((state) => state.clearReminder);
  const on = notificationId !== undefined;

  const toggle = () => {
    if (on) {
      clearReminder(promotion.id);
      void cancelReminder(notificationId).catch(() => undefined);
      return;
    }
    const now = new Date();
    const at = reminderTime(promotion, now);
    // Nothing left to remind about: no end date, or under an hour to go.
    if (!at) return;
    // The bell turns on at once. The notification follows if permission is given.
    setReminder(promotion.id, null);
    const name = shop?.name ?? '';
    const upcoming = promotion.startsAt !== null && Date.parse(promotion.startsAt) > now.getTime();
    const title = t(upcoming ? 'reminderTitleStart' : 'reminderTitleEnd', { shop: name });
    scheduleReminder(at, title, offerLine(promotion), `/promo/${promotion.id}`)
      .then((id) => {
        if (useSettings.getState().reminders[promotion.id] === undefined) return;
        if (id) setReminder(promotion.id, id);
        else notScheduled(promotion.id);
      })
      .catch(() => notScheduled(promotion.id));
  };

  return { on, toggle };
}

/** Nine in the morning on the day itself: early enough to plan, late enough not to wake anyone. */
function eventReminderTime(event: Pick<CalendarEvent, 'startsOn'>): Date {
  return new Date(`${event.startsOn}T09:00:00`);
}

/**
 * The bell on a seasonal date, such as the start of the winter sales.
 * `possible` is false once the morning of the date has passed.
 */
export function useEventReminder(
  event: CalendarEvent,
  now: Date,
): { on: boolean; possible: boolean; toggle: () => void } {
  const key = `event:${event.id}`;
  const notificationId = useSettings((state) => state.reminders[key]);
  const setReminder = useSettings((state) => state.setReminder);
  const clearReminder = useSettings((state) => state.clearReminder);
  const on = notificationId !== undefined;
  const at = eventReminderTime(event);
  const possible = at.getTime() > now.getTime();

  const toggle = () => {
    if (on) {
      clearReminder(key);
      void cancelReminder(notificationId).catch(() => undefined);
      return;
    }
    if (!possible) return;
    setReminder(key, null);
    scheduleReminder(at, tDynamic(`event_${event.key}`, 'event_generic'), t('eventReminderBody'), '/calendar')
      .then((id) => {
        if (useSettings.getState().reminders[key] === undefined) return;
        if (id) setReminder(key, id);
        else notScheduled(key);
      })
      .catch(() => notScheduled(key));
  };

  return { on, possible, toggle };
}
