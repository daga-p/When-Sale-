import { router, useLocalSearchParams } from 'expo-router';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { daysSinceFound, discountWeight, phaseAt, type Promotion, type Shop } from '@whensale/core';
import { IconButton, Logo, Pill, PrimaryButton, ShopAvatar, tap } from '@/components/Controls';
import { Icon } from '@/components/Icon';
import { SaleYear } from '@/components/SaleYear';
import { Holo, Twinkle } from '@/components/Sparkle';
import { FeedProblem, Offline, RowsPlaceholder } from '@/components/States';
import { BottomFade, PinkFill, Screen } from '@/components/Surface';
import { Text } from '@/components/Text';
import { useFeed } from '@/data/feed';
import { t, tn } from '@/i18n';
import { endsLabel, endsShortLabel, headline, offerLine, qualifier, shortDate, startsLabel } from '@/lib/format';
import { useNow } from '@/lib/now';
import { useSettings } from '@/state/store';
import { useReminder } from '@/state/useReminder';
import { brand, figure, radius, sizes, TAP, useTheme } from '@/theme';

/** How far the counters reach up into the pink header. */
const OVERLAP = 36;

function Stat({ value, label, pink }: { value: string; label: string; pink?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${value} ${label}`}
      style={{
        // The boxes share the width evenly: two of them are half the page each.
        flex: 1,
        minWidth: 0,
        height: 84,
        paddingTop: 12,
        paddingHorizontal: 16,
        borderRadius: radius.card,
        backgroundColor: colors.card,
        boxShadow: `0 10px 24px ${colors.shadow}`,
      }}
    >
      <Text
        weight="extrabold"
        size={sizes.title}
        lineHeight={32}
        tracking={-1}
        color={pink ? colors.numeral : colors.ink}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        maxFontSizeMultiplier={1}
      >
        {value}
      </Text>
      <Text
        weight="semibold"
        size={sizes.small}
        color={colors.secondary}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={{ marginTop: 4 }}
      >
        {label}
      </Text>
    </View>
  );
}

/** How long an offer is called new on the shop's page. */
const NEW_DAYS = 14;

function newLabel(promotion: Promotion, now: Date): string | null {
  const days = daysSinceFound(promotion, now);
  if (days === 0) return t('newToday');
  if (days === 1) return t('newYesterday');
  return days < NEW_DAYS ? tn('newDaysAgo', days) : null;
}

interface OfferProps {
  promotion: Promotion;
  shop: Shop;
  now: Date;
  /** The first row of a list has no line over it. */
  first: boolean;
}

/** One of the shop's promotions as a row: what it is, when it ends or starts, and the number in pink. */
function Offer({ promotion, shop, now, first }: OfferProps) {
  const { colors } = useTheme();
  const reminder = useReminder(promotion, shop);
  const upcoming = phaseAt(promotion, now) === 'upcoming';
  const offer = headline(promotion.discount);
  const prefix = qualifier(promotion.discount);
  // Without a figure, the row leads with what the offer is ("Free delivery") and the shop's own words follow.
  const words = offer.numeral
    ? promotion.title || (prefix ? `${prefix} ${offer.words}` : offer.words)
    : offer.words;
  const own = !offer.numeral && promotion.title && promotion.title !== offer.words ? promotion.title : null;
  const code = upcoming ? null : promotion.code;
  // Beside a code there is only room for the short form: "ends Sun".
  const ends = code ? endsShortLabel(promotion, now) : endsLabel(promotion, now);
  const when = upcoming
    ? promotion.startsAt
      ? startsLabel(promotion.startsAt, now)
      : null
    : (ends ?? newLabel(promotion, now));
  const inStore = promotion.channels.includes('store') ? t('channel_store') : null;
  const detail = [own, when, inStore].filter(Boolean).join(' · ');
  const long = (offer.numeral?.length ?? 0) > 5;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${offerLine(promotion)}${detail ? `, ${detail}` : ''}`}
      onPress={() => router.push({ pathname: '/promo/[id]', params: { id: promotion.id } })}
      style={({ pressed }) => ({
        minHeight: 64,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.hairline,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="bold" size={sizes.body} lineHeight={20} tracking={-0.2} numberOfLines={3}>
          {words}
        </Text>
        {(code || detail.length > 0) && (
          // Beside a code, a longer line ("New 2 days ago") drops below it instead of being cut.
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4, marginTop: 4 }}>
            {code && (
              <Pill tone="holo" icon="copy" holo={<Holo />}>
                {code}
              </Pill>
            )}
            {detail.length > 0 && (
              <Text size={sizes.small} lineHeight={17} color={colors.secondary} numberOfLines={2} style={{ flexShrink: 1 }}>
                {detail}
              </Text>
            )}
          </View>
        )}
      </View>
      {offer.numeral && (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
          {prefix && !long && (
            <Text weight="bold" size={sizes.caption} color={colors.secondary}>
              {prefix}
            </Text>
          )}
          <Text
            weight="extrabold"
            size={long ? sizes.lead : figure.row}
            tracking={long ? -0.4 : -0.8}
            color={colors.numeral}
            tabular
            maxFontSizeMultiplier={1}
          >
            {offer.numeral}
          </Text>
        </View>
      )}
      {upcoming ? (
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={t('remindMe')}
          accessibilityState={{ checked: reminder.on }}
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
        <Icon name="chevronRight" size={16} color={colors.deepPink} strokeWidth={2.4} />
      )}
    </Pressable>
  );
}

