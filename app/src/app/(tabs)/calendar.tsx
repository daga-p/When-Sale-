import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  addMonths,
  buildCalendar,
  calendarDay,
  compareMonths,
  dateOfDay,
  dayOf,
  monthOf,
  nextStartDay,
  weekStartsOn,
  type CalendarEvent,
  type Day,
  type Month,
  type Promotion,
  type Shop,
} from '@whensale/core';
import { Orb } from '@/components/ComingSoon';
import { Logo, ShopAvatar, tap } from '@/components/Controls';
import { Icon } from '@/components/Icon';
import { MonthCard } from '@/components/MonthCard';
import { CountrySheet } from '@/components/ShopPicker';
import { BottomFade, PinkSurface, Screen } from '@/components/Surface';
import { TAB_BAR_SPACE } from '@/components/TabBar';
import { Text } from '@/components/Text';
import { useFeed } from '@/data/feed';
import { t, tDynamic, tn } from '@/i18n';
import { dayAndMonth, daysUntil, fullDate, headline, qualifier } from '@/lib/format';
import { useNow } from '@/lib/now';
import { useSettings } from '@/state/store';
import { useEventReminder, useReminder } from '@/state/useReminder';
import { brand, useTheme } from '@/theme';

type View_ = 'month' | 'list';

/** How far ahead the calendar can be turned. Dates further out are rarely announced. */
const MONTHS_AHEAD = 12;
/** The list view stops after this many days with something on them. */
const LIST_DAYS = 40;

