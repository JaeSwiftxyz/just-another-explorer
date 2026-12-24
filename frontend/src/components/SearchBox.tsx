import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { searchTokens, type SearchResponse } from '../lib/api';
import { detectId } from '../lib/detect';
import { shortId } from '../lib/format';
import { addRecent, localStore } from '../lib/recent';
import TypedPlaceholder from './TypedPlaceholder';

type Suggestion = SearchResponse['tokens'][number];

export default function SearchBox({ compact = false, autoFocus = false }: { compact?: boolean; autoFocus?: boolean }) {
  const navigate = useNavigate();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(-1);

  // "/" focuses the search box unless the user is already typing somewhere
  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      event.preventDefault();
      inputRef.current?.focus();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // token autocomplete, debounced; stale answers are ignored
  useEffect(() => {
    if (value.trim().length < 2) {
      setSuggestions([]);
      setActive(-1);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      searchTokens(value.trim()).then(
        (res) => {
          if (!live) return;
          setSuggestions(res.tokens);
          setActive(-1);
          setOpen(res.tokens.length > 0);
        },
        () => {
          if (live) setSuggestions([]);
        },
      );
    }, 180);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [value]);

  function goToToken(mint: string) {
    addRecent(localStore(), { type: 'token', id: mint, label: suggestions.find((s) => s.mint === mint)?.symbol });
    setOpen(false);
    setValue('');
    navigate(`/token/${mint}`);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (open && active >= 0 && suggestions[active]) {
      goToToken(suggestions[active].mint);
      return;
    }
    const { type, id } = detectId(value);
    if (type !== 'unknown') addRecent(localStore(), { type, id });
    setOpen(false);
    setValue('');
    navigate(type === 'unknown' ? `/search?q=${encodeURIComponent(id)}` : `/${type}/${id}`);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((i) => (i + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <form className={compact ? 'search compact' : 'search'} role="search" onSubmit={submit}>
      <label htmlFor={inputId} className="sr-only">
        Signature, address, token mint or slot
      </label>
      <span className="search-field">
        <input
          ref={inputRef}
          autoFocus={autoFocus}
          id={inputId}
          name="q"
          type="text"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => {
            setFocused(true);
            if (suggestions.length > 0) setOpen(true);
          }}
          onBlur={() => setFocused(false)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
        {value === '' && !focused && <TypedPlaceholder />}
      </span>
      <button type="submit" className="neu-press button primary">
        Explain
      </button>
      {open && suggestions.length > 0 && (
        <ul className="search-suggestions neu-raised" role="listbox" aria-label="Token suggestions">
          {suggestions.map((token, i) => (
            <li key={token.mint} role="option" aria-selected={i === active}>
              <button
                type="button"
                className={i === active ? 'suggestion active' : 'suggestion'}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => goToToken(token.mint)}
              >
                {token.logo ? <img src={token.logo} alt="" width={20} height={20} className="token-logo" /> : <span className="monogram suggestion-mono" aria-hidden="true">{(token.symbol || '?').slice(0, 1)}</span>}
                <strong>{token.symbol}</strong>
                <span className="muted">{token.name}</span>
                <span className="muted mono">{shortId(token.mint)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
