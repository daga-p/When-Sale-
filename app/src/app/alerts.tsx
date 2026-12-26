import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ALL_ALERTS, alertEvents, type AlertEvent, type Shop } from '@whensale/core';
import { Orb } from '@/components/ComingSoon';
import { IconButton, PrimaryButton, ShopAvatar } from '@/components/Controls';
import { Icon, type IconName } from '@/components/Icon';
import { Screen } from '@/components/Surface';
import { Text } from '@/components/Text';
import { useFeed } from '@/data/feed';
import { t } from '@/i18n';
import { agoLabel, endsRowLabel, offerLine } from '@/lib/format';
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

interface RowProps {
  event: AlertEvent;
  shop: Shop;
  now: Date;
  fresh: boolean;
}

function AlertRow({ event, shop, now, fresh }: RowProps) {
  const { colors } = useTheme();
  const { promotion, kind } = event;
  const ends = endsRowLabel(promotion, now);
  const line = [promotion.code && kind === 'new_code' ? promotion.code : null, offerLine(promotion), ends]
    .filter(Boolean)
    .join(' · ');
  const label = t(`alertKind_${kind}`);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${shop.name}, ${line}`}
      onPress={() => router.push({ pathname: '/promo/[id]', params: { id: promotion.id } })}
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
          <Icon name={KIND_ICON[kind]} size={12} color={colors.deepPink} strokeWidth={2.4} />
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
            · {agoLabel(event.at, now)}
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
  const { feed } = useFeed();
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
    const rows = alertEvents(feed, new Set(shopsWithAlerts(followed, muted)), ALL_ALERTS, since, now).flatMap((event) => {
      const shop = shops.get(event.promotion.shopId);
      return shop ? [{ event, shop }] : [];
    });
    return {
      fresh: rows.filter((row) => !seenBefore || row.event.at > seenBefore),
      earlier: rows.filter((row) => seenBefore && row.event.at <= seenBefore),
    };
  }, [feed, followed, muted, now, seenBefore]);

  const empty = fresh.length === 0 && earlier.length === 0;
  const list = (rows: typeof fresh, isFresh: boolean) => (
    <View style={{ gap: 10 }}>
      {rows.map(({ event, shop }) => (
        <AlertRow key={`${event.kind}:${event.promotion.id}`} event={event} shop={shop} now={now} fresh={isFresh} />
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

      {empty ? (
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
