import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export { reminderTime } from './reminder-time';

/** Asks for permission to send alerts. Returns whether permission was given. */
export async function askForAlerts(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const answer = await Notifications.requestPermissionsAsync();
  return answer.granted;
}

/** Whether the phone lets the app send alerts. "unknown" until it has been asked, and in a browser. */
export async function alertsPermission(): Promise<'granted' | 'denied' | 'unknown'> {
  if (Platform.OS === 'web') return 'unknown';
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return 'granted';
  return current.canAskAgain ? 'unknown' : 'denied';
}

/**
 * Schedules a reminder on the phone itself, so it works without a server.
 * Returns the notification's id, or null when it could not be scheduled.
 */
export async function scheduleReminder(at: Date, title: string, body: string, url: string): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  if (!(await askForAlerts())) return null;
  return Notifications.scheduleNotificationAsync({
    content: { title, body, data: { url } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
  });
}

export async function cancelReminder(notificationId: string | null): Promise<void> {
  if (Platform.OS === 'web' || !notificationId) return;
  await Notifications.cancelScheduledNotificationAsync(notificationId);
}
