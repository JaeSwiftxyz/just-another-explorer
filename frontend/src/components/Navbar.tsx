import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import SearchBox from './SearchBox';
import ThemeControls from './ThemeControls';
import WalletButton from './WalletButton';

export default function Navbar() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => {
    setOpen(false);
    setSearchOpen(false);
  }, [pathname]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      setSearchOpen((was) => !was);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    if (!searchOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSearchOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [searchOpen]);

  return (
    <header className="neu-raised nav">
      <Link to="/" className="brand">
        <span className="brand-mark" aria-hidden="true">
          J
        </span>
        Just Another Explorer
      </Link>
      <button
        type="button"
        className="neu-raised button menu"
        aria-expanded={open}
        aria-controls="nav-links"
        onClick={() => setOpen(!open)}
      >
        Menu
      </button>
      <nav id="nav-links" className={open ? 'links open' : 'links'} aria-label="Main">
        <NavLink to="/" end>
          Home
        </NavLink>
        <NavLink to="/swap">Swap</NavLink>
        <NavLink to="/network">Network</NavLink>
        <NavLink to="/watchlist">Watchlist</NavLink>
        <NavLink to="/learn">Learn</NavLink>
      </nav>
      {pathname !== '/' && (
        <button type="button" className="neu-raised neu-press nav-search" aria-label="Search Solana" title="Search (⌘K or Ctrl K)" onClick={() => setSearchOpen(true)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
        </button>
      )}
      <WalletButton />
      <ThemeControls />
      {searchOpen && (
        <div className="search-overlay" role="presentation" onClick={() => setSearchOpen(false)}>
          <div className="search-panel neu-raised" role="dialog" aria-modal="true" aria-label="Search Solana" onClick={(event) => event.stopPropagation()}>
            <SearchBox compact autoFocus />
            <button type="button" className="clear muted small search-close" onClick={() => setSearchOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
