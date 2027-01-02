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
  endingNext,
  periodDay,
} from '@whensale/core';
import { EventCard } from '@/components/Cards';
import { Orb } from '@/components/ComingSoon';
import { Logo, ShopAvatar, tap } from '@/components/Controls';
import { Icon } from '@/components/Icon';
import { MonthCard } from '@/components/MonthCard';
import { CountrySheet } from '@/components/ShopPicker';
import { Twinkle } from '@/components/Sparkle';
import { Offline, RowsPlaceholder } from '@/components/States';
import { BottomFade, PinkSurface, Screen } from '@/components/Surface';
import { TAB_BAR_SPACE } from '@/components/TabBar';
import { Text } from '@/components/Text';
import { useFeed } from '@/data/feed';
import { eventTitle, t, tn } from '@/i18n';
import { countdownLabel, dayAndMonth, daysUntil, fullDate, headline, qualifier } from '@/lib/format';
import { useNow } from '@/lib/now';
import { useSettings } from '@/state/store';
import { useReminder } from '@/state/useReminder';
import { brand, figure, radius, sizes, TAP, useTheme } from '@/theme';

type View_ = 'month' | 'list';

/**
 * How far ahead the calendar looks. A date further off is the repeat of one
 * that is on the calendar already, a year on, and is left out.
 */
const MONTHS_AHEAD = 11;
/** The list view stops after this many days with something on them. */
const LIST_DAYS = 40;
/** How many offers "Ending next" names. */
const ENDING_SHOWN = 4;

function Segmented({ value, onChange }: { value: View_; onChange: (value: View_) => void }) {
  const { colors } = useTheme();
  const options: { value: View_; label: string }[] = [
    { value: 'list', label: t('viewList') },
    { value: 'month', label: t('viewMonth') },
  ];
  return (
    <View
      accessibilityRole="tablist"
      style={{ flexDirection: 'row', padding: 4, height: TAP, borderRadius: TAP / 2, backgroundColor: colors.control, marginBottom: 4 }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            // The switch is drawn 44 points high, and each half is tappable over all of that.
            hitSlop={{ top: 4, bottom: 4 }}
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
            <Text weight="bold" size={sizes.small} color={selected ? colors.chipSelectedText : colors.ink}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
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
        borderRadius: radius.card,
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
        <Text weight="extrabold" size={sizes.body} lineHeight={20} tracking={-0.3} numberOfLines={2}>
          {shop.name}
        </Text>
        <Text size={sizes.small} lineHeight={17} color={colors.secondary} numberOfLines={2} style={{ marginTop: 2 }}>
          {words}
        </Text>
      </View>
      {offer.numeral && (
        <Text
          weight="extrabold"
          size={offer.numeral.length > 5 ? sizes.heading : figure.tile}
          tracking={offer.numeral.length > 5 ? -0.6 : -1.2}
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
            width: TAP,
            height: TAP,
            borderRadius: TAP / 2,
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
  /** The day the items stand under. A season that began before it is running on it. */
  day: Day;
  events: readonly CalendarEvent[];
  promotions: readonly Promotion[];
  shops: ReadonlyMap<string, Shop>;
  now: Date;
}

function DayItems({ day, events, promotions, shops, now }: DayItemsProps) {
  return (
    <View style={{ paddingHorizontal: 16, gap: 12 }}>
      {events.map((event) => (
        <EventCard key={event.id} event={event} now={now} running={day > event.startsOn} />
      ))}
      {promotions.map((promotion) => {
        const shop = shops.get(promotion.shopId);
        return shop ? <PromotionCard key={promotion.id} promotion={promotion} shop={shop} now={now} /> : null;
      })}
    </View>
  );
}

interface OnNowProps {
  event: CalendarEvent;
  today: Day;
  /** The line that opens Today: how many of the shops have offers on. Left out on the cards after the first. */
  link?: string;
}

/**
 * A sale season that is running, on the glitter card: its name, its dates,
 * which day of it today is, and a way to what matters, the offers that are on.
 */
function OnNowCard({ event, today, link }: OnNowProps) {
  const title = eventTitle(event.key, today > event.startsOn);
  const period = periodDay(event, today);
  const kind = t(`kind_${event.kind}`);
  const detail =
    event.endsOn && event.endsOn > event.startsOn
      ? `${t('eventFromTo', { from: dayAndMonth(event.startsOn), to: dayAndMonth(event.endsOn) })} · ${kind}`
      : kind;
  return (
    <PinkSurface radius={radius.card} sweep style={{ padding: 16 }}>
      <Twinkle right={36} top={70} size={16} phase={0.4} />
      <Twinkle right={84} top={54} size={10} phase={1.5} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ height: 28, paddingHorizontal: 12, borderRadius: 14, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.22)' }}>
          <Text weight="bold" size={sizes.caption} color={brand.white} maxFontSizeMultiplier={1.15}>
            {t('onNow')}
          </Text>
        </View>
        {period && (
          // Dark words on white, since this corner is the card's lightest.
          <View style={{ height: 28, paddingHorizontal: 12, borderRadius: 14, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.92)' }}>
            <Text weight="bold" size={sizes.caption} color={brand.ink} tabular maxFontSizeMultiplier={1.15}>
              {t('dayOfTotal', { day: period.day, total: period.total })}
            </Text>
          </View>
        )}
      </View>
      <Text
        accessibilityRole="header"
        weight="extrabold"
        size={sizes.title}
        tracking={-0.9}
        lineHeight={32}
        color={brand.white}
        numberOfLines={2}
        // One long word, such as "Winterschlussverkauf", cannot wrap: it shrinks a little on a small iPhone.
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={{ marginTop: 12 }}
      >
        {title}
      </Text>
      <Text weight="bold" size={sizes.body} lineHeight={20} color={brand.white} numberOfLines={2} style={{ marginTop: 2 }}>
        {detail}
      </Text>
      {period && (
        <View
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 1, max: period.total, now: period.day }}
          style={{ height: 6, borderRadius: 3, marginTop: 12, backgroundColor: 'rgba(255,255,255,0.28)' }}
        >
          <View
            style={{
              height: 6,
              borderRadius: 3,
              minWidth: 12,
              width: `${Math.round((period.day / period.total) * 100)}%`,
              backgroundColor: brand.white,
            }}
          />
        </View>
      )}
      {link && (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={link}
          onPress={() => {
            tap();
            router.navigate('/');
          }}
          style={({ pressed }) => ({
            minHeight: 52,
            marginTop: 16,
            paddingLeft: 16,
            paddingRight: 8,
            paddingVertical: 8,
            borderRadius: radius.control,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: brand.white,
            transform: [{ scale: pressed ? 0.985 : 1 }],
          })}
        >
          <Text weight="bold" size={sizes.body} color={brand.ink} numberOfLines={2} style={{ flex: 1 }}>
            {link}
          </Text>
          <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: brand.blush }}>
            <Icon name="arrow" size={18} color={brand.action} strokeWidth={2.4} />
          </View>
        </Pressable>
      )}
    </PinkSurface>
  );
}

