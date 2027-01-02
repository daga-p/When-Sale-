import type { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** The app's line icons, drawn on a 24 point grid with round caps. */
const ICONS = {
  search: (
    <>
      <Circle cx="11" cy="11" r="6.5" />
      <Path d="M20 20l-4.2-4.2" />
    </>
  ),
  bell: (
    <>
      <Path d="M6.5 16.5v-5.2a5.5 5.5 0 0111 0v5.2l1.5 1.8h-14l1.5-1.8z" />
      <Path d="M10 20.8a2.1 2.1 0 004 0" />
    </>
  ),
  bellOff: (
    <>
      <Path d="M6.5 16.5v-5.2a5.5 5.5 0 0111 0v5.2l1.5 1.8h-14l1.5-1.8z" />
      <Path d="M10 20.8a2.1 2.1 0 004 0" />
      <Path d="M4.5 4l15 16" />
    </>
  ),
  calendar: (
    <>
      <Rect x="4" y="5.5" width="16" height="14.5" rx="3.5" />
      <Path d="M4 10.5h16" />
      <Path d="M8.5 3.5v4" />
      <Path d="M15.5 3.5v4" />
    </>
  ),
  bag: (
    <>
      <Path d="M5.5 8.5h13l-1 11.5h-11l-1-11.5z" />
      <Path d="M9 8.5V7.5a3 3 0 016 0v1" />
    </>
  ),
  sliders: (
    <>
      <Path d="M4 7h9M19 7h1M4 17h3M13 17h7" />
      <Circle cx="16" cy="7" r="2.6" />
      <Circle cx="10" cy="17" r="2.6" />
    </>
  ),
  heart: <Path d="M12 19.5s-7-4.3-7-9.6a3.9 3.9 0 017-2.4 3.9 3.9 0 017 2.4c0 5.3-7 9.6-7 9.6z" />,
  back: <Path d="M15 5l-7 7 7 7" />,
  chevronRight: <Path d="M9 5l7 7-7 7" />,
  chevronDown: <Path d="M6 9l6 6 6-6" />,
  arrow: (
    <>
      <Path d="M5 12h14" />
      <Path d="M13.5 6.5L19 12l-5.5 5.5" />
    </>
  ),
  copy: (
    <>
      <Rect x="9" y="9" width="10.5" height="10.5" rx="2.5" />
      <Path d="M5.5 14.5V6a1.5 1.5 0 011.5-1.5h7.5" />
    </>
  ),
  clock: (
    <>
      <Circle cx="12" cy="12" r="8" />
      <Path d="M12 7.8V12l2.8 1.8" />
    </>
  ),
  share: (
    <>
      <Path d="M12 14.5V4" />
      <Path d="M8.2 7.6L12 4l3.8 3.6" />
      <Path d="M5.5 12.5v6.5h13v-6.5" />
    </>
  ),
  shield: (
    <>
      <Path d="M12 3.5l6.5 2.6v5c0 4.6-2.8 7.5-6.5 9.400-3.700-1.900-6.500-4.800-6.500-9.400v-5L12 3.500z" />
      <Path d="M9.2 12l2 2 3.6-4" />
    </>
  ),
  tag: (
    <>
      <Path d="M4 12.5V5.500A1.500 1.500 0 015.500 4h7l7.500 7.500-8.500 8.500L4 12.500z" />
      <Circle cx="8.5" cy="8.5" r="1.2" />
    </>
  ),
  plus: (
    <>
      <Path d="M12 5.5v13" />
      <Path d="M5.5 12h13" />
    </>
  ),
  check: <Path d="M5.5 12.5l4.5 4.5 8.500-9.500" />,
  close: (
    <>
      <Path d="M6.5 6.5l11 11" />
      <Path d="M17.5 6.5l-11 11" />
    </>
  ),
  sparkle: <Path d="M12 3c.5 5.6 3.4 8.5 9 9-5.600.5-8.500 3.400-9 9-.5-5.600-3.400-8.500-9-9 5.600-.5 8.500-3.400 9-9z" />,
  refresh: (
    <>
      <Path d="M19 12a7 7 0 11-2.400-5.300" />
      <Path d="M19.500 4.500v4.500h-4.500" />
    </>
  ),
  moon: <Path d="M20 14.5A8.5 8.5 0 019.5 4a8.500 8.500 0 1010.500 10.500z" />,
  fashion: (
    <>
      <Path d="M9 3v3.200c0 1.800-1.800 2.300-1.800 4.300L4 20.500h16l-3.200-10c0-2-1.800-2.500-1.800-4.300V3" />
      <Path d="M9 6.200c1 1.500 5 1.500 6 0" />
      <Path d="M7.3 10.500h9.400" />
    </>
  ),
  beauty: (
    <>
      <Path d="M8 14h8v6.500H8z" />
      <Path d="M9.3 9.500h5.400V14H9.300z" />
      <Path d="M10.3 9.500V5.800L13.700 3.500v6" />
    </>
  ),
  jewellery: (
    <>
      <Path d="M4 9.500L7.500 4.500h9L20 9.500 12 20 4 9.500z" />
      <Path d="M4 9.500h16" />
      <Path d="M9 4.500l3 5 3-5" />
      <Path d="M12 9.500V20" />
    </>
  ),
  globe: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9s1.3-6.4 3.800-9z" />
    </>
  ),
  speech: <Path d="M4 5h16v11H10l-5 4v-4H4z" />,
  grid: (
    <>
      <Rect x="4" y="4" width="7" height="7" rx="2" />
      <Rect x="13" y="4" width="7" height="7" rx="2" />
      <Rect x="4" y="13" width="7" height="7" rx="2" />
      <Rect x="13" y="13" width="7" height="7" rx="2" />
    </>
  ),
  bolt: <Path d="M13 3.500L5.500 13.500H11l-1 7 7.500-10H12l1-7z" />,
  accessories: (
    <>
      <Path d="M4.500 9.500h15L18 20H6L4.500 9.500z" />
      <Path d="M8.500 9.500V8a3.500 3.500 0 017 0v1.500" />
      <Path d="M10.500 13.500h3" />
    </>
  ),
  // A table lamp, for the home category. A house would read as a "home" tab.
  home: (
    <>
      <Path d="M8.500 4h7l3 8.500h-13L8.500 4z" />
      <Path d="M12 12.500V20" />
      <Path d="M8.500 20h7" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;

interface IconProps {
  name: IconName;
  size?: number;
  color: string;
  strokeWidth?: number;
  /** Fills the shape, for a saved heart or a reminder that is on. */
  fill?: string;
}

export function Icon({ name, size = 20, color, strokeWidth = 1.9, fill = 'none' }: IconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {ICONS[name]}
    </Svg>
  );
}

const STAR = 'M12 0C12.7 7.4 16.6 11.3 24 12 16.6 12.7 12.7 16.6 12 24 11.3 16.6 7.4 12.7 0 12 7.4 11.3 11.3 7.4 12 0Z';

/** The four-point sparkle, filled. */
export function Star({ size = 14, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d={STAR} fill={color} />
    </Svg>
  );
}
