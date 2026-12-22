const DAY = 86_400_000;

/**
 * When a reminder for a promotion should fire: at the start when it has not
 * started yet, otherwise a day before the end. null when there is nothing left
 * to remind about.
 */
export function reminderTime(
  promotion: { startsAt: string | null; endsAt: string | null },
  now: Date,
): Date | null {
  const time = now.getTime();
  if (promotion.startsAt && Date.parse(promotion.startsAt) > time) return new Date(promotion.startsAt);
  if (!promotion.endsAt) return null;
  const end = Date.parse(promotion.endsAt);
  if (end <= time) return null;
  const dayBefore = end - DAY;
  // Less than a day left: remind an hour before, if there is still an hour.
  if (dayBefore > time) return new Date(dayBefore);
  const hourBefore = end - 3_600_000;
  return hourBefore > time ? new Date(hourBefore) : null;
}
