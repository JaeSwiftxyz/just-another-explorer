import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import SearchBox from './SearchBox';
import ThemeControls from './ThemeControls';
import WalletButton from './WalletButton';

export default function Navbar() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  return (
    <header className="neu-raised nav">
      <Link to="/" className="brand">
        <span className="brand-mark" aria-hidden="true">
          S
        </span>
        Swift Explorer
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
      {pathname !== '/' && <SearchBox compact />}
      <WalletButton />
      <ThemeControls />
    </header>
  );
}
