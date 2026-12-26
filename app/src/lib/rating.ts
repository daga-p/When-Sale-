import * as StoreReview from 'expo-store-review';
import { Platform } from 'react-native';
import { useSettings } from '@/state/store';
import { isTimeToAsk } from './rating-time';

/** Long enough for the heart or the "copied" tick to be seen first. */
const AFTER_MS = 1500;

async function ask(now: Date): Promise<void> {
  try {
    // Apple's own sheet, or nothing: it is not offered on the web or in a TestFlight build.
    if (Platform.OS === 'web' || !(await StoreReview.isAvailableAsync())) return;
    // Noted before the sheet is asked for, so that a sheet that fails is not asked for again and again.
    useSettings.getState().noteRatingAsked(now);
    await StoreReview.requestReview();
  } catch {
    // A rating is never worth an error on screen.
  }
}

/**
 * Call when the app was plainly of use: a promotion saved, a code copied, a
 * code that worked. It counts the moment, and when the time is fair it asks
 * for a rating with the phone's own sheet, which decides itself whether to show.
 */
export function goodMoment(): void {
  const now = new Date();
  useSettings.getState().noteGoodMoment(now);
  if (isTimeToAsk(useSettings.getState().praise, now)) setTimeout(() => void ask(now), AFTER_MS);
}
