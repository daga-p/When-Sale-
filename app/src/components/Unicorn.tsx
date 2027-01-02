import type { ReactNode } from 'react';
import { Image, View, type ImageSourcePropType, type ImageStyle, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import type { Discount } from '@whensale/core';
import { blink, floaty, hop, useMotion } from '@/lib/motion';
import { brand, useTheme } from '@/theme';
import { Floaty, Glitter, Twinkle } from './Sparkle';
import { PinkFill } from './Surface';
import { Text } from './Text';

/** The peeking picture is the logo's unicorn from the chest up: 372 by 314 in the logo's own units. */
const PEEK_HEIGHT = 314 / 372;
/** How much of that picture shows above an edge: the whole head with its smile, the mane and the start of the back. */
const PEEK_SHOWN = 0.834;
/** The whole unicorn, with room for its soft shadow: 492 by 486. */
const WHOLE_HEIGHT = 486 / 492;

/**
 * The unicorn's three faces. Dreamy is the logo's own, eyes closed. Awake has
 * its eyes open and blinks. Excited has a star in its eye, laughs and hops.
 */
export type Mood = 'dreamy' | 'awake' | 'excited';

/** A discount of half or more is a big one, and the unicorn shows it. */
const BIG_SALE = 50;

/** The face that fits an offer: excited for a big sale, awake for any other. */
export function moodFor(discount: Discount | null): Mood {
  return discount?.kind === 'percent' && discount.value >= BIG_SALE ? 'excited' : 'awake';
}

const WHOLE: Record<Mood, ImageSourcePropType> = {
  dreamy: require('@/assets/images/unicorn.png'),
  awake: require('@/assets/images/unicorn-awake.png'),
  excited: require('@/assets/images/unicorn-excited.png'),
};
const PEEK: Record<Mood, ImageSourcePropType> = {
  dreamy: require('@/assets/images/unicorn-peek.png'),
  awake: require('@/assets/images/unicorn-peek-awake.png'),
  excited: require('@/assets/images/unicorn-peek-excited.png'),
};

interface FaceProps {
  mood: Mood;
  /** One picture per mood, all the same size. */
  pictures: Record<Mood, ImageSourcePropType>;
  width: number;
  height: number;
  style?: ViewStyle;
}

/** The unicorn's picture. When awake it blinks: the closed-eye picture covers it for a moment. */
function Face({ mood, pictures, width, height, style }: FaceProps) {
  const moving = useMotion();
  const box = { width, height };
  if (mood !== 'awake' || !moving) {
    return <Image accessible={false} aria-hidden source={pictures[mood]} style={[box, style as ImageStyle]} />;
  }
  return (
    <View style={[box, style]}>
      <Image accessible={false} aria-hidden source={pictures.awake} style={box} />
      <Animated.View
        style={[
          { position: 'absolute', left: 0, top: 0, opacity: 0 },
          {
            animationName: blink,
            animationDuration: '4.6s',
            animationTimingFunction: 'linear',
            animationIterationCount: 'infinite',
          },
        ]}
      >
        <Image accessible={false} aria-hidden source={pictures.dreamy} style={box} />
      </Animated.View>
    </View>
  );
}

/** Drifts like every floating thing in the app, or hops when the unicorn is excited. */
function Lively({ mood, style, children }: { mood: Mood; style?: ViewStyle; children: ReactNode }) {
  const moving = useMotion();
  const excited = mood === 'excited';
  return (
    <Animated.View
      style={[
        style,
        moving && {
          animationName: excited ? hop : floaty,
          animationDuration: excited ? '2.8s' : '5s',
          animationTimingFunction: 'ease-in-out',
          animationIterationCount: 'infinite',
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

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
  mood?: Mood;
  style?: ViewStyle;
}

/**
 * The unicorn's head and horn, to be drawn before a card so that the card
 * covers the rest. It bobs gently, and stands still with Reduce Motion.
 * Decoration only: screen readers skip it.
 */
export function UnicornPeek({ size = 136, right = 14, glow = true, mood = 'dreamy', style }: PeekProps) {
  const { colors } = useTheme();
  const height = size * PEEK_HEIGHT;
  // Stars that twinkle around the horn and the mane. On the pale ground they are pink, so they show.
  const star = glow ? colors.deepPink : brand.white;
  return (
    <Lively mood={mood} style={{ position: 'absolute', right, top: 0, width: size, height, ...style }}>
      {/* Glitter dust in the air around it. */}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: -size * 0.12, top: -size * 0.08, width: size * 1.2, height: height * 0.92 }}
      >
        <Glitter tone={glow ? 'rose' : 'light'} opacity={0.9} duration="2.4s" />
      </View>
      {glow && (
        <Image
          accessible={false}
          aria-hidden
          source={require('@/assets/images/unicorn-halo.png')}
          style={{ position: 'absolute', left: 0, top: 0, width: size, height }}
        />
      )}
      <Face mood={mood} pictures={PEEK} width={size} height={height} />
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: size, height }}>
        <Twinkle left={size * 0.79} top={size * 0.0} size={size * 0.13} phase={0.2} color={brand.white} />
        <Twinkle left={size * 0.9} top={size * 0.2} size={size * 0.085} phase={1.4} color={star} />
        <Twinkle left={size * 0.55} top={size * 0.03} size={size * 0.095} phase={0.9} color={star} />
        <Twinkle left={size * 0.28} top={size * 0.18} size={size * 0.12} phase={1.9} color={star} />
        <Twinkle left={size * 0.4} top={size * 0.45} size={size * 0.07} phase={0.6} color={brand.white} />
        <Twinkle left={size * 0.1} top={size * 0.48} size={size * 0.08} phase={2.3} color={star} />
        <Twinkle left={size * 0.93} top={size * 0.5} size={size * 0.07} phase={1.1} color={star} />
      </View>
    </Lively>
  );
}

interface PeekingProps extends PeekProps {
  /** The day in a figure, beside the unicorn: "62 offers". */
  count?: string;
  /** What the figure counts: "at your 14 shops today". */
  detail?: string;
  children: ReactNode;
}

/**
 * A card with the unicorn looking over its top edge. Leaves the room the
 * unicorn needs above the card, and that room says how much is on today.
 */
export function Peeking({ size = 136, right = 14, mood, count, detail, children }: PeekingProps) {
  const { colors } = useTheme();
  const rise = peekRise(size);
  return (
    <View style={{ paddingTop: rise }}>
      <UnicornPeek size={size} right={right} mood={mood} />
      {(count || detail) && (
        // The picture's left third is empty, so the lines may run under it.
        <View
          style={{ position: 'absolute', left: 6, right: right + size * 0.72, top: 0, height: rise - 10, justifyContent: 'flex-end' }}
        >
          {count && (
            <Text accessibilityRole="header" weight="extrabold" size={20} tracking={-0.6} numberOfLines={1} adjustsFontSizeToFit>
              {count}
            </Text>
          )}
          {detail && (
            <Text weight="semibold" size={13} lineHeight={17} color={colors.secondary} numberOfLines={2}>
              {detail}
            </Text>
          )}
        </View>
      )}
      {children}
    </View>
  );
}

interface SpotProps {
  /** The pink ball's width. The unicorn stands a little wider. */
  size: number;
  mood?: Mood;
}

/**
 * The unicorn in a small glitter ball, for a slot that would otherwise stay
 * empty, such as the place beside a single tile. Decoration only.
 */
export function UnicornSpot({ size, mood = 'awake' }: SpotProps) {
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
        <Unicorn size={size * 0.94} mood={mood} style={{ position: 'absolute', left: size * 0.02, top: size * 0.08 }} />
        <Twinkle left={size * 0.8} top={size * 0.1} size={size * 0.1} phase={0.2} />
        <Twinkle left={size * 0.14} top={size * 0.2} size={size * 0.08} phase={1.2} />
        <Twinkle left={size * 0.42} top={size * 0.02} size={size * 0.06} phase={2} />
      </Floaty>
      <Twinkle left={0} top={size * 0.1} size={size * 0.13} phase={0.4} color={brand.hotPink} />
      <Twinkle right={0} top={size * 0.22} size={size * 0.17} phase={1.5} color={brand.hotPink} />
      <Twinkle left={size * 0.02} top={size * 0.78} size={size * 0.09} phase={0.9} color={brand.hotPink} />
      <Twinkle right={size * 0.06} top={size * 0.84} size={size * 0.11} phase={2.1} color={brand.hotPink} />
    </View>
  );
}

/** The whole unicorn, for empty states. Dreamy unless told otherwise. */
export function Unicorn({ size, mood = 'dreamy', style }: { size: number; mood?: Mood; style?: ViewStyle }) {
  return <Face mood={mood} pictures={WHOLE} width={size} height={size * WHOLE_HEIGHT} style={style} />;
}
