import { createContext, use, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { useSettings } from '@/state/store';
import { dark, light, type Palette } from './tokens';

interface Theme {
  dark: boolean;
  colors: Palette;
}

const ThemeContext = createContext<Theme>({ dark: false, colors: light });

/** Follows the phone's appearance unless light or dark was chosen in Settings. */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const choice = useSettings((state) => state.appearance);
  const isDark = choice === 'system' ? system === 'dark' : choice === 'dark';
  return <ThemeContext value={{ dark: isDark, colors: isDark ? dark : light }}>{children}</ThemeContext>;
}

export function useTheme(): Theme {
  return use(ThemeContext);
}

export { brand, fonts, avatarTints, figure, radius, sizes, TAP, TILE_HEIGHT } from './tokens';
