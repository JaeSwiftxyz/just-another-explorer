import html from '../../index.html?raw';
import { describe, expect, it, vi } from 'vitest';
import { nextMode, readStoredTheme, resolveMode, resolveStyle, storeTheme, MODE_KEY, STYLE_KEY, STYLES } from './theme';

describe('theme', () => {
  it('defaults to neumorphic dark', () => {
    expect(resolveStyle(null)).toBe('neo');
    expect(resolveStyle('glass')).toBe('glass');
    expect(resolveStyle('linear')).toBe('linear');
    expect(resolveStyle('weird')).toBe('neo');
    expect(resolveStyle('toString')).toBe('neo');
    for (const style of Object.keys(STYLES)) {
      expect(resolveStyle(style)).toBe(style);
      if (style !== 'neo') expect(html).toMatch(new RegExp(`[(|]${style}[|)]`));
    }
    expect(resolveMode(null)).toBe('dark');
    expect(resolveMode('light')).toBe('light');
    // the old key was written on every first visit, so it says nothing about what the reader chose
    expect(MODE_KEY).not.toBe('sx-theme');
    expect(resolveMode('weird')).toBe('dark');
    expect(nextMode('light')).toBe('dark');
    expect(nextMode('dark')).toBe('light');
  });

  it('reads and writes storage safely', () => {
    expect(readStoredTheme(null)).toEqual({ style: 'neo', mode: 'dark' });
    expect(readStoredTheme({ getItem: (key) => (key === STYLE_KEY ? 'glass' : key === MODE_KEY ? 'dark' : null) })).toEqual({
      style: 'glass',
      mode: 'dark',
    });
    expect(readStoredTheme({ getItem: () => { throw new Error('blocked'); } })).toEqual({ style: 'neo', mode: 'dark' });
    const fake = { setItem: vi.fn() };
    storeTheme(fake, { style: 'linear', mode: 'dark' });
    expect(fake.setItem).toHaveBeenCalledWith(STYLE_KEY, 'linear');
    expect(fake.setItem).toHaveBeenCalledWith(MODE_KEY, 'dark');
    expect(() => storeTheme({ setItem: () => { throw new Error('blocked'); } }, { style: 'neo', mode: 'light' })).not.toThrow();
  });
});
