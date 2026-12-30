import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register PWA service worker in production builds for offline caching & safe in-app updates.
// In dev mode, unregister any stale dev SW left over from earlier sessions so lazy chunks never break.
if (import.meta.env.PROD) {
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      window.dispatchEvent(new CustomEvent('dukango:sw-update'));
    },
  });

  (window as unknown as { __dukangoApplySwUpdate?: () => Promise<void> }).__dukangoApplySwUpdate =
    () => updateSW(true);
} else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => {
      regs.forEach((reg) => {
        void reg.unregister();
      });
    })
    .catch(() => {
      // Ignore in sandboxed webviews
    });
}

createRoot(document.getElementById('root')!).render(<App />);
