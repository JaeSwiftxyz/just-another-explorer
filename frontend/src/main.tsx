import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { receiveMove } from './lib/move';
import './styles/theme.css';

const { hash, pathname, search } = window.location;
let next: string | null = null;
if (hash.startsWith('#move')) {
  try {
    next = receiveMove(hash, pathname + search, window.localStorage, window.sessionStorage);
  } catch {
    // storage blocked or a damaged link: open the page without it
  }
  if (next) window.location.replace(next);
  else window.history.replaceState(null, '', pathname + search);
}

if (!next) {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
