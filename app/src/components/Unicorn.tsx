import type { ReactNode } from 'react';
import { Image, View, type ImageStyle, type ViewStyle } from 'react-native';
import { brand, useTheme } from '@/theme';
import { Floaty, Twinkle } from './Sparkle';
import { PinkFill } from './Surface';
import { Text } from './Text';

/** The peeking picture is the logo's unicorn from the chest up, with a pink glow behind it: 372 by 314 in the logo's own units. */
const PEEK_HEIGHT = 314 / 372;
/** How much of that picture shows above an edge: the whole head with its smile, the mane and the start of the back. */
const PEEK_SHOWN = 0.834;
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
  /** A pink glow behind it, so the white reads on a pale ground. Not needed on hot pink. */
  glow?: boolean;
  style?: ViewStyle;
}

/**
 * The unicorn's head and horn, to be drawn before a card so that the card
 * covers the rest. It bobs gently, and stands still with Reduce Motion.
 * Decoration only: screen readers skip it.
 */
export function UnicornPeek({ size = 136, right = 14, glow = true, style }: PeekProps) {
  return (
    <Floaty style={{ position: 'absolute', right, top: 0, width: size, height: size * PEEK_HEIGHT, ...style }}>
      <Image
        accessible={false}
        aria-hidden
        source={glow ? require('@/assets/images/unicorn-peek.png') : require('@/assets/images/unicorn-peek-plain.png')}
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
export function Peeking({ size = 136, right = 14, label, children }: PeekingProps) {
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
          // The picture's left third is empty, so the line may run under it.
          style={{ position: 'absolute', left: 6, right: right + size * 0.7, top: rise - 25 }}
        >
          {label}
        </Text>
      )}
      {children}
    </View>
  );
}

interface SpotProps {
  /** The pink ball's width. The unicorn stands a little wider. */
  size: number;
}

/**
 * The unicorn in a small glitter ball, for a slot that would otherwise stay
 * empty, such as the place beside a single tile. Decoration only.
 */
export function UnicornSpot({ size }: SpotProps) {
  return (
    <View pointerEvents="none" style={{ width: size * 1.3, height: size * 1.12, alignItems: 'center' }}>
      <Floaty
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          marginTop: size * 0.06,
          boxShadow: '0 16px 32px rgba(224,5,122,0.28), inset 0 2px 0 rgba(255,255,255,0.35)',
        }}
      >
        <View style={{ flex: 1, borderRadius: size / 2, overflow: 'hidden' }}>
          <PinkFill />
        </View>
        <Unicorn size={size * 0.94} style={{ position: 'absolute', left: size * 0.02, top: size * 0.08 }} />
      </Floaty>
      <Twinkle left={0} top={size * 0.1} size={size * 0.13} phase={0.4} color={brand.hotPink} />
      <Twinkle right={0} top={size * 0.22} size={size * 0.17} phase={1.5} color={brand.hotPink} />
      <Twinkle left={size * 0.02} top={size * 0.78} size={size * 0.09} phase={0.9} color={brand.hotPink} />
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
