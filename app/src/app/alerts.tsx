import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ALL_ALERTS, alertEvents, groupAlerts, type AlertEvent, type AlertGroup, type Shop } from '@whensale/core';
import { Orb } from '@/components/ComingSoon';
import { IconButton, PrimaryButton, ShopAvatar } from '@/components/Controls';
import { Icon, type IconName } from '@/components/Icon';
import { FeedProblem, Offline, RowsPlaceholder } from '@/components/States';
import { Screen } from '@/components/Surface';
import { Text } from '@/components/Text';
import { useFeed } from '@/data/feed';
import { t, tn } from '@/i18n';
import type { StringKey } from '@/i18n/en';
import { dayInWords, endsRowLabel, offerLine } from '@/lib/format';
import { useNow } from '@/lib/now';
import { shopsWithAlerts, useSettings } from '@/state/store';
import { brand, useTheme } from '@/theme';

/** How far back the list looks. */
export const ALERTS_DAYS = 7;

const KIND_ICON: Record<AlertEvent['kind'], IconName> = {
  sale_started: 'sparkle',
  new_code: 'tag',
  ending_soon: 'clock',
};

/**
 * What one alert is called. "Sale started" is kept for an offer with a figure
 * to its name: free delivery, a gift or "3 for 2" is a new offer, not a sale.
 */
function kindLabel({ kind, promotion }: AlertEvent): StringKey {
  if (kind !== 'sale_started') return `alertKind_${kind}`;
  const figure = promotion.discount?.kind === 'percent' || promotion.discount?.kind === 'amount';
  return figure ? 'alertKind_sale_started' : 'alertKind_new_offer';
}

interface RowProps {
  group: AlertGroup;
  shop: Shop;
  now: Date;
  fresh: boolean;
}

