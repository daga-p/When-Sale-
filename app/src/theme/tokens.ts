/**
 * The approved "Pink, bold, sparkly" look (version 3), as values.
 * Light pink is the ground of every screen. Hot pink means live or act now.
 * Ink is used in small doses.
 */
export interface Palette {
  /** The ground gradient of every screen, top to bottom. */
  groundTop: string;
  groundBottom: string;
  /** The soft glow in the top left corner of the ground. */
  groundGlow: string;
  card: string;
  /** Soft tiles, chips and unselected controls. */
  blush: string;
  hairline: string;
  ink: string;
  /** Text on an ink surface. */
  onInk: string;
  secondary: string;
  /** Links and small pink text. */
  deepPink: string;
  /** Discount numbers on cards. */
  numeral: string;
  /** The filter chip that is selected. */
  chipSelected: string;
  chipSelectedText: string;
  /** Round top buttons and unselected filter chips. */
  control: string;
  toggleOff: string;
  shadow: string;
  shadowStrong: string;
  glass: string;
  glassBorder: string;
}

export const light: Palette = {
  groundTop: '#FFD8E8',
  groundBottom: '#FFC7DE',
  groundGlow: '#FFE9F2',
  card: '#FFFFFF',
  blush: '#FFEAF3',
  hairline: '#FFE0EC',
  ink: '#1D0914',
  onInk: '#FFFFFF',
  secondary: '#6E3A55',
  deepPink: '#B8005F',
  numeral: '#E0057A',
  chipSelected: '#1D0914',
  chipSelectedText: '#FFFFFF',
  control: '#FFFFFF',
  toggleOff: '#E9C9D8',
  shadow: 'rgba(184,0,95,0.10)',
  shadowStrong: 'rgba(184,0,95,0.20)',
  glass: 'rgba(255,255,255,0.6)',
  glassBorder: 'rgba(255,255,255,0.75)',
};

/** Dark mode keeps the hot pink surfaces and swaps the ground for deep berry. */
export const dark: Palette = {
  groundTop: '#1F0A16',
  groundBottom: '#160610',
  groundGlow: '#40112C',
  card: '#321325',
  blush: 'rgba(255,92,168,0.18)',
  hairline: 'rgba(255,255,255,0.09)',
  ink: '#FFF1F7',
  onInk: '#1D0914',
  secondary: '#E3B5CB',
  deepPink: '#FF8FC0',
  numeral: '#FF5CA8',
  chipSelected: '#FFFFFF',
  chipSelectedText: '#1D0914',
  control: '#321325',
  toggleOff: 'rgba(255,255,255,0.22)',
  shadow: 'rgba(0,0,0,0.35)',
  shadowStrong: 'rgba(0,0,0,0.45)',
  glass: 'rgba(58,22,43,0.72)',
  glassBorder: 'rgba(255,255,255,0.14)',
};

/** Colours that are the same in light and dark mode. */
export const brand = {
  hotPink: '#FF2E8F',
  action: '#E0057A',
  deep: '#B8005F',
  bubblegum: '#FF9CC5',
  lilac: '#EBDDFF',
  lilacInk: '#4B2A80',
  white: '#FFFFFF',
  ink: '#1D0914',
  secondary: '#6E3A55',
  blush: '#FFEAF3',
  /** The glitter surface: a diagonal gradient with a light bloom in the top right corner. */
  surface: ['#E8087F', '#DB0478', '#BE0067'] as const,
  surfaceBloom: '#FF86BD',
  /** The main button, top to bottom. */
  button: ['#E3067C', '#CC006E'] as const,
  /** The second, lighter glitter card. */
  candy: ['#FFB0D0', '#FF8FBE'] as const,
  holo: ['#FFD0E6', '#E6CCFF', '#CFE6FF', '#FFEBCF', '#FFD0E6', '#E6CCFF', '#CFE6FF'] as const,
} as const;

export const fonts = {
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

export type FontWeight = keyof typeof fonts;

/** The five tints a shop’s initial can sit on, when its logo cannot be shown. */
export const avatarTints = [
  { background: '#1D0914', text: '#FFFFFF' },
  { background: '#E0057A', text: '#FFFFFF' },
  { background: '#FFEAF3', text: '#B8005F' },
  { background: '#EBDDFF', text: '#4B2A80' },
  { background: '#FFC1DA', text: '#1D0914' },
] as const;

/**
 * The one set of sizes, as DESIGN.md lists them. New and changed screens use
 * these steps and nothing between them.
 */
export const sizes = {
  /** Tab names, chip text, small notes. */
  caption: 12,
  /** Supporting lines, dates, counts. */
  small: 13,
  /** Running text, row titles. */
  body: 15,
  /** Card titles, shop names on large cards. */
  lead: 17,
  /** Section headings. */
  heading: 20,
  /** Screen messages, empty states. */
  title: 28,
  /** Today, Calendar, Shops, Saved. */
  screen: 42,
} as const;

/** Discount figures have their own sizes: in a row, on a tile, on the large card. */
export const figure = { row: 22, tile: 28, card: 54 } as const;

/** Corners: inside a card, on controls, on cards. Pills and round buttons are fully round. */
export const radius = { inner: 14, control: 22, card: 28 } as const;

/** Anything tappable is drawn at least this high. */
export const TAP = 44;

/** A shop's tile on Today, and the large card over the tiles, are this high at the least. */
export const TILE_HEIGHT = 150;
