import { router, useLocalSearchParams } from 'expo-router';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { biggestSeen, discountNumeral, needsCode, phaseAt, type Promotion, type Shop } from '@whensale/core';
import { SectionHeader } from '@/components/Cards';
import { IconButton, Logo, Pill, ShopAvatar, tap } from '@/components/Controls';
import { Icon } from '@/components/Icon';
import { SaleYear } from '@/components/SaleYear';
import { Holo, Twinkle } from '@/components/Sparkle';
import { PinkFill, Screen } from '@/components/Surface';
import { Text } from '@/components/Text';
import { useFeed } from '@/data/feed';
import { currentLanguage, t } from '@/i18n';
import { endsLabel, endsShortLabel, headline, offerLine, qualifier, shortDate, startsLabel } from '@/lib/format';
import { useNow } from '@/lib/now';
import { useSettings } from '@/state/store';
import { useReminder } from '@/state/useReminder';
import { brand, useTheme } from '@/theme';

/** How far the three tiles reach up into the pink header. */
const OVERLAP = 36;

function Stat({ value, label, pink }: { value: string; label: string; pink?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={{
        flex: 1,
        minWidth: 0,
        // One box alone does not stretch across the page.
        maxWidth: 150,
        height: 84,
        paddingTop: 14,
        paddingHorizontal: 12,
        borderRadius: 24,
        backgroundColor: colors.card,
        boxShadow: `0 10px 24px ${colors.shadow}`,
      }}
    >
      <Text
        weight="extrabold"
        size={value.length > 4 ? 21 : 26}
        lineHeight={28}
        tracking={value.length > 4 ? -0.6 : -1}
        color={pink ? colors.numeral : colors.ink}
        numberOfLines={1}
        maxFontSizeMultiplier={1}
      >
        {value}
      </Text>
      <Text
        weight="semibold"
        size={12.5}
        color={colors.secondary}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={{ marginTop: 5 }}
      >
        {label}
      </Text>
    </View>
  );
}

interface OfferProps {
  promotion: Promotion;
  shop: Shop;
  now: Date;
}

