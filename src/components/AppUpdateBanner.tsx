import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownToLine,
  CheckCircle2,
  FolderDown,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import {
  APP_PORTAL_META,
  CURRENT_APP_VERSION,
  CURRENT_VERSION_CODE,
  IS_PACKAGED_APK,
  isSafeHttpsUrl,
} from '../config/appRelease';
import { subscribeAppReleases } from '../firebase/firestoreService';
import { resolvePolicySlug } from '../pages/PoliciesPage';
import { UserRole } from '../types/domain';
import { AppReleaseEntry } from '../types/firebase';
import { DukanGoLogo } from './DukanGoLogo';

interface NativeUpdaterBridge {
  isAvailable?: () => boolean;
  startApkDownload?: (url: string, filename: string) => boolean;
  cancelDownload?: () => void;
  openDownloads?: () => void;
}

type DownloadPhase = 'idle' | 'downloading' | 'started_external' | 'completed' | 'failed';

interface DownloadState {
  phase: DownloadPhase;
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  message: string;
}

interface AppUpdateBannerProps {
  portal: UserRole;
}

function getNativeUpdater(): NativeUpdaterBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { DukanGoUpdater?: NativeUpdaterBridge }).DukanGoUpdater;
  if (!bridge || typeof bridge.startApkDownload !== 'function') return null;
  try {
    if (typeof bridge.isAvailable === 'function' && !bridge.isAvailable()) return null;
  } catch {
    return null;
  }
  return bridge;
}

function formatMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const AppUpdateBanner: React.FC<AppUpdateBannerProps> = ({ portal }) => {
  const [availableApk, setAvailableApk] = useState<AppReleaseEntry | null>(null);
  const [dismissedCode, setDismissedCode] = useState<number>(() => {
    try {
      const raw = sessionStorage.getItem(`dukango_update_dismissed_${portal}`);
      return raw ? Number(raw) || 0 : 0;
    } catch {
      return 0;
    }
  });
  const [swUpdateReady, setSwUpdateReady] = useState(false);
  const [dlState, setDlState] = useState<DownloadState>({
    phase: 'idle',
    percent: 0,
    downloadedBytes: 0,
    totalBytes: 0,
    message: '',
  });

  const isNativeAndroid = (() => {
    try {
      return Capacitor.isNativePlatform() === true;
    } catch {
      return false;
    }
  })();
  const isPolicyRoute =
    typeof window !== 'undefined' && resolvePolicySlug(window.location.pathname) !== null;
  const shouldCheckApkUpdates = isNativeAndroid && !isPolicyRoute;

  // Listen to live per-app APK releases ONLY inside a native Capacitor app (never on web browsers or policy routes)
  useEffect(() => {
    if (!shouldCheckApkUpdates) {
      setAvailableApk(null);
      return;
    }
    const unsubscribe = subscribeAppReleases((releases) => {
      if (!releases) {
        setAvailableApk(null);
        return;
      }
      const entry = releases[portal];
      if (
        entry &&
        entry.versionCode > CURRENT_VERSION_CODE &&
        isSafeHttpsUrl(entry.apkUrl)
      ) {
        setAvailableApk(entry);
      } else {
        setAvailableApk(null);
      }
    });
    return () => unsubscribe();
  }, [portal, shouldCheckApkUpdates]);

  // Listen for live progress events emitted by native Android DownloadManager bridge
  useEffect(() => {
    if (!shouldCheckApkUpdates) return;
    const handleProgress = (evt: Event) => {
      const custom = evt as CustomEvent<{
        state?: string;
        percent?: number;
        downloadedBytes?: number;
        totalBytes?: number;
        message?: string;
      }>;
      const d = custom.detail;
      if (!d) return;

      if (d.state === 'idle') {
        setDlState({ phase: 'idle', percent: 0, downloadedBytes: 0, totalBytes: 0, message: '' });
      } else if (d.state === 'completed') {
        setDlState({
          phase: 'completed',
          percent: 100,
          downloadedBytes: d.downloadedBytes ?? 0,
          totalBytes: d.totalBytes ?? 0,
          message: d.message || '',
        });
      } else if (d.state === 'failed') {
        setDlState({
          phase: 'failed',
          percent: d.percent ?? 0,
          downloadedBytes: d.downloadedBytes ?? 0,
          totalBytes: d.totalBytes ?? 0,
          message: d.message || 'Download interrupted. Tap retry.',
        });
      } else if (d.state === 'downloading') {
        setDlState({
          phase: 'downloading',
          percent: Math.max(0, Math.min(100, Number(d.percent ?? 0))),
          downloadedBytes: d.downloadedBytes ?? 0,
          totalBytes: d.totalBytes ?? 0,
          message: d.message || 'Downloading update...',
        });
      }
    };

    window.addEventListener('dukango:apk-download', handleProgress);
    return () => window.removeEventListener('dukango:apk-download', handleProgress);
  }, [shouldCheckApkUpdates]);

  // Listen for live PWA / web bundle updates without disrupting active sessions
  useEffect(() => {
    const handleSwUpdate = () => setSwUpdateReady(true);
    window.addEventListener('dukango:sw-update', handleSwUpdate);
    return () => window.removeEventListener('dukango:sw-update', handleSwUpdate);
  }, []);

  const meta = APP_PORTAL_META[portal];
  const versionedFilename = availableApk
    ? `${meta.apkFilename.replace(/\.apk$/i, '')}-v${availableApk.versionCode}.apk`
    : meta.apkFilename;

  const handleDismiss = () => {
    if (!availableApk || availableApk.forceUpdate) return;
    setDismissedCode(availableApk.versionCode);
    try {
      sessionStorage.setItem(
        `dukango_update_dismissed_${portal}`,
        String(availableApk.versionCode)
      );
    } catch {
      // Ignore sessionStorage failures
    }
  };

  const handleReloadForPwa = () => {
    const trigger = (window as unknown as { __dukangoApplySwUpdate?: () => Promise<void> })
      .__dukangoApplySwUpdate;
    if (trigger) {
      void trigger().finally(() => window.location.reload());
    } else {
      window.location.reload();
    }
  };

  const handleDownloadClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!availableApk || !isSafeHttpsUrl(availableApk.apkUrl)) {
      e.preventDefault();
      return;
    }

    const nativeUpdater = getNativeUpdater();
    if (nativeUpdater && nativeUpdater.startApkDownload) {
      e.preventDefault();
      try {
        const started = nativeUpdater.startApkDownload(availableApk.apkUrl, versionedFilename);
        if (started) {
          setDlState({
            phase: 'downloading',
            percent: 0,
            downloadedBytes: 0,
            totalBytes: 0,
            message: 'Starting download...',
          });
          return;
        }
      } catch {
        // Fall through to browser/system download
      }
    }

    // Fallback for older APKs (without native updater bridge) & mobile browsers
    // Allow default <a target="_blank" rel="noopener noreferrer"> navigation to start system download
    setDlState({
      phase: 'started_external',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      message: 'Check your phone notification bar / Downloads folder.',
    });
  };

  const handleOpenDownloads = () => {
    const nativeUpdater = getNativeUpdater();
    if (nativeUpdater && typeof nativeUpdater.openDownloads === 'function') {
      try {
        nativeUpdater.openDownloads();
      } catch {
        // Ignore bridge error
      }
    }
  };

  const handleCancelDownload = () => {
    const nativeUpdater = getNativeUpdater();
    if (nativeUpdater && typeof nativeUpdater.cancelDownload === 'function') {
      try {
        nativeUpdater.cancelDownload();
      } catch {
        // Ignore
      }
    }
    setDlState({ phase: 'idle', percent: 0, downloadedBytes: 0, totalBytes: 0, message: '' });
  };

  const showApkModal =
    shouldCheckApkUpdates &&
    availableApk !== null &&
    (availableApk.forceUpdate || dismissedCode < availableApk.versionCode);

  const showCompactBadge =
    shouldCheckApkUpdates &&
    availableApk !== null &&
    !availableApk.forceUpdate &&
    dismissedCode >= availableApk.versionCode;

  const hasNativeBridge = shouldCheckApkUpdates && getNativeUpdater() !== null;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      {/* Live Web/PWA silent-update refresh pill */}
      {swUpdateReady && !showApkModal && (
        <div
          role="status"
          className="fixed top-[calc(4.25rem+env(safe-area-inset-top,0px))] left-1/2 z-[60] flex w-[calc(100%-24px)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-white/95 backdrop-blur-md px-3.5 py-2.5 shadow-xl dg-slide-up"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold text-neutral-950">
                New features ready
              </p>
              <p className="truncate text-[11px] text-neutral-600">
                Tap refresh — your data stays safe.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleReloadForPwa}
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl bg-neutral-950 px-3 text-xs font-bold text-white cursor-pointer active:scale-[0.97]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Update</span>
          </button>
        </div>
      )}

      {/* Compact reminder chip if user tapped Later on an optional APK update */}
      {showCompactBadge && availableApk && (
        <button
          type="button"
          onClick={() => setDismissedCode(0)}
          className="fixed top-[calc(4.25rem+env(safe-area-inset-top,0px))] right-3 z-[60] inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-lg shadow-orange-600/30 dg-pop cursor-pointer"
        >
          <ArrowDownToLine className="h-3.5 w-3.5" />
          <span>Update v{availableApk.versionName}</span>
        </button>
      )}

      {/* Full In-App APK Update Modal */}
      {showApkModal && availableApk && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="App Update Available"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-neutral-950/65 backdrop-blur-sm p-3.5 sm:p-6 pt-safe pb-safe pl-safe pr-safe touch-none"
        >
          <div className="dg-slide-up flex w-full max-w-md max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex-col overflow-y-auto rounded-3xl border border-neutral-200/80 bg-white p-5 sm:p-6 shadow-2xl space-y-4 touch-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <DukanGoLogo size="md" variant={portal} className="shrink-0" />
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-orange-800">
                    <Sparkles className="h-3 w-3" />
                    {availableApk.forceUpdate ? 'Required Update' : 'Update Available'}
                  </span>
                  <h2 className="mt-1 truncate text-lg font-extrabold text-neutral-950">
                    {meta.appName} v{availableApk.versionName}
                  </h2>
                  <p className="text-[11px] font-semibold text-neutral-500">
                    Current: v{CURRENT_APP_VERSION} (#{CURRENT_VERSION_CODE}) → New: v
                    {availableApk.versionName} (#{availableApk.versionCode})
                  </p>
                </div>
              </div>
              {!availableApk.forceUpdate && (
                <button
                  type="button"
                  onClick={handleDismiss}
                  aria-label="Later"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-neutral-100 text-neutral-600 hover:bg-neutral-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {availableApk.notes && (
              <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-3.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-neutral-500">
                  What&apos;s New
                </p>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-neutral-800">
                  {availableApk.notes}
                </p>
              </div>
            )}

            <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <p className="text-[11px] font-semibold leading-relaxed text-emerald-900">
                Your login, profile, orders, shops &amp; saved data stay 100% safe.
                Install the update directly over this app — do NOT uninstall first.
              </p>
            </div>

            {/* On-screen live download progress card */}
            {dlState.phase === 'downloading' && (
              <div className="rounded-2xl border border-orange-200 bg-orange-50/70 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-orange-950">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-orange-600" />
                    <span className="truncate">{dlState.message || 'Downloading update...'}</span>
                  </span>
                  <span className="font-mono shrink-0">
                    {dlState.totalBytes > 0 ? `${dlState.percent}%` : '...'}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-orange-200/70">
                  {dlState.totalBytes > 0 ? (
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] transition-all duration-300"
                      style={{ width: `${dlState.percent}%` }}
                    />
                  ) : (
                    <div className="h-full w-2/5 animate-pulse rounded-full bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f]" />
                  )}
                </div>
                {dlState.totalBytes > 0 && (
                  <p className="text-[11px] font-semibold text-orange-800">
                    {formatMb(dlState.downloadedBytes)} / {formatMb(dlState.totalBytes)}
                  </p>
                )}
              </div>
            )}

            {dlState.phase === 'completed' && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Download Complete! Ready to Install</span>
                </div>
                <p className="text-[11px] leading-relaxed text-emerald-800">
                  Tap <strong>Open Downloads to Install</strong> below (or tap the download
                  notification) and select <strong>Update / Install</strong> over the current app.
                </p>
              </div>
            )}

            {dlState.phase === 'started_external' && (
              <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3.5 space-y-1.5">
                <p className="text-xs font-extrabold text-sky-950">Download started on your phone</p>
                <p className="text-[11px] leading-relaxed text-sky-900">
                  Pull down the notification bar to track progress. Once finished, tap{' '}
                  <strong>{meta.apkFilename}</strong> to install right over the current app.
                </p>
              </div>
            )}

            {dlState.phase === 'failed' && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
                {dlState.message || 'Download could not complete. Please try again.'}
              </div>
            )}

            <div className="space-y-2 pt-1">
              {dlState.phase === 'completed' && hasNativeBridge ? (
                <button
                  type="button"
                  onClick={handleOpenDownloads}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition-all hover:bg-emerald-700 active:scale-[0.97] cursor-pointer"
                >
                  <FolderDown className="h-4 w-4" />
                  <span>Open Downloads to Install</span>
                </button>
              ) : dlState.phase === 'downloading' ? (
                <button
                  type="button"
                  onClick={handleCancelDownload}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-neutral-300 bg-white px-5 text-sm font-bold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                >
                  <span>Cancel Download</span>
                </button>
              ) : (
                <a
                  href={availableApk.apkUrl}
                  download={versionedFilename}
                  target={hasNativeBridge ? undefined : '_blank'}
                  rel={hasNativeBridge ? undefined : 'noopener noreferrer'}
                  onClick={handleDownloadClick}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] px-5 text-sm font-bold text-white shadow-lg shadow-[#ff5a1f]/25 transition-all hover:brightness-105 active:scale-[0.97]"
                >
                  <ArrowDownToLine className="h-4 w-4" />
                  <span>
                    {dlState.phase === 'failed'
                      ? 'Retry Download'
                      : dlState.phase === 'started_external'
                      ? 'Download Again'
                      : IS_PACKAGED_APK
                      ? 'Download & Install Update'
                      : 'Update App Now (APK)'}
                  </span>
                </a>
              )}

              {!availableApk.forceUpdate && dlState.phase !== 'downloading' && (
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="min-h-[40px] w-full rounded-xl text-xs font-bold text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 cursor-pointer"
                >
                  Remind Me Later
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>,
    document.body
  );
};
