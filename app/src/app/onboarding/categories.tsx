import { router } from 'expo-router';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CATEGORIES, shopCountByCategory, type Category } from '@whensale/core';
import { PrimaryButton, StepHeader, tap } from '@/components/Controls';
import { Icon } from '@/components/Icon';
import { Twinkle } from '@/components/Sparkle';
import { BottomFade, PinkSurface, Screen } from '@/components/Surface';
import { Text } from '@/components/Text';
import { t, tn } from '@/i18n';
import { useSettings } from '@/state/store';
import { brand, useTheme } from '@/theme';

interface CategoryCardProps {
  category: Category;
  shops: number;
  selected: boolean;
  /** How high the card is. Under 150 points it is drawn tighter. */
  height: number;
  onPress: () => void;
}

function CategoryCard({ category, shops, selected, height, onPress }: CategoryCardProps) {
  const { colors } = useTheme();
  const text = selected ? brand.white : colors.ink;
  const compact = height < 150;
  const content = (
    <View style={{ flex: 1, padding: compact ? 14 : 18, justifyContent: 'space-between' }}>
      <View
        style={[
          {
            position: 'absolute',
            right: 14,
            top: 14,
            width: 28,
            height: 28,
            borderRadius: 14,
            alignItems: 'center',
            justifyContent: 'center',
          },
          selected ? { backgroundColor: brand.white } : { borderWidth: 2, borderColor: '#FFC2DA' },
        ]}
      >
        {selected ? (
          <Icon name="check" size={16} color={brand.action} strokeWidth={2.6} />
        ) : (
          <Icon name="plus" size={14} color={colors.deepPink} strokeWidth={2.4} />
        )}
      </View>
      <View
        style={{
          width: compact ? 44 : 56,
          height: compact ? 44 : 56,
          borderRadius: compact ? 16 : 20,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: selected ? 'rgba(255,255,255,0.22)' : colors.blush,
          borderWidth: selected ? 1 : 0,
          borderColor: 'rgba(255,255,255,0.5)',
        }}
      >
        <Icon name={category} size={compact ? 24 : 30} color={selected ? brand.white : colors.deepPink} strokeWidth={1.6} />
      </View>
      <View>
        {/* A low card has room for one line, so it takes the short name: "Fashion" for "Clothing and fashion". */}
        <Text weight="extrabold" size={compact ? 18 : 20} tracking={-0.5} lineHeight={22} color={text} numberOfLines={compact ? 1 : 2}>
          {t(compact ? `category_${category}` : `categoryLong_${category}`)}
        </Text>
        <Text weight="semibold" size={13} color={selected ? brand.white : colors.secondary} style={{ marginTop: compact ? 2 : 5 }}>
          {tn('shopCount', shops)}
        </Text>
      </View>
    </View>
  );

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${t(`category_${category}`)}, ${tn('shopCount', shops)}`}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => ({ flex: 1, height, transform: [{ scale: pressed ? 0.98 : 1 }] })}
    >
      {selected ? (
        <PinkSurface style={{ flex: 1, boxShadow: '0 16px 30px rgba(224,5,122,0.3)' }}>
          <Twinkle right={46} top={22} size={14} phase={0.4} />
          <Twinkle right={30} top={60} size={9} phase={1.6} />
          {content}
        </PinkSurface>
      ) : (
        <View style={{ flex: 1, borderRadius: 32, backgroundColor: colors.card, boxShadow: `0 10px 24px ${colors.shadow}` }}>
          {content}
        </View>
      )}
    </Pressable>
  );
}

export default function CategoriesScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const country = useSettings((state) => state.country) ?? 'GB';
  const selected = useSettings((state) => state.categories);
  const toggle = useSettings((state) => state.toggleCategory);
  const finish = useSettings((state) => state.finishOnboarding);
  const counts = shopCountByCategory(country);
  const bottom = Math.max(insets.bottom, 28);
  // The cards share the room between the heading and the button, so that every row is in view on
  // a current iPhone. Some 356 points go to the bar, the heading, the counter and the button.
  const window = useWindowDimensions();
  const rows = Math.ceil(CATEGORIES.length / 2);
  const room = window.height - insets.top - bottom - 356 - (rows - 1) * 12;
  const cardHeight = Math.max(116, Math.min(186, Math.floor(room / rows)));

  const skip = () => {
    finish();
    router.replace('/');
  };

  return (
    <Screen sparkle={220}>
      <View style={{ paddingTop: insets.top + 20 }}>
        <StepHeader step={1} onBack={() => router.back()} onSkip={skip} />
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 24, paddingTop: 26, paddingBottom: bottom + 130 }}>
        <Text accessibilityRole="header" weight="extrabold" size={38} tracking={-1.3} lineHeight={40} maxFontSizeMultiplier={1.1}>
          {t('categoriesTitle')}
        </Text>
        <Text size={15.5} lineHeight={22} color={colors.secondary} style={{ marginTop: 12 }}>
          {t('categoriesBody')}
        </Text>
        <View style={{ marginTop: 24, gap: 12, marginHorizontal: -4 }}>
          {/* Two to a row. With an odd number the last card takes the whole width. */}
          {CATEGORIES.flatMap((_, index) => (index % 2 === 0 ? [CATEGORIES.slice(index, index + 2)] : [])).map((row) => (
            <View key={row.join()} style={{ flexDirection: 'row', gap: 12 }}>
              {row.map((category) => (
                <CategoryCard
                  key={category}
                  category={category}
                  shops={counts[category]}
                  selected={selected.includes(category)}
                  height={cardHeight}
                  onPress={() => toggle(category)}
                />
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
      {/* Solid behind the counter, so that a card scrolling under it on a small phone does not show through. */}
      <BottomFade height={bottom + 150} solidFrom={0.3} />
      <View style={{ position: 'absolute', left: 24, right: 24, bottom }}>
        <Text weight="semibold" size={14} color={colors.secondary} align="center" style={{ marginBottom: 14 }}>
          {t('selectedOf', { count: selected.length, total: CATEGORIES.length })}
        </Text>
        <PrimaryButton label={t('continue')} onPress={() => router.push('/onboarding/shops')} />
      </View>
    </Screen>
  );
}
