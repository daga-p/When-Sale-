import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { msLeft, tileNote, type CalendarEvent, type Promotion, type Shop } from '@whensale/core';
import { eventTitle, t, tn } from '@/i18n';
import { countdownLabel, dayAndMonth, endsLabel, endsRowLabel, headline, offerLine, qualifier, startsLabel } from '@/lib/format';
import { useNow } from '@/lib/now';
import { useEventReminder, useReminder } from '@/state/useReminder';
import { brand, figure, radius, sizes, TAP, TILE_HEIGHT, useTheme } from '@/theme';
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
  return countdownLabel(promotion, now);
}

function label(shop: Shop, promotion: Promotion): string {
  return `${shop.name}, ${offerLine(promotion)}`;
}

/** A shop's tile also says how much else the shop has on. */
interface ShopCardProps extends CardProps {
  /** How many other live offers the shop has. */
  more?: number;
}

function shopLabel(shop: Shop, promotion: Promotion, more: number, now: Date): string {
  const ends = endsRowLabel(promotion, now);
  return [label(shop, promotion), ends, more > 0 ? tn('moreOffersAtShop', more) : null].filter(Boolean).join(', ');
}

/** What the white pill in a glitter card's corner says. Dark words on white read in the card's light corner too. */
function CornerPill({ icon, children }: { icon?: 'clock' | 'copy'; children: ReactNode }) {
  return (
    <View
      style={{
        height: 28,
        paddingHorizontal: 12,
        borderRadius: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(255,255,255,0.92)',
      }}
    >
      {icon && <Icon name={icon} size={13} color={brand.ink} strokeWidth={2.1} />}
      <Text weight="bold" size={sizes.caption} color={brand.ink} tabular numberOfLines={1} maxFontSizeMultiplier={1.15}>
        {children}
      </Text>
    </View>
  );
}

interface HeroCardProps extends ShopCardProps {
  /** What the corner says when the sale has neither an end date nor a code: "Today’s best". */
  label?: string;
}

/**
 * The biggest live sale: a full-width hot pink glitter card. The shop leads,
 * the figure follows with "up to" on its own line beside it, and one line
 * under it says what the sale covers and how much else the shop has on. The
 * corner holds an end date or a promo code, on white.
 */
