import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-[calc(9.75rem+max(12px,env(safe-area-inset-bottom)))] left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl bg-neutral-950 px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="h-4 w-4 text-amber-400 shrink-0" />
      <span className="whitespace-nowrap">Offline — showing cached data</span>
    </div>
  );
};
