import { useMemo, useState } from 'react';
import { FlatList, Pressable, TextInput, View } from 'react-native';
import {
  CATEGORIES,
  COUNTRIES,
  shopStatus,
  type Category,
  type CountryCode,
  type Promotion,
  type Shop,
} from '@whensale/core';
import { t, tn } from '@/i18n';
import { dayAndMonth } from '@/lib/format';
import { useSettings } from '@/state/store';
import { brand, fonts, useTheme } from '@/theme';
import { Chips, ShopAvatar, tap } from './Controls';
import { Icon } from './Icon';
import { OptionSheet } from './Sheets';
import { Text } from './Text';

function plain(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

interface ShopRowProps {
  shop: Shop;
  promotions: readonly Promotion[];
  now: Date;
  following: boolean;
  onToggle: () => void;
  last: boolean;
  /** Opens the shop's own page. Left out where the list is only for following. */
  onOpen?: () => void;
}

export function ShopRow({ shop, promotions, now, following, onToggle, last, onOpen }: ShopRowProps) {
  const { colors } = useTheme();
  const status = shopStatus(shop.id, promotions, now);
  const hot = status.kind === 'live' || status.kind === 'new_codes';
  const line =
    status.kind === 'live'
      ? t('status_live')
      : status.kind === 'new_codes'
        ? tn('status_codes', status.count)
        : status.kind === 'next'
          ? t('status_next', { date: dayAndMonth(status.startsAt) })
          : shop.categories.map((category) => t(`category_${category}`)).join(' · ');
  const identity = { flex: 1, minWidth: 0, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 13 } as const;
  const who = (
    <>
      <ShopAvatar id={shop.id} name={shop.name} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="bold" size={15} tracking={-0.2} numberOfLines={1}>
          {shop.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
          {status.kind === 'live' && (
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: brand.hotPink }} />
          )}
          {/* "Próximas rebajas 8 de enero" needs a second line beside the Follow button on a small iPhone. */}
          <Text weight="semibold" size={13} lineHeight={17} color={hot ? colors.deepPink : colors.secondary} numberOfLines={2} style={{ flexShrink: 1 }}>
            {line}
          </Text>
        </View>
      </View>
    </>
  );
  return (
    <View
      style={{
        minHeight: 68,
        paddingVertical: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.hairline,
      }}
    >
      {onOpen ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${shop.name}, ${line}`} onPress={onOpen} style={identity}>
          {who}
        </Pressable>
      ) : (
        <View style={identity}>{who}</View>
      )}
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={`${t('follow')} ${shop.name}`}
        accessibilityState={{ checked: following }}
        onPress={() => {
          tap();
          onToggle();
        }}
        style={{
          height: 44,
          paddingLeft: following ? 12 : 20,
          paddingRight: following ? 16 : 20,
          borderRadius: 22,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          backgroundColor: following ? brand.action : colors.blush,
        }}
      >
        {following && <Icon name="check" size={15} color={brand.white} strokeWidth={2.6} />}
        <Text weight="bold" size={13} color={following ? brand.white : colors.deepPink}>
          {t(following ? 'following' : 'follow')}
        </Text>
      </Pressable>
    </View>
  );
}

interface CountrySheetProps {
  visible: boolean;
  selected: CountryCode;
  onSelect: (country: CountryCode) => void;
  onClose: () => void;
  note?: string;
}

export function CountrySheet({ visible, selected, onSelect, onClose, note }: CountrySheetProps) {
  return (
    <OptionSheet
      visible={visible}
      title={t('chooseCountry')}
      note={note}
      options={COUNTRIES.map((country) => ({ value: country, label: t(`country_${country}`) }))}
      selected={selected}
      onSelect={onSelect}
      onClose={onClose}
    />
  );
}

interface ShopPickerProps {
  shops: readonly Shop[];
  promotions: readonly Promotion[];
  now: Date;
  /** Space left under the last row, for a button or the tab bar that floats above the list. */
  bottomSpace?: number;
  /** Opens a shop's own page when its row is tapped. */
  onOpenShop?: (shop: Shop) => void;
  /** Adds "Following" as the first filter, once a shop of this country is followed. */
  followingFilter?: boolean;
  /** Offers to follow this many of the top shops of the list in one tap. For the first choice of shops. */
  quickFollow?: number;
}

type Filter = Category | 'following';

/** Search, country, category filters and the list of shops to follow. */
export function ShopPicker({
  shops,
  promotions,
  now,
  bottomSpace = 0,
  onOpenShop,
  followingFilter = false,
  quickFollow = 0,
}: ShopPickerProps) {
  const { colors } = useTheme();
  const country = useSettings((state) => state.country) ?? 'GB';
  const setCountry = useSettings((state) => state.setCountry);
  const picked = useSettings((state) => state.categories);
  const followed = useSettings((state) => state.followed);
  const toggleFollow = useSettings((state) => state.toggleFollow);
  const followAll = useSettings((state) => state.followAll);

  const firstCategory = CATEGORIES.find((entry) => picked.includes(entry)) ?? 'fashion';
  const [chosen, setChosen] = useState<Filter>(firstCategory);
  const [query, setQuery] = useState('');
  const [choosingCountry, setChoosingCountry] = useState(false);

  const followedHere = useMemo(() => shops.filter((shop) => followed.includes(shop.id)).length, [shops, followed]);
  // The "Following" filter goes away with its last shop, and the list falls back to a category.
  const offerFollowing = followingFilter && followedHere > 0;
  const filter: Filter = chosen === 'following' && !offerFollowing ? firstCategory : chosen;

  const visible = useMemo(() => {
    const wanted = plain(query.trim());
    // A search looks through every category. Without one, the chip decides.
    if (wanted) return shops.filter((shop) => plain(shop.name).includes(wanted));
    return filter === 'following'
      ? shops.filter((shop) => followed.includes(shop.id))
      : shops.filter((shop) => shop.categories.includes(filter));
  }, [shops, query, filter, followed]);

  // The first shops of the list that are not followed yet, for the one-tap start.
  const top = quickFollow > 0 && !query.trim() ? visible.slice(0, quickFollow) : [];
  const topToFollow = top.filter((shop) => !followed.includes(shop.id)).map((shop) => shop.id);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 20 }}>
        <View
          style={{
            flex: 1,
            height: 50,
            borderRadius: 25,
            backgroundColor: colors.control,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 14,
          }}
        >
          <Icon name="search" size={19} color={colors.secondary} strokeWidth={2.1} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('searchShopsShort')}
            placeholderTextColor={colors.secondary}
            accessibilityLabel={tn('searchShops', shops.length)}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            clearButtonMode="while-editing"
            style={{ flex: 1, minWidth: 0, height: 50, fontFamily: fonts.semibold, fontSize: 15, color: colors.ink }}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('chooseCountry')} ${t(`country_${country}`)}`}
          onPress={() => setChoosingCountry(true)}
          style={{
            height: 50,
            paddingLeft: 14,
            paddingRight: 12,
            borderRadius: 25,
            backgroundColor: colors.control,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            maxWidth: 168,
          }}
        >
          <Text weight="bold" size={15} numberOfLines={1} style={{ flexShrink: 1 }}>
            {t(`country_${country}`)}
          </Text>
          <Icon name="chevronDown" size={15} color={colors.ink} strokeWidth={2.2} />
        </Pressable>
      </View>

      <View style={{ marginTop: 12 }}>
        <Chips<Filter>
          options={[
            ...(offerFollowing
              ? [{ value: 'following' as const, label: t('followingCount', { count: followedHere }) }]
              : []),
            ...CATEGORIES.map((entry) => ({ value: entry, label: t(`category_${entry}`) })),
          ]}
          selected={filter}
          onSelect={(value) => {
            setChosen(value);
            setQuery('');
          }}
        />
      </View>

      <View
        style={{
          flex: 1,
          marginTop: 12,
          marginHorizontal: 16,
          borderTopLeftRadius: 32,
          borderTopRightRadius: 32,
          backgroundColor: colors.card,
          overflow: 'hidden',
          boxShadow: `0 12px 28px ${colors.shadow}`,
        }}
      >
        <FlatList
          data={visible}
          keyExtractor={(shop) => shop.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: bottomSpace }}
          renderItem={({ item, index }) => (
            <ShopRow
              shop={item}
              promotions={promotions}
              now={now}
              following={followed.includes(item.id)}
              onToggle={() => toggleFollow(item.id)}
              last={index === visible.length - 1}
              onOpen={onOpenShop ? () => onOpenShop(item) : undefined}
            />
          )}
          ListHeaderComponent={
            topToFollow.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={tn('followTop', top.length)}
                accessibilityHint={t('followTopHint')}
                onPress={() => followAll(topToFollow)}
                style={({ pressed }) => ({
                  marginTop: 12,
                  marginBottom: 4,
                  minHeight: 52,
                  paddingHorizontal: 16,
                  borderRadius: 26,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  backgroundColor: colors.blush,
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <Icon name="sparkle" size={18} color={colors.deepPink} strokeWidth={2.2} />
                <Text weight="bold" size={15} color={colors.deepPink} style={{ flex: 1 }}>
                  {tn('followTop', top.length)}
                </Text>
                <Icon name="plus" size={18} color={colors.deepPink} strokeWidth={2.4} />
              </Pressable>
            ) : undefined
          }
          ListEmptyComponent={
            <Text size={15} color={colors.secondary} align="center" style={{ paddingVertical: 40, paddingHorizontal: 20 }}>
              {t('noShopsFound', { query: query.trim() })}
            </Text>
          }
        />
      </View>

      <CountrySheet
        visible={choosingCountry}
        selected={country}
        onSelect={setCountry}
        onClose={() => setChoosingCountry(false)}
      />
    </View>
  );
}