/** One shop on one day: its one alert, or how many there were with the first of them. */
function AlertRow({ group, shop, now, fresh }: RowProps) {
  const { colors } = useTheme();
  const [first] = group.events;
  const several = group.events.length > 1;
  const { promotion, kind } = first;
  const label = several
    ? tn(group.ending ? 'endingOffers' : 'newOffers', group.events.length)
    : t(kindLabel(first));
  const line = [
    promotion.code && kind === 'new_code' ? promotion.code : null,
    offerLine(promotion),
    several ? tn('moreOffers', group.events.length - 1) : endsRowLabel(promotion, now),
  ]
    .filter(Boolean)
    .join(' · ');
  // The feed says when an offer was found, not the hour it began, so the row names the day.
  const day = dayInWords(group.day, now);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${shop.name}, ${label}, ${day}, ${line}`}
      onPress={() =>
        several
          ? router.push({ pathname: '/shop/[id]', params: { id: shop.id } })
          : router.push({ pathname: '/promo/[id]', params: { id: promotion.id } })
      }
      style={({ pressed }) => ({
        minHeight: 76,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 24,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: colors.card,
        boxShadow: `0 10px 24px ${colors.shadow}`,
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}
    >
      <ShopAvatar id={shop.id} name={shop.name} size={44} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Icon
            name={several && !group.ending ? 'sparkle' : KIND_ICON[kind]}
            size={12}
            color={colors.deepPink}
            strokeWidth={2.4}
          />
          <Text
            weight="bold"
            size={11.5}
            tracking={0.3}
            color={colors.deepPink}
            style={{ flexShrink: 1 }}
            numberOfLines={1}
          >
            {label.toUpperCase()}
          </Text>
          <Text size={11.5} color={colors.secondary}>
            · {day}
          </Text>
        </View>
        <Text weight="bold" size={15.5} tracking={-0.2} numberOfLines={1} style={{ marginTop: 2 }}>
          {shop.name}
        </Text>
        <Text size={13} lineHeight={17} color={colors.secondary} numberOfLines={3} style={{ marginTop: 1 }}>
          {line}
        </Text>
      </View>
      {fresh ? (
        <View
          accessibilityLabel={t('alertsNew')}
          style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: brand.hotPink }}
        />
      ) : (
        <Icon name="chevronRight" size={18} color={colors.deepPink} strokeWidth={2.4} />
      )}
    </Pressable>
  );
}

function Heading({ children }: { children: string }) {
  return (
    <Text
      accessibilityRole="header"
      weight="extrabold"
      size={20}
      tracking={-0.6}
      style={{ marginTop: 22, marginBottom: 10 }}
    >
      {children}
    </Text>
  );
}

/**
 * What came up at the followed shops in the last week: sales that started,
 * new codes, sales about to end. Worked out on the phone from the feed, so it
 * is here with alerts switched off too, and it matches what the server sends.
 */
export default function AlertsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const { feed, source, failed, refresh } = useFeed();
  const followed = useSettings((state) => state.followed);
  const muted = useSettings((state) => state.mutedShops);
  const markAlertsSeen = useSettings((state) => state.markAlertsSeen);
  // What was new when the list was opened stays marked while it is open.
  const [seenBefore] = useState(() => useSettings.getState().alertsSeenAt);

  useEffect(() => {
    markAlertsSeen(new Date());
  }, [markAlertsSeen]);

  const { fresh, earlier } = useMemo(() => {
    const shops = new Map(feed.shops.map((shop) => [shop.id, shop]));
    const since = new Date(now.getTime() - ALERTS_DAYS * 86_400_000);
    const events = alertEvents(feed, new Set(shopsWithAlerts(followed, muted)), ALL_ALERTS, since, now);
    const rows = groupAlerts(events).flatMap((group) => {
      const shop = shops.get(group.shopId);
      return shop ? [{ group, shop }] : [];
    });
    return {
      fresh: rows.filter((row) => !seenBefore || row.group.at > seenBefore),
      earlier: rows.filter((row) => seenBefore && row.group.at <= seenBefore),
    };
  }, [feed, followed, muted, now, seenBefore]);

  const empty = fresh.length === 0 && earlier.length === 0;
  const list = (rows: typeof fresh, isFresh: boolean) => (
    <View style={{ gap: 10 }}>
      {rows.map(({ group, shop }) => (
        <AlertRow key={`${group.shopId}:${group.day}:${group.ending}`} group={group} shop={shop} now={now} fresh={isFresh} />
      ))}
    </View>
  );

  return (
    <Screen>
      <View
        style={{
          paddingTop: insets.top + 16,
          paddingHorizontal: 20,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
        }}
      >
        <IconButton icon="close" label={t('back')} onPress={() => router.back()} />
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" weight="extrabold" size={28} tracking={-1}>
            {t('alerts')}
          </Text>
          {!empty && (
            <Text size={13} color={colors.secondary}>
              {t('alertsWeek')}
            </Text>
          )}
        </View>
        <IconButton icon="sliders" label={t('settings')} onPress={() => router.push('/settings')} />
      </View>

      {source === 'none' && followed.length > 0 ? (
        // Nothing is known yet. That is not the same as nothing new: wait, or say that loading failed.
        failed ? (
          <Offline onRetry={refresh} />
        ) : (
          <RowsPlaceholder rows={3} />
        )
      ) : empty ? (
        <View style={{ flex: 1, justifyContent: 'center', paddingBottom: 80 }}>
          <Orb icon="bell" />
          <View style={{ paddingHorizontal: 36, marginTop: 20 }}>
            <Text weight="extrabold" size={30} tracking={-1.1} align="center">
              {t('alertsEmptyTitle')}
            </Text>
            <Text size={16} lineHeight={24} color={colors.secondary} align="center" style={{ marginTop: 12 }}>
              {followed.length === 0 ? t('alertsNoShopsBody') : t('alertsEmptyBody')}
            </Text>
          </View>
          {followed.length === 0 && (
            <View style={{ paddingHorizontal: 36, marginTop: 24 }}>
              <PrimaryButton label={t('chooseShops')} onPress={() => router.navigate('/shops')} />
            </View>
          )}
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 32 }}
        >
          {failed && (
            <View style={{ marginHorizontal: -16 }}>
              <FeedProblem onRetry={refresh} />
            </View>
          )}
          {fresh.length > 0 && (
            <>
              <Heading>{t('alertsNew')}</Heading>
              {list(fresh, true)}
            </>
          )}
          {earlier.length > 0 && (
            <>
              {fresh.length > 0 ? <Heading>{t('alertsEarlier')}</Heading> : <View style={{ height: 18 }} />}
              {list(earlier, false)}
            </>
          )}
        </ScrollView>
      )}
    </Screen>
  );
}
