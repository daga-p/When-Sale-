import type { BottomTabBarProps } from 'expo-router/tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '@/i18n';
import type { StringKey } from '@/i18n/en';
import { brand, useTheme } from '@/theme';
import { tap } from './Controls';
import { Glass } from './Glass';
import { Icon, type IconName } from './Icon';
import { Glitter } from './Sparkle';
import { Text } from './Text';

const TABS: Record<string, { icon: IconName; label: StringKey }> = {
  index: { icon: 'sparkle', label: 'tabToday' },
  calendar: { icon: 'calendar', label: 'tabCalendar' },
  shops: { icon: 'bag', label: 'tabShops' },
  saved: { icon: 'heart', label: 'tabSaved' },
};

/** Space a scrolling screen leaves at the bottom so its last row clears the tab bar. */
export const TAB_BAR_SPACE = 64 + 18 + 28;

/** The floating glass tab bar. The current tab is a hot pink pill with its name. */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 20, right: 20, bottom: Math.max(insets.bottom, 18) }}
    >
      <Glass radius={32} style={{ height: 64 }}>
        <View
          accessibilityRole="tablist"
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 8,
          }}
        >
          {state.routes.map((route, index) => {
            const tab = TABS[route.name];
            if (!tab) return null;
            const focused = state.index === index;
            const onPress = () => {
              tap();
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) navigateToTab(route.key);
            };
            if (focused) {
              return (
                <Pressable
                  key={route.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: true }}
                  accessibilityLabel={t(tab.label)}
                  onPress={onPress}
                  style={{
                    height: 48,
                    paddingLeft: 14,
                    paddingRight: 18,
                    borderRadius: 24,
                    backgroundColor: brand.action,
                    boxShadow: '0 8px 18px rgba(224,5,122,0.35)',
                  }}
                >
                  <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 24, overflow: 'hidden' }]}>
                    <Glitter dense opacity={0.7} />
                  </View>
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Icon name={tab.icon} color={brand.white} strokeWidth={2.1} />
                    <Text weight="bold" size={14} color={brand.white} maxFontSizeMultiplier={1.1}>
                      {t(tab.label)}
                    </Text>
                  </View>
                </Pressable>
              );
            }
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: false }}
                accessibilityLabel={t(tab.label)}
                onPress={onPress}
                style={{ width: 56, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon name={tab.icon} size={22} color={colors.ink} />
              </Pressable>
            );
          })}
        </View>
      </Glass>
    </View>
  );
}