interface EndingProps {
  promotions: readonly Promotion[];
  shops: ReadonlyMap<string, Shop>;
  now: Date;
}

/** The offers that end next, as one list: the shop, what is on, the figure, and how long is left. */
function EndingNext({ promotions, shops, now }: EndingProps) {
  const { colors } = useTheme();
  const rows = promotions.flatMap((promotion) => {
    const shop = shops.get(promotion.shopId);
    return shop ? [{ promotion, shop }] : [];
  });
  return (
    <View
      style={{
        marginHorizontal: 16,
        paddingHorizontal: 16,
        borderRadius: radius.card,
        backgroundColor: colors.card,
        boxShadow: `0 10px 24px ${colors.shadow}`,
      }}
    >
      {rows.map(({ promotion, shop }, index) => {
        const offer = headline(promotion.discount);
        const left = countdownLabel(promotion, now, false);
        return (
          <Pressable
            key={promotion.id}
            accessibilityRole="button"
            accessibilityLabel={`${shop.name}, ${promotion.title}${offer.numeral ? `, ${offer.numeral}` : ''}${left ? `, ${t('endsIn', { time: left })}` : ''}`}
            onPress={() => router.push({ pathname: '/promo/[id]', params: { id: promotion.id } })}
            style={({ pressed }) => ({
              minHeight: 68,
              paddingVertical: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              borderTopWidth: index === 0 ? 0 : 1,
              borderTopColor: colors.hairline,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <ShopAvatar id={shop.id} name={shop.name} size={40} tone="blush" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text weight="extrabold" size={sizes.body} lineHeight={20} tracking={-0.2} numberOfLines={2}>
                {shop.name}
              </Text>
              <Text size={sizes.small} lineHeight={17} color={colors.secondary} numberOfLines={2}>
                {promotion.title || offer.words}
              </Text>
            </View>
            {offer.numeral && offer.numeral.length <= 6 && (
              <Text weight="extrabold" size={figure.row} tracking={-0.8} color={colors.numeral} tabular maxFontSizeMultiplier={1}>
                {offer.numeral}
              </Text>
            )}
            {left && (
              <View
                style={{
                  height: 28,
                  paddingLeft: 8,
                  paddingRight: 12,
                  borderRadius: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  backgroundColor: colors.blush,
                }}
              >
                <Icon name="clock" size={13} color={colors.deepPink} strokeWidth={2.1} />
                <Text weight="bold" size={sizes.caption} color={colors.deepPink} tabular numberOfLines={1} maxFontSizeMultiplier={1.15}>
                  {left}
                </Text>
              </View>
            )}
          </Pressable>
        );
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
      {/* A long date ("Saturday 26 December") takes a second line before it is ever cut. */}
      <Text accessibilityRole="header" weight="extrabold" size={sizes.heading} lineHeight={24} tracking={-0.6} numberOfLines={2} style={{ flex: 1 }}>
        {title}
      </Text>
      {note && (
        <Text weight="semibold" size={sizes.small} color={colors.secondary} numberOfLines={1} style={{ flexShrink: 0 }}>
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
  const { feed, source, failed, refresh } = useFeed();
  const followed = useSettings((state) => state.followed);
  const country = useSettings((state) => state.country) ?? feed.country;
  const setCountry = useSettings((state) => state.setCountry);

  const today = dayOf(now);
  // The list comes first: what ends soon and which seasons are next. The month grid is the second view.
  const [view, setView] = useState<View_>('list');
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

  // What is on today stands in "On now", so the list of dates below begins with what today still starts.
  const todayItems = calendarDay(calendar, today);
  const onNow = [...todayItems.running, ...todayItems.events];
  const lastDay = `${lastMonth.year}-${String(lastMonth.month).padStart(2, '0')}-31`;
  const upcomingDays = calendar.startDays
    .filter((entry) => entry <= lastDay && (entry > today || (entry === today && todayItems.promotions.length > 0)))
    .slice(0, LIST_DAYS);
  const closing = useMemo(() => endingNext(feed, new Set(followed), now, ENDING_SHOWN), [feed, followed, now]);
  // How many of the followed shops have something on, for the line that opens Today.
  const shopsOn = useMemo(() => {
    const mine = new Set(followed);
    const on = new Set<string>();
    for (const promotion of feed.promotions) {
      if (promotion.status !== 'live' || !mine.has(promotion.shopId)) continue;
      if (promotion.startsAt !== null && Date.parse(promotion.startsAt) > now.getTime()) continue;
      on.add(promotion.shopId);
    }
    return on.size;
  }, [feed.promotions, followed, now]);
  const todayLink = shopsOn > 0 ? tn('shopsWithOffers', shopsOn) : t('popular');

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
            onPress={() => setChoosingCountry(true)}
            style={{
              height: TAP,
              paddingLeft: 16,
              paddingRight: 12,
              borderRadius: TAP / 2,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              backgroundColor: colors.glass,
            }}
          >
            <Text weight="bold" size={sizes.small} numberOfLines={1} maxFontSizeMultiplier={1.1}>
              {t(`country_${country}`)}
            </Text>
            <Icon name="chevronDown" size={13} color={colors.ink} strokeWidth={2.4} />
          </Pressable>
        </View>

        <View
          style={{
            paddingHorizontal: 20,
            marginTop: 4,
            // Where the title and the switch do not fit side by side, as in French on a small iPhone, the switch takes its own line.
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            columnGap: 8,
            rowGap: 8,
          }}
        >
          <Text
            accessibilityRole="header"
            weight="extrabold"
            size={sizes.screen}
            tracking={-1.5}
            lineHeight={46}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={{ maxWidth: '100%' }}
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
                <Text size={sizes.body} lineHeight={22} color={colors.secondary}>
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
                    <Text weight="bold" size={sizes.small}>
                      {t('nextDate', { date: fullDate(next) })}
                    </Text>
                    <Icon name="chevronRight" size={15} color={colors.deepPink} strokeWidth={2.4} />
                  </Pressable>
                )}
              </View>
            ) : (
              <DayItems day={selected} events={dayEvents} promotions={day.promotions} shops={shops} now={now} />
            )}
          </>
        ) : source === 'none' ? (
          // Nothing is known yet. That is not the same as no dates: wait, or say that loading failed.
          failed ? (
            <Offline onRetry={refresh} />
          ) : (
            <RowsPlaceholder rows={4} />
          )
        ) : upcomingDays.length === 0 && onNow.length === 0 && closing.length === 0 ? (
          <View style={{ marginTop: 40 }}>
            <Orb icon="calendar" />
            <Text size={sizes.body} lineHeight={22} color={colors.secondary} align="center" style={{ marginTop: 20, paddingHorizontal: 36 }}>
              {t('calendarEmpty')}
            </Text>
          </View>
        ) : (
          <>
            {onNow.length > 0 && (
              <View style={{ paddingHorizontal: 16, marginTop: 16, gap: 12 }}>
                {onNow.map((event, index) => (
                  <OnNowCard key={event.id} event={event} today={today} link={index === 0 ? todayLink : undefined} />
                ))}
              </View>
            )}
            {closing.length > 0 && (
              <>
                <DayHeading title={t(followed.length > 0 ? 'endingNextYours' : 'endingNext')} />
                <EndingNext promotions={closing} shops={shops} now={now} />
              </>
            )}
            {upcomingDays.map((entry) => {
              const items = calendarDay(calendar, entry);
              return (
                <View key={entry}>
                  <DayHeading title={fullDate(entry)} note={relativeDay(entry, now)} />
                  <DayItems
                    day={entry}
                    events={entry === today ? [] : items.events}
                    promotions={items.promotions}
                    shops={shops}
                    now={now}
                  />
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
