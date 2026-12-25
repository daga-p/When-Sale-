import { useEffect } from 'react';
import { Platform } from 'react-native';
import { bestDeals, widgetMoments, type CountryFeed, type Promotion, type Shop } from '@whensale/core';
import { useFeed } from '@/data/feed';
import { t } from '@/i18n';
import { endsShortLabel, headline, qualifier } from '@/lib/format';
import { useSettings } from '@/state/store';
import type { DealsWidgetProps, WidgetDeal } from './DealsWidget';

/** The large widget holds seven rows. */
const MOST_DEALS = 7;
const DAYS_AHEAD = 7;

type Timeline = { date: Date; props: DealsWidgetProps }[];

interface DealsWidgetHandle {
  updateTimeline(entries: Timeline): void;
}

let handle: DealsWidgetHandle | null | undefined;

/**
 * The widget, or null where there is none: on the web, on Android, and in a
 * copy of the app that was built before the widget existed. Asking for it
 * there must not stop the app, so it is fetched late and carefully.
 */
function dealsWidget(): DealsWidgetHandle | null {
  if (handle === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      handle = (require('./DealsWidget') as { default: DealsWidgetHandle }).default;
    } catch {
      handle = null;
    }
  }
  return handle;
}

function deal(promotion: Promotion, shops: ReadonlyMap<string, Shop>, at: Date): WidgetDeal {
  const { numeral, words } = headline(promotion.discount);
  return {
    id: promotion.id,
    shop: shops.get(promotion.shopId)?.name ?? '',
    figure: numeral ?? '',
    qualifier: numeral ? (qualifier(promotion.discount) ?? '') : '',
    // Under a figure, the title says what it is on. Without a figure the offer itself is the line.
    line: numeral ? promotion.title || t('offer_sale') : words,
    ends: endsShortLabel(promotion, at) ?? '',
    url: `whensale://promo/${encodeURIComponent(promotion.id)}`,
  };
}

/**
 * Everything the widget will show over the coming week, worked out now: a
 * widget cannot fetch or work anything out while the app is closed. After a
 * week without the app being opened it asks to be refreshed instead of
 * showing promotions nobody has checked.
 */
export function dealsTimeline(
  feed: Pick<CountryFeed, 'promotions' | 'shops'>,
  followed: readonly string[],
  now: Date,
): Timeline {
  const mine = new Set(followed);
  const shops = new Map(feed.shops.map((shop) => [shop.id, shop]));
  const shared = { heading: t('widgetHeading'), more: t('widgetMore'), url: 'whensale://' };

  const timeline: Timeline = widgetMoments(feed, mine, now, DAYS_AHEAD).map((date) => {
    const live = bestDeals(feed, mine, date);
    return {
      date,
      props: {
        ...shared,
        deals: live.slice(0, MOST_DEALS).map((promotion) => deal(promotion, shops, date)),
        total: live.length,
        emptyTitle: mine.size === 0 ? t('widgetNoShopsTitle') : t('quietTitle'),
        emptyBody: mine.size === 0 ? t('widgetNoShopsBody') : t('widgetQuietBody'),
      },
    };
  });

  timeline.push({
    date: new Date(now.getTime() + DAYS_AHEAD * 86_400_000),
    props: { ...shared, deals: [], total: 0, emptyTitle: t('seeTodaysSales'), emptyBody: t('widgetStaleBody') },
  });
  return timeline;
}

/**
 * Keeps the home screen widget in step with the app: it is handed a new week
 * whenever the feed is loaded again, a shop is followed or unfollowed, or the
 * country or language changes.
 */
export function useDealsWidget(ready: boolean): void {
  const { feed, source } = useFeed();
  const followed = useSettings((state) => state.followed);
  const language = useSettings((state) => state.language);

  useEffect(() => {
    // Before the feed has arrived there is nothing true to show, and the widget keeps what it has.
    if (!ready || Platform.OS !== 'ios' || source === 'none') return;
    try {
      dealsWidget()?.updateTimeline(dealsTimeline(feed, followed, new Date()));
    } catch {
      // A widget that cannot be updated keeps its last week. The app goes on.
    }
  }, [ready, feed, followed, language, source]);
}
