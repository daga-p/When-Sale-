import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { countdown, discountWeight, msLeft, phaseAt, snapshotOf, type Promotion, type Shop } from '@whensale/core';
import { OfferRow, SectionHeader } from '@/components/Cards';
import { Orb } from '@/components/ComingSoon';
import { IconButton, PrimaryButton, ShopAvatar, tap } from '@/components/Controls';
import { Icon } from '@/components/Icon';
import { Twinkle } from '@/components/Sparkle';
import { BottomFade, PinkFill, Screen } from '@/components/Surface';
import { Text } from '@/components/Text';
import { UnicornPeek, moodFor, peekRise } from '@/components/Unicorn';
import { useFeed } from '@/data/feed';
import { t, tn } from '@/i18n';
import type { StringKey } from '@/i18n/en';
import { checkedLabel, endsShortLabel, formatMoney, headline, longDate, offerLine, qualifier, rowTitle } from '@/lib/format';
import { useNow } from '@/lib/now';
import { goodMoment } from '@/lib/rating';
import { reminderTime } from '@/lib/reminder-time';
import { useSettings } from '@/state/store';
import { useReminder } from '@/state/useReminder';
import { brand, useTheme } from '@/theme';

/** Where a shared offer sends people who do not have the app yet. */
const SITE = 'https://whensale.net';

const two = (value: number) => String(value).padStart(2, '0');

function Tile({ value, unit }: { value: string; unit: string }) {
  return (
    <View
      style={{
        width: 58,
        height: 52,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(255,255,255,0.9)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.75)',
      }}
    >
      <Text weight="extrabold" size={20} lineHeight={20} color={brand.ink} tabular maxFontSizeMultiplier={1}>
        {value}
      </Text>
      <Text weight="bold" size={12} color={brand.secondary} style={{ marginTop: 2 }} maxFontSizeMultiplier={1}>
        {unit}
      </Text>
    </View>
  );
}

/** Days, hours and minutes left. On the last day it counts hours, minutes and seconds. */
function TimeLeft({ promotion, now }: { promotion: Promotion; now: Date }) {
  const left = msLeft(promotion, now);
  // No end date: the row "Ends" below says so once, and the header stays quiet.
  if (left === null) return null;
  const parts = countdown(left);
  const tiles =
    parts.days >= 1
      ? [
          { value: String(parts.days), unit: t(parts.days === 1 ? 'unitDay' : 'unitDays') },
          { value: two(parts.hours), unit: t('unitHours') },
          { value: two(parts.minutes), unit: t('unitMinutes') },
        ]
      : [
          { value: two(parts.hours), unit: t('unitHours') },
          { value: two(parts.minutes), unit: t('unitMinutes') },
          { value: two(parts.seconds), unit: t('unitSeconds') },
        ];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 }}>
      {tiles.map((tile) => (
        <Tile key={tile.unit} {...tile} />
      ))}
      <Text weight="bold" size={15} color={brand.white} style={{ marginLeft: 4 }}>
        {t('left')}
      </Text>
    </View>
  );
}

function DetailRow({ label, value, last }: { label: string; value: string; last?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        minHeight: 46,
        paddingVertical: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.hairline,
      }}
    >
      <Text size={13} color={colors.secondary}>
        {label}
      </Text>
      <Text weight="bold" size={15} align="right" style={{ flex: 1 }}>
        {value}
      </Text>
    </View>
  );
}

function details(promotion: Promotion): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  if (promotion.startsAt) rows.push({ label: t('rowStarts'), value: longDate(promotion.startsAt) });
  rows.push({
    label: t('rowEnds'),
    value: promotion.endsAt ? longDate(promotion.endsAt, true) : t('notAnnounced'),
  });
  const { minSpend, excludes, ...flags } = promotion.conditions;
  if (minSpend) rows.push({ label: t('rowMinimumSpend'), value: formatMoney(minSpend.value, minSpend.currency) });
  if (excludes) rows.push({ label: t('rowNotIncluded'), value: excludes });
  if (promotion.channels.length > 0 && !(promotion.channels.length === 1 && promotion.channels[0] === 'online')) {
    rows.push({
      label: t('rowWhere'),
      value: promotion.channels.map((channel) => t(`channel_${channel}`)).join(', '),
    });
  }
  const notes = (Object.keys(flags) as (keyof typeof flags)[])
    .filter((flag) => flags[flag])
    .map((flag) => t(`cond_${flag}` as StringKey));
  if (notes.length > 0) rows.push({ label: t('rowGoodToKnow'), value: notes.join(', ') });
  return rows;
}

