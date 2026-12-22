import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, TextInput, View } from 'react-native';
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
}

export function ShopRow({ shop, promotions, now, following, onToggle, last }: ShopRowProps) {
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
  return (
    <View
      style={{
        height: 68,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.hairline,
      }}
    >
      <ShopAvatar id={shop.id} name={shop.name} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="bold" size={16} tracking={-0.2} numberOfLines={1}>
          {shop.name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
          {status.kind === 'live' && (
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: brand.hotPink }} />
          )}
          <Text weight="semibold" size={13} color={hot ? colors.deepPink : colors.secondary} numberOfLines={1}>
            {line}
          </Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={`${t('follow')} ${shop.name}`}
        accessibilityState={{ checked: following }}
        hitSlop={6}
        onPress={() => {
          tap();
          onToggle();
        }}
        style={{
          height: 38,
          paddingLeft: following ? 11 : 18,
          paddingRight: following ? 14 : 18,
          borderRadius: 19,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          backgroundColor: following ? brand.action : colors.blush,
        }}
      >
        {following && <Icon name="check" size={15} color={brand.white} strokeWidth={2.6} />}
        <Text weight="bold" size={13.5} color={following ? brand.white : colors.deepPink}>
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
}

export function CountrySheet({ visible, selected, onSelect, onClose }: CountrySheetProps) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        accessibilityLabel={t('back')}
        onPress={onClose}
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(29,9,20,0.45)' }}
      >
        <Pressable
          onPress={() => undefined}
          style={{
            backgroundColor: colors.card,
            borderTopLeftRadius: 36,
            borderTopRightRadius: 36,
            paddingHorizontal: 24,
            paddingTop: 26,
            paddingBottom: 34,
          }}
        >
          <Text accessibilityRole="header" weight="extrabold" size={24} tracking={-0.8} style={{ marginBottom: 10 }}>
            {t('chooseCountry')}
          </Text>
          {COUNTRIES.map((country, index) => (
            <Pressable
              key={country}
              accessibilityRole="radio"
              accessibilityState={{ checked: country === selected }}
              onPress={() => {
                tap();
                onSelect(country);
                onClose();
              }}
              style={{
                height: 56,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottomWidth: index === COUNTRIES.length - 1 ? 0 : 1,
                borderBottomColor: colors.hairline,
              }}
            >
              <Text weight="bold" size={16}>
                {t(`country_${country}`)}
              </Text>
              {country === selected && <Icon name="check" color={brand.action} strokeWidth={2.6} />}
            </Pressable>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

interface ShopPickerProps {
  shops: readonly Shop[];
  promotions: readonly Promotion[];
  now: Date;
  /** Space left under the last row, for a button or the tab bar that floats above the list. */
  bottomSpace?: number;
}

/** Search, country, category filters and the list of shops to follow. */
export function ShopPicker({ shops, promotions, now, bottomSpace = 0 }: ShopPickerProps) {
  const { colors } = useTheme();
  const country = useSettings((state) => state.country) ?? 'GB';
  const setCountry = useSettings((state) => state.setCountry);
  const picked = useSettings((state) => state.categories);
  const followed = useSettings((state) => state.followed);
  const toggleFollow = useSettings((state) => state.toggleFollow);

  const [category, setCategory] = useState<Category>(
    () => CATEGORIES.find((entry) => picked.includes(entry)) ?? 'fashion',
  );
  const [query, setQuery] = useState('');
  const [choosingCountry, setChoosingCountry] = useState(false);

  const visible = useMemo(() => {
    const wanted = plain(query.trim());
    // A search looks through every category. Without one, the chip decides.
    return wanted
      ? shops.filter((shop) => plain(shop.name).includes(wanted))
      : shops.filter((shop) => shop.categories.includes(category));
  }, [shops, query, category]);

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
            gap: 10,
            paddingHorizontal: 16,
          }}
        >
          <Icon name="search" size={19} color={colors.secondary} strokeWidth={2.1} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={tn('searchShops', shops.length)}
            placeholderTextColor={colors.secondary}
            accessibilityLabel={tn('searchShops', shops.length)}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            clearButtonMode="while-editing"
            style={{ flex: 1, minWidth: 0, height: 50, fontFamily: fonts.semibold, fontSize: 16, color: colors.ink }}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('chooseCountry')} ${t(`country_${country}`)}`}
          onPress={() => setChoosingCountry(true)}
          style={{
            height: 50,
            paddingLeft: 16,
            paddingRight: 14,
            borderRadius: 25,
            backgroundColor: colors.control,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            maxWidth: 176,
          }}
        >
          <Text weight="bold" size={15} numberOfLines={1} style={{ flexShrink: 1 }}>
            {t(`country_${country}`)}
          </Text>
          <Icon name="chevronDown" size={15} color={colors.ink} strokeWidth={2.2} />
        </Pressable>
      </View>

      <View style={{ marginTop: 12 }}>
        <Chips
          options={CATEGORIES.map((entry) => ({ value: entry, label: t(`category_${entry}`) }))}
          selected={category}
          onSelect={(value) => {
            setCategory(value);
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
            />
          )}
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
