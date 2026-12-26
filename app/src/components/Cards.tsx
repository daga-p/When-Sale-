import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { msLeft, type CalendarEvent, type Promotion, type Shop } from '@whensale/core';
import { t, tDynamic, tn } from '@/i18n';
import { dayAndMonth, endsLabel, endsRowLabel, headline, offerLine, qualifier, startsLabel } from '@/lib/format';
import { useNow } from '@/lib/now';
import { useEventReminder, useReminder } from '@/state/useReminder';
import { brand, useTheme } from '@/theme';
import { ShopAvatar, Pill, tap } from './Controls';
import { Icon } from './Icon';
import { Glitter, Holo, Twinkle } from './Sparkle';
import { PinkSurface } from './Surface';
import { Text } from './Text';

const DAY = 86_400_000;

interface CardProps {
  promotion: Promotion;
  shop: Shop;
  now: Date;
  onPress: () => void;
}

/** The last day's countdown runs on its own clock, so only this text redraws each second. */
function TickingEnds({ promotion }: { promotion: Promotion }) {
  const now = useNow(1000);
  return endsLabel(promotion, now);
}

function label(shop: Shop, promotion: Promotion): string {
  return `${shop.name}, ${offerLine(promotion)}`;
}

/** A shop's tile also says how much else the shop has on. */
interface ShopCardProps extends CardProps {
  /** How many other live offers the shop has. */
  more?: number;
  /** One of those others is free delivery. */
  freeDelivery?: boolean;
}

function shopLabel(shop: Shop, promotion: Promotion, more: number): string {
  return more > 0 ? `${label(shop, promotion)}, ${tn('moreOffersAtShop', more)}` : label(shop, promotion);
}

/**
 * The biggest live sale: a full-width hot pink glitter card. The shop leads,
 * the figure follows, and under it stand what the sale covers and how much
 * else the shop has on. The only small label is an end date or a promo code.
 */
export function HeroCard({ promotion, shop, now, onPress, more = 0 }: ShopCardProps) {
  const { numeral, words } = headline(promotion.discount);
  const prefix = qualifier(promotion.discount);
  const ends = endsLabel(promotion, now);
  const note = ends ?? promotion.code;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={shopLabel(shop, promotion, more)}
      onPress={onPress}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}
    >
      {/* The card grows with its title. The room at the top is the shop's row, which lies over it. */}
      <PinkSurface sweep style={{ minHeight: 196, paddingTop: 62, paddingBottom: 18, paddingLeft: 20, paddingRight: 18 }}>
        <Twinkle right={52} top={56} size={20} phase={0.3} />
        <Twinkle right={102} top={74} size={12} phase={1.3} />
        <Twinkle right={30} top={92} size={11} phase={0.8} />

        <View
          style={{
            position: 'absolute',
            left: 18,
            right: 16,
            top: 16,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 9,
          }}
        >
          <ShopAvatar id={shop.id} name={shop.name} size={34} tone="white" />
          <Text weight="extrabold" size={16} color={brand.white} numberOfLines={1} style={{ flex: 1 }}>
            {shop.name}
          </Text>
          {note && (
            <View
              style={{
                height: 28,
                paddingHorizontal: 11,
                borderRadius: 14,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: 'rgba(255,255,255,0.9)',
              }}
            >
              <Icon name={ends ? 'clock' : 'copy'} size={13} color={brand.ink} strokeWidth={2.1} />
              <Text weight="bold" size={12.5} color={brand.ink} tabular numberOfLines={1} maxFontSizeMultiplier={1.15}>
                {note}
              </Text>
            </View>
          )}
        </View>

        <View style={{ marginTop: 'auto', flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            {prefix && (
              <Text weight="bold" size={15} lineHeight={18} color={brand.white}>
                {prefix}
              </Text>
            )}
            <Text
              weight="extrabold"
              size={numeral ? 58 : 34}
              tracking={numeral ? -2.8 : -1.1}
              lineHeight={numeral ? 60 : 38}
              color={brand.white}
              tabular
              numberOfLines={numeral ? 1 : 2}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1}
              style={{
                textShadowColor: 'rgba(120,0,60,0.35)',
                textShadowOffset: { width: 0, height: 6 },
                textShadowRadius: 20,
              }}
            >
              {numeral ?? words}
            </Text>
            <Text weight="extrabold" size={17} lineHeight={21} tracking={-0.3} color={brand.white} numberOfLines={3} style={{ marginTop: 2 }}>
              {promotion.title}
            </Text>
            {more > 0 && (
              <Text weight="bold" size={15} lineHeight={19} color={brand.white} style={{ marginTop: 2 }}>
                {tn('moreOffersAtShop', more)}
              </Text>
            )}
          </View>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: brand.white,
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 8px 18px rgba(120,0,60,0.3)',
            }}
          >
            <Icon name="arrow" color={brand.action} strokeWidth={2.4} />
          </View>
        </View>
      </PinkSurface>
    </Pressable>
  );
}

