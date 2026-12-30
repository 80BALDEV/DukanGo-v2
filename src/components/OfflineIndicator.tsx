import React, { useState } from 'react';
import { RotateCw, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [retrying, setRetrying] = useState(false);

  if (isOnline) return null;

  const handleRetry = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      await fetch(`${window.location.origin}/?ping=${Date.now()}`, {
        method: 'HEAD',
        cache: 'no-store',
      });
      window.dispatchEvent(new Event('online'));
      window.location.reload();
    } catch {
      if (navigator.onLine) {
        window.location.reload();
      }
    } finally {
      window.setTimeout(() => setRetrying(false), 600);
    }
  };

  return (
    <div
      role="status"
      className="fixed bottom-[calc(9.75rem+max(12px,env(safe-area-inset-bottom)))] left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-xl bg-neutral-950 py-1.5 pr-1.5 pl-3.5 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-amber-400" />
      <span className="whitespace-nowrap">Offline — cached data</span>
      <button
        type="button"
        disabled={retrying}
        onClick={() => void handleRetry()}
        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-white/15 px-2.5 text-xs font-bold text-white hover:bg-white/25 active:scale-[0.97] disabled:opacity-60 disabled:cursor-not-allowed transition cursor-pointer whitespace-nowrap"
      >
        <RotateCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
        <span>{retrying ? 'Checking...' : 'Retry'}</span>
      </button>
    </div>
  );
};
