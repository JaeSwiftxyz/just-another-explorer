export type ThemeStyle = 'neo' | 'glass' | 'linear';
export type ThemeMode = 'light' | 'dark';

export interface ThemeState {
  style: ThemeStyle;
  mode: ThemeMode;
}

export const STYLE_KEY = 'sx-style';
export const MODE_KEY = 'sx-mode';

export function resolveStyle(stored: string | null): ThemeStyle {
  return stored === 'glass' || stored === 'linear' ? stored : 'neo';
}

export function resolveMode(stored: string | null): ThemeMode {
  return stored === 'light' ? 'light' : 'dark';
}

export function nextMode(mode: ThemeMode): ThemeMode {
  return mode === 'light' ? 'dark' : 'light';
}

export function readStoredTheme(storage: Pick<Storage, 'getItem'> | null): ThemeState {
  if (!storage) return { style: 'neo', mode: 'dark' };
  try {
    return { style: resolveStyle(storage.getItem(STYLE_KEY)), mode: resolveMode(storage.getItem(MODE_KEY)) };
  } catch {
    return { style: 'neo', mode: 'dark' };
  }
}

export function storeTheme(storage: Pick<Storage, 'setItem'> | null, theme: ThemeState): void {
  if (!storage) return;
  try {
    storage.setItem(STYLE_KEY, theme.style);
    storage.setItem(MODE_KEY, theme.mode);
  } catch {
    // storage blocked: the theme still applies for this page view
  }
}
