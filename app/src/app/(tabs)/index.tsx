import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ALL_ALERTS,
  alertEvents,
  buildToday,
  CATEGORIES,
  type CalendarEvent,
  type Category,
  type Promotion,
  type Shop,
  type ShopOffers,
  type TodaySort,
} from '@whensale/core';
import { HalfCard, HeroCard, PromotionRow, SectionHeader } from '@/components/Cards';
import { Orb } from '@/components/ComingSoon';
import { Chips, IconButton, Logo, tap, type ChipOption } from '@/components/Controls';
import { Icon } from '@/components/Icon';
import { OptionSheet } from '@/components/Sheets';
import { FeedProblem, Offline, TodayPlaceholder } from '@/components/States';
import { BottomFade, Screen } from '@/components/Surface';
import { TAB_BAR_SPACE } from '@/components/TabBar';
import { Text } from '@/components/Text';
import { Peeking, UnicornSpot, moodFor } from '@/components/Unicorn';
import { useFeed } from '@/data/feed';
import { t, tDynamic, tn } from '@/i18n';
import type { StringKey } from '@/i18n/en';
import { daysUntil, headerDate, weekdayDayMonth } from '@/lib/format';
import { useNow } from '@/lib/now';
import { shopsWithAlerts, useSettings } from '@/state/store';
import { brand, sizes, TAP, useTheme } from '@/theme';

type Filter = 'all' | Category;

function openPromotion(promotion: Promotion) {
  router.push({ pathname: '/promo/[id]', params: { id: promotion.id } });
}

function pairs<Item>(items: readonly Item[]): [Item, Item | undefined][] {
  const rows: [Item, Item | undefined][] = [];
  for (let index = 0; index < items.length; index += 2) rows.push([items[index]!, items[index + 1]]);
  return rows;
}

function nextEvent(events: readonly CalendarEvent[], now: Date): CalendarEvent | null {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return [...events].filter((event) => event.startsOn > today).sort((a, b) => a.startsOn.localeCompare(b.startsOn))[0] ?? null;
}

/** A seasonal sale further off than this is no news yet. */
const NEXT_UP_DAYS = 60;

/** The next date on the sale calendar, when it is near enough to matter. */
function NextUp({ event, now }: { event: CalendarEvent | null; now: Date }) {
  const { colors } = useTheme();
  if (!event) return null;
  const days = daysUntil(new Date(`${event.startsOn}T12:00:00`), now);
  if (days > NEXT_UP_DAYS) return null;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.navigate('/calendar')}
      style={{
        marginTop: 28,
        marginHorizontal: 16,
        height: 84,
        paddingLeft: 16,
        paddingRight: 14,
        borderRadius: 26,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: colors.card,
        boxShadow: `0 10px 24px ${colors.shadow}`,
      }}
    >
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 16,
          backgroundColor: colors.blush,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="calendar" size={22} color={colors.deepPink} strokeWidth={2} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="extrabold" size={12} tracking={1} uppercase color={colors.deepPink}>
          {t('nextUp')}
        </Text>
        <Text weight="bold" size={15} tracking={-0.2} numberOfLines={1} style={{ marginTop: 2 }}>
          {tDynamic(`event_${event.key}`, 'event_generic')}
        </Text>
        <Text size={13} color={colors.secondary} numberOfLines={1} style={{ marginTop: 1 }}>
          {`${weekdayDayMonth(event.startsOn)} · ${tn('inDays', days)}`}
        </Text>
      </View>
      <Icon name="chevronRight" size={18} color={colors.deepPink} strokeWidth={2.4} />
    </Pressable>
  );
}

function FollowMore() {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.navigate('/shops')}
      style={{
        marginTop: 16,
        marginHorizontal: 16,
        height: 54,
        borderRadius: 27,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: colors.control,
        boxShadow: `0 8px 20px ${colors.shadow}`,
      }}
    >
      <Icon name="plus" size={18} color={brand.action} strokeWidth={2.4} />
      <Text weight="bold" size={15}>
        {t('followMoreShops')}
      </Text>
    </Pressable>
  );
}

interface QuietProps {
  followedCount: number;
  event: CalendarEvent | null;
  now: Date;
}

/** Nothing live anywhere we could show: say so kindly, and show what comes next. */
function Quiet({ followedCount, event, now }: QuietProps) {
  const { colors } = useTheme();
  return (
    <View style={{ marginTop: 26 }}>
      <Orb icon="moon" />
      <View style={{ paddingHorizontal: 36, marginTop: 20 }}>
        <Text accessibilityRole="header" weight="extrabold" size={28} tracking={-1.1} align="center">
          {t('quietTitle')}
        </Text>
        <Text size={15} lineHeight={24} color={colors.secondary} align="center" style={{ marginTop: 12 }}>
          {followedCount === 0 ? t('quietBodyNoShops') : tn('quietBody', followedCount)}
        </Text>
      </View>
      <NextUp event={event} now={now} />
      <FollowMore />
    </View>
  );
}

