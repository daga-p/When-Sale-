import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme';

const liquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();

interface GlassProps {
  children: ReactNode;
  radius: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Frosted glass for things that float over content. On iPhones with Liquid
 * Glass it is the system material; elsewhere it is a blur with a light wash.
 */
export function Glass({ children, radius, style }: GlassProps) {
  const { colors, dark } = useTheme();
  const shape: ViewStyle = { borderRadius: radius, overflow: 'hidden' };

  if (liquidGlass) {
    return (
      <View style={[{ borderRadius: radius, boxShadow: `0 16px 36px ${colors.shadowStrong}` }, style]}>
        <GlassView
          glassEffectStyle="regular"
          colorScheme={dark ? 'dark' : 'light'}
          style={[StyleSheet.absoluteFill, shape]}
        />
        {children}
      </View>
    );
  }

  return (
    <View style={[{ borderRadius: radius, boxShadow: `0 16px 36px ${colors.shadowStrong}` }, style]}>
      <BlurView intensity={40} tint={dark ? 'dark' : 'light'} style={[StyleSheet.absoluteFill, shape]} />
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          shape,
          { backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder },
        ]}
      />
      {children}
    </View>
  );
}