/**
 * A half-width tile for one shop: the shop first, then its best offer on one
 * line, what it covers, and how much else the shop has on. A tile whose offer
 * ends within a day turns into a candy pink glitter card with a ticking
 * countdown.
 */
export function HalfCard({ promotion, shop, now, onPress, more = 0, freeDelivery = false }: ShopCardProps) {
  const { colors } = useTheme();
  const { numeral, words } = headline(promotion.discount);
  const prefix = qualifier(promotion.discount);
  const left = msLeft(promotion, now);
  const urgent = left !== null && left < DAY;
  const ends = endsLabel(promotion, now);
  const text = urgent ? brand.ink : colors.ink;
  const quiet = urgent ? brand.ink : colors.secondary;
  const rest = [more > 0 ? tn('moreOffers', more) : null, freeDelivery ? t('offer_free_delivery') : null]
    .filter(Boolean)
    .join(' · ');

  let pill: ReactNode = null;
  if (urgent && ends) {
    pill = (
      <Pill tone="ink" icon="clock">
        <TickingEnds promotion={promotion} />
      </Pill>
    );
  } else if (promotion.code) {
    pill = (
      <Pill tone="holo" icon="copy" holo={<Holo />}>
        {promotion.code}
      </Pill>
    );
  } else if (ends) {
    pill = (
      <Pill tone="blush" icon="clock">
        {ends}
      </Pill>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={shopLabel(shop, promotion, more)}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        // The card grows with its text, and the row stretches its neighbour to the same height.
        minHeight: 164,
        borderRadius: 30,
        backgroundColor: urgent ? brand.candy[1] : colors.card,
        boxShadow: `0 10px 24px ${urgent ? 'rgba(184,0,95,0.16)' : colors.shadow}`,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      {urgent && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 30, overflow: 'hidden' }]}>
          <LinearGradient
            colors={[...brand.candy]}
            start={{ x: 0.32, y: 0 }}
            end={{ x: 0.68, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Glitter opacity={0.9} />
          <Twinkle right={20} top={18} size={14} phase={0.6} />
        </View>
      )}
      <View style={{ flex: 1, padding: 16, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <ShopAvatar id={shop.id} name={shop.name} size={34} tone={urgent ? 'ink' : 'auto'} />
          <Text weight="extrabold" size={15.5} lineHeight={18} tracking={-0.2} color={text} numberOfLines={2} style={{ flex: 1 }}>
            {shop.name}
          </Text>
        </View>
        <View>
          {/* "up to" and the figure share one line, so every tile's figure stands at the same height. */}
          <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 6 }}>
            {prefix && (
              <Text weight="bold" size={13} lineHeight={17} color={quiet}>
                {prefix}
              </Text>
            )}
            <Text
              weight="extrabold"
              size={numeral ? 30 : 21}
              tracking={numeral ? -1.2 : -0.5}
              lineHeight={numeral ? 34 : 25}
              color={urgent ? brand.ink : colors.numeral}
              tabular
              numberOfLines={numeral ? 1 : 2}
              maxFontSizeMultiplier={1.15}
              style={{ flexShrink: 1 }}
            >
              {numeral ?? words}
            </Text>
          </View>
          <Text
            weight={urgent ? 'bold' : 'semibold'}
            size={13.5}
            lineHeight={18}
            color={quiet}
            // A title is at most some 60 characters, which four lines hold at this width.
            numberOfLines={4}
            style={{ marginTop: 2 }}
          >
            {promotion.title}
          </Text>
          {rest !== '' && (
            <Text weight="bold" size={13.5} lineHeight={18} color={urgent ? brand.ink : colors.deepPink} style={{ marginTop: 3 }}>
              {rest}
            </Text>
          )}
        </View>
        {pill && <View style={{ flexDirection: 'row', marginTop: 'auto' }}>{pill}</View>}
      </View>
    </Pressable>
  );
}

interface RowProps extends CardProps {
  /** A bell to set a reminder, for sales that have not started. Otherwise an arrow. */
  bell?: boolean;
}