function Segmented({ value, onChange }: { value: View_; onChange: (value: View_) => void }) {
  const { colors } = useTheme();
  const options: { value: View_; label: string }[] = [
    { value: 'month', label: t('viewMonth') },
    { value: 'list', label: t('viewList') },
  ];
  return (
    <View
      accessibilityRole="tablist"
      style={{ flexDirection: 'row', padding: 4, height: 44, borderRadius: 22, backgroundColor: colors.control, marginBottom: 4 }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              tap();
              onChange(option.value);
            }}
            style={{
              height: 36,
              paddingHorizontal: 15,
              borderRadius: 18,
              justifyContent: 'center',
              backgroundColor: selected ? colors.chipSelected : 'transparent',
            }}
          >
            <Text weight="bold" size={13.5} color={selected ? colors.chipSelectedText : colors.ink}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A seasonal date, such as the start of the winter sales, on the hot pink glitter card. */
function EventCard({ event, now }: { event: CalendarEvent; now: Date }) {
  const reminder = useEventReminder(event, now);
  const title = tDynamic(`event_${event.key}`, 'event_generic');
  const detail =
    event.endsOn && event.endsOn > event.startsOn
      ? t('eventFromTo', { from: dayAndMonth(event.startsOn), to: dayAndMonth(event.endsOn) })
      : t(`kind_${event.kind}`);
  return (
    <PinkSurface
      radius={28}
      sweep
      style={{ minHeight: 92, paddingVertical: 14, paddingLeft: 18, paddingRight: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="extrabold" size={18} tracking={-0.4} color={brand.white} numberOfLines={2}>
          {title}
        </Text>
        <Text weight="bold" size={13} color={brand.white} numberOfLines={1} style={{ marginTop: 3 }}>
          {detail}
        </Text>
      </View>
      {(reminder.possible || reminder.on) && (
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={`${t('remindMe')}, ${title}`}
          accessibilityState={{ checked: reminder.on }}
          hitSlop={6}
          onPress={() => {
            tap();
            reminder.toggle();
          }}
          style={{
            width: 42,
            height: 42,
            borderRadius: 21,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: brand.white,
          }}
        >
          <Icon name="bell" size={19} color={brand.action} fill={reminder.on ? brand.hotPink : 'none'} />
        </Pressable>
      )}
    </PinkSurface>
  );
}

interface PromotionCardProps {
  promotion: Promotion;
  shop: Shop;
  now: Date;
}

/** A promotion on the day it starts: the shop, what is on offer, and the number in pink. */
function PromotionCard({ promotion, shop, now }: PromotionCardProps) {
  const { colors } = useTheme();
  const reminder = useReminder(promotion, shop);
  const upcoming = promotion.startsAt !== null && Date.parse(promotion.startsAt) > now.getTime();
  const offer = headline(promotion.discount);
  const prefix = qualifier(promotion.discount);
  const words = promotion.title || (prefix ? `${prefix} ${offer.words}` : offer.words);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${shop.name}, ${words}${offer.numeral ? `, ${offer.numeral}` : ''}`}
      onPress={() => router.push({ pathname: '/promo/[id]', params: { id: promotion.id } })}
      style={({ pressed }) => ({
        minHeight: 80,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: 28,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: colors.card,
        boxShadow: `0 10px 24px ${colors.shadow}`,
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}
    >
      <ShopAvatar id={shop.id} name={shop.name} size={44} tone="blush" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="extrabold" size={16} tracking={-0.3} numberOfLines={1}>
          {shop.name}
        </Text>
        <Text size={13} color={colors.secondary} numberOfLines={1} style={{ marginTop: 2 }}>
          {words}
        </Text>
      </View>
      {offer.numeral && (
        <Text
          weight="extrabold"
          size={offer.numeral.length > 5 ? 20 : 32}
          tracking={offer.numeral.length > 5 ? -0.6 : -1.6}
          color={colors.numeral}
          maxFontSizeMultiplier={1}
        >
          {offer.numeral}
        </Text>
      )}
      {upcoming ? (
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={t('remindMe')}
          accessibilityState={{ checked: reminder.on }}
          hitSlop={6}
          onPress={() => {
            tap();
            reminder.toggle();
          }}
          style={{
            width: 42,
            height: 42,
            borderRadius: 21,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: reminder.on ? brand.action : colors.blush,
          }}
        >
          <Icon
            name="bell"
            size={19}
            color={reminder.on ? brand.white : colors.deepPink}
            fill={reminder.on ? brand.white : 'none'}
          />
        </Pressable>
      ) : (
        <Icon name="chevronRight" size={18} color={colors.deepPink} strokeWidth={2.4} />
      )}
    </Pressable>
  );
}

interface DayItemsProps {
  events: readonly CalendarEvent[];
  promotions: readonly Promotion[];
  shops: ReadonlyMap<string, Shop>;
  now: Date;
}

function DayItems({ events, promotions, shops, now }: DayItemsProps) {
  return (
    <View style={{ paddingHorizontal: 16, gap: 10 }}>
      {events.map((event) => (
        <EventCard key={event.id} event={event} now={now} />
      ))}
      {promotions.map((promotion) => {
        const shop = shops.get(promotion.shopId);
        return shop ? <PromotionCard key={promotion.id} promotion={promotion} shop={shop} now={now} /> : null;
      })}
    </View>
  );
}

function DayHeading({ title, note }: { title: string; note?: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        paddingHorizontal: 20,
        marginTop: 16,
        marginBottom: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
      }}
    >
      <Text accessibilityRole="header" weight="extrabold" size={20} tracking={-0.6} numberOfLines={1} style={{ flexShrink: 1 }}>
        {title}
      </Text>
      {note && (
        <Text weight="semibold" size={13} color={colors.secondary}>
          {note}
        </Text>
      )}
    </View>
  );
}

function relativeDay(day: Day, now: Date): string {
  const days = daysUntil(dateOfDay(day), now);
  if (days <= 0) return t('tabToday');
  if (days === 1) return t('tomorrow');
  return tn('inDays', days);
}

export default function CalendarScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const now = useNow(60_000);
  const { feed } = useFeed();
  const followed = useSettings((state) => state.followed);
  const country = useSettings((state) => state.country) ?? feed.country;
  const setCountry = useSettings((state) => state.setCountry);

  const today = dayOf(now);
  const [view, setView] = useState<View_>('month');
  const [selected, setSelected] = useState<Day>(today);
  const [month, setMonth] = useState<Month>(() => monthOf(today));
  const [choosingCountry, setChoosingCountry] = useState(false);

  const shops = useMemo(() => new Map<string, Shop>(feed.shops.map((shop) => [shop.id, shop])), [feed.shops]);
  const calendar = useMemo(() => buildCalendar(feed, new Set(followed)), [feed, followed]);

  const firstMonth = monthOf(today);
  const lastMonth = addMonths(firstMonth, MONTHS_AHEAD);
  const inRange = (candidate: Month) =>
    compareMonths(candidate, firstMonth) >= 0 && compareMonths(candidate, lastMonth) <= 0;

  const showMonth = (next: Month) => {
    if (!inRange(next)) return;
    setMonth(next);
    // Land on the first day of that month with something on it, so the list below is never about another month.
    const start = compareMonths(next, firstMonth) === 0 ? today : `${next.year}-${String(next.month).padStart(2, '0')}-01`;
    const firstBusy = nextStartDay(calendar, start);
    setSelected(firstBusy && compareMonths(monthOf(firstBusy), next) === 0 ? firstBusy : start);
  };

  const select = (day: Day) => {
    setSelected(day);
    const target = monthOf(day);
    if (compareMonths(target, month) !== 0 && inRange(target)) setMonth(target);
  };

  const day = calendarDay(calendar, selected);
  const dayEvents = [...day.events, ...day.running];
  const nothing = dayEvents.length === 0 && day.promotions.length === 0;
  const next = nothing ? nextStartDay(calendar, selected > today ? selected : today) : null;

  const upcomingDays = calendar.startDays.filter((entry) => entry >= today).slice(0, LIST_DAYS);
  const runningToday = calendarDay(calendar, today).running;

  return (
    <Screen>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: TAB_BAR_SPACE + insets.bottom }}
      >
        <View style={{ paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Logo />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('chooseCountry')} ${t(`country_${country}`)}`}
            hitSlop={8}
            onPress={() => setChoosingCountry(true)}
            style={{
              height: 28,
              paddingLeft: 11,
              paddingRight: 8,
              borderRadius: 14,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 3,
              backgroundColor: colors.glass,
            }}
          >
            <Text weight="bold" size={12.5} numberOfLines={1} maxFontSizeMultiplier={1.1}>
              {t(`country_${country}`)}
            </Text>
            <Icon name="chevronDown" size={13} color={colors.ink} strokeWidth={2.4} />
          </Pressable>
        </View>

        <View
          style={{
            paddingHorizontal: 20,
            marginTop: 3,
            flexDirection: 'row',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 8,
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
            style={{ flexShrink: 1 }}
          >
            {t('tabCalendar')}
          </Text>
          <Segmented value={view} onChange={setView} />
        </View>

        {view === 'month' ? (
          <>
            <View style={{ marginTop: 10 }}>
              <MonthCard
                month={month}
                calendar={calendar}
                selected={selected}
                today={today}
                firstWeekday={weekStartsOn(country)}
                onSelect={select}
                onPrevious={compareMonths(month, firstMonth) > 0 ? () => showMonth(addMonths(month, -1)) : undefined}
                onNext={compareMonths(month, lastMonth) < 0 ? () => showMonth(addMonths(month, 1)) : undefined}
              />
            </View>
            <DayHeading title={fullDate(selected)} note={day.events[0] ? t(`kind_${day.events[0].kind}`) : undefined} />
            {nothing ? (
              <View style={{ paddingHorizontal: 20, gap: 14, alignItems: 'flex-start' }}>
                <Text size={15} lineHeight={22} color={colors.secondary}>
                  {calendar.startDays.length === 0 ? t('calendarEmpty') : t('nothingStarts')}
                </Text>
                {next && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      tap();
                      select(next);
                    }}
                    style={{
                      height: 44,
                      paddingLeft: 16,
                      paddingRight: 12,
                      borderRadius: 22,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      backgroundColor: colors.control,
                      boxShadow: `0 8px 20px ${colors.shadow}`,
                    }}
                  >
                    <Text weight="bold" size={14}>
                      {t('nextDate', { date: fullDate(next) })}
                    </Text>
                    <Icon name="chevronRight" size={15} color={colors.deepPink} strokeWidth={2.4} />
                  </Pressable>
                )}
              </View>
            ) : (
              <DayItems events={dayEvents} promotions={day.promotions} shops={shops} now={now} />
            )}
          </>
        ) : upcomingDays.length === 0 && runningToday.length === 0 ? (
          <View style={{ marginTop: 40 }}>
            <Orb icon="calendar" />
            <Text size={16} lineHeight={24} color={colors.secondary} align="center" style={{ marginTop: 20, paddingHorizontal: 36 }}>
              {t('calendarEmpty')}
            </Text>
          </View>
        ) : (
          <>
            {runningToday.length > 0 && (
              <>
                <DayHeading title={t('onNow')} />
                <DayItems events={runningToday} promotions={[]} shops={shops} now={now} />
              </>
            )}
            {upcomingDays.map((entry) => {
              const items = calendarDay(calendar, entry);
              return (
                <View key={entry}>
                  <DayHeading title={fullDate(entry)} note={relativeDay(entry, now)} />
                  <DayItems events={items.events} promotions={items.promotions} shops={shops} now={now} />
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
      <BottomFade />
      <CountrySheet
        visible={choosingCountry}
        selected={country}
        onSelect={setCountry}
        onClose={() => setChoosingCountry(false)}
      />
    </Screen>
  );
}
