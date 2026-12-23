import type { ThemeStyle } from '../lib/theme';
import { useTheme } from '../theme';

const STYLE_OPTIONS: [ThemeStyle, string][] = [
  ['neo', 'Neumorphic'],
  ['glass', 'Soft Glass'],
  ['linear', 'Linear Beam'],
];

export default function ThemeControls() {
  const { style, mode, setStyle, toggleMode } = useTheme();
  return (
    <div className="theme-controls">
      <label className="sr-only" htmlFor="theme-style">
        Theme style
      </label>
      <select
        id="theme-style"
        className="theme-select"
        value={style}
        onChange={(event) => setStyle(event.target.value as ThemeStyle)}
      >
        {STYLE_OPTIONS.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="button icon"
        aria-label={mode === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
        onClick={toggleMode}
      >
        {mode === 'light' ? (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" />
          </svg>
        )}
      </button>
    </div>
  );
}