export function HeroCard({ promotion, shop, now, onPress, more = 0, label: corner }: HeroCardProps) {
  const { numeral, words } = headline(promotion.discount);
  const prefix = qualifier(promotion.discount);
  const ends = endsLabel(promotion, now);
  const note = ends ?? promotion.code ?? corner;
  const line = more > 0 ? `${promotion.title} · ${tn('moreOffersShort', more)}` : promotion.title;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={shopLabel(shop, promotion, more, now)}
      onPress={onPress}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}
    >
      <PinkSurface
        radius={radius.card}
        sweep
        style={{ minHeight: TILE_HEIGHT, paddingTop: 16, paddingBottom: 16, paddingLeft: 20, paddingRight: 16 }}
      >
        <Twinkle right={64} top={58} size={20} phase={0.3} />
        <Twinkle right={112} top={82} size={12} phase={1.3} />
        <Twinkle right={28} top={52} size={11} phase={0.8} />

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ShopAvatar id={shop.id} name={shop.name} size={34} tone="white" />
          <Text weight="extrabold" size={sizes.lead} tracking={-0.3} color={brand.white} numberOfLines={1} style={{ flex: 1 }}>
            {shop.name}
          </Text>
          {note && <CornerPill icon={ends ? 'clock' : promotion.code ? 'copy' : undefined}>{note}</CornerPill>}
        </View>

        <View style={{ marginTop: 'auto', paddingTop: 12, flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', columnGap: 8 }}>
              {prefix && (
                <Text weight="bold" size={sizes.body} color={brand.white}>
                  {prefix}
                </Text>
              )}
              <Text
                weight="extrabold"
                size={numeral ? figure.card : sizes.title}
                tracking={numeral ? -2.6 : -0.9}
                lineHeight={numeral ? 56 : 32}
                color={brand.white}
                tabular
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={1}
                style={{
                  flexShrink: 1,
                  textShadowColor: 'rgba(120,0,60,0.35)',
                  textShadowOffset: { width: 0, height: 6 },
                  textShadowRadius: 20,
                }}
              >
                {numeral ?? words}
              </Text>
            </View>
            <Text weight="bold" size={sizes.body} lineHeight={20} color={brand.white} numberOfLines={1} style={{ marginTop: 2 }}>
              {line}
            </Text>
          </View>
          <View
            style={{
              width: TAP,
              height: TAP,
              borderRadius: TAP / 2,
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
 * A half-width tile for one shop. Every tile is the same height and says the
 * same four things in the same places: the shop, its best offer, what the
 * offer covers, and one chip. The chip is the first of these that applies:
 * when the offer ends, its promo code, that it is new. A small "+9" beside it
 * counts the shop's other offers. A tile whose offer ends within a day turns
 * into a candy pink glitter card with a ticking countdown.
 */
export function HalfCard({ promotion, shop, now, onPress, more = 0 }: ShopCardProps) {
  const { colors } = useTheme();
  const { numeral, words } = headline(promotion.discount);
  const prefix = qualifier(promotion.discount);
  const left = msLeft(promotion, now);
  const urgent = left !== null && left < DAY;
  const text = urgent ? brand.ink : colors.ink;
  const quiet = urgent ? brand.ink : colors.secondary;
  const note = tileNote(promotion, now);

  let pill: ReactNode = null;
  if (note?.kind === 'ends') {
    pill = urgent ? (
      <Pill tone="ink" icon="clock">
        <TickingEnds promotion={promotion} />
      </Pill>
    ) : (
      // The clock says "ends in", so the chip has room for the count of other offers beside it.
      <Pill tone="blush" icon="clock">
        {countdownLabel(promotion, now)}
      </Pill>
    );
  } else if (note?.kind === 'code') {
    pill = (
      <Pill tone="holo" icon="copy" holo={<Holo />}>
        {note.code}
      </Pill>
    );
  } else if (note?.kind === 'new') {
    pill = <Pill tone="blush">{t(note.daysAgo === 0 ? 'newToday' : 'newYesterday')}</Pill>;
  } else if (more > 0) {
    pill = <Pill tone="blush">{tn('moreOffers', more)}</Pill>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={shopLabel(shop, promotion, more, now)}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: TILE_HEIGHT,
        borderRadius: radius.card,
        backgroundColor: urgent ? brand.candy[1] : colors.card,
        boxShadow: `0 10px 24px ${urgent ? 'rgba(184,0,95,0.16)' : colors.shadow}`,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      {urgent && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius.card, overflow: 'hidden' }]}>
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
      <View style={{ flex: 1, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ShopAvatar id={shop.id} name={shop.name} size={32} tone={urgent ? 'ink' : 'auto'} />
          <Text
            weight="extrabold"
            size={sizes.body}
            tracking={-0.2}
            color={text}
            numberOfLines={1}
            // A long name shrinks a little before it is cut.
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={{ flex: 1 }}
          >
            {shop.name}
          </Text>
        </View>
        {/* "up to" and the figure share one line, so every tile's figure stands at the same height. */}
        <View style={{ flexDirection: 'row', alignItems: 'baseline', columnGap: 6, marginTop: 8 }}>
          {numeral && prefix && (
            <Text weight="bold" size={sizes.small} color={quiet}>
              {prefix}
            </Text>
          )}
          <Text
            weight="extrabold"
            size={numeral ? figure.tile : sizes.heading}
            tracking={numeral ? -1.1 : -0.5}
            lineHeight={32}
            color={urgent ? brand.ink : colors.numeral}
            tabular
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            maxFontSizeMultiplier={1.15}
            style={{ flexShrink: 1 }}
          >
            {numeral ?? words}
          </Text>
        </View>
        <Text weight={urgent ? 'bold' : 'semibold'} size={sizes.small} lineHeight={18} color={quiet} numberOfLines={1}>
          {promotion.title}
        </Text>
        {pill && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 'auto', paddingTop: 8 }}>
            <View style={{ flexShrink: 1 }}>{pill}</View>
            {note && more > 0 && (
              <Text weight="bold" size={sizes.caption} color={urgent ? brand.ink : colors.deepPink} maxFontSizeMultiplier={1.15}>
                {`+${more}`}
              </Text>
            )}
          </View>
        )}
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
        <Text weight="bold" size={15} tracking={-0.2} numberOfLines={1}>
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
            <Text weight="bold" size={13} color={colors.deepPink}>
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
interface EventCardProps {
  event: CalendarEvent;
  now: Date;
  /** The card stands under a day after the season's first: it runs there, it does not begin. */
  running?: boolean;
}

export function EventCard({ event, now, running }: EventCardProps) {
  const reminder = useEventReminder(event, now);
  const title = eventTitle(event.key, running);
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
        <Text weight="extrabold" size={17} tracking={-0.4} color={brand.white} numberOfLines={2}>
          {title}
        </Text>
        <Text weight="bold" size={15} color={brand.white} numberOfLines={1} style={{ marginTop: 3 }}>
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
            size={numeral.length > 7 ? sizes.lead : long ? figure.row : figure.tile}
            tracking={long ? -0.8 : -1.2}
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
        <Text weight="bold" size={15} lineHeight={20} tracking={-0.2} numberOfLines={3}>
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