/** One of the shop's promotions: what it is, when it ends or starts, and the number in pink. */
function Offer({ promotion, shop, now }: OfferProps) {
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
  const when = upcoming ? (promotion.startsAt ? startsLabel(promotion.startsAt, now) : null) : ends;
  const inStore = promotion.channels.includes('store') ? t('channel_store') : null;
  const detail = [own, when, inStore].filter(Boolean).join(' · ');
  const long = (offer.numeral?.length ?? 0) > 4;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${offerLine(promotion)}${detail ? `, ${detail}` : ''}`}
      onPress={() => router.push({ pathname: '/promo/[id]', params: { id: promotion.id } })}
      style={({ pressed }) => ({
        minHeight: 88,
        paddingVertical: 14,
        paddingHorizontal: 18,
        borderRadius: 28,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: colors.card,
        boxShadow: `0 10px 24px ${colors.shadow}`,
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="extrabold" size={17} lineHeight={21} tracking={-0.4} numberOfLines={2}>
          {words}
        </Text>
        {(code || detail.length > 0) && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
            {code && (
              <Pill tone="holo" icon="copy" holo={<Holo />}>
                {code}
              </Pill>
            )}
            <Text size={13} lineHeight={17} color={colors.secondary} numberOfLines={code ? 1 : 2} style={{ flexShrink: 1 }}>
              {detail}
            </Text>
          </View>
        )}
      </View>
      {offer.numeral && (
        <View style={{ alignItems: 'flex-end' }}>
          {prefix && (
            <Text weight="bold" size={12} lineHeight={14} color={colors.secondary}>
              {prefix}
            </Text>
          )}
          <Text
            weight="extrabold"
            size={long ? 24 : 40}
            tracking={long ? -1 : -2}
            color={colors.numeral}
            maxFontSizeMultiplier={1}
          >
            {offer.numeral}
          </Text>
        </View>
      )}
      {upcoming && (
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
      )}
    </Pressable>
  );
}

function Missing() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <View style={{ paddingTop: insets.top + 20, paddingHorizontal: 20 }}>
        <IconButton icon="back" label={t('back')} onPress={() => router.back()} />
        <Text size={16} lineHeight={24} color={colors.secondary} style={{ marginTop: 24 }}>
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
  const { feed } = useFeed();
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
  const live = own.filter((promotion) => phaseAt(promotion, now) === 'live');
  const upcoming = own
    .filter((promotion) => phaseAt(promotion, now) === 'upcoming')
    .sort((a, b) => Date.parse(a.startsAt ?? '') - Date.parse(b.startsAt ?? ''));
  const codes = live.filter(needsCode).length;
  // The shop's partner link, when one of its live promotions came with one. Otherwise its front page.
  const partner = live.find((promotion) => promotion.sources.some((source) => source.kind === 'partner_feed'));
  const link = partner?.url ?? `https://${shop.website}`;
  const next = upcoming[0]?.startsAt;
  const top = biggestSeen(shop.history);

  return (
    <Screen sparkle={0}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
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
                <Text weight="extrabold" size={12.5} tracking={1} uppercase color={brand.white} numberOfLines={1}>
                  {[...shop.categories.map((category) => t(`category_${category}`)), t(`country_${shop.country}`)].join(' · ')}
                </Text>
                <Text
                  accessibilityRole="header"
                  weight="extrabold"
                  size={shop.name.length > 12 ? 30 : 42}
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
                  height: 42,
                  paddingLeft: following ? 12 : 18,
                  paddingRight: following ? 16 : 18,
                  borderRadius: 21,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: following ? brand.white : brand.ink,
                }}
              >
                <Icon name={following ? 'check' : 'plus'} size={16} color={following ? brand.deep : brand.white} strokeWidth={2.6} />
                <Text weight="extrabold" size={14} color={following ? brand.deep : brand.white}>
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
                    height: 42,
                    paddingLeft: 12,
                    paddingRight: 16,
                    borderRadius: 21,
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
                  <Text weight="extrabold" size={14} color={alertsOn ? brand.deep : brand.white}>
                    {t(alertsOn ? 'shopAlertsOn' : 'shopAlertsOff')}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, marginTop: -OVERLAP }}>
          {/* Only the boxes that have something to say: "Next sale –" and "Promo codes 0" told nobody anything. */}
          <Stat value={String(live.length)} label={t('liveNow')} />
          {next && <Stat value={shortDate(next)} label={t('nextSale')} />}
          {codes > 0 && <Stat value={String(codes)} label={t('promoCodes')} pink />}
          {top > 0 && (
            <Stat
              value={discountNumeral({ kind: 'percent', value: top, upTo: false, extra: false }, currentLanguage()) ?? `${top}%`}
              label={t('shopBiggest')}
              pink={codes === 0}
            />
          )}
        </View>

        {live.length > 0 && (
          <>
            <SectionHeader title={t('liveNow')} />
            <View style={{ paddingHorizontal: 16, gap: 8 }}>
              {live.map((promotion) => (
                <Offer key={promotion.id} promotion={promotion} shop={shop} now={now} />
              ))}
            </View>
          </>
        )}
        {upcoming.length > 0 && (
          <>
            <SectionHeader title={t('comingUp')} />
            <View style={{ paddingHorizontal: 16, gap: 8 }}>
              {upcoming.map((promotion) => (
                <Offer key={promotion.id} promotion={promotion} shop={shop} now={now} />
              ))}
            </View>
          </>
        )}
        {own.length === 0 && (
          <View style={{ paddingHorizontal: 24, marginTop: 28 }}>
            <Text accessibilityRole="header" weight="extrabold" size={20} tracking={-0.6}>
              {t('status_quiet')}
            </Text>
            <Text size={15} lineHeight={22} color={colors.secondary} style={{ marginTop: 6 }}>
              {t(following ? 'shopQuietFollowing' : 'shopQuietBody', { shop: shop.name })}
            </Text>
          </View>
        )}

        <SaleYear shop={shop} events={feed.events} now={now} />

        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('shopAt', { shop: shop.name })}
          onPress={() => {
            tap();
            Linking.openURL(link).catch(() => undefined);
          }}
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
          <Text weight="bold" size={16}>
            {t('shopAt', { shop: shop.name })}
          </Text>
          <Icon name="arrow" size={18} color={brand.action} strokeWidth={2.4} />
        </Pressable>
        {partner && (
          <Text size={12.5} lineHeight={18} color={colors.secondary} style={{ marginHorizontal: 20, marginTop: 12 }}>
            {t('commission')}
          </Text>
        )}
      </ScrollView>
    </Screen>
  );
}
