import { LinearGradient } from 'expo-linear-gradient';
import { useId, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient as SvgLinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { brand, useTheme } from '@/theme';
import { Glitter, Sweep } from './Sparkle';

interface PinkFillProps {
  /** Glitter strength. 0 leaves the gradient bare. */
  glitter?: number;
  dense?: boolean;
}

/** The hot pink gradient with its light bloom in the top right corner, plus glitter. */
export function PinkFill({ glitter = 1, dense = true }: PinkFillProps) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <SvgLinearGradient id={`${id}l`} x1="0.32" y1="0" x2="0.68" y2="1">
            <Stop offset="0" stopColor={brand.surface[0]} />
            <Stop offset="0.5" stopColor={brand.surface[1]} />
            <Stop offset="1" stopColor={brand.surface[2]} />
          </SvgLinearGradient>
          <RadialGradient id={`${id}r`} cx="0.92" cy="0" r="0.8" gradientTransform="scale(1 0.875)">
            <Stop offset="0" stopColor={brand.surfaceBloom} stopOpacity="1" />
            <Stop offset="0.6" stopColor={brand.surfaceBloom} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id}l)`} />
        <Rect width="100%" height="100%" fill={`url(#${id}r)`} />
      </Svg>
      {glitter > 0 && <Glitter tone="light" dense={dense} opacity={glitter} />}
    </View>
  );
}

interface PinkSurfaceProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  glitter?: number;
  /** Adds the band of light that crosses the surface. */
  sweep?: boolean;
}

/** A hot pink glitter card. Hot pink means live, or act now. */
export function PinkSurface({ children, style, radius = 32, glitter = 1, sweep = false }: PinkSurfaceProps) {
  return (
    <View style={[{ borderRadius: radius, boxShadow: '0 18px 36px rgba(224,5,122,0.32)' }, style]}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
        <PinkFill glitter={glitter} />
        {sweep && <Sweep />}
      </View>
      {children}
    </View>
  );
}

interface ScreenProps {
  children: ReactNode;
  /** Height of the glittered strip at the top. 0 for none. */
  sparkle?: number;
}

/** The ground of every screen: light pink in light mode, deep berry in dark. */
export function Screen({ children, sparkle = 160 }: ScreenProps) {
  const { colors } = useTheme();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View style={{ flex: 1, backgroundColor: colors.groundBottom }}>
      <LinearGradient colors={[colors.groundTop, colors.groundBottom]} style={StyleSheet.absoluteFill} />
      {sparkle > 0 && (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: sparkle }}>
          <Glitter tone="rose" opacity={0.7} duration="4s" />
          {/* The glitter thins out towards the bottom of the strip. */}
          <LinearGradient
            colors={[`${colors.groundTop}00`, colors.groundTop]}
            locations={[0.3, 1]}
            style={StyleSheet.absoluteFill}
          />
        </View>
      )}
      <Svg pointerEvents="none" width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={id} cx="0" cy="0" r="1.1" gradientTransform="scale(1 0.4545)">
            <Stop offset="0" stopColor={colors.groundGlow} stopOpacity="1" />
            <Stop offset="0.65" stopColor={colors.groundGlow} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
      {children}
    </View>
  );
}

interface BottomFadeProps {
  height?: number;
  /** How far down the fade turns solid, from 0 (at its top) to 1. Lower hides more of what scrolls under it. */
  solidFrom?: number;
}

/** Fades the list into the ground behind the floating tab bar or a fixed button. */
export function BottomFade({ height = 110, solidFrom = 0.7 }: BottomFadeProps) {
  const { colors } = useTheme();
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[`${colors.groundBottom}00`, colors.groundBottom]}
      locations={[0, solidFrom]}
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height }}
    />
  );
}