interface OffersProps {
  title: string;
  /** The order the list is in, said quietly beside the heading. */
  note?: string;
  promotions: readonly Promotion[];
  shop: Shop;
  now: Date;
}

/** The shop's offers as one list in one card. */
function Offers({ title, note, promotions, shop, now }: OffersProps) {
  const { colors } = useTheme();
  return (
    <>
      <View
        style={{
          paddingHorizontal: 20,
          marginTop: 28,
          marginBottom: 12,
          flexDirection: 'row',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <Text accessibilityRole="header" weight="extrabold" size={sizes.heading} tracking={-0.6}>
          {title}
        </Text>
        {note && (
          <Text weight="semibold" size={sizes.small} color={colors.secondary}>
            {note}
          </Text>
        )}
      </View>
      <View
        style={{
          marginHorizontal: 16,
          paddingHorizontal: 16,
          borderRadius: radius.card,
          backgroundColor: colors.card,
          boxShadow: `0 10px 24px ${colors.shadow}`,
        }}
      >
        {promotions.map((promotion, index) => (
          <Offer key={promotion.id} promotion={promotion} shop={shop} now={now} first={index === 0} />
        ))}
      </View>
    </>
  );
}

function Missing() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <View style={{ paddingTop: insets.top + 20, paddingHorizontal: 20 }}>
        <IconButton icon="back" label={t('back')} onPress={() => router.back()} />
        <Text size={sizes.body} lineHeight={22} color={colors.secondary} style={{ marginTop: 24 }}>
          {t('shopGone')}
        </Text>
      </View>
    </Screen>
  );
}

