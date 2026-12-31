import React, { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  GitBranch,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  APP_PORTAL_META,
  isSafeHttpsUrl,
  isValidRepoSlug,
  PORTAL_LIST,
} from '../../config/appRelease';
import { useToast } from '../../context/ToastContext';
import { saveAppReleases, subscribeAppReleases } from '../../firebase/firestoreService';
import { UserRole } from '../../types/domain';
import { AppReleaseEntry } from '../../types/firebase';

const EMPTY_ENTRY: AppReleaseEntry = {
  versionName: '1.0.0',
  versionCode: 1,
  apkUrl: '',
  notes: '',
  forceUpdate: false,
};

const DEFAULT_RELEASES: Record<UserRole, AppReleaseEntry> = {
  customer: { ...EMPTY_ENTRY },
  shopkeeper: { ...EMPTY_ENTRY },
  rider: { ...EMPTY_ENTRY },
  admin: { ...EMPTY_ENTRY },
};

interface GitHubAsset {
  name?: string;
  browser_download_url?: string;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  name?: string;
  body?: string;
  assets?: GitHubAsset[];
}

function normalizeRepoSlug(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/github\.com\/([^/\s]+\/[^/\s]+?)(?:\.git)?(?:\/.*)?$/i);
  if (match?.[1]) return match[1].trim();
  return trimmed.replace(/^\/+|\/+$/g, '');
}

