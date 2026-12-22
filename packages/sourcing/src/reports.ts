import type { CountryState, StoredPromotion } from './model';

/**
 * Records a "did it work?" answer from a user.
 * Two different users saying no label the promotion "may not work" and ask for
 * a fresh check on the next run. Three hide it.
 */
export function applyReport(
  state: CountryState,
  promotionId: string,
  userId: string,
  worked: boolean,
): StoredPromotion | null {
  const promotion = Object.values(state.promotions).find((each) => each.id === promotionId);
  if (!promotion) return null;
  if (worked) {
    promotion.workedReports += 1;
    return promotion;
  }
  if (!promotion.failedReports.includes(userId)) promotion.failedReports.push(userId);
  const failures = promotion.failedReports.length;
  if (failures >= 3) {
    promotion.status = 'hidden';
    promotion.pushEligible = false;
  } else if (failures === 2) {
    promotion.mayNotWork = true;
    promotion.pushEligible = false;
    promotion.recheck = true;
  }
  return promotion;
}
