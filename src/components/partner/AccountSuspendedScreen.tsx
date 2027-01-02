import React, { useState } from 'react';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  Loader2,
  LogOut,
  Mail,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { submitAccountAppealTicket } from '../../firebase/firestoreService';
import { PartnerAccountStatus } from '../../types/firebase';
import {
  buildAppealMailtoUrl,
  formatUnblockDate,
  getRemainingBlockDays,
  SUPPORT_EMAIL,
} from '../../utils/accountHelpers';

interface AccountSuspendedScreenProps {
  role: 'shopkeeper' | 'rider';
  uid: string;
  partnerIdCode?: string;
  partnerName: string;
  phone?: string;
  accountStatus: PartnerAccountStatus;
  blockedUntil?: unknown;
  blockedDays?: number | null;
  blockReason?: string;
  onSignOut: () => void;
}

export const AccountSuspendedScreen: React.FC<AccountSuspendedScreenProps> = ({
  role,
  uid,
  partnerIdCode,
  partnerName,
  phone,
  accountStatus,
  blockedUntil,
  blockedDays,
  blockReason,
  onSignOut,
}) => {
  const [appealText, setAppealText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isTemp = accountStatus === 'temp_blocked';
  const remainingDays = isTemp ? getRemainingBlockDays(blockedUntil) : 0;
  const unblockDateLabel = isTemp ? formatUnblockDate(blockedUntil) : '';
  const displayDays = blockedDays && blockedDays > 0 ? blockedDays : remainingDays;

  const mailtoUrl = buildAppealMailtoUrl({
    partnerId: partnerIdCode || uid,
    partnerName,
    role,
    blockStatus: accountStatus,
    blockReason,
  });

  const handleAppealSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (appealText.trim().length < 5) {
      setError('Please write at least a short explanation (minimum 5 characters).');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await submitAccountAppealTicket({
        uid,
        name: partnerName,
        phone,
        role,
        partnerIdCode,
        blockStatus: accountStatus,
        message: appealText.trim(),
      });
      setSubmitted(true);
      setAppealText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit your appeal. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-8 sm:py-12">
      <div className="overflow-hidden rounded-3xl border border-rose-200 dark:border-rose-500/35 bg-white dark:bg-[#141816] shadow-xl">
        {/* Status Header */}
        <div
          className={`px-6 py-5 text-white ${
            isTemp
              ? 'bg-gradient-to-br from-amber-600 to-orange-600'
              : 'bg-gradient-to-br from-rose-700 to-red-800'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm">
                {isTemp ? <CalendarClock className="h-6 w-6" /> : <Ban className="h-6 w-6" />}
              </span>
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                  {isTemp
                    ? `Temporarily Suspended${displayDays > 0 ? ` for ${displayDays} days` : ''}`
                    : 'Permanently Blocked'}
                </span>
                <h1 className="mt-1 text-xl font-extrabold tracking-tight">
                  Account Access Restricted
                </h1>
              </div>
            </div>
          </div>
          <p className="mt-2 text-xs text-white/90">
            {partnerName} · ID: <span className="font-mono font-bold">{partnerIdCode || uid.slice(0, 8)}</span>
          </p>
        </div>

        <div className="space-y-5 p-6">
          {/* Unblock Date Banner */}
          {isTemp && unblockDateLabel && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-200 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-950/35 px-4 py-3">
              <div className="text-xs">
                <p className="font-semibold text-amber-800 dark:text-amber-300">
                  Unblocks automatically on
                </p>
                <p className="text-base font-extrabold text-amber-950 dark:text-amber-200">
                  {unblockDateLabel}
                </p>
              </div>
              {remainingDays > 0 && (
                <span className="rounded-xl bg-amber-200/80 dark:bg-amber-500/20 px-3 py-1.5 text-xs font-extrabold text-amber-900 dark:text-amber-200">
                  {remainingDays} day{remainingDays === 1 ? '' : 's'} left
                </span>
              )}
            </div>
          )}

          {/* Admin Reason */}
          <div className="rounded-2xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0f1412] p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
              <ShieldAlert className="h-4 w-4" />
              Reason from DukanGo Admin
            </div>
            <p className="mt-2 text-sm font-medium text-neutral-800 dark:text-zinc-200 whitespace-pre-wrap">
              {blockReason?.trim() ||
                'Your account violated platform policy or requires verification review. Contact support for clarification.'}
            </p>
          </div>

          {/* Help & Support Appeal Section */}
          <div className="space-y-3 rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#111614] p-4">
            <div>
              <h2 className="text-sm font-extrabold text-neutral-900 dark:text-zinc-100">
                Help &amp; Support — Appeal This Action
              </h2>
              <p className="text-xs text-neutral-500 dark:text-zinc-400">
                Submit an appeal directly to the Admin team or send an email to{' '}
                <span className="font-semibold text-neutral-800 dark:text-zinc-200">{SUPPORT_EMAIL}</span>.
              </p>
            </div>

            {submitted ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Appeal submitted! Our support team will review your request and respond shortly.
                </span>
              </div>
            ) : (
              <form onSubmit={(e) => void handleAppealSubmit(e)} className="space-y-2.5">
                <textarea
                  rows={3}
                  maxLength={500}
                  value={appealText}
                  onChange={(e) => setAppealText(e.target.value)}
                  placeholder="Explain why your account should be restored or attach context..."
                  className="w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] px-3 py-2 text-sm text-neutral-900 dark:text-zinc-100 placeholder:text-neutral-400 focus:border-neutral-900 dark:focus:border-emerald-500 focus:outline-none"
                />
                {error && (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-900 dark:bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-neutral-800 dark:hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {submitting ? 'Submitting Appeal...' : 'Submit In-App Appeal'}
                </button>
              </form>
            )}

            <a
              href={mailtoUrl}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 dark:border-white/15 bg-neutral-50 dark:bg-white/[0.04] px-4 text-xs font-bold text-neutral-800 dark:text-zinc-100 hover:bg-neutral-100 dark:hover:bg-white/10"
            >
              <Mail className="h-4 w-4" />
              Email Support ({SUPPORT_EMAIL})
            </a>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-neutral-200 dark:border-white/10 text-xs font-semibold text-neutral-600 dark:text-zinc-400 hover:bg-neutral-100 dark:hover:bg-white/5 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
};
