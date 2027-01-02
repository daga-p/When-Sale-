import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  dayOf,
  phaseAt,
  snapshotOf,
  sortSaved,
  type CalendarEvent,
  type Promotion,
  type SavedSnapshot,
  type Shop,
} from '@whensale/core';
import { EventCard, HeroCard, OfferRow, SectionHeader } from '@/components/Cards';
import { Orb } from '@/components/ComingSoon';
import { IconButton, Logo, PrimaryButton, tap } from '@/components/Controls';
import { Icon } from '@/components/Icon';
import { FeedProblem } from '@/components/States';
import { BottomFade, Screen } from '@/components/Surface';
import { TAB_BAR_SPACE } from '@/components/TabBar';
import { Text } from '@/components/Text';
import { useFeed } from '@/data/feed';
import { t, tn } from '@/i18n';
import { endedLabel, endsShortLabel, headline, offerLine, qualifier, startsLabel } from '@/lib/format';
import { useNow } from '@/lib/now';
import { useSettings } from '@/state/store';
import { useReminder } from '@/state/useReminder';
import { brand, useTheme } from '@/theme';

type Tab = 'promotions' | 'reminders';

function openPromotion(promotion: Promotion) {
  router.push({ pathname: '/promo/[id]', params: { id: promotion.id } });
}

interface TabsProps {
  value: Tab;
  counts: Record<Tab, number>;
  onChange: (value: Tab) => void;
}

