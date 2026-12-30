import React, { useEffect, useState } from 'react';
import { RotateCcw, Wifi } from 'lucide-react';
import { UserRole } from '../types/domain';
import { DukanGoLogo } from './DukanGoLogo';

interface PortalSkeletonProps {
  portal: UserRole;
  isDark?: boolean;
}

export const PortalSkeleton: React.FC<PortalSkeletonProps> = ({ portal, isDark = false }) => {
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTimedOut(true);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, []);

  const isAdmin = portal === 'admin';

  const cardBg = isAdmin
    ? 'bg-slate-200/70 dark:bg-white/10'
    : 'bg-neutral-200/75 dark:bg-white/10';

  const containerClass = isAdmin
    ? `${isDark ? 'dark' : ''}`
    : '';

  return (
    <div className={containerClass}>
      <div
        className={
          isAdmin
            ? 'dg-admin-root dg-admin-canvas flex h-[100dvh] w-full flex-col overflow-hidden px-4 py-4 pt-safe pb-safe pl-safe pr-safe'
            : 'flex h-[100dvh] w-full flex-col overflow-hidden bg-[#f9f2e8]/45 px-4 py-4 pt-safe pb-safe pl-safe pr-safe dark:bg-[#0d1110]'
        }
      >
        {/* Top bar skeleton */}
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <DukanGoLogo size="sm" variant={portal} />
            <div className="space-y-1.5">
              <div className={`h-3.5 w-28 animate-pulse rounded-md ${cardBg}`} />
              <div className={`h-2.5 w-20 animate-pulse rounded-md ${cardBg}`} />
            </div>
          </div>
          <div className={`h-9 w-9 shrink-0 animate-pulse rounded-xl ${cardBg}`} />
        </div>

        {/* Search / Status bar skeleton */}
        <div className="mx-auto mt-5 w-full max-w-5xl space-y-4">
          <div className={`h-11 w-full animate-pulse rounded-2xl ${cardBg}`} />

          {/* Summary KPI strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className={`h-20 animate-pulse rounded-2xl ${cardBg}`} />
            <div className={`h-20 animate-pulse rounded-2xl ${cardBg}`} />
            <div className={`hidden h-20 animate-pulse rounded-2xl sm:block ${cardBg}`} />
          </div>

          {/* Card skeletons */}
          <div className="space-y-3 pt-1">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className={
                  isAdmin
                    ? 'flex items-center gap-3.5 rounded-2xl border border-slate-200/70 bg-white/80 p-3.5 dark:border-white/10 dark:bg-[#131c18]'
                    : 'flex items-center gap-3.5 rounded-2xl border border-neutral-200/70 bg-white/85 p-3.5 dark:border-white/10 dark:bg-[#161b19]'
                }
              >
                <div className={`h-14 w-14 shrink-0 animate-pulse rounded-xl ${cardBg}`} />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className={`h-3.5 w-3/5 animate-pulse rounded-md ${cardBg}`} />
                  <div className={`h-2.5 w-4/5 animate-pulse rounded-md ${cardBg}`} />
                  <div className={`h-2.5 w-1/3 animate-pulse rounded-md ${cardBg}`} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 3-second slow network fallback (never bypasses Firebase Auth) */}
        {timedOut && (
          <div
            role="status"
            className="mx-auto mt-auto mb-4 w-full max-w-sm rounded-2xl border border-amber-300/70 bg-white/95 p-4 text-center shadow-lg dark:border-amber-500/30 dark:bg-[#161b19]"
          >
            <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
              <Wifi className="h-4 w-4" />
            </div>
            <p className="mt-2 text-xs font-extrabold text-neutral-950 dark:text-white">
              Connection is taking longer than usual
            </p>
            <p className="mt-1 text-[11px] text-neutral-600 dark:text-zinc-400">
              Checking your session securely in the background. You can retry if your network is slow.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 text-xs font-bold text-white cursor-pointer active:scale-[0.98] dark:bg-white dark:text-neutral-950"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
