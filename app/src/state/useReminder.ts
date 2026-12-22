import type { Promotion, Shop } from '@whensale/core';
import { t } from '@/i18n';
import { offerLine } from '@/lib/format';
import { cancelReminder, reminderTime, scheduleReminder } from '@/lib/reminders';
import { useSettings } from './store';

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
    // The bell turns on at once. The notification follows if permission is given.
    setReminder(promotion.id, null);
    const now = new Date();
    const at = reminderTime(promotion, now);
    if (!at) return;
    const name = shop?.name ?? '';
    const upcoming = promotion.startsAt !== null && Date.parse(promotion.startsAt) > now.getTime();
    const title = t(upcoming ? 'reminderTitleStart' : 'reminderTitleEnd', { shop: name });
    scheduleReminder(at, title, offerLine(promotion), `/promo/${promotion.id}`)
      .then((id) => {
        if (id && useSettings.getState().reminders[promotion.id] !== undefined) setReminder(promotion.id, id);
      })
      .catch(() => undefined);
  };

  return { on, toggle };
}
