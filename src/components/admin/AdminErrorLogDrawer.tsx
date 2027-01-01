import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bug,
  CheckCircle2,
  Clock,
  Monitor,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { SystemErrorAppName, SystemErrorDoc, SystemErrorSource } from '../../types/firebase';

interface AdminErrorLogDrawerProps {
  open: boolean;
  onClose: () => void;
  errors: SystemErrorDoc[];
  chimeEnabled: boolean;
  onToggleChime: () => void;
  onResolve: (errorId: string, nextStatus: 'resolved' | 'open') => Promise<void>;
  onDelete: (errorId: string) => Promise<void>;
}

const APP_BADGE: Record<SystemErrorAppName, { label: string; cls: string }> = {
  'dukango-customer': {
    label: 'Customer',
    cls: 'bg-orange-500/12 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300',
  },
  'dukango-partner': {
    label: 'Partner',
    cls: 'bg-sky-500/12 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
  },
  'dukango-rider': {
    label: 'Rider',
    cls: 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
  'dukango-admin': {
    label: 'Admin',
    cls: 'bg-violet-500/12 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
  },
};

const SOURCE_LABEL: Record<SystemErrorSource, string> = {
  boundary: 'Crash',
  onerror: 'JS Error',
  unhandledrejection: 'Promise',
  firestore: 'Firestore',
  payment: 'Payment',
};

function formatErrorTime(ts?: { toDate?: () => Date } | null): string {
  try {
    if (!ts || typeof ts.toDate !== 'function') return 'Just now';
    const d = ts.toDate();
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  } catch {
    return 'Just now';
  }
}

export const AdminErrorLogDrawer: React.FC<AdminErrorLogDrawerProps> = ({
  open,
  onClose,
  errors,
  chimeEnabled,
  onToggleChime,
  onResolve,
  onDelete,
}) => {
  const [filter, setFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [busyId, setBusyId] = useState<string | null>(null);

  const openCount = useMemo(
    () => errors.filter((e) => e.status === 'open').length,
    [errors]
  );
  const resolvedCount = useMemo(
    () => errors.filter((e) => e.status === 'resolved').length,
    [errors]
  );

  const filtered = useMemo(() => {
    if (filter === 'all') return errors;
    return errors.filter((e) => e.status === filter);
  }, [errors, filter]);

  const handleAction = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          key="admin-error-log-drawer"
          className="fixed inset-0 z-[130] flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Live System Error Log"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/45 backdrop-blur-xs"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-slate-200/80 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0e131d]/95 backdrop-blur-2xl pt-safe pb-safe"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-white/10">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                    openCount > 0
                      ? 'bg-rose-500/12 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400'
                      : 'bg-emerald-500/12 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400'
                  }`}
                >
                  {openCount > 0 ? <Bug className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-extrabold text-slate-900 dark:text-white">
                    System Health &amp; Error Log
                  </h2>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {openCount > 0
                      ? `${openCount} open issue${openCount === 1 ? '' : 's'} across all 4 apps`
                      : 'All 4 DukanGo apps are running cleanly'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onToggleChime}
                  title={chimeEnabled ? 'Mute error alert ring' : 'Enable error alert ring'}
                  aria-label={chimeEnabled ? 'Mute error alert ring' : 'Enable error alert ring'}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border transition cursor-pointer ${
                    chimeEnabled
                      ? 'border-orange-300/70 bg-orange-50 text-[#ff5a36] dark:border-[#ff5a36]/40 dark:bg-[#ff5a36]/15 dark:text-[#ff9c82]'
                      : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400'
                  }`}
                >
                  {chimeEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close error log drawer"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Filter tabs */}
            <div className="flex items-center gap-2 border-b border-slate-200/70 px-5 py-2.5 dark:border-white/10">
              {(
                [
                  { id: 'open', label: 'Open', count: openCount },
                  { id: 'resolved', label: 'Resolved', count: resolvedCount },
                  { id: 'all', label: 'All', count: errors.length },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    filter === item.id
                      ? 'bg-slate-900 text-white dark:bg-[#ff5a36] dark:text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/10'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="tabular-nums opacity-80">{item.count}</span>
                </button>
              ))}
            </div>

            {/* Error entries */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 [-webkit-overflow-scrolling:touch]">
              {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-12 text-center dark:border-white/10 dark:bg-white/[0.02]">
                  <ShieldCheck className="h-9 w-9 text-emerald-500" />
                  <p className="mt-3 text-sm font-extrabold text-slate-900 dark:text-white">
                    {filter === 'open' ? 'No open system errors' : 'No matching error logs'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Live crashes, Firestore permission issues, and failed payment calls will appear here automatically.
                  </p>
                </div>
              ) : (
                filtered.map((err) => {
                  const badge = APP_BADGE[err.appName] || APP_BADGE['dukango-customer'];
                  const srcLabel = err.source ? SOURCE_LABEL[err.source] || err.source : 'Runtime';
                  const isResolved = err.status === 'resolved';
                  const isBusy = busyId === err.id;

                  return (
                    <article
                      key={err.id}
                      className={`rounded-2xl border p-4 transition ${
                        isResolved
                          ? 'border-slate-200/80 bg-slate-50/60 dark:border-white/[0.07] dark:bg-white/[0.02]'
                          : 'border-rose-200/80 bg-rose-50/35 dark:border-rose-500/25 dark:bg-rose-500/[0.06]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <span className="rounded-md bg-slate-200/70 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-white/10 dark:text-slate-300">
                            {srcLabel}
                          </span>
                          {isResolved && (
                            <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                              Resolved
                            </span>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          <Clock className="h-3 w-3" />
                          {formatErrorTime(err.createdAt)}
                        </span>
                      </div>

                      <p className="mt-2.5 text-xs font-bold leading-snug text-slate-900 break-words dark:text-white">
                        {err.errorMessage}
                      </p>

                      {err.stackSummary && (
                        <pre className="mt-2 max-h-24 overflow-y-auto whitespace-pre-wrap break-all rounded-xl border border-slate-200/70 bg-white/80 p-2.5 font-mono text-[10px] text-slate-600 dark:border-white/[0.07] dark:bg-black/30 dark:text-slate-300">
                          {err.stackSummary}
                        </pre>
                      )}

                      <div className="mt-2.5 grid grid-cols-1 gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <div className="truncate">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">Screen:</span>{' '}
                          <span className="font-mono">{err.screenRoute || '/'}</span>
                        </div>
                        <div className="flex items-center gap-3 flex-wrap">
                          <span className="inline-flex items-center gap-1 truncate max-w-[260px]">
                            <Smartphone className="h-3 w-3 shrink-0" />
                            <span className="truncate">{err.deviceInfo || 'Unknown device'}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Monitor className="h-3 w-3 shrink-0" />
                            {err.viewportSize || '—'}
                          </span>
                        </div>
                        {err.userId && (
                          <div className="truncate font-mono text-[10px]">
                            UID: {err.userId}
                          </div>
                        )}
                      </div>

                      <div className="mt-3 flex items-center gap-2">
                        {!isResolved ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAction(err.id, () => onResolve(err.id, 'resolved'))}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{isBusy ? 'Saving...' : 'Mark Resolved'}</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAction(err.id, () => onResolve(err.id, 'open'))}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Reopen</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAction(err.id, () => onDelete(err.id))}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-[11px] font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};
