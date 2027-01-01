import React, { Suspense, useEffect, useState } from 'react';
import { LayoutGrid } from 'lucide-react';
import { AppUpdateBanner } from './components/AppUpdateBanner';
import { DailyFunnyBanner } from './components/DailyFunnyBanner';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PortalSkeleton } from './components/PortalSkeleton';
import { ToastBar } from './components/ToastBar';
import {
  HAS_FIXED_PORTAL,
  IS_ADMIN_HOST,
  IS_CUSTOMER_HOST,
  IS_PACKAGED_APK,
  resolveIsolatedPortal,
} from './config/appRelease';
import { LanguageProvider } from './i18n/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './firebase/AuthContext';
import { FourAppsShowcase } from './components/FourAppsShowcase';
import {
  PoliciesPage,
  POLICY_META,
  PolicySlug,
  resolvePolicySlug,
} from './pages/PoliciesPage';
import { UserRole } from './types/domain';
import {
  installGlobalErrorListeners,
  mapPortalToAppName,
} from './services/systemErrorLogger';

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  key: string
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    const storageKey = `dg_lazy_retry_${key}`;
    try {
      const mod = await factory();
      try {
        window.sessionStorage.removeItem(storageKey);
      } catch {
        // Ignore storage restrictions
      }
      return mod;
    } catch (err) {
      let alreadyRetried = false;
      try {
        alreadyRetried = window.sessionStorage.getItem(storageKey) === '1';
      } catch {
        alreadyRetried = false;
      }
      if (!alreadyRetried) {
        try {
          window.sessionStorage.setItem(storageKey, '1');
        } catch {
          // Ignore storage restrictions
        }
        window.location.reload();
        return new Promise<{ default: T }>(() => {});
      }
      throw err;
    }
  });
}

const AdminPortal = lazyWithRetry(
  () => import('./portals/AdminPortal').then((m) => ({ default: m.AdminPortal })),
  'admin'
);
const CustomerPortal = lazyWithRetry(
  () => import('./portals/CustomerPortal').then((m) => ({ default: m.CustomerPortal })),
  'customer'
);
const RiderPortal = lazyWithRetry(
  () => import('./portals/RiderPortal').then((m) => ({ default: m.RiderPortal })),
  'rider'
);
const ShopkeeperPortal = lazyWithRetry(
  () => import('./portals/ShopkeeperPortal').then((m) => ({ default: m.ShopkeeperPortal })),
  'shopkeeper'
);

const ALLOW_PREVIEW_SHOWCASE =
  !IS_PACKAGED_APK && !HAS_FIXED_PORTAL && !IS_ADMIN_HOST && !IS_CUSTOMER_HOST;

function isShowcaseRoute(pathname: string): boolean {
  if (!ALLOW_PREVIEW_SHOWCASE) return false;
  const clean = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  return clean === '/' || clean === '/preview';
}

function isEmbedMode(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('embed') === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const [policySlug, setPolicySlug] = useState<PolicySlug | null>(() =>
    resolvePolicySlug(window.location.pathname)
  );
  const embedded = isEmbedMode();
  const showingShowcase = !embedded && isShowcaseRoute(pathname);
  const portal = resolveIsolatedPortal();
  const activeAppName = mapPortalToAppName(portal);

  useEffect(() => {
    return installGlobalErrorListeners(activeAppName);
  }, [activeAppName]);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
      setPolicySlug(resolvePolicySlug(window.location.pathname));
    };
    const onOpenPolicy = (evt: Event) => {
      const slug = (evt as CustomEvent<PolicySlug>).detail;
      if (!slug || !POLICY_META[slug]) return;
      try {
        window.history.pushState({ policy: slug }, '', POLICY_META[slug].path);
      } catch {
        // Ignore history restrictions in sandboxed webviews
      }
      setPathname(POLICY_META[slug].path);
      setPolicySlug(slug);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('dukango:open-policy', onOpenPolicy);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('dukango:open-policy', onOpenPolicy);
    };
  }, []);

  const navigateToPath = (nextPath: string) => {
    try {
      window.history.pushState({}, '', nextPath);
    } catch {
      // Ignore history restrictions in sandboxed webviews
    }
    setPathname(nextPath);
    setPolicySlug(null);
    window.scrollTo({ top: 0 });
  };

  const handleOpenPortal = (target: UserRole) => {
    navigateToPath(`/${target}`);
  };

  useEffect(() => {
    if (policySlug && POLICY_META[policySlug]) {
      document.title = `${POLICY_META[policySlug].title} — DukanGo`;
    } else {
      document.title = 'DukanGo — Rewari Hyperlocal Delivery';
    }
  }, [policySlug]);

  const handleClosePolicies = () => {
    const fallbackPath = ALLOW_PREVIEW_SHOWCASE
      ? `/${portal}`
      : portal === 'admin'
        ? '/'
        : `/${portal}`;
    navigateToPath(fallbackPath);
  };

  return (
    <ErrorBoundary appName={activeAppName}>
      <LanguageProvider>
        <ThemeProvider>
          <ToastProvider>
            {policySlug ? (
              <PoliciesPage initialSlug={policySlug} onClose={handleClosePolicies} />
            ) : showingShowcase ? (
              <Suspense fallback={<PortalSkeleton portal="customer" />}>
                <FourAppsShowcase onOpenPortal={handleOpenPortal} />
              </Suspense>
            ) : (
              <AuthProvider>
                <Suspense fallback={<PortalSkeleton portal={portal} />}>
                  {portal === 'shopkeeper' && <ShopkeeperPortal />}
                  {portal === 'rider' && <RiderPortal />}
                  {portal === 'admin' && <AdminPortal />}
                  {portal === 'customer' && <CustomerPortal />}
                  {!embedded && <AppUpdateBanner portal={portal} />}
                  {!embedded && <DailyFunnyBanner portal={portal} />}
                  {ALLOW_PREVIEW_SHOWCASE && !embedded && (
                    <button
                      type="button"
                      onClick={() => navigateToPath('/')}
                      className="fixed bottom-4 start-4 z-40 inline-flex items-center gap-1.5 rounded-full border border-neutral-200/90 bg-neutral-950/90 px-3.5 py-2 text-xs font-bold text-white shadow-lg backdrop-blur-md transition-transform hover:scale-105 active:scale-95 cursor-pointer dark:border-white/20 dark:bg-white/95 dark:text-neutral-950"
                      title="View all 4 DukanGo apps side by side"
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                      <span>4 Apps</span>
                    </button>
                  )}
                </Suspense>
              </AuthProvider>
            )}
            <ToastBar />
            <OfflineIndicator />
          </ToastProvider>
        </ThemeProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
