import React, { useState } from 'react';
import {
  ExternalLink,
  LayoutGrid,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { APP_PORTAL_META, PORTAL_LIST } from '../config/appRelease';
import { ThemeToggleButton } from '../context/ThemeContext';
import { UserRole } from '../types/domain';

interface FourAppsShowcaseProps {
  onOpenPortal: (portal: UserRole) => void;
}

const PORTAL_TAGLINES: Record<UserRole, string> = {
  customer: 'Shopping, Cart & Live Tracking',
  shopkeeper: 'Incoming Orders, Prep & KYC',
  rider: 'Nearby Trips, Dual-OTP & Earnings',
  admin: 'Operations Console & Approvals',
};

const PORTAL_ACCENT_BAR: Record<UserRole, string> = {
  customer: 'bg-[#ff5a1f]',
  shopkeeper: 'bg-[#141821] dark:bg-neutral-500',
  rider: 'bg-[#059669]',
  admin: 'bg-[#0f172a] dark:bg-emerald-500',
};

const PORTAL_ROUTES: Record<UserRole, string> = {
  customer: '/customer',
  shopkeeper: '/shopkeeper',
  rider: '/rider',
  admin: '/admin',
};

const PERM_PORTALS: UserRole[] = ['customer', 'shopkeeper', 'rider'];

function readPermissionsSkipped(): boolean {
  try {
    return PERM_PORTALS.every(
      (p) => localStorage.getItem(`dukango_perm_onboarding_${p}_v1`) === 'done'
    );
  } catch {
    return false;
  }
}

export const FourAppsShowcase: React.FC<FourAppsShowcaseProps> = ({ onOpenPortal }) => {
  const [reloadNonce, setReloadNonce] = useState(0);
  const [perAppNonce, setPerAppNonce] = useState<Record<UserRole, number>>({
    customer: 0,
    shopkeeper: 0,
    rider: 0,
    admin: 0,
  });
  const [adminDesktop, setAdminDesktop] = useState(false);
  const [focusPortal, setFocusPortal] = useState<UserRole | null>(null);
  const [skipPerms, setSkipPerms] = useState<boolean>(() => readPermissionsSkipped());

  const handleToggleScreens = () => {
    const nextSkip = !skipPerms;
    try {
      PERM_PORTALS.forEach((p) => {
        const key = `dukango_perm_onboarding_${p}_v1`;
        if (nextSkip) {
          localStorage.setItem(key, 'done');
        } else {
          localStorage.removeItem(key);
        }
      });
    } catch {
      // Ignore storage errors
    }
    setSkipPerms(nextSkip);
    setReloadNonce((n) => n + 1);
  };

  const handleReloadAll = () => {
    setReloadNonce((n) => n + 1);
  };

  const handleReloadOne = (portal: UserRole) => {
    setPerAppNonce((prev) => ({ ...prev, [portal]: prev[portal] + 1 }));
  };

  const visiblePortals = focusPortal ? [focusPortal] : PORTAL_LIST;

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-neutral-100 text-neutral-950 dark:bg-[#0d1110] dark:text-zinc-100">
      {/* Studio Top Bar */}
      <header className="shrink-0 border-b border-neutral-200/90 bg-white/95 backdrop-blur-md px-3.5 py-2.5 sm:px-5 dark:border-white/10 dark:bg-[#121715]/95">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icons/customer.png"
              alt="DukanGo"
              className="h-9 w-9 shrink-0 rounded-xl object-cover shadow-sm ring-1 ring-black/10"
            />
            <div className="min-w-0">
              <h1 className="truncate text-sm sm:text-base font-extrabold tracking-tight text-neutral-950 dark:text-white">
                Dukan<span className="text-[#ff5a1f]">Go</span> — All 4 Apps Live Preview
              </h1>
              <p className="truncate text-[11px] font-medium text-neutral-500 dark:text-zinc-400">
                Customer · Partner · Rider · Admin (Real interactive screens)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Switch between Permissions vs Login Screen */}
            <button
              type="button"
              onClick={handleToggleScreens}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors cursor-pointer ${
                skipPerms
                  ? 'border-[#ff5a1f]/40 bg-[#ff5a1f]/10 text-[#c93c08] dark:text-orange-300'
                  : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100 dark:border-white/10 dark:bg-white/5 dark:text-zinc-200'
              }`}
              title="Toggle between Permissions Onboarding and OTP Login screen"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{skipPerms ? 'Showing OTP Login' : 'Skip to OTP Login'}</span>
            </button>

            {/* Grid vs Focus toggle */}
            <div className="inline-flex rounded-xl border border-neutral-200 bg-neutral-50 p-0.5 dark:border-white/10 dark:bg-white/5">
              <button
                type="button"
                onClick={() => setFocusPortal(null)}
                className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2.5 text-xs font-bold transition-colors cursor-pointer ${
                  !focusPortal
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-600 hover:text-neutral-950 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">4 Apps</span>
              </button>
              {PORTAL_LIST.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setFocusPortal(p)}
                  className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2 text-xs font-bold transition-colors cursor-pointer ${
                    focusPortal === p
                      ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                      : 'text-neutral-600 hover:text-neutral-950 dark:text-zinc-400 dark:hover:text-white'
                  }`}
                >
                  <img
                    src={`/icons/${p}.png`}
                    alt=""
                    className="h-4 w-4 rounded object-cover"
                  />
                  <span className="hidden md:inline">
                    {APP_PORTAL_META[p].shortLabel.replace(' App', '')}
                  </span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleReloadAll}
              className="inline-flex min-h-[34px] items-center justify-center rounded-xl border border-neutral-200 bg-white px-2.5 text-xs font-bold text-neutral-700 hover:bg-neutral-50 dark:border-white/10 dark:bg-white/5 dark:text-zinc-200 cursor-pointer"
              title="Reload all 4 apps"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>

            <ThemeToggleButton />
          </div>
        </div>
      </header>

      {/* Live 4-App Grid / Focus Canvas */}
      <main className="dg-scroll-body px-3 py-5 sm:px-6 sm:py-6">
        <div
          className={
            focusPortal
              ? 'mx-auto flex max-w-[1280px] justify-center'
              : 'mx-auto grid max-w-[1600px] grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4'
          }
        >
          {visiblePortals.map((portal) => {
            const meta = APP_PORTAL_META[portal];
            const route = PORTAL_ROUTES[portal];
            const isAdminWide =
              portal === 'admin' && (adminDesktop || focusPortal === 'admin');
            const frameSrc = `${route}?embed=1&r=${reloadNonce}-${perAppNonce[portal]}`;

            return (
              <section
                key={portal}
                className={`flex flex-col items-center ${
                  focusPortal
                    ? isAdminWide
                      ? 'w-full max-w-[1160px]'
                      : 'w-full max-w-[420px]'
                    : 'w-full'
                }`}
              >
                {/* App Label Header */}
                <div className="mb-2.5 flex w-full max-w-[390px] items-center justify-between gap-2 px-1" style={isAdminWide && focusPortal ? { maxWidth: '1160px' } : undefined}>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={`/icons/${portal}.png`}
                      alt={meta.appName}
                      className="h-8 w-8 shrink-0 rounded-xl object-cover shadow-sm ring-1 ring-black/10"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${PORTAL_ACCENT_BAR[portal]}`} />
                        <h2 className="truncate text-sm font-extrabold text-neutral-950 dark:text-white">
                          {meta.appName}
                        </h2>
                      </div>
                      <p className="truncate text-[11px] font-medium text-neutral-500 dark:text-zinc-400">
                        {PORTAL_TAGLINES[portal]}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {portal === 'admin' && focusPortal === 'admin' && (
                      <button
                        type="button"
                        onClick={() => setAdminDesktop((d) => !d)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-600 hover:text-neutral-950 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300 cursor-pointer"
                        title={adminDesktop ? 'Switch to Phone View' : 'Switch to Desktop View'}
                      >
                        {adminDesktop ? (
                          <Smartphone className="h-3.5 w-3.5" />
                        ) : (
                          <Monitor className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleReloadOne(portal)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-600 hover:text-neutral-950 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300 cursor-pointer"
                      title={`Reload ${meta.appName}`}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPortal(portal)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-neutral-950 px-2.5 text-[11px] font-bold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 cursor-pointer"
                      title={`Open ${meta.appName} fullscreen`}
                    >
                      <span>Open</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Device Frame */}
                <div
                  className={
                    isAdminWide && focusPortal
                      ? 'w-full overflow-hidden rounded-2xl border-[3px] border-neutral-900 bg-white shadow-2xl shadow-neutral-950/15 dark:border-neutral-700'
                      : 'relative w-full max-w-[360px] overflow-hidden rounded-[2.25rem] border-[6px] border-neutral-900 bg-neutral-900 shadow-2xl shadow-neutral-950/20 dark:border-neutral-800'
                  }
                >
                  {/* Phone Status Notch / Desktop Chrome */}
                  {isAdminWide && focusPortal ? (
                    <div className="flex items-center justify-between border-b border-neutral-200 bg-neutral-100 px-3.5 py-2 dark:border-white/10 dark:bg-[#1a1f1d]">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                        <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                      </div>
                      <span className="font-mono text-[11px] text-neutral-500 dark:text-zinc-400">
                        {route}
                      </span>
                      <span className="font-mono text-[10px] text-neutral-400">
                        {meta.appId}
                      </span>
                    </div>
                  ) : (
                    <div className="flex h-6 items-center justify-between bg-neutral-900 px-5 text-[10px] font-semibold text-white/80">
                      <span className="font-mono">9:41</span>
                      <span className="h-3.5 w-16 rounded-full bg-black" />
                      <span className="font-mono text-[9px] text-white/60">5G</span>
                    </div>
                  )}

                  {/* Live Portal Iframe */}
                  <div
                    className={
                      isAdminWide && focusPortal
                        ? 'h-[calc(100dvh-210px)] min-h-[540px] w-full bg-white'
                        : 'h-[640px] w-full overflow-hidden rounded-b-[1.85rem] bg-white'
                    }
                  >
                    <iframe
                      key={frameSrc}
                      src={frameSrc}
                      title={meta.appName}
                      className="h-full w-full border-0 bg-white"
                    />
                  </div>
                </div>

                {/* Package & APK Footer Caption */}
                <div className="mt-2 flex w-full max-w-[360px] items-center justify-between px-2 text-[11px] font-mono text-neutral-500 dark:text-zinc-500" style={isAdminWide && focusPortal ? { maxWidth: '1160px' } : undefined}>
                  <span>{meta.appId}</span>
                  <span>{route}</span>
                </div>
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
};
