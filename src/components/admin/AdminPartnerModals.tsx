import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Ban, CalendarClock, Loader2, Trash2, X, XCircle } from 'lucide-react';
import {
  BLOCK_DAY_PRESETS,
  REJECTION_FLAGGABLE_FIELDS_RIDER,
  REJECTION_FLAGGABLE_FIELDS_SHOP,
  REJECTION_PRESET_REMARKS,
} from '../../utils/accountHelpers';

export interface RejectPartnerModalProps {
  open: boolean;
  kind: 'shop' | 'rider';
  partnerName: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (payload: { reason: string; flaggedFields: string[] }) => Promise<void> | void;
}

export const RejectPartnerModal: React.FC<RejectPartnerModalProps> = ({
  open,
  kind,
  partnerName,
  busy = false,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');
  const [flaggedFields, setFlaggedFields] = useState<string[]>([]);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setFlaggedFields([]);
      setErr('');
    }
  }, [open]);

  if (!open) return null;

  const fieldOptions =
    kind === 'shop' ? REJECTION_FLAGGABLE_FIELDS_SHOP : REJECTION_FLAGGABLE_FIELDS_RIDER;

  const toggleField = (label: string) => {
    setFlaggedFields((prev) =>
      prev.includes(label) ? prev.filter((f) => f !== label) : [...prev, label]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setErr('Remarks are required so the partner knows what to fix.');
      return;
    }
    setErr('');
    await onConfirm({ reason: reason.trim(), flaggedFields });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-3xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#141816] p-5 sm:p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 dark:bg-rose-950/60 px-2.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
              <XCircle className="h-3 w-3" /> Reject / Request Changes
            </span>
            <h2 className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white">
              Reject {kind === 'shop' ? 'Shop' : 'Rider'}: {partnerName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Quick preset remarks</p>
          <div className="flex flex-wrap gap-1.5">
            {REJECTION_PRESET_REMARKS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setReason((prev) => (prev.trim() ? `${prev.trim()} · ${preset}` : preset))}
                className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-rose-400 hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer"
              >
                + {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Flagged fields to fix (optional)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {fieldOptions.map((field) => {
              const active = flaggedFields.includes(field);
              return (
                <button
                  key={field}
                  type="button"
                  onClick={() => toggleField(field)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    active
                      ? 'border-amber-500 bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {field}
                </button>
              );
            })}
          </div>
        </div>

        <label className="block">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Remarks for partner *
          </span>
          <textarea
            required
            rows={3}
            maxLength={400}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Describe exactly what is unclear or needs re-upload..."
            className="mt-1 w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-rose-500 focus:outline-none"
          />
          {err && <p className="mt-1 text-xs font-semibold text-rose-600">{err}</p>}
        </label>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-white/15 px-4 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Reject &amp; Send Remarks
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
};

export interface AccountActionModalProps {
  open: boolean;
  mode: 'temp_block' | 'perm_block' | 'delete';
  kind: 'shop' | 'rider';
  partnerName: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (payload: { days?: number; reason?: string }) => Promise<void> | void;
}

export const AccountActionModal: React.FC<AccountActionModalProps> = ({
  open,
  mode,
  kind,
  partnerName,
  busy = false,
  onClose,
  onConfirm,
}) => {
  const [days, setDays] = useState('7');
  const [reason, setReason] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (open) {
      setDays('7');
      setReason('');
      setDeleteConfirmText('');
      setErr('');
    }
  }, [open, mode]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'delete') {
      if (deleteConfirmText.trim() !== 'DELETE') {
        setErr('Please type DELETE in uppercase to confirm permanent removal.');
        return;
      }
      setErr('');
      await onConfirm({});
      return;
    }
    if (!reason.trim()) {
      setErr('A reason/remark is required and will be shown to the partner.');
      return;
    }
    if (mode === 'temp_block') {
      const n = Math.round(Number(days));
      if (!Number.isFinite(n) || n < 1 || n > 3650) {
        setErr('Enter a valid number of days (1–3650).');
        return;
      }
      setErr('');
      await onConfirm({ days: n, reason: reason.trim() });
      return;
    }
    setErr('');
    await onConfirm({ reason: reason.trim() });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#141816] p-5 sm:p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                mode === 'temp_block'
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
              }`}
            >
              {mode === 'temp_block' ? (
                <>
                  <CalendarClock className="h-3 w-3" /> Temporary Suspend
                </>
              ) : mode === 'perm_block' ? (
                <>
                  <Ban className="h-3 w-3" /> Permanent Block
                </>
              ) : (
                <>
                  <Trash2 className="h-3 w-3" /> Delete Account
                </>
              )}
            </span>
            <h2 className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white">
              {partnerName}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {mode === 'temp_block'
                ? `Suspends this ${kind} account and auto-reactivates after the set duration.`
                : mode === 'perm_block'
                  ? `Permanently locks this ${kind} out until manually unblocked by Admin.`
                  : `Permanently deletes this ${kind} and its KYC record from Firestore.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {mode === 'temp_block' && (
          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Suspension duration (days)
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {BLOCK_DAY_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDays(String(preset))}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    Number(days) === preset
                      ? 'border-amber-500 bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                      : 'border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {preset} Days
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={3650}
                value={days}
                onChange={(e) => setDays(e.target.value)}
                aria-label="Custom suspension days"
                className="w-24 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>
        )}

        {mode === 'delete' ? (
          <div className="space-y-2.5">
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-500/40 dark:bg-rose-950/40 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>This action cannot be undone. Type <strong>DELETE</strong> below to confirm.</span>
            </div>
            <input
              type="text"
              autoFocus
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="Type DELETE"
              className="min-h-[42px] w-full rounded-xl border border-rose-300 dark:border-rose-500/50 bg-white dark:bg-[#0f1412] px-3 font-mono text-sm font-bold text-slate-900 dark:text-white focus:border-rose-600 focus:outline-none"
            />
          </div>
        ) : (
          <label className="block">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Reason / Remark *
            </span>
            <textarea
              required
              rows={3}
              maxLength={400}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this account is being restricted..."
              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-rose-500 focus:outline-none"
            />
          </label>
        )}

        {err && <p className="text-xs font-semibold text-rose-600">{err}</p>}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-white/15 px-4 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || (mode === 'delete' && deleteConfirmText.trim() !== 'DELETE')}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white disabled:opacity-50 cursor-pointer ${
              mode === 'temp_block' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {mode === 'temp_block'
              ? `Suspend for ${Math.max(1, Math.round(Number(days) || 7))} Days`
              : mode === 'perm_block'
                ? 'Block Permanently'
                : 'Delete Account'}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
};
