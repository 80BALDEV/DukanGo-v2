import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register PWA service worker for offline caching, installability & safe in-app updates
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    window.dispatchEvent(new CustomEvent('dukango:sw-update'));
  },
});

(window as unknown as { __dukangoApplySwUpdate?: () => Promise<void> }).__dukangoApplySwUpdate =
  () => updateSW(true);

createRoot(document.getElementById('root')!).render(<App />);