/** Promotions or Reminders, each with how many there are. */
function Tabs({ value, counts, onChange }: TabsProps) {
  const { colors } = useTheme();
  const options: { value: Tab; label: string }[] = [
    { value: 'promotions', label: t('savedPromotions') },
    { value: 'reminders', label: t('savedReminders') },
  ];
  return (
    <View
      accessibilityRole="tablist"
      style={{
        height: 46,
        padding: 4,
        borderRadius: 23,
        flexDirection: 'row',
        gap: 4,
        backgroundColor: colors.control,
        boxShadow: `0 6px 16px ${colors.shadow}`,
      }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityLabel={`${option.label}, ${counts[option.value]}`}
            accessibilityState={{ selected }}
            hitSlop={{ top: 4, bottom: 4 }}
            onPress={() => {
              tap();
              onChange(option.value);
            }}
            style={{
              flex: 1,
              height: 38,
              borderRadius: 19,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              backgroundColor: selected ? colors.chipSelected : 'transparent',
            }}
          >
            <Text weight="bold" size={13} color={selected ? colors.chipSelectedText : colors.ink}>
              {option.label}
            </Text>
            {/* A count of nothing is no news, so the badge waits for the first one. */}
            {counts[option.value] > 0 && (
              <View
                style={{
                  minWidth: 20,
                  height: 20,
                  paddingHorizontal: 6,
                  borderRadius: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: selected ? brand.action : colors.blush,
                }}
              >
                <Text weight="extrabold" size={12} color={selected ? brand.white : colors.deepPink} maxFontSizeMultiplier={1}>
                  {counts[option.value]}
                </Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

interface RoundActionProps {
  icon: 'heart' | 'bell';
  label: string;
  on: boolean;
  /** A heart stays on blush when it is on. A bell turns hot pink. */
  solid?: boolean;
  onPress: () => void;
}

function RoundAction({ icon, label, on, solid, onPress }: RoundActionProps) {
  const { colors } = useTheme();
  const filled = solid && on;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      hitSlop={6}
      onPress={() => {
        tap();
        onPress();
      }}
      style={{
        width: 42,
        height: 42,
        borderRadius: 21,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: filled ? brand.action : colors.blush,
      }}
    >
      <Icon
        name={icon}
        size={19}
        color={filled ? brand.white : solid ? colors.deepPink : brand.action}
        fill={filled ? brand.white : on ? brand.hotPink : 'none'}
      />
    </Pressable>
  );
}

interface SavedRowProps {
  promotion: Promotion;
  shop: Shop;
  now: Date;
  /** In the Reminders list the bell is shown for every row. */
  bell?: boolean;
}

/** A saved promotion that is still on or still to come. */
function SavedRow({ promotion, shop, now, bell }: SavedRowProps) {
  const reminder = useReminder(promotion, shop);
  const toggleSaved = useSettings((state) => state.toggleSaved);
  const upcoming = phaseAt(promotion, now) === 'upcoming';
  const offer = headline(promotion.discount);
  const detail = upcoming
    ? [promotion.title, promotion.startsAt ? startsLabel(promotion.startsAt, now) : null].filter(Boolean).join(' · ')
    : (endsShortLabel(promotion, now) ?? promotion.title);
  return (
    <OfferRow
      numeral={offer.numeral}
      qualifier={qualifier(promotion.discount)}
      title={shop.name}
      code={upcoming ? null : promotion.code}
      detail={detail}
      accessibilityLabel={`${shop.name}, ${offerLine(promotion)}`}
      onPress={() => openPromotion(promotion)}
      action={
        upcoming || bell ? (
          <RoundAction icon="bell" label={t('remindMe')} on={reminder.on} solid onPress={reminder.toggle} />
        ) : (
          <RoundAction
            icon="heart"
            label={t('unsave')}
            on
            onPress={() => toggleSaved(snapshotOf(promotion, shop.name, now))}
          />
        )
      }
    />
  );
}

/** A saved promotion that is over. It stays for a week, or until it is removed. */
function EndedRow({ snapshot, now }: { snapshot: SavedSnapshot; now: Date }) {
  const { colors } = useTheme();
  const removeSaved = useSettings((state) => state.removeSaved);
  return (
    <OfferRow
      numeral={headline(snapshot.discount).numeral}
      qualifier={qualifier(snapshot.discount)}
      muted
      title={snapshot.shopName}
      detail={endedLabel(snapshot.endedAt ?? now.toISOString(), now)}
      accessibilityLabel={`${snapshot.shopName}, ${offerLine(snapshot)}, ${t('ended')}`}
      action={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('remove')}, ${snapshot.shopName}`}
          hitSlop={6}
          onPress={() => {
            tap();
            removeSaved([snapshot.id]);
          }}
          style={{
            height: 36,
            paddingHorizontal: 14,
            borderRadius: 18,
            justifyContent: 'center',
            backgroundColor: colors.blush,
          }}
        >
          <Text weight="bold" size={13} color={colors.deepPink}>
            {t('remove')}
          </Text>
        </Pressable>
      }
    />
  );
}

interface EmptyProps {
  icon: 'heart' | 'bell';
  title: string;
  body: string;
}

function Empty({ icon, title, body }: EmptyProps) {
  const { colors } = useTheme();
  return (
    <View style={{ marginTop: 40 }}>
      <Orb icon={icon} />
      <View style={{ paddingHorizontal: 36, marginTop: 20 }}>
        <Text accessibilityRole="header" weight="extrabold" size={28} tracking={-1.1} align="center">
          {title}
        </Text>
        <Text size={15} lineHeight={24} color={colors.secondary} align="center" style={{ marginTop: 12 }}>
          {body}
        </Text>
      </View>
      <PrimaryButton
        label={t('seeTodaysSales')}
        icon="arrow"
        onPress={() => router.navigate('/')}
        style={{ marginTop: 28, marginHorizontal: 16 }}
      />
    </View>
  );
}

export default function SavedScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const now = useNow(30_000);
  const { feed, source, failed, refresh } = useFeed();
  const saved = useSettings((state) => state.saved);
  const savedInfo = useSettings((state) => state.savedInfo);
  const reminders = useSettings((state) => state.reminders);
  const noteEnded = useSettings((state) => state.noteEnded);
  const removeSaved = useSettings((state) => state.removeSaved);
  const [tab, setTab] = useState<Tab>('promotions');

  const shops = useMemo(() => new Map<string, Shop>(feed.shops.map((shop) => [shop.id, shop])), [feed.shops]);

  const lists = useMemo(() => {
    // Shops belong to one country. What was saved in another country waits there, untouched.
    const here = saved.filter((id) => {
      const snapshot = savedInfo[id];
      return !snapshot || shops.has(snapshot.shopId);
    });
    return sortSaved(here, savedInfo, feed.promotions, now);
  }, [saved, savedInfo, shops, feed.promotions, now]);

  // Only a fresh feed can tell that a promotion is over. An old or missing one cannot.
  const trusted = source === 'live' || source === 'sample';
  useEffect(() => {
    if (!trusted) return;
    if (Object.keys(lists.newlyEnded).length > 0) noteEnded(lists.newlyEnded);
    if (lists.forget.length > 0) removeSaved(lists.forget);
  }, [trusted, lists, noteEnded, removeSaved]);

  const withShop = (promotions: readonly Promotion[]) =>
    promotions.flatMap((promotion) => {
      const shop = shops.get(promotion.shopId);
      return shop ? [{ promotion, shop }] : [];
    });

  const active = withShop(lists.active);
  const ended = trusted ? lists.ended : lists.ended.filter((snapshot) => savedInfo[snapshot.id]?.endedAt);
  const hero = active[0] && phaseAt(active[0].promotion, now) === 'live' ? active[0] : undefined;
  const rows = hero ? active.slice(1) : active;

  const today = dayOf(now);
  const remindedPromotions = withShop(
    feed.promotions.filter(
      (promotion) =>
        reminders[promotion.id] !== undefined &&
        (promotion.status === 'live' || promotion.status === 'upcoming') &&
        phaseAt(promotion, now) !== 'ended',
    ),
  ).sort(
    (a, b) =>
      Date.parse(a.promotion.startsAt ?? a.promotion.endsAt ?? '') -
      Date.parse(b.promotion.startsAt ?? b.promotion.endsAt ?? ''),
  );
  const remindedEvents: CalendarEvent[] = feed.events
    .filter((event) => reminders[`event:${event.id}`] !== undefined && event.startsOn >= today)
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn));

  const counts: Record<Tab, number> = {
    promotions: active.length,
    reminders: remindedPromotions.length + remindedEvents.length,
  };
  // Until the first feed has arrived there is nothing to judge the saved list by.
  const waiting = source === 'none' && saved.length > 0;

  return (
    <Screen>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: TAB_BAR_SPACE + insets.bottom }}
      >
        <View
          style={{
            paddingHorizontal: 20,
            flexDirection: 'row',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
          }}
        >
          <View>
            <Logo />
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 3 }}>
              <Text accessibilityRole="header" weight="extrabold" size={42} tracking={-1.5} lineHeight={46}>
                {t('tabSaved')}
              </Text>
              {active.length > 0 && (
                <Text weight="bold" size={13} color={colors.deepPink}>
                  {tn('savedActive', active.length)}
                </Text>
              )}
            </View>
          </View>
          <IconButton
            icon="sliders"
            label={t('settings')}
            onPress={() => router.push('/settings')}
          />
        </View>

        <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
          <Tabs value={tab} counts={counts} onChange={setTab} />
        </View>

        {failed && <FeedProblem onRetry={refresh} />}

        {tab === 'promotions' &&
          !waiting &&
          (active.length === 0 && ended.length === 0 ? (
            <Empty icon="heart" title={t('nothingSavedTitle')} body={t('nothingSavedBody')} />
          ) : (
            <>
              <View style={{ paddingHorizontal: 16, marginTop: 16, gap: 8 }}>
                {hero && (
                  <View style={{ marginBottom: 4 }}>
                    <HeroCard {...hero} now={now} onPress={() => openPromotion(hero.promotion)} />
                  </View>
                )}
                {rows.map((item) => (
                  <SavedRow key={item.promotion.id} {...item} now={now} />
                ))}
              </View>
              {ended.length > 0 && (
                <>
                  <SectionHeader title={t('ended')} />
                  <View style={{ paddingHorizontal: 16, gap: 8 }}>
                    {ended.map((snapshot) => (
                      <EndedRow key={snapshot.id} snapshot={snapshot} now={now} />
                    ))}
                  </View>
                  <Text size={13} lineHeight={19} color={colors.secondary} align="center" style={{ marginTop: 18, paddingHorizontal: 40 }}>
                    {t('endedNote')}
                  </Text>
                </>
              )}
            </>
          ))}

        {tab === 'reminders' &&
          (counts.reminders === 0 ? (
            <Empty icon="bell" title={t('noRemindersTitle')} body={t('noRemindersBody')} />
          ) : (
            <View style={{ paddingHorizontal: 16, marginTop: 16, gap: 8 }}>
              {remindedEvents.map((event) => (
                <EventCard key={event.id} event={event} now={now} />
              ))}
              {remindedPromotions.map((item) => (
                <SavedRow key={item.promotion.id} {...item} now={now} bell />
              ))}
            </View>
          ))}
      </ScrollView>
      <BottomFade />
    </Screen>
  );
}
