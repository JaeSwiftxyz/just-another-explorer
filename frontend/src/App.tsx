import { AnimatePresence, MotionConfig } from 'motion/react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import AlertsAgain from './components/AlertsAgain';
import Navbar from './components/Navbar';
import PageTransition from './components/PageTransition';
import AddressPage from './pages/AddressPage';
import BlockPage from './pages/BlockPage';
import CardPage from './pages/CardPage';
import CityPage from './pages/CityPage';
import CheckPage from './pages/CheckPage';
import CleanPage from './pages/CleanPage';
import ComparePage from './pages/ComparePage';
import HackedPage from './pages/HackedPage';
import HistoryPage from './pages/HistoryPage';
import HomePage from './pages/HomePage';
import LapPage from './pages/LapPage';
import LearnPage from './pages/LearnPage';
import NetworkPage from './pages/NetworkPage';
import ReceiptPage from './pages/ReceiptPage';
import StocksPage from './pages/StocksPage';
import ScamPage from './pages/ScamPage';
import SearchPage from './pages/SearchPage';
import SwapPage from './pages/SwapPage';
import ValidatorPage from './pages/ValidatorPage';
import WatchlistPage from './pages/WatchlistPage';
import WhalesPage from './pages/WhalesPage';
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
        <Route path="/address/:id/history" element={<HistoryPage />} />
        <Route path="/address/:id/victory-lap" element={<LapPage mode="hype" />} />
        <Route path="/address/:id/walk-of-shame" element={<LapPage mode="roast" />} />
        <Route path="/block/:slot" element={<BlockPage />} />
        <Route path="/swap" element={<SwapPage />} />
        <Route path="/network" element={<NetworkPage />} />
        <Route path="/token/:mint" element={<TokenPage />} />
        <Route path="/validator/:vote" element={<ValidatorPage />} />
        <Route path="/learn/:slug?" element={<LearnPage />} />
        <Route path="/watchlist" element={<WatchlistPage />} />
        <Route path="/check" element={<CheckPage />} />
        <Route path="/compare/:a?/:b?" element={<ComparePage />} />
        <Route path="/city" element={<CityPage />} />
        <Route path="/card/:a?/:b?" element={<CardPage />} />
        <Route path="/scam-check/:id?" element={<ScamPage />} />
        <Route path="/clean/:id?" element={<CleanPage />} />
        <Route path="/hacked/:id?" element={<HackedPage />} />
        <Route path="/stocks" element={<StocksPage />} />
        <Route path="/whales" element={<WhalesPage />} />
        <Route path="/receipt/:id" element={<ReceiptPage />} />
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
              <Link to="/scam-check">Scam check</Link>
              <Link to="/check">Check before you sign</Link>
              <Link to="/clean">Clean my wallet</Link>
              <Link to="/hacked">I’ve been hacked</Link>
              <Link to="/whales">Whale feed</Link>
              <Link to="/stocks">Stock tokens</Link>
              <Link to="/card">Trading cards</Link>
              <Link to="/city">Solana City</Link>
              <Link to="/compare">Compare wallets</Link>
              <Link to="/watchlist">Alerts</Link>
            </nav>
            Free, no account. Uses an RPC aggregator to find the fastest node at the time. <a href="https://justanotherexplorer.com/">justanotherexplorer.com</a>
          </footer>
        </BrowserRouter>
      </MotionConfig>
    </ThemeProvider>
  );
}
