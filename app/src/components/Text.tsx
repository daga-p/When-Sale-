import { Text as NativeText, type TextProps as NativeTextProps, type TextStyle } from 'react-native';
import { fonts, useTheme } from '@/theme';
import type { FontWeight } from '@/theme/tokens';

export interface TextProps extends NativeTextProps {
  weight?: FontWeight;
  size?: number;
  color?: string;
  /** Letter spacing in points. Headlines and discount numbers are set tight. */
  tracking?: number;
  lineHeight?: number;
  align?: TextStyle['textAlign'];
  /** Digits of equal width, for countdowns that tick. */
  tabular?: boolean;
  uppercase?: boolean;
}

/** All text in the app: Plus Jakarta Sans, ink by default. */
export function Text({
  weight = 'medium',
  size = 15,
  color,
  tracking,
  lineHeight,
  align,
  tabular,
  uppercase,
  style,
  maxFontSizeMultiplier = 1.3,
  ...rest
}: TextProps) {
  const { colors } = useTheme();
  return (
    <NativeText
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      {...rest}
      style={[
        {
          fontFamily: fonts[weight],
          fontSize: size,
          color: color ?? colors.ink,
          letterSpacing: tracking,
          lineHeight,
          textAlign: align,
          fontVariant: tabular ? ['tabular-nums'] : undefined,
          textTransform: uppercase ? 'uppercase' : undefined,
        },
        style,
      ]}
    />
  );
}
