import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { nextMode, readStoredTheme, storeTheme, type ThemeMode, type ThemeState, type ThemeStyle } from './lib/theme';

// merely reading window.localStorage throws when cookies are blocked
function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const ThemeContext = createContext<{
  style: ThemeStyle;
  mode: ThemeMode;
  setStyle: (style: ThemeStyle) => void;
  toggleMode: () => void;
}>({ style: 'neo', mode: 'dark', setStyle: () => {}, toggleMode: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeState>(() => readStoredTheme(storage()));

  useEffect(() => {
    document.documentElement.dataset.style = theme.style;
    document.documentElement.dataset.mode = theme.mode;
    storeTheme(storage(), theme);
  }, [theme]);

  const value = {
    style: theme.style,
    mode: theme.mode,
    setStyle: (style: ThemeStyle) => setTheme((t) => ({ ...t, style })),
    toggleMode: () => setTheme((t) => ({ ...t, mode: nextMode(t.mode) })),
  };

  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export const useTheme = () => useContext(ThemeContext);
