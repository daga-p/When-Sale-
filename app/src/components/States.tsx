import { Pressable, View, type DimensionValue } from 'react-native';
import Animated from 'react-native-reanimated';
import { t } from '@/i18n';
import { breathe, useMotion } from '@/lib/motion';
import { brand, radius, sizes, TAP, TILE_HEIGHT, useTheme } from '@/theme';
import { Orb } from './ComingSoon';
import { tap } from './Controls';
import { Icon } from './Icon';
import { Text } from './Text';

interface RetryProps {
  /** Fetches the sales again. */
  onRetry: () => void;
}

/** "Try again" as a button that is drawn as large as it can be tapped. */
function RetryButton({ onRetry }: RetryProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('tryAgain')}
      onPress={() => {
        tap();
        onRetry();
      }}
      style={({ pressed }) => ({
        height: 54,
        paddingHorizontal: 28,
        borderRadius: 27,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: colors.control,
        boxShadow: `0 8px 20px ${colors.shadow}`,
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      <Icon name="refresh" size={18} color={brand.action} strokeWidth={2.4} />
      <Text weight="bold" size={sizes.lead}>
        {t('tryAgain')}
      </Text>
    </Pressable>
  );
}

/** Nothing could be loaded and nothing was kept from before: say that, claim nothing about the shops, and offer a way on. */
export function Offline({ onRetry }: RetryProps) {
  const { colors } = useTheme();
  return (
    <View style={{ marginTop: 28 }}>
      <Orb icon="moon" />
      <View style={{ paddingHorizontal: 36, marginTop: 20 }}>
        <Text accessibilityRole="header" weight="extrabold" size={sizes.title} tracking={-1} align="center">
          {t('offlineTitle')}
        </Text>
        <Text size={sizes.body} lineHeight={22} color={colors.secondary} align="center" style={{ marginTop: 12 }}>
          {t('offlineBody')}
        </Text>
      </View>
      <View style={{ marginTop: 20, alignItems: 'center' }}>
        <RetryButton onRetry={onRetry} />
      </View>
    </View>
  );
}

/** The last refresh failed and older sales are still shown: one line that says so, with a way to try again beside it. */
export function FeedProblem({ onRetry }: RetryProps) {
  const { colors } = useTheme();
  return (
    <View style={{ paddingLeft: 20, paddingRight: 12, marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text size={sizes.small} lineHeight={18} color={colors.secondary} style={{ flex: 1 }}>
        {t('feedProblem')}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          tap();
          onRetry();
        }}
        style={{ height: TAP, paddingHorizontal: 8, justifyContent: 'center' }}
      >
        <Text weight="bold" size={sizes.small} color={colors.deepPink}>
          {t('tryAgain')}
        </Text>
      </Pressable>
    </View>
  );
}

function Bar({ width, height = 12, top = 0 }: { width: DimensionValue; height?: number; top?: number }) {
  const { colors } = useTheme();
  return <View style={{ width, height, borderRadius: height / 2, marginTop: top, backgroundColor: colors.blush }} />;
}

/** The shape of a shop's tile before its offer is known. */
function TilePlaceholder() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, height: TILE_HEIGHT, padding: 14, borderRadius: radius.card, backgroundColor: colors.card }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.blush }} />
        <Bar width="52%" />
      </View>
      <Bar width="62%" height={24} top={14} />
      <Bar width="78%" top={10} />
      <Bar width="46%" height={18} top={14} />
    </View>
  );
}

/**
 * Today while the first answer is still on its way: the large card and four
 * tiles as pale shapes. Nothing is said about the shops until something is
 * known. The shapes breathe gently, and stand still with Reduce Motion.
 */
export function TodayPlaceholder() {
  const { colors } = useTheme();
  const moving = useMotion();
  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('tabToday')}
      style={[
        { paddingHorizontal: 16, marginTop: 28, gap: 12, opacity: 0.75 },
        moving && {
          animationName: breathe,
          animationDuration: '1.6s',
          animationTimingFunction: 'ease-in-out',
          animationIterationCount: 'infinite',
        },
      ]}
    >
      <View style={{ height: TILE_HEIGHT, padding: 16, borderRadius: radius.card, backgroundColor: colors.card }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.blush }} />
          <Bar width="34%" />
        </View>
        <Bar width="48%" height={40} top={16} />
        <Bar width="66%" top={12} />
      </View>
      <Bar width="36%" height={18} top={12} />
      {[0, 1].map((row) => (
        <View key={row} style={{ flexDirection: 'row', gap: 12 }}>
          <TilePlaceholder />
          <TilePlaceholder />
        </View>
      ))}
    </Animated.View>
  );
}

/** A list while it loads: a few pale rows in one card. */
export function RowsPlaceholder({ rows = 3 }: { rows?: number }) {
  const { colors } = useTheme();
  const moving = useMotion();
  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      style={[
        {
          marginHorizontal: 16,
          marginTop: 20,
          paddingHorizontal: 16,
          borderRadius: radius.card,
          backgroundColor: colors.card,
          opacity: 0.75,
        },
        moving && {
          animationName: breathe,
          animationDuration: '1.6s',
          animationTimingFunction: 'ease-in-out',
          animationIterationCount: 'infinite',
        },
      ]}
    >
      {Array.from({ length: rows }, (_, index) => (
        <View
          key={index}
          style={{
            height: 64,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            borderTopWidth: index === 0 ? 0 : 1,
            borderTopColor: colors.hairline,
          }}
        >
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.blush }} />
          <View style={{ flex: 1 }}>
            <Bar width="44%" />
            <Bar width="70%" top={8} />
          </View>
        </View>
      ))}
    </Animated.View>
  );
}