/** One promotion as a row: a sale that starts soon, or one from a shop that is not followed. */
export function PromotionRow({ promotion, shop, now, onPress, bell }: RowProps) {
  const { colors } = useTheme();
  const reminder = useReminder(promotion, shop);
  const upcoming = promotion.startsAt !== null && Date.parse(promotion.startsAt) > now.getTime();
  const when = upcoming ? startsLabel(promotion.startsAt!, now) : endsRowLabel(promotion, now);
  const line = when ? `${offerLine(promotion)} · ${when}` : offerLine(promotion);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${shop.name}, ${line}`}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 72,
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
        <Text weight="bold" size={15.5} tracking={-0.2} numberOfLines={1}>
          {shop.name}
        </Text>
        <Text size={13} lineHeight={17} color={colors.secondary} numberOfLines={3} style={{ marginTop: 1 }}>
          {line}
        </Text>
      </View>
      {bell ? (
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

interface SectionHeaderProps {
  title: string;
  hint?: string;
  action?: { label: string; onPress: () => void };
}

export function SectionHeader({ title, hint, action }: SectionHeaderProps) {
  const { colors } = useTheme();
  return (
    <View style={{ paddingHorizontal: 20, marginTop: 22, marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text accessibilityRole="header" weight="extrabold" size={20} tracking={-0.6}>
          {title}
        </Text>
        {action && (
          <Pressable
            accessibilityRole="link"
            hitSlop={10}
            onPress={action.onPress}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
          >
            <Text weight="bold" size={14} color={colors.deepPink}>
              {action.label}
            </Text>
            <Icon name="chevronRight" size={14} color={colors.deepPink} strokeWidth={2.4} />
          </Pressable>
        )}
      </View>
      {hint && (
        <Text size={13} color={colors.secondary} style={{ marginTop: 2 }}>
          {hint}
        </Text>
      )}
    </View>
  );
}

/** A seasonal date, such as the start of the winter sales, on the hot pink glitter card. */
export function EventCard({ event, now }: { event: CalendarEvent; now: Date }) {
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

interface OfferRowProps {
  /** The big figure: "−20%", "3 for 2". null when the offer has no number. */
  numeral: string | null;
  /** The small word over the figure: "up to", "extra". */
  qualifier?: string | null;
  /** Greyed, for a promotion that has ended. */
  muted?: boolean;
  title: string;
  /** A promo code, shown as a holographic pill in front of the detail. */
  code?: string | null;
  detail?: string | null;
  accessibilityLabel: string;
  onPress?: () => void;
  /** What sits at the end of the row: a heart, a bell, a button. */
  action?: ReactNode;
}

/** A promotion as a row that leads with its number: in Saved and in search results. */
export function OfferRow({
  numeral,
  qualifier: prefix,
  muted,
  title,
  code,
  detail,
  accessibilityLabel,
  onPress,
  action,
}: OfferRowProps) {
  const { colors } = useTheme();
  const long = (numeral?.length ?? 0) > 4;
  const row: ViewStyle = {
    minHeight: 84,
    paddingVertical: 12,
    paddingLeft: 18,
    paddingRight: 14,
    borderRadius: 26,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    boxShadow: `0 10px 24px ${colors.shadow}`,
  };
  const content = (
    <>
      <View style={{ minWidth: 88 }}>
        {numeral && prefix && (
          <Text weight="bold" size={12} lineHeight={14} color={colors.secondary}>
            {prefix}
          </Text>
        )}
        {numeral ? (
          <Text
            weight="extrabold"
            size={numeral.length > 7 ? 19 : long ? 24 : 32}
            tracking={long ? -1.2 : -1.6}
            color={muted ? colors.secondary : colors.numeral}
            maxFontSizeMultiplier={1}
            style={{ opacity: muted ? 0.8 : 1 }}
          >
            {numeral}
          </Text>
        ) : (
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.blush,
            }}
          >
            <Icon name="tag" size={20} color={colors.deepPink} />
          </View>
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="bold" size={15.5} lineHeight={20} tracking={-0.2} numberOfLines={3}>
          {title}
        </Text>
        {(code || detail) && (
          // Beside a code, a longer detail ("jusqu’à dimanche") drops to a line of its own instead of being cut.
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 4, marginTop: 4 }}>
            {code && (
              <Pill tone="holo" icon="copy" holo={<Holo />}>
                {code}
              </Pill>
            )}
            {detail && (
              <Text size={13} color={colors.secondary} numberOfLines={code ? 2 : 1} style={{ flexShrink: 1 }}>
                {detail}
              </Text>
            )}
          </View>
        )}
      </View>
      {action}
    </>
  );
  // A row that opens nothing is not a button, so the button inside it stays usable.
  if (!onPress) {
    return (
      <View accessible={false} style={row}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [row, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      {content}
    </Pressable>
  );
}