const SORTS: TodaySort[] = ['ending', 'biggest', 'newest'];
const SORT_NAME: Record<TodaySort, StringKey> = { ending: 'sort_ending', biggest: 'sort_biggest', newest: 'sort_newest' };

/** Opens what a shop's tile stands for: the shop when it has more on, its one offer otherwise. */
function openTile(group: ShopOffers) {
  if (group.more > 0) router.push({ pathname: '/shop/[id]', params: { id: group.shopId } });
  else openPromotion(group.best);
}

interface Tile {
  group: ShopOffers;
  shop: Shop;
}

interface TilesProps {
  tiles: Tile[];
  /** The day in two lines beside the unicorn: "62 offers", "at your 14 shops today". */
  summary: { count: string; detail?: string };
  /** What the large card's corner says when its sale has no end date and no code. */
  label?: string;
  /** What stands over the smaller tiles: a heading, and the order to pick. */
  heading?: { title: string; sort: TodaySort; onSort: (sort: TodaySort) => void };
  now: Date;
  /** The feed is being fetched again: the unicorn hops while it waits. */
  fetching?: boolean;
}

/** One tile per shop: the first on the large card, the others in pairs below. */
function Tiles({ tiles, summary, label, heading, now, fetching = false }: TilesProps) {
  const { colors } = useTheme();
  const [choosing, setChoosing] = useState(false);
  const [lead, ...rest] = tiles;
  if (!lead) return null;
  return (
    <View style={{ paddingHorizontal: 16, gap: 12 }}>
      <Peeking
        count={summary.count}
        detail={summary.detail}
        mood={fetching ? 'excited' : moodFor(lead.group.best.discount)}
      >
        <HeroCard
          promotion={lead.group.best}
          shop={lead.shop}
          more={lead.group.more}
          label={label}
          now={now}
          onPress={() => openTile(lead.group)}
        />
      </Peeking>
      {heading && rest.length > 0 && (
        <View
          style={{
            paddingLeft: 4,
            marginTop: 4,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <Text accessibilityRole="header" weight="extrabold" size={sizes.heading} tracking={-0.6} numberOfLines={1} style={{ flex: 1 }}>
            {heading.title}
          </Text>
          {rest.length > 1 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t('sortBy')}: ${t(SORT_NAME[heading.sort])}`}
              onPress={() => {
                tap();
                setChoosing(true);
              }}
              style={{
                height: TAP,
                paddingLeft: 16,
                paddingRight: 12,
                borderRadius: TAP / 2,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: colors.control,
                boxShadow: `0 6px 14px ${colors.shadow}`,
              }}
            >
              <Text weight="bold" size={sizes.small} numberOfLines={1} maxFontSizeMultiplier={1.15}>
                {t(SORT_NAME[heading.sort])}
              </Text>
              <Icon name="chevronDown" size={14} color={colors.deepPink} strokeWidth={2.4} />
            </Pressable>
          )}
        </View>
      )}
      {pairs(rest).map(([first, second]) => (
        <View key={first.group.shopId} style={{ flexDirection: 'row', gap: 12 }}>
          <HalfCard
            promotion={first.group.best}
            shop={first.shop}
            more={first.group.more}
            now={now}
            onPress={() => openTile(first.group)}
          />
          {second ? (
            <HalfCard
              promotion={second.group.best}
              shop={second.shop}
              more={second.group.more}
              now={now}
              onPress={() => openTile(second.group)}
            />
          ) : (
            // An odd number of tiles leaves one place free, and the unicorn takes it.
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <UnicornSpot size={112} />
            </View>
          )}
        </View>
      ))}
      {heading && (
        <OptionSheet
          visible={choosing}
          title={t('sortBy')}
          options={SORTS.map((value) => ({ value, label: t(SORT_NAME[value]) }))}
          selected={heading.sort}
          onSelect={heading.onSort}
          onClose={() => setChoosing(false)}
        />
      )}
    </View>
  );
}

export default function TodayScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const now = useNow(30_000);
  const { feed, loading, failed, source, refresh } = useFeed();
  const followed = useSettings((state) => state.followed);
  const muted = useSettings((state) => state.mutedShops);
  const picked = useSettings((state) => state.categories);
  const alertsSeenAt = useSettings((state) => state.alertsSeenAt);
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<TodaySort>('ending');

  const shops = useMemo(() => new Map<string, Shop>(feed.shops.map((shop) => [shop.id, shop])), [feed.shops]);
  const today = useMemo(
    () =>
      buildToday(
        feed,
        new Set(followed),
        new Set(picked),
        { category: filter === 'all' ? null : filter, sort },
        now,
      ),
    [feed, followed, picked, filter, sort, now],
  );

  // The bell carries a dot when something came up at the followed shops since the alerts list was last opened.
  const unread = useMemo(() => {
    const weekAgo = now.getTime() - 7 * 86_400_000;
    const since = new Date(Math.max(alertsSeenAt ? Date.parse(alertsSeenAt) : 0, weekAgo));
    return alertEvents(feed, new Set(shopsWithAlerts(followed, muted)), ALL_ALERTS, since, now).length > 0;
  }, [feed, followed, muted, alertsSeenAt, now]);

  // The chosen categories come first in the filter row, the others after.
  const options: ChipOption<Filter>[] = [
    { value: 'all', label: t('forYou') },
    ...[...CATEGORIES]
      .sort((a, b) => Number(picked.includes(b)) - Number(picked.includes(a)))
      .map((category) => ({ value: category, label: t(`category_${category}`) })),
  ];

  const withShop = (promotions: readonly Promotion[]) =>
    promotions.flatMap((promotion) => {
      const shop = shops.get(promotion.shopId);
      return shop ? [{ promotion, shop }] : [];
    });

  const withShops = (groups: readonly ShopOffers[]): Tile[] =>
    groups.flatMap((group) => {
      const shop = shops.get(group.shopId);
      return shop ? [{ group, shop }] : [];
    });

  const mine = withShops(today.shops);
  const suggested = withShops(today.suggested);
  const startingSoon = withShop(today.startingSoon);
  const popular = withShop(today.popular);

  return (
    <Screen>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: TAB_BAR_SPACE + insets.bottom }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={brand.action} />}
      >
        <View style={{ paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Logo />
          <View style={{ flexDirection: 'row', gap: 8, marginLeft: 8 }}>
            <IconButton
              icon="search"
              label={t('search')}
              onPress={() => router.push('/search')}
            />
            <IconButton
              icon="bell"
              label={t('alerts')}
              badge={unread}
              onPress={() => router.push('/alerts')}
            />
            <IconButton
              icon="sliders"
              label={t('settings')}
              onPress={() => router.push('/settings')}
            />
          </View>
        </View>

        {/* The title has the whole line, as on Calendar. A long one ("Aujourd’hui") sends the date to a line of its own. */}
        <View
          style={{
            paddingHorizontal: 20,
            marginTop: 4,
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'baseline',
            columnGap: 10,
          }}
        >
          <Text
            accessibilityRole="header"
            weight="extrabold"
            size={42}
            tracking={-1.5}
            lineHeight={46}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            style={{ maxWidth: '100%' }}
          >
            {t('tabToday')}
          </Text>
          <Text weight="bold" size={13} color={colors.deepPink} numberOfLines={1} style={{ flexShrink: 0 }}>
            {headerDate(now)}
          </Text>
        </View>

        <View style={{ marginTop: 13 }}>
          <Chips options={options} selected={filter} onSelect={setFilter} />
        </View>

        {failed && source !== 'none' && <FeedProblem onRetry={refresh} />}

        {source === 'none' ? (
          // Nothing is known yet: pale shapes while the first answer is on its way, and a way on when it did not come.
          failed ? (
            <Offline onRetry={refresh} />
          ) : (
            <TodayPlaceholder />
          )
        ) : mine.length > 0 ? (
          <Tiles
            tiles={mine}
            summary={{
              count: tn('offerCount', today.liveOfferCount),
              detail: tn('atYourShopsToday', today.liveShopCount),
            }}
            label={t('bestToday')}
            heading={{ title: t('yourShops'), sort, onSort: setSort }}
            now={now}
            fetching={loading}
          />
        ) : suggested.length > 0 ? (
          // Nothing on at the followed shops, or none followed yet: the biggest offers elsewhere take their place.
          <>
            <Text size={sizes.body} lineHeight={22} color={colors.secondary} style={{ paddingHorizontal: 20, marginTop: 16 }}>
              {followed.length === 0 ? t('quietNoShopsButPopular') : t('quietButPopular')}
            </Text>
            <Tiles tiles={suggested} summary={{ count: t('popular') }} now={now} fetching={loading} />
            <NextUp event={nextEvent(feed.events, now)} now={now} />
            <FollowMore />
          </>
        ) : (
          <Quiet followedCount={followed.length} event={nextEvent(feed.events, now)} now={now} />
        )}

        {startingSoon.length > 0 && (
          <>
            <SectionHeader
              title={t('startingSoon')}
              action={{ label: t('tabCalendar'), onPress: () => router.navigate('/calendar') }}
            />
            <View style={{ paddingHorizontal: 16, gap: 8 }}>
              {startingSoon.map((item) => (
                <PromotionRow
                  key={item.promotion.id}
                  {...item}
                  now={now}
                  bell
                  onPress={() => openPromotion(item.promotion)}
                />
              ))}
            </View>
          </>
        )}

        {mine.length > 0 && popular.length > 0 && (
          <>
            <SectionHeader title={t('popular')} hint={t('popularHint')} />
            <View style={{ paddingHorizontal: 16, gap: 8 }}>
              {popular.map((item) => (
                <PromotionRow key={item.promotion.id} {...item} now={now} onPress={() => openPromotion(item.promotion)} />
              ))}
            </View>
          </>
        )}
      </ScrollView>
      <BottomFade />
    </Screen>
  );
}
