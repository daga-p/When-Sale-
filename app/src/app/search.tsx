import { router } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Linking, Platform, Pressable, ScrollView, TextInput, View, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { biggestOffers, searchFeed, type Promotion, type SearchFilter, type Shop } from '@whensale/core';
import { OfferRow, SectionHeader } from '@/components/Cards';
import { Orb } from '@/components/ComingSoon';
import { Chips, IconButton, tap, type ChipOption } from '@/components/Controls';
import { Icon } from '@/components/Icon';
import { ShopRow } from '@/components/ShopPicker';
import { Screen } from '@/components/Surface';
import { Text } from '@/components/Text';
import { useFeed } from '@/data/feed';
import { t } from '@/i18n';
import { endsShortLabel, headline, offerLine, qualifier, rowTitle, startsLabel } from '@/lib/format';
import { useNow } from '@/lib/now';
import { useSettings } from '@/state/store';
import { useReminder } from '@/state/useReminder';
import { brand, fonts, TAP, useTheme } from '@/theme';

/**
 * In a browser the field would draw its own focus outline over the pink ring.
 * The value is valid there but missing from the phone's style types.
 */
const WEB_NO_OUTLINE = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

/** How many shops and how many offers are shown before anything is typed. */
const IDEAS = 5;

/** Where shop suggestions go. */
const CONTACT = 'hello@whensale.net';

/** Opens an email to us with the subject filled in, for a shop that is missing. */
function suggest() {
  const subject = encodeURIComponent(t('suggestShopSubject'));
  Linking.openURL(`mailto:${CONTACT}?subject=${subject}`).catch(() => undefined);
}

/** The offer in the phone's language, so "free delivery" or "up to" can be searched for. */
function describe(promotion: Promotion): string {
  return `${qualifier(promotion.discount) ?? ''} ${headline(promotion.discount).words}`;
}

interface ResultRowProps {
  promotion: Promotion;
  shop: Shop;
  now: Date;
  upcoming: boolean;
  /** Left out when every result is from the one shop shown above. */
  nameShop: boolean;
  onOpen: () => void;
}

function ResultRow({ promotion, shop, now, upcoming, nameShop, onOpen }: ResultRowProps) {
  const { colors } = useTheme();
  const reminder = useReminder(promotion, shop);
  const offer = headline(promotion.discount);
  const when = upcoming
    ? promotion.startsAt
      ? startsLabel(promotion.startsAt, now)
      : null
    : endsShortLabel(promotion, now);
  const what = rowTitle(promotion);
  return (
    <OfferRow
      numeral={offer.numeral}
      qualifier={qualifier(promotion.discount)}
      title={nameShop ? `${shop.name} · ${what}` : what}
      code={upcoming ? null : promotion.code}
      detail={when}
      accessibilityLabel={`${shop.name}, ${offerLine(promotion)}`}
      onPress={onOpen}
      action={
        upcoming ? (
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
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.blush,
            }}
          >
            <Icon name="chevronRight" size={16} color={colors.deepPink} strokeWidth={2.4} />
          </View>
        )
      }
    />
  );
}

