import type { BottomTabBarProps } from 'expo-router/tabs';
import { Image, Pressable, StyleSheet, View } from 'react-native';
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

/** The floating glass tab bar: every tab shows its icon and its name, and the current one is a hot pink pill. */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 20, right: 20, bottom: Math.max(insets.bottom, 18) }}
    >
      <Glass radius={32} style={{ height: 64 }}>
        <View accessibilityRole="tablist" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 6 }}>
          {state.routes.map((route, index) => {
            const tab = TABS[route.name];
            if (!tab) return null;
            const focused = state.index === index;
            const color = focused ? brand.white : colors.ink;
            const onPress = () => {
              tap();
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) navigateToTab(route.key);
            };
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={t(tab.label)}
                onPress={onPress}
                style={[
                  { flex: 1, height: 52, borderRadius: 26 },
                  focused && { backgroundColor: brand.action, boxShadow: '0 8px 18px rgba(224,5,122,0.35)' },
                ]}
              >
                {focused && (
                  <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 26, overflow: 'hidden' }]}>
                    <Glitter dense opacity={0.7} />
                  </View>
                )}
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 4 }}>
                  {route.name === 'index' ? (
                    // Today is the unicorn's own tab.
                    <Image
                      accessible={false}
                      aria-hidden
                      source={require('@/assets/images/unicorn-head.png')}
                      style={{ width: 26, height: 26, marginTop: -3, marginBottom: -1 }}
                    />
                  ) : (
                    <Icon name={tab.icon} size={21} color={color} strokeWidth={focused ? 2.1 : 1.9} />
                  )}
                  <Text
                    weight="bold"
                    size={11.5}
                    lineHeight={14}
                    color={color}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                    maxFontSizeMultiplier={1.1}
                  >
                    {t(tab.label)}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </Glass>
    </View>
  );
}