export default function ShopScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const now = useNow(30_000);
  const { feed, source, failed, refresh } = useFeed();
  const following = useSettings((state) => state.followed.includes(id));
  const toggleFollow = useSettings((state) => state.toggleFollow);
  const muted = useSettings((state) => state.mutedShops.includes(id));
  const toggleShopAlerts = useSettings((state) => state.toggleShopAlerts);
  // With all three kinds switched off in Settings there is nothing a shop could send.
  const anyAlert = useSettings((state) => state.alerts.saleStarts || state.alerts.endingSoon || state.alerts.newCode);
  const alertsOn = following && anyAlert && !muted;

  const shop = feed.shops.find((entry) => entry.id === id);
  if (!shop) return <Missing />;

  const own = feed.promotions.filter(
    (promotion) => promotion.shopId === shop.id && (promotion.status === 'live' || promotion.status === 'upcoming'),
  );
  // The biggest comes first, so the list opens with the offer the shop's tile showed.
  const live = own
    .filter((promotion) => phaseAt(promotion, now) === 'live')
    .sort((a, b) => discountWeight(b.discount) - discountWeight(a.discount));
  const upcoming = own
    .filter((promotion) => phaseAt(promotion, now) === 'upcoming')
    .sort((a, b) => Date.parse(a.startsAt ?? '') - Date.parse(b.startsAt ?? ''));
  // The shop's partner link, when one of its live promotions came with one. Otherwise its front page.
  const partner = live.find((promotion) => promotion.sources.some((source) => source.kind === 'partner_feed'));
  const link = partner?.url ?? `https://${shop.website}`;
  const next = upcoming[0]?.startsAt;
  const biggest = live.map((promotion) => headline(promotion.discount).numeral).find((numeral) => numeral !== null) ?? null;
  const buttonSpace = 58 + 24 + 40 + insets.bottom;
  // No answer yet, or none at all: the shop is known from the directory, its offers are not.
  const unknown = source === 'none';

  return (
    <Screen sparkle={0}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: buttonSpace }}>
        <View style={{ paddingTop: insets.top + 12, paddingBottom: OVERLAP + 24 }}>
          <View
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
            <Twinkle right={46} top={insets.top + 76} size={26} phase={0.2} />
            <Twinkle right={108} top={insets.top + 132} size={12} phase={1.1} />
            <Twinkle right={30} top={insets.top + 168} size={15} phase={1.9} />
            <Twinkle right={150} top={insets.top + 62} size={10} phase={0.7} />
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 }}>
            <IconButton icon="back" label={t('back')} tone="glass" onPress={() => router.back()} />
            <Logo size={24} onPink />
            <View style={{ width: 44 }} />
          </View>

          <View style={{ paddingHorizontal: 24, marginTop: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <ShopAvatar id={shop.id} name={shop.name} size={64} tone="white" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text weight="extrabold" size={sizes.small} tracking={1} uppercase color={brand.white} numberOfLines={1}>
                  {shop.categories.map((category) => t(`category_${category}`)).join(' · ')}
                </Text>
                <Text
                  accessibilityRole="header"
                  weight="extrabold"
                  size={shop.name.length > 12 ? sizes.title : sizes.screen}
                  tracking={shop.name.length > 12 ? -1 : -1.6}
                  color={brand.white}
                  numberOfLines={2}
                  style={{ marginTop: 2 }}
                >
                  {shop.name}
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
              <Pressable
                accessibilityRole="switch"
                accessibilityLabel={`${t('follow')} ${shop.name}`}
                accessibilityState={{ checked: following }}
                onPress={() => {
                  tap();
                  toggleFollow(shop.id);
                }}
                style={{
                  height: TAP,
                  paddingLeft: following ? 12 : 20,
                  paddingRight: following ? 16 : 20,
                  borderRadius: TAP / 2,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: following ? brand.white : brand.ink,
                }}
              >
                <Icon name={following ? 'check' : 'plus'} size={16} color={following ? brand.deep : brand.white} strokeWidth={2.6} />
                <Text weight="extrabold" size={sizes.small} color={following ? brand.deep : brand.white}>
                  {t(following ? 'following' : 'follow')}
                </Text>
              </Pressable>
              {following && (
                <Pressable
                  accessibilityRole="switch"
                  accessibilityLabel={t('shopAlertsFor', { shop: shop.name })}
                  accessibilityState={{ checked: alertsOn }}
                  onPress={() => {
                    tap();
                    // Every kind is off: the switches in Settings come first.
                    if (anyAlert) toggleShopAlerts(shop.id);
                    else router.push('/settings');
                  }}
                  style={{
                    height: TAP,
                    paddingLeft: 12,
                    paddingRight: 16,
                    borderRadius: TAP / 2,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    backgroundColor: alertsOn ? brand.white : 'rgba(255,255,255,0.22)',
                    borderWidth: 1,
                    borderColor: alertsOn ? brand.white : 'rgba(255,255,255,0.55)',
                  }}
                >
                  <Icon
                    name={alertsOn ? 'bell' : 'bellOff'}
                    size={17}
                    color={alertsOn ? brand.deep : brand.white}
                    fill={alertsOn ? brand.deep : 'none'}
                    strokeWidth={2.2}
                  />
                  <Text weight="extrabold" size={sizes.small} color={alertsOn ? brand.deep : brand.white}>
                    {t(alertsOn ? 'shopAlertsOn' : 'shopAlertsOff')}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>

        {unknown ? (
          // Nothing is said about the shop's offers until something is known.
          failed ? <Offline onRetry={refresh} /> : <RowsPlaceholder rows={3} />
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16, marginTop: -OVERLAP }}>
              <Stat value={String(live.length)} label={tn('shopOffersOn', live.length)} />
              {biggest ? (
                <Stat value={biggest} label={t('shopBiggestNow')} pink />
              ) : (
                // Nothing on with a figure: the second box says when the next sale starts, when that is known.
                next && <Stat value={shortDate(next)} label={t('nextSale')} />
              )}
            </View>
            {failed && <FeedProblem onRetry={refresh} />}

            {live.length > 0 && (
              <Offers
                title={t('onNow')}
                note={live.length > 1 ? t('sort_biggest') : undefined}
                promotions={live}
                shop={shop}
                now={now}
              />
            )}
            {upcoming.length > 0 && <Offers title={t('comingUp')} promotions={upcoming} shop={shop} now={now} />}
            {own.length === 0 && (
              <View style={{ paddingHorizontal: 20, marginTop: 28 }}>
                <Text accessibilityRole="header" weight="extrabold" size={sizes.heading} tracking={-0.6}>
                  {t('status_quiet')}
                </Text>
                <Text size={sizes.body} lineHeight={22} color={colors.secondary} style={{ marginTop: 8 }}>
                  {t(following ? 'shopQuietFollowing' : 'shopQuietBody', { shop: shop.name })}
                </Text>
              </View>
            )}

            <SaleYear shop={shop} events={feed.events} now={now} />

            {partner && (
              <Text size={sizes.caption} lineHeight={18} color={colors.secondary} style={{ marginHorizontal: 20, marginTop: 12 }}>
                {t('commission')}
              </Text>
            )}
          </>
        )}
      </ScrollView>

      {/* The way to the shop stays in reach, as on an offer's page. */}
      <BottomFade height={130 + insets.bottom} />
      <View style={{ position: 'absolute', left: 20, right: 20, bottom: Math.max(insets.bottom, 24) }}>
        <PrimaryButton
          label={t('shopAt', { shop: shop.name })}
          onPress={() => void Linking.openURL(link).catch(() => undefined)}
        />
      </View>
    </Screen>
  );
}