export default function SearchScreen() {
  const { colors, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const now = useNow(30_000);
  const { feed } = useFeed();
  const followed = useSettings((state) => state.followed);
  const toggleFollow = useSettings((state) => state.toggleFollow);
  const recent = useSettings((state) => state.recentSearches);
  const addRecentSearch = useSettings((state) => state.addRecentSearch);
  const clearRecentSearches = useSettings((state) => state.clearRecentSearches);

  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SearchFilter>('all');
  const [focused, setFocused] = useState(true);

  const typed = query.trim();
  const shops = useMemo(() => new Map<string, Shop>(feed.shops.map((shop) => [shop.id, shop])), [feed.shops]);
  const results = useMemo(() => searchFeed(feed, typed, filter, now, describe), [feed, typed, filter, now]);

  const withShop = (promotions: readonly Promotion[]) =>
    promotions.flatMap((promotion) => {
      const shop = shops.get(promotion.shopId);
      return shop ? [{ promotion, shop }] : [];
    });
  const live = withShop(results.live);
  const upcoming = withShop(results.upcoming);
  const nothing = results.shops.length === 0 && live.length === 0 && upcoming.length === 0;
  // With one shop found and nothing from anyone else, its name on every row is noise.
  const only = results.shops.length === 1 ? results.shops[0]!.id : null;
  const nameShop = !(only !== null && [...live, ...upcoming].every((item) => item.shop.id === only));

  // Before anything is typed: somewhere to start. The best-known shops, and the biggest offers running.
  const ideas = useMemo(() => {
    if (typed.length > 0) return { shops: [], offers: [] };
    return {
      shops: filter === 'all' || filter === 'shops' ? [...feed.shops].sort((a, b) => a.rank - b.rank).slice(0, IDEAS) : [],
      offers:
        filter === 'shops'
          ? []
          : biggestOffers(feed, now, 40)
              .filter((group) => filter !== 'codes' || group.best.code)
              .slice(0, IDEAS)
              .flatMap((group) => {
                const shop = shops.get(group.shopId);
                return shop ? [{ promotion: group.best, shop }] : [];
              }),
    };
  }, [feed, filter, now, shops, typed]);

  const shopList = (list: readonly Shop[], remember: boolean) => (
    <View
      style={{
        marginHorizontal: 16,
        paddingVertical: 4,
        paddingHorizontal: 16,
        borderRadius: 28,
        backgroundColor: colors.card,
        boxShadow: `0 10px 24px ${colors.shadow}`,
      }}
    >
      {list.map((shop, index) => (
        <ShopRow
          key={shop.id}
          shop={shop}
          promotions={feed.promotions}
          now={now}
          following={followed.includes(shop.id)}
          onToggle={() => {
            if (remember) addRecentSearch(typed);
            toggleFollow(shop.id);
          }}
          last={index === list.length - 1}
          onOpen={() => {
            if (remember) addRecentSearch(typed);
            router.push({ pathname: '/shop/[id]', params: { id: shop.id } });
          }}
        />
      ))}
    </View>
  );

  const open = (promotion: Promotion) => {
    addRecentSearch(typed);
    router.push({ pathname: '/promo/[id]', params: { id: promotion.id } });
  };

  const options: ChipOption<SearchFilter>[] = [
    { value: 'all', label: t('filterAll') },
    { value: 'shops', label: t('tabShops') },
    { value: 'sales', label: t('filterSales') },
    { value: 'codes', label: t('filterCodes') },
  ];

  return (
    <Screen>
      <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <IconButton icon="back" label={t('back')} onPress={() => router.back()} />
        <View
          style={{
            flex: 1,
            minWidth: 0,
            height: 50,
            borderRadius: 25,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            paddingLeft: 16,
            paddingRight: 9,
            backgroundColor: colors.control,
            boxShadow: focused
              ? `0 0 0 2px ${brand.action}, 0 8px 20px rgba(224,5,122,0.18)`
              : `0 6px 16px ${colors.shadow}`,
          }}
        >
          <Icon name="search" size={19} color={focused ? brand.action : colors.secondary} strokeWidth={2.2} />
          <TextInput
            ref={input}
            value={query}
            onChangeText={setQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onSubmitEditing={() => addRecentSearch(typed)}
            placeholder={t('searchPlaceholder')}
            placeholderTextColor={colors.secondary}
            accessibilityLabel={t('searchPlaceholder')}
            autoFocus
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            keyboardAppearance={dark ? 'dark' : 'light'}
            selectionColor={brand.action}
            style={[
              { flex: 1, minWidth: 0, height: 50, fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
              WEB_NO_OUTLINE,
            ]}
          />
          {query.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('clearSearch')}
              hitSlop={8}
              onPress={() => {
                tap();
                setQuery('');
                input.current?.focus();
              }}
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.blush,
              }}
            >
              <Icon name="close" size={14} color={colors.deepPink} strokeWidth={2.6} />
            </Pressable>
          )}
        </View>
      </View>

      <View style={{ marginTop: 14, marginHorizontal: -4 }}>
        <Chips options={options} selected={filter} onSelect={setFilter} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      >
        {typed.length === 0 ? (
          ideas.shops.length === 0 && ideas.offers.length === 0 ? (
            <Text size={15} lineHeight={22} color={colors.secondary} style={{ paddingHorizontal: 20, marginTop: 22 }}>
              {t('searchHint')}
            </Text>
          ) : (
            <>
              {ideas.offers.length > 0 && (
                <>
                  <SectionHeader title={t('searchBiggest')} />
                  <View style={{ paddingHorizontal: 16, gap: 8 }}>
                    {ideas.offers.map((item) => (
                      <ResultRow
                        key={item.promotion.id}
                        {...item}
                        now={now}
                        upcoming={false}
                        nameShop
                        onOpen={() => router.push({ pathname: '/promo/[id]', params: { id: item.promotion.id } })}
                      />
                    ))}
                  </View>
                </>
              )}
              {ideas.shops.length > 0 && (
                <>
                  <SectionHeader title={t('searchPopularShops')} />
                  {shopList(ideas.shops, false)}
                </>
              )}
            </>
          )
        ) : nothing ? (
          // A search that finds nothing is most often a shop we do not have: the unicorn says so and takes the suggestion.
          <View style={{ marginTop: 28 }}>
            <Orb icon="search" />
            <Text weight="bold" size={17} lineHeight={24} align="center" style={{ paddingHorizontal: 36, marginTop: 20 }}>
              {t('noResults', { query: typed })}
            </Text>
            <Pressable
              accessibilityRole="link"
              onPress={() => {
                tap();
                suggest();
              }}
              style={{
                alignSelf: 'center',
                marginTop: 20,
                height: 54,
                paddingHorizontal: 24,
                borderRadius: 27,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                backgroundColor: colors.control,
                boxShadow: `0 8px 20px ${colors.shadow}`,
              }}
            >
              <Icon name="plus" size={18} color={brand.action} strokeWidth={2.4} />
              <Text weight="bold" size={15}>
                {t('suggestShop')}
              </Text>
            </Pressable>
          </View>
        ) : (
          <>
            {results.shops.length > 0 && (
              <>
                <SectionHeader title={t('tabShops')} />
                {shopList(results.shops, true)}
              </>
            )}
            {live.length > 0 && (
              <>
                <SectionHeader title={t('liveNow')} />
                <View style={{ paddingHorizontal: 16, gap: 8 }}>
                  {live.map((item) => (
                    <ResultRow
                      key={item.promotion.id}
                      {...item}
                      now={now}
                      upcoming={false}
                      nameShop={nameShop}
                      onOpen={() => open(item.promotion)}
                    />
                  ))}
                </View>
              </>
            )}
            {upcoming.length > 0 && (
              <>
                <SectionHeader title={t('comingUp')} />
                <View style={{ paddingHorizontal: 16, gap: 8 }}>
                  {upcoming.map((item) => (
                    <ResultRow
                      key={item.promotion.id}
                      {...item}
                      now={now}
                      upcoming
                      nameShop={nameShop}
                      onOpen={() => open(item.promotion)}
                    />
                  ))}
                </View>
              </>
            )}
          </>
        )}

        {recent.length > 0 && (
          <View style={{ marginTop: 30 }}>
            <View
              style={{
                paddingHorizontal: 20,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Text accessibilityRole="header" weight="extrabold" size={12} tracking={1.2} uppercase color={colors.deepPink}>
                {t('recentSearches')}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={clearRecentSearches}
                // As tall as a finger needs, without moving the heading beside it.
                style={{ height: TAP, marginVertical: -14, paddingHorizontal: 8, marginRight: -8, justifyContent: 'center' }}
              >
                <Text weight="bold" size={13} color={colors.deepPink}>
                  {t('clear')}
                </Text>
              </Pressable>
            </View>
            <View style={{ paddingHorizontal: 16, marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {recent.map((entry) => (
                <Pressable
                  key={entry}
                  accessibilityRole="button"
                  accessibilityLabel={entry}
                  onPress={() => {
                    tap();
                    setQuery(entry);
                  }}
                  style={{
                    height: 44,
                    paddingLeft: 12,
                    paddingRight: 16,
                    borderRadius: 22,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    backgroundColor: dark ? colors.control : 'rgba(255,255,255,0.7)',
                  }}
                >
                  <Icon name="clock" size={14} color={colors.secondary} strokeWidth={2.1} />
                  <Text weight="bold" size={13} numberOfLines={1}>
                    {entry}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {!(typed.length > 0 && nothing) && (
          <Pressable
            accessibilityRole="link"
            onPress={suggest}
            style={{
              marginTop: 28,
              height: 44,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            <Icon name="plus" size={16} color={colors.deepPink} strokeWidth={2.4} />
            <Text weight="bold" size={13}>
              {t('suggestShop')}
            </Text>
          </Pressable>
        )}
      </ScrollView>
    </Screen>
  );
}
