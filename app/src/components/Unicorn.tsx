import type { ReactNode } from 'react';
import { Image, View, type ImageStyle, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme';
import { Floaty } from './Sparkle';
import { Text } from './Text';

/** The peeking picture is the logo's unicorn from the chest up, with a pink glow behind it: 290 by 292 in the logo's own units. */
const PEEK_HEIGHT = 292 / 290;
/** How much of that picture shows above an edge: horn, ear, mane and the closed eye. The muzzle stays behind. */
const PEEK_SHOWN = 0.79;
/** The whole unicorn, with room for its soft shadow: 492 by 486. */
const WHOLE_HEIGHT = 486 / 492;

/** How far the unicorn stands above the edge it looks over, for a given width. */
export function peekRise(size: number): number {
  return Math.round(size * PEEK_HEIGHT * PEEK_SHOWN);
}

interface PeekProps {
  /** The unicorn's width. */
  size?: number;
  /** How far in from the right edge of what it hides behind. */
  right?: number;
  style?: ViewStyle;
}

/**
 * The unicorn's head and horn, to be drawn before a card so that the card
 * covers the rest. It bobs gently, and stands still with Reduce Motion.
 * Decoration only: screen readers skip it.
 */
export function UnicornPeek({ size = 96, right = 22, style }: PeekProps) {
  return (
    <Floaty style={{ position: 'absolute', right, top: 0, width: size, height: size * PEEK_HEIGHT, ...style }}>
      <Image
        accessible={false}
        aria-hidden
        source={require('@/assets/images/unicorn-peek.png')}
        style={{ width: size, height: size * PEEK_HEIGHT }}
      />
    </Floaty>
  );
}

interface PeekingProps extends PeekProps {
  /** A short line beside the unicorn that says what the card is. */
  label?: string;
  children: ReactNode;
}

/** A card with the unicorn looking over its top edge. Leaves the room the unicorn needs above the card. */
export function Peeking({ size = 96, right = 22, label, children }: PeekingProps) {
  const { colors } = useTheme();
  const rise = peekRise(size);
  return (
    <View style={{ paddingTop: rise }}>
      <UnicornPeek size={size} right={right} />
      {label && (
        <Text
          weight="extrabold"
          size={12}
          tracking={1}
          uppercase
          color={colors.deepPink}
          numberOfLines={1}
          style={{ position: 'absolute', left: 6, right: right + size + 8, top: rise - 25 }}
        >
          {label}
        </Text>
      )}
      {children}
    </View>
  );
}

/** The whole unicorn, for empty states. */
export function Unicorn({ size, style }: { size: number; style?: ImageStyle }) {
  return (
    <Image
      accessible={false}
      aria-hidden
      source={require('@/assets/images/unicorn.png')}
      style={[{ width: size, height: size * WHOLE_HEIGHT }, style]}
    />
  );
}