function Gone() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <View style={{ paddingTop: insets.top + 20, paddingHorizontal: 20 }}>
        <IconButton icon="back" label={t('back')} onPress={() => router.back()} />
      </View>
      <View style={{ flex: 1, justifyContent: 'center', paddingBottom: 60 }}>
        <Orb icon="moon" />
        <View style={{ paddingHorizontal: 36, marginTop: 20 }}>
          <Text accessibilityRole="header" weight="extrabold" size={28} tracking={-1.1} align="center">
            {t('promotionGone')}
          </Text>
          <Text size={15} lineHeight={24} color={colors.secondary} align="center" style={{ marginTop: 12 }}>
            {t('promotionGoneBody')}
          </Text>
        </View>
        <PrimaryButton
          label={t('backToToday')}
          onPress={() => router.dismissTo('/')}
          style={{ marginHorizontal: 24, marginTop: 28 }}
        />
      </View>
    </Screen>
  );
}

function Card({ children, style }: { children: ReactNode; style?: object }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        { marginHorizontal: 16, borderRadius: 28, backgroundColor: colors.card, boxShadow: `0 10px 24px ${colors.shadow}` },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** How many of the shop's other offers the page names before it points to the shop's own page. */
const MORE_SHOWN = 3;

interface FoundProps {
  promotion: Promotion;
  shop: Shop;
  /** What else the shop has running, the biggest first. */
  others: readonly Promotion[];
}

function Found({ promotion, shop, others }: FoundProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const now = useNow(1000);
  const saved = useSettings((state) => state.saved.includes(promotion.id));
  const toggleSaved = useSettings((state) => state.toggleSaved);
  const vote = useSettings((state) => state.votes[promotion.id]);
  const castVote = useSettings((state) => state.vote);
  const reminder = useReminder(promotion, shop);
  const [copied, setCopied] = useState(false);
  // The unicorn cheers for a moment when a code is copied or an offer is confirmed.
  const [cheering, setCheering] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (!cheering) return;
    const timer = setTimeout(() => setCheering(false), 3000);
    return () => clearTimeout(timer);
  }, [cheering]);

  // A promotion can end while its page is open, or still be in a feed that was saved earlier.
  if (phaseAt(promotion, now) === 'ended') return <Gone />;

  const { numeral, words } = headline(promotion.discount);
  const prefix = qualifier(promotion.discount);
  // The figure leads without shouting. One that only comes on top of another price ("extra −10%") is smaller still.
  const extra = promotion.discount !== null && 'extra' in promotion.discount && promotion.discount.extra;
  const figure = numeral ? (extra ? 68 : 92) : 52;
  const upcoming = promotion.startsAt !== null && Date.parse(promotion.startsAt) > now.getTime();
  // The bell is left out when there is nothing to remind about: no end date, or under an hour to go.
  const canRemind = reminder.on || reminderTime(promotion, now) !== null;
  const viaPartner = promotion.sources.some((source) => source.kind === 'partner_feed');
  const rows = details(promotion);

  const copy = async () => {
    if (!promotion.code) return;
    await Clipboard.setStringAsync(promotion.code);
    if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setCheering(true);
    goodMoment();
  };

  const share = () => {
    const offer = t('shareText', { shop: shop.name, offer: offerLine(promotion) });
    // The offer, then where it was found, so whoever gets it can find the app too.
    const message = `${promotion.code ? `${offer} · ${promotion.code}` : offer}\n\n${t('shareFoundIn')}\n${SITE}`;
    Share.share({ message }).catch(() => undefined);
  };

  return (
    <Screen sparkle={0}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 58 + 24 + 40 + insets.bottom }}>
        <View
          style={{
            borderBottomLeftRadius: 40,
            borderBottomRightRadius: 40,
            boxShadow: '0 18px 40px rgba(224,5,122,0.3)',
            paddingTop: insets.top + 20,
            paddingBottom: promotion.code || promotion.codeRequired === false ? 74 : 34,
          }}
        >
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 0,
              bottom: 0,
              borderBottomLeftRadius: 40,
              borderBottomRightRadius: 40,
              overflow: 'hidden',
            }}
          >
            <PinkFill />
            <Twinkle right={42} top={insets.top + 92} size={28} phase={0.2} />
            <Twinkle right={89} top={insets.top + 160} size={13} phase={1.1} />
            <Twinkle right={28} top={insets.top + 236} size={16} phase={1.9} />
            <Twinkle right={134} top={insets.top + 84} size={10} phase={0.7} />
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20 }}>
            <IconButton icon="back" label={t('back')} tone="glass" onPress={() => router.back()} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <IconButton
                icon="heart"
                label={t(saved ? 'saved' : 'save')}
                tone="glass"
                iconColor={brand.action}
                iconFill={saved ? brand.hotPink : 'none'}
                accessibilityState={{ selected: saved }}
                onPress={() => {
                  toggleSaved(snapshotOf(promotion, shop.name, now));
                  if (!saved) goodMoment();
                }}
              />
              <IconButton icon="share" label={t('share')} tone="glass" onPress={share} />
            </View>
          </View>

          <View style={{ paddingHorizontal: 24, marginTop: 18 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={shop.name}
              hitSlop={8}
              onPress={() => router.push({ pathname: '/shop/[id]', params: { id: shop.id } })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 9, alignSelf: 'flex-start' }}
            >
              <ShopAvatar id={shop.id} name={shop.name} size={34} tone="white" />
              <Text weight="extrabold" size={15} color={brand.white}>
                {shop.name}
              </Text>
              <Icon name="chevronRight" size={15} color={brand.white} strokeWidth={2.6} />
            </Pressable>
            {prefix && (
              <Text weight="bold" size={15} color={brand.white} style={{ marginTop: 12, marginBottom: -6 }}>
                {prefix}
              </Text>
            )}
            <Text
              accessibilityRole="header"
              weight="extrabold"
              size={figure}
              tracking={numeral ? -figure / 20 : -2}
              lineHeight={numeral ? figure : 56}
              color={brand.white}
              tabular
              numberOfLines={numeral ? 1 : 2}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1}
              style={{
                marginTop: 8,
                textShadowColor: 'rgba(120,0,60,0.35)',
                textShadowOffset: { width: 0, height: 8 },
                textShadowRadius: 26,
              }}
            >
              {numeral ?? words}
            </Text>
            <Text weight="bold" size={20} tracking={-0.4} color={brand.white} style={{ marginTop: 6 }}>
              {promotion.title}
            </Text>
            {upcoming ? (
              <Text weight="bold" size={15} color={brand.white} style={{ marginTop: 16 }}>
                {`${t('rowStarts')} ${longDate(promotion.startsAt!, true)}`}
              </Text>
            ) : (
              <TimeLeft promotion={promotion} now={now} />
            )}
          </View>
        </View>

        {/* The unicorn looks over the card that lies across the foot of the pink. */}
        {(promotion.code || promotion.codeRequired === false) && (
          <View style={{ height: 0 }}>
            <UnicornPeek
              size={118}
              right={2}
              glow={false}
              mood={cheering ? 'excited' : moodFor(promotion.discount)}
              style={{ top: -40 - peekRise(118) }}
            />
          </View>
        )}

        {promotion.code ? (
          <Card
            style={{
              marginTop: -40,
              height: 96,
              borderRadius: 30,
              paddingLeft: 22,
              paddingRight: 16,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              boxShadow: `0 18px 36px ${colors.shadowStrong}`,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text weight="extrabold" size={12} tracking={1.2} uppercase color={colors.deepPink}>
                {t('promoCode')}
              </Text>
              <Text
                weight="extrabold"
                size={28}
                tracking={3}
                lineHeight={34}
                numberOfLines={1}
                adjustsFontSizeToFit
                selectable
                maxFontSizeMultiplier={1.1}
                style={{ marginTop: 2 }}
              >
                {promotion.code}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t('copy')} ${promotion.code}`}
              onPress={copy}
              style={({ pressed }) => ({
                height: 48,
                paddingLeft: 16,
                paddingRight: 20,
                borderRadius: 24,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 7,
                backgroundColor: copied ? brand.action : colors.chipSelected,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Icon
                name={copied ? 'check' : 'copy'}
                size={17}
                color={copied ? brand.white : colors.chipSelectedText}
                strokeWidth={2.1}
              />
              <Text weight="bold" size={15} color={copied ? brand.white : colors.chipSelectedText}>
                {t(copied ? 'copied' : 'copy')}
              </Text>
            </Pressable>
          </Card>
        ) : promotion.codeRequired === false ? (
          <Card
            style={{
              marginTop: -40,
              height: 72,
              borderRadius: 30,
              paddingHorizontal: 22,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              boxShadow: `0 18px 36px ${colors.shadowStrong}`,
            }}
          >
            <Icon name="tag" size={22} color={colors.deepPink} />
            <Text weight="extrabold" size={17} tracking={-0.4}>
              {t('noCodeNeeded')}
            </Text>
          </Card>
        ) : null}

        <Card style={{ marginTop: 12, paddingHorizontal: 20, paddingVertical: 4 }}>
          {rows.map((row, index) => (
            <DetailRow key={row.label} {...row} last={index === rows.length - 1} />
          ))}
        </Card>

        <View
          style={{
            marginTop: 12,
            marginHorizontal: 20,
            minHeight: 50,
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <Icon name="shield" size={17} color={colors.deepPink} strokeWidth={2} />
            <Text weight="semibold" size={13} color={colors.secondary}>
              {promotion.mayNotWork ? t('mayNotWork') : checkedLabel(promotion.lastCheckedAt, now)}
            </Text>
          </View>
          {!upcoming &&
            (vote ? (
              <Text weight="bold" size={13} color={colors.deepPink}>
                {t('thanksForTelling')}
              </Text>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text weight="bold" size={13} style={{ marginRight: 2 }}>
                  {t(promotion.code ? 'didItWork' : 'stillOn')}
                </Text>
                {(['worked', 'failed'] as const).map((answer) => (
                  <Pressable
                    key={answer}
                    accessibilityRole="button"
                    hitSlop={4}
                    onPress={() => {
                      tap();
                      castVote(promotion.id, answer);
                      if (answer === 'worked') {
                        setCheering(true);
                        goodMoment();
                      }
                    }}
                    style={{
                      height: 36,
                      paddingHorizontal: 14,
                      borderRadius: 18,
                      justifyContent: 'center',
                      backgroundColor: colors.control,
                    }}
                  >
                    <Text weight="bold" size={13}>
                      {t(answer === 'worked' ? 'yes' : 'no')}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ))}
        </View>

        {viaPartner && (
          <Text size={12} lineHeight={18} color={colors.secondary} style={{ marginHorizontal: 20, marginTop: 8 }}>
            {t('commission')}
          </Text>
        )}

        {others.length > 0 && (
          <>
            <SectionHeader
              title={t('moreFromShop', { shop: shop.name })}
              action={
                others.length > MORE_SHOWN
                  ? {
                      label: tn('allOffers', others.length + 1),
                      onPress: () => router.push({ pathname: '/shop/[id]', params: { id: shop.id } }),
                    }
                  : undefined
              }
            />
            <View style={{ paddingHorizontal: 16, gap: 8 }}>
              {others.slice(0, MORE_SHOWN).map((other) => {
                const offer = headline(other.discount);
                return (
                  <OfferRow
                    key={other.id}
                    numeral={offer.numeral}
                    qualifier={qualifier(other.discount)}
                    title={rowTitle(other)}
                    code={other.code}
                    detail={endsShortLabel(other, now)}
                    accessibilityLabel={`${shop.name}, ${offerLine(other)}`}
                    onPress={() => router.replace({ pathname: '/promo/[id]', params: { id: other.id } })}
                  />
                );
              })}
            </View>
          </>
        )}
      </ScrollView>

      <BottomFade height={130 + insets.bottom} />
      <View
        style={{
          position: 'absolute',
          left: 20,
          right: 20,
          bottom: Math.max(insets.bottom, 24),
          flexDirection: 'row',
          gap: 10,
        }}
      >
        <PrimaryButton
          label={t('shopAt', { shop: shop.name })}
          onPress={() => void Linking.openURL(promotion.url).catch(() => undefined)}
          style={{ flex: 1 }}
        />
        {canRemind && (
          <IconButton
            icon="bell"
            label={t(upcoming ? 'remindAtStart' : 'remindBeforeEnd')}
            size={58}
            iconColor={reminder.on ? brand.white : undefined}
            iconFill={reminder.on ? brand.white : 'none'}
            accessibilityState={{ selected: reminder.on }}
            onPress={reminder.toggle}
            style={reminder.on ? { backgroundColor: brand.action } : undefined}
          />
        )}
      </View>
    </Screen>
  );
}

export default function PromotionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { feed } = useFeed();
  // A promotion taken out of the app is gone, also for someone who kept its address.
  const promotion = feed.promotions.find((entry) => entry.id === id && entry.status !== 'hidden');
  const shop = promotion ? feed.shops.find((entry) => entry.id === promotion.shopId) : undefined;
  const now = useNow(60_000);
  const others = useMemo(
    () =>
      promotion
        ? feed.promotions
            .filter(
              (entry) =>
                entry.shopId === promotion.shopId &&
                entry.id !== promotion.id &&
                !entry.mayNotWork &&
                (entry.status === 'live' || entry.status === 'upcoming') &&
                phaseAt(entry, now) === 'live',
            )
            .sort((a, b) => discountWeight(b.discount) - discountWeight(a.discount))
        : [],
    [feed.promotions, promotion, now],
  );
  if (!promotion || !shop) return <Gone />;
  return <Found promotion={promotion} shop={shop} others={others} />;
}
