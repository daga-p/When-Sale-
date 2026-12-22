import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { floaty, glint, holoSlide, ping, sweep, twinkle, useMotion } from '@/lib/motion';
import { brand } from '@/theme';
import { Star } from './Icon';

type Seconds = `${number}s`;

const TILES: Record<'light' | 'rose', [ImageSourcePropType, ImageSourcePropType]> = {
  // White and warm specks, for hot pink surfaces.
  light: [require('@/assets/glitter/light-a.png'), require('@/assets/glitter/light-b.png')],
  // Pink specks, for the light ground.
  rose: [require('@/assets/glitter/rose-a.png'), require('@/assets/glitter/rose-b.png')],
};

interface Layer {
  tile: 0 | 1;
  size: number;
  x: number;
  y: number;
  delay: Seconds;
}

const TWO_LAYERS: Layer[] = [
  { tile: 0, size: 300, x: 0, y: 0, delay: '0s' },
  { tile: 1, size: 300, x: 130, y: 90, delay: '-1.6s' },
];
const FOUR_LAYERS: Layer[] = [
  ...TWO_LAYERS,
  { tile: 0, size: 190, x: 40, y: 110, delay: '-0.9s' },
  { tile: 1, size: 230, x: 10, y: 30, delay: '-2.7s' },
];

interface GlitterProps {
  tone?: 'light' | 'rose';
  /** Four layers at mixed sizes for the richest surfaces, two for the rest. */
  dense?: boolean;
  opacity?: number;
  /** How long one glint takes. The ground's glitter breathes more slowly. */
  duration?: Seconds;
}

/**
 * Glitter that catches the light: tiled specks in layers that fade in and out
 * of step with each other.
 */
export function Glitter({ tone = 'light', dense = false, opacity = 1, duration = '3.2s' }: GlitterProps) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  const moving = useMotion();
  const layers = dense ? FOUR_LAYERS : TWO_LAYERS;

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { opacity, overflow: 'hidden' }]}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (width !== box.width || height !== box.height) setBox({ width, height });
      }}
    >
      {box.width > 0 &&
        layers.map((layer, index) => {
          const tiles = [];
          const startX = (layer.x % layer.size) - (layer.x > 0 ? layer.size : 0);
          const startY = (layer.y % layer.size) - (layer.y > 0 ? layer.size : 0);
          for (let top = startY; top < box.height; top += layer.size) {
            for (let left = startX; left < box.width; left += layer.size) {
              tiles.push(
                <Image
                  key={`${left}:${top}`}
                  source={TILES[tone][layer.tile]}
                  style={{ position: 'absolute', left, top, width: layer.size, height: layer.size }}
                />,
              );
            }
          }
          return (
            <Animated.View
              key={index}
              style={[
                StyleSheet.absoluteFill,
                moving
                  ? {
                      animationName: glint,
                      animationDuration: duration,
                      animationDelay: layer.delay,
                      animationTimingFunction: 'ease-in-out',
                      animationIterationCount: 'infinite',
                    }
                  : { opacity: 0.7 },
              ]}
            >
              {tiles}
            </Animated.View>
          );
        })}
    </View>
  );
}

interface TwinkleProps {
  left?: number;
  /** Measured from the right edge instead, so a star keeps its place on wider phones. */
  right?: number;
  top: number;
  size: number;
  /** Seconds into the cycle, so neighbouring stars do not blink together. */
  phase?: number;
  color?: string;
}

/** A four-point star that twinkles. */
export function Twinkle({ left, right, top, size, phase = 0, color = brand.white }: TwinkleProps) {
  const moving = useMotion();
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: 'absolute', left, right, top, width: size, height: size },
        moving && {
          animationName: twinkle,
          animationDuration: '2.6s',
          animationDelay: `${-phase}s`,
          animationTimingFunction: 'ease-in-out',
          animationIterationCount: 'infinite',
        },
      ]}
    >
      <Star size={size} color={color} />
    </Animated.View>
  );
}

interface SweepProps {
  /** Where the band rests, as a share of the surface's width. */
  left?: `${number}%`;
  width?: `${number}%`;
  strength?: number;
}

/** A band of light that crosses a surface every few seconds. */
export function Sweep({ left = '72%', width = '18%', strength = 0.2 }: SweepProps) {
  const moving = useMotion();
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: 'absolute', top: '-10%', bottom: '-10%', left, width, transform: [{ skewX: '-20deg' }] },
        moving && {
          animationName: sweep,
          animationDuration: '3.8s',
          animationTimingFunction: 'ease-in-out',
          animationIterationCount: 'infinite',
        },
      ]}
    >
      <LinearGradient
        colors={['rgba(255,255,255,0)', `rgba(255,255,255,${strength})`, 'rgba(255,255,255,0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

/** Lets a card drift up and down, slowly. */
export function Floaty({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const moving = useMotion();
  return (
    <Animated.View
      style={[
        style,
        moving && {
          animationName: floaty,
          animationDuration: '5s',
          animationTimingFunction: 'ease-in-out',
          animationIterationCount: 'infinite',
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** The pulsing dot that means a sale is live right now. */
export function LiveDot({ size = 7 }: { size?: number }) {
  const moving = useMotion();
  const dot: ViewStyle = { position: 'absolute', width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={{ width: size, height: size }}>
      {moving && (
        <Animated.View
          style={[
            dot,
            { backgroundColor: brand.hotPink },
            {
              animationName: ping,
              animationDuration: '1.8s',
              animationTimingFunction: 'ease-out',
              animationIterationCount: 'infinite',
            },
          ]}
        />
      )}
      <View style={[dot, { backgroundColor: brand.action }]} />
    </View>
  );
}

const [holoA, holoB, holoC, holoD] = brand.holo;
const HOLO = [holoA, holoB, holoC, holoD, holoA, holoB, holoC, holoD, holoA] as const;

/** The holographic shimmer. Used on promo codes and nowhere else. */
export function Holo() {
  const moving = useMotion();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      <Animated.View
        style={[
          { position: 'absolute', top: 0, bottom: 0, left: 0, width: '400%' },
          moving && {
            animationName: holoSlide,
            animationDuration: '6s',
            animationTimingFunction: 'linear',
            animationIterationCount: 'infinite',
          },
        ]}
      >
        <LinearGradient colors={HOLO} start={{ x: 0, y: 0.35 }} end={{ x: 1, y: 0.65 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </View>
  );
}
