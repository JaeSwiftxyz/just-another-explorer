import { AnimatePresence, MotionConfig } from 'motion/react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import AlertsAgain from './components/AlertsAgain';
import Navbar from './components/Navbar';
import PageTransition from './components/PageTransition';
import AddressPage from './pages/AddressPage';
import BlockPage from './pages/BlockPage';
import CheckPage from './pages/CheckPage';
import ComparePage from './pages/ComparePage';
import HomePage from './pages/HomePage';
import LearnPage from './pages/LearnPage';
import NetworkPage from './pages/NetworkPage';
import SearchPage from './pages/SearchPage';
import SwapPage from './pages/SwapPage';
import ValidatorPage from './pages/ValidatorPage';
import WatchlistPage from './pages/WatchlistPage';
import TokenPage from './pages/TokenPage';
import TxPage from './pages/TxPage';
import { ThemeProvider } from './theme';

function NotFound() {
  return (
    <PageTransition>
      <div className="neu-raised panel">
        <h1>Page not found</h1>
        <p>
          <Link to="/">Back to the search</Link>
        </p>
      </div>
    </PageTransition>
  );
}

function AppRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<HomePage />} />
        <Route path="/tx/:id" element={<TxPage />} />
        <Route path="/address/:id" element={<AddressPage />} />
        <Route path="/block/:slot" element={<BlockPage />} />
        <Route path="/swap" element={<SwapPage />} />
        <Route path="/network" element={<NetworkPage />} />
        <Route path="/token/:mint" element={<TokenPage />} />
        <Route path="/validator/:vote" element={<ValidatorPage />} />
        <Route path="/learn/:slug?" element={<LearnPage />} />
        <Route path="/watchlist" element={<WatchlistPage />} />
        <Route path="/check" element={<CheckPage />} />
        <Route path="/compare/:a?/:b?" element={<ComparePage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <div className="bg-fx" aria-hidden="true" />
      <MotionConfig reducedMotion="user">
        <BrowserRouter basename={window.location.pathname.startsWith('/explorer') ? '/explorer' : '/'}>
          <Navbar />
          <main className="shell">
            <AlertsAgain />
            <AppRoutes />
          </main>
          <footer className="foot">
            <nav className="foot-links" aria-label="Tools">
              <Link to="/check">Check before you sign</Link>
              <Link to="/compare">Compare wallets</Link>
              <Link to="/watchlist">Alerts</Link>
            </nav>
            Free, no account. Uses an RPC aggregator to find the fastest node at the time. <a href="https://jaeswift.xyz/">jaeswift.xyz</a>
          </footer>
        </BrowserRouter>
      </MotionConfig>
    </ThemeProvider>
  );
}
