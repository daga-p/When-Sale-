import { useReducedMotion } from 'react-native-reanimated';
import type { CSSAnimationKeyframes } from 'react-native-reanimated';

/**
 * The sparkle system's motion. Every effect is decoration, so all of it stops
 * when Reduce Motion is on.
 */
export function useMotion(): boolean {
  return !useReducedMotion();
}

export const twinkle: CSSAnimationKeyframes = {
  '0%': { opacity: 1, transform: [{ scale: 1 }, { rotate: '0deg' }] },
  '50%': { opacity: 0.2, transform: [{ scale: 0.45 }, { rotate: '35deg' }] },
  '100%': { opacity: 1, transform: [{ scale: 1 }, { rotate: '0deg' }] },
};

export const glint: CSSAnimationKeyframes = {
  '0%': { opacity: 0.15 },
  '50%': { opacity: 1 },
  '100%': { opacity: 0.15 },
};

export const sweep: CSSAnimationKeyframes = {
  '0%': { transform: [{ translateX: '-320%' }, { skewX: '-20deg' }] },
  '55%': { transform: [{ translateX: '240%' }, { skewX: '-20deg' }] },
  '100%': { transform: [{ translateX: '240%' }, { skewX: '-20deg' }] },
};

export const floaty: CSSAnimationKeyframes = {
  '0%': { transform: [{ translateY: 0 }] },
  '50%': { transform: [{ translateY: -8 }] },
  '100%': { transform: [{ translateY: 0 }] },
};

export const ping: CSSAnimationKeyframes = {
  '0%': { opacity: 0.7, transform: [{ scale: 1 }] },
  '100%': { opacity: 0, transform: [{ scale: 2.8 }] },
};

/** The holo strip is two periods wide, so sliding it by half loops without a seam. */
export const holoSlide: CSSAnimationKeyframes = {
  '0%': { transform: [{ translateX: '0%' }] },
  '100%': { transform: [{ translateX: '-50%' }] },
};

/** A blink: the closed-eye picture shows for a moment near the end of each cycle. */
export const blink: CSSAnimationKeyframes = {
  '0%': { opacity: 0 },
  '91%': { opacity: 0 },
  '93%': { opacity: 1 },
  '97%': { opacity: 1 },
  '100%': { opacity: 0 },
};

/** Two quick hops and a rest, for the unicorn when the sale is a big one. */
export const hop: CSSAnimationKeyframes = {
  '0%': { transform: [{ translateY: 0 }] },
  '8%': { transform: [{ translateY: -12 }] },
  '16%': { transform: [{ translateY: 0 }] },
  '24%': { transform: [{ translateY: -8 }] },
  '32%': { transform: [{ translateY: 0 }] },
  '100%': { transform: [{ translateY: 0 }] },
};

/** Placeholder shapes fade a little and come back while something loads. */
export const breathe: CSSAnimationKeyframes = {
  '0%': { opacity: 0.75 },
  '50%': { opacity: 0.4 },
  '100%': { opacity: 0.75 },
};