function parseVersionCodeFromNotes(raw: string): number | null {
  const match = raw.match(/(?:build\s*code|version\s*code|\bcode)\s*[:#]?\s*(\d{1,6})/i);
  if (!match?.[1]) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : null;
}

interface AppReleasesCardProps {
  readOnlySyncing?: boolean;
}

export const AppReleasesCard: React.FC<AppReleasesCardProps> = ({
  readOnlySyncing = false,
}) => {
  const { notify } = useToast();
  const [selectedPortal, setSelectedPortal] = useState<UserRole>('customer');
  const [releases, setReleases] = useState<Record<UserRole, AppReleaseEntry>>(DEFAULT_RELEASES);
  const [saving, setSaving] = useState(false);
  const [syncingGithub, setSyncingGithub] = useState(false);
  const [repoSlug, setRepoSlug] = useState<string>(() => {
    try {
      return localStorage.getItem('dukango_admin_gh_repo') || '';
    } catch {
      return '';
    }
  });
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');

  useEffect(() => {
    const unsubscribe = subscribeAppReleases((docData) => {
      if (!docData) return;
      setReleases({
        customer: { ...docData.customer },
        shopkeeper: { ...docData.shopkeeper },
        rider: { ...docData.rider },
        admin: { ...docData.admin },
      });
    });
    return () => unsubscribe();
  }, []);

  const current = releases[selectedPortal];

  const updateCurrent = (patch: Partial<AppReleaseEntry>) => {
    setReleases((prev) => ({
      ...prev,
      [selectedPortal]: {
        ...prev[selectedPortal],
        ...patch,
      },
    }));
  };

  const handleFetchFromGithub = async () => {
    const cleanRepo = normalizeRepoSlug(repoSlug);
    if (!isValidRepoSlug(cleanRepo)) {
      notify('Enter repo in format owner/new-repo (example: myname/dukango-remix).', 'error');
      return;
    }

    if (cleanRepo !== repoSlug.trim()) {
      setRepoSlug(cleanRepo);
    }

    setSyncingGithub(true);
    try {
      localStorage.setItem('dukango_admin_gh_repo', cleanRepo);
    } catch {
      // Ignore storage error
    }

    try {
      const res = await fetch(`https://api.github.com/repos/${cleanRepo}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) {
        throw new Error(
          res.status === 404
            ? 'No public latest release found. Confirm the repo is Public and a Release is published.'
            : `GitHub returned ${res.status}. Make sure the repo is Public and a Release exists.`
        );
      }
      const data = (await res.json()) as GitHubReleaseResponse;
      const versionName = (data.tag_name || data.name || '1.0.0')
        .replace(/^v/i, '')
        .trim()
        .slice(0, 32);
      const rawBody = (data.body || '').trim();
      const notes = rawBody.slice(0, 600);
      const assets = Array.isArray(data.assets) ? data.assets : [];

      const manifestAsset = assets.find((a) => a.name === 'releases-manifest.json');
      let resolvedVersionCode: number | null = null;
      if (manifestAsset?.browser_download_url && isSafeHttpsUrl(manifestAsset.browser_download_url)) {
        try {
          const mRes = await fetch(manifestAsset.browser_download_url);
          if (mRes.ok) {
            const manifest = (await mRes.json()) as { versionCode?: number };
            if (typeof manifest.versionCode === 'number' && manifest.versionCode >= 1) {
              resolvedVersionCode = Math.round(manifest.versionCode);
            }
          }
        } catch {
          // Browser CORS can block direct release asset fetches; fall back to release body below
        }
      }

      if (resolvedVersionCode === null) {
        resolvedVersionCode = parseVersionCodeFromNotes(rawBody);
      }

      setReleases((prev) => {
        const next: Record<UserRole, AppReleaseEntry> = { ...prev };
        let matchedCount = 0;
        PORTAL_LIST.forEach((portal) => {
          const expected = APP_PORTAL_META[portal].apkFilename.toLowerCase();
          const asset = assets.find(
            (a) =>
              a.name?.toLowerCase() === expected ||
              (a.name?.toLowerCase().endsWith('.apk') && a.name?.toLowerCase().includes(portal))
          );
          if (asset?.browser_download_url && isSafeHttpsUrl(asset.browser_download_url)) {
            matchedCount += 1;
            const prevCode = prev[portal].versionCode || 1;
            next[portal] = {
              ...prev[portal],
              versionName: versionName || prev[portal].versionName,
              versionCode:
                resolvedVersionCode !== null
                  ? resolvedVersionCode
                  : prev[portal].versionName !== versionName
                    ? prevCode + 1
                    : prevCode,
              apkUrl: asset.browser_download_url,
              notes: notes || prev[portal].notes,
            };
          }
        });
        if (matchedCount === 0) {
          notify('Release found, but no portal APK assets matched.', 'error');
        } else {
          const codeLabel = resolvedVersionCode !== null ? ` (#${resolvedVersionCode})` : '';
          setLastSyncedAt(`Synced ${matchedCount} APKs from v${versionName}${codeLabel}`);
          notify(
            `Fetched ${matchedCount} APK links from v${versionName}${codeLabel}. Review & click Publish!`,
            'success'
          );
        }
        return next;
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not fetch GitHub release.', 'error');
    } finally {
      setSyncingGithub(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnlySyncing || saving) return;
    for (const portal of PORTAL_LIST) {
      const entry = releases[portal];
      if (entry.apkUrl.trim() && !isSafeHttpsUrl(entry.apkUrl)) {
        notify(`${APP_PORTAL_META[portal].shortLabel} URL must start with https://`, 'error');
        return;
      }
      if (!Number.isFinite(entry.versionCode) || entry.versionCode < 1) {
        notify(`${APP_PORTAL_META[portal].shortLabel} build code must be at least 1.`, 'error');
        return;
      }
    }

    setSaving(true);
    try {
      await saveAppReleases(releases);
      notify('Published! All outdated apps will now show the live update prompt.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to publish app updates.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="dg-admin-glass rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-lg dg-admin-accent-soft px-2.5 py-1 text-[11px] font-bold">
            <Smartphone className="h-3.5 w-3.5" />
            <span>Direct APK Self-Update · All 4 Apps</span>
          </div>
          <h2 className="mt-2.5 text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Push App Updates to All 4 APKs
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-[#94A3B8]">
            Publish a higher Build Code here and users on older APKs automatically receive the in-app update dialog with on-screen download — all logins and data stay safe.
          </p>
        </div>
      </div>

      {/* 1-Click GitHub Release Sync */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/50 p-4 space-y-3 dark:border-white/10 dark:bg-slate-950/35">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
            <GitBranch className="h-4 w-4 dg-admin-accent-text" />
            <span>Auto-Fill from Latest GitHub Release</span>
          </div>
          {lastSyncedAt && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {lastSyncedAt}
            </span>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={repoSlug}
            onChange={(e) => setRepoSlug(e.target.value)}
            placeholder="owner/new-repo (or full https://github.com/owner/new-repo URL)"
            className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-white/15 dark:bg-slate-950/50 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-cyan-400"
          />
          <button
            type="button"
            disabled={syncingGithub}
            onClick={() => void handleFetchFromGithub()}
            className="dg-admin-btn-primary inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingGithub ? 'animate-spin' : ''}`} />
            <span>{syncingGithub ? 'Fetching...' : 'Fetch Latest Release'}</span>
          </button>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Keep your GitHub repository <strong>Public</strong> so customer, partner, rider, and admin phones can download APKs directly with no login.
        </p>
      </div>

      {/* Portal Selector */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {PORTAL_LIST.map((portal) => {
          const meta = APP_PORTAL_META[portal];
          const active = selectedPortal === portal;
          const configured = isSafeHttpsUrl(releases[portal].apkUrl);
          return (
            <button
              key={portal}
              type="button"
              onClick={() => setSelectedPortal(portal)}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition cursor-pointer ${
                active
                  ? 'border-[var(--dg-accent)] dg-admin-accent-soft'
                  : 'border-slate-200/80 bg-white/60 text-slate-700 hover:border-slate-300 dark:border-white/10 dark:bg-white/5 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <span>{meta.shortLabel}</span>
              <span
                className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                  active
                    ? 'dg-admin-accent-bg'
                    : configured
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-200/80 text-slate-600 dark:bg-white/10 dark:text-slate-400'
                }`}
              >
                v{releases[portal].versionName} #{releases[portal].versionCode}
              </span>
            </button>
          );
        })}
      </div>

      <form onSubmit={(e) => void handlePublish(e)} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Version Name ({APP_PORTAL_META[selectedPortal].appName})
            </span>
            <input
              type="text"
              required
              maxLength={32}
              value={current.versionName}
              onChange={(e) => updateCurrent({ versionName: e.target.value })}
              placeholder="1.2.0"
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm font-bold text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-white/15 dark:bg-slate-950/50 dark:text-white dark:focus:border-cyan-400"
            />
          </label>

          <label className="block">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Build / Version Code (must increase every update)
            </span>
            <input
              type="number"
              required
              min={1}
              max={100000}
              value={current.versionCode}
              onChange={(e) =>
                updateCurrent({ versionCode: Math.max(1, Number(e.target.value) || 1) })
              }
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm font-bold text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-white/15 dark:bg-slate-950/50 dark:text-white dark:focus:border-cyan-400"
            />
          </label>
        </div>

        <label className="block">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
            Direct HTTPS APK Download URL ({APP_PORTAL_META[selectedPortal].apkFilename})
          </span>
          <input
            type="url"
            maxLength={500}
            value={current.apkUrl}
            onChange={(e) => updateCurrent({ apkUrl: e.target.value })}
            placeholder={`https://github.com/owner/repo/releases/latest/download/${APP_PORTAL_META[selectedPortal].apkFilename}`}
            className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-xs font-semibold text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-white/15 dark:bg-slate-950/50 dark:text-white dark:focus:border-cyan-400"
          />
        </label>

        <label className="block">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
            Release Notes (shown inside the app update popup)
          </span>
          <textarea
            rows={3}
            maxLength={600}
            value={current.notes}
            onChange={(e) => updateCurrent({ notes: e.target.value })}
            placeholder="• Faster live tracking&#10;• Bug fixes and camera modal improvements"
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-white/15 dark:bg-slate-950/50 dark:text-white dark:focus:border-cyan-400"
          />
        </label>

        <label className="flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-white/50 p-3.5 cursor-pointer dark:border-white/10 dark:bg-slate-950/35">
          <input
            type="checkbox"
            checked={current.forceUpdate}
            onChange={(e) => updateCurrent({ forceUpdate: e.target.checked })}
            className="mt-0.5 h-4 w-4 accent-cyan-500"
          />
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              Force Update (Hide &quot;Later&quot; button)
            </p>
            <p className="text-[11px] text-slate-600 dark:text-[#94A3B8]">
              Use only for critical releases so users update before continuing.
            </p>
          </div>
        </label>

        <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <p className="text-[11px] font-medium leading-relaxed text-emerald-900 dark:text-emerald-200">
            Always sign updates with the same GitHub Keystore secret — Android installs updates right on top of the old APK without losing logins, orders, or data.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving || readOnlySyncing}
          className="dg-emerald-cta inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold text-white transition active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <ArrowDownToLine className="h-4 w-4" />
          <span>
            {readOnlySyncing
              ? 'Syncing...'
              : saving
                ? 'Publishing Live...'
                : 'Publish Live Update for All 4 Apps'}
          </span>
        </button>
      </form>
    </div>
  );
};
