import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../firebase/AuthContext';
import {
  createCashDepositRequest,
  createRiderWalletTopup,
  subscribeMyCashDeposits,
  subscribeMyRiderWalletTopups,
} from '../../firebase/firestoreService';
import { CashDepositDoc, RiderDoc, RiderWalletTopupDoc } from '../../types/firebase';
import { DUKANGO_DEPOSIT_UPI_ID } from '../../utils/distanceFee';
import { formatINR } from '../../utils/format';
import { computeRiderPocketSnapshot } from '../../utils/orderSplit';
import { initiateLockedPayment } from '../../services/paymentGateway';
import { useLanguage } from '../../i18n/LanguageContext';

interface RiderPocketTabProps {
  rider: RiderDoc;
}

export const RiderPocketTab: React.FC<RiderPocketTabProps> = ({ rider }) => {
  const { notify } = useToast();
  const { user } = useAuth();
  const { t } = useLanguage();
  const [deposits, setDeposits] = useState<CashDepositDoc[]>([]);
  const [walletTopups, setWalletTopups] = useState<RiderWalletTopupDoc[]>([]);
  const [depositAmount, setDepositAmount] = useState('500');
  const [utr, setUtr] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [rzpLoading, setRzpLoading] = useState(false);
  const rzpLockRef = useRef(false);

  useEffect(() => {
    const unsubDeposits = subscribeMyCashDeposits(rider.uid, setDeposits);
    const unsubTopups = subscribeMyRiderWalletTopups(rider.uid, setWalletTopups);
    return () => {
      unsubDeposits();
      unsubTopups();
    };
  }, [rider.uid]);

  const snap = computeRiderPocketSnapshot({
    completedOrdersCount: rider.completedOrdersCount ?? 0,
    disputesCount: rider.disputesCount ?? 0,
    pocketBalance: rider.pocketBalance ?? 0,
  });

  const cleanAmount = Math.max(0, Math.round(Number(depositAmount) || 0));

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const digitsOnly = utr.replace(/\D/g, '');
    if (!/^\d{12}$/.test(digitsOnly)) {
      notify('Please enter a valid 12-digit UTR number.', 'error');
      return;
    }
    if (cleanAmount < 1) {
      notify('Enter a deposit amount of at least ₹1.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await createCashDepositRequest({
        rider,
        amount: cleanAmount,
        utr: digitsOnly,
        upiId: DUKANGO_DEPOSIT_UPI_ID,
      });
      setUtr('');
      notify('Deposit submitted! Admin will verify UTR & credit your pocket.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not submit deposit.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRazorpayTopup = async () => {
    if (rzpLockRef.current || rzpLoading || submitting) return;
    if (cleanAmount < 1 || cleanAmount > 100000) {
      notify('Enter a valid top-up amount between ₹1 and ₹1,00,000.', 'error');
      return;
    }

    rzpLockRef.current = true;
    setRzpLoading(true);
    try {
      let authToken: string | undefined;
      try {
        authToken = user ? await user.getIdToken() : undefined;
      } catch {
        authToken = undefined;
      }

      const result = await initiateLockedPayment({
        purpose: 'rider_wallet_topup',
        referenceId: rider.uid,
        expectedAmountInr: cleanAmount,
        description: `Rider Wallet Top-Up — ${rider.name}`,
        receipt: `rwt_${rider.uid.slice(0, 8)}_${Date.now().toString(36)}`,
        prefill: {
          name: rider.name,
          contact: user?.phoneNumber || undefined,
          email: user?.email || undefined,
        },
        notes: {
          portal: 'rider',
          riderId: rider.uid,
        },
        authToken,
      });

      if (result.status === 'success') {
        await createRiderWalletTopup({
          rider,
          amount: cleanAmount,
          razorpay_payment_id: result.paymentId,
          razorpay_order_id: result.orderId,
          verified: result.verified,
        });
        notify(
          `Wallet top-up of ${formatINR(cleanAmount)} saved (${result.paymentId})! Verification pending.`,
          'success'
        );
      } else if (result.status === 'cancelled') {
        notify('Top-up cancelled.', 'info');
      } else {
        notify(result.error || 'Wallet top-up failed. Please try again.', 'error');
      }
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : 'Could not save wallet top-up record. Please contact support with your payment ID.',
        'error'
      );
    } finally {
      rzpLockRef.current = false;
      setRzpLoading(false);
    }
  };

  const withdrawable = Math.max(0, snap.pocketBalance);

  return (
    <div className="space-y-5">
      {/* Deposit Warning when limit hits <= 0 */}
      {snap.shouldAutoOffline && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border-2 border-rose-500 dark:border-rose-700/80 bg-rose-50 dark:bg-rose-950/40 p-4 text-rose-950 dark:text-rose-100"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700 dark:text-rose-400" />
          <div className="space-y-0.5">
            <p className="text-sm font-extrabold">Auto-Offline: Cash Deposit Required</p>
            <p className="text-xs text-rose-800 dark:text-rose-200/90 leading-relaxed">
              Your Available Cash Limit is {formatINR(snap.availableCashLimit)}. Deposit collected COD cash via DukanGo UPI QR and submit the 12-digit UTR below to go back Online.
            </p>
          </div>
        </div>
      )}

      {/* Trust Tier & Pocket Balances */}
      <section className="rounded-3xl bg-neutral-950 dark:bg-[#0a0d0c] dark:border dark:border-white/10 p-5 sm:p-6 text-white space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-orange-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{snap.tier.label}</span>
          </div>
          <span className="font-mono text-xs text-neutral-400 tabular-nums">
            {rider.completedOrdersCount ?? 0} orders · {rider.disputesCount ?? 0} disputes
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-white/10 p-3.5">
            <p className="text-[11px] font-medium text-neutral-300">{t('rider.pocketBalance')}</p>
            <p
              className={`mt-1 font-mono text-2xl font-extrabold tabular-nums ${
                snap.pocketBalance < 0 ? 'text-rose-400' : 'text-emerald-400'
              }`}
            >
              {formatINR(snap.pocketBalance)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3.5">
            <p className="text-[11px] font-medium text-neutral-300">Max Cash Limit (Tier)</p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-white tabular-nums">
              {formatINR(snap.maxCashLimit)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3.5">
            <p className="text-[11px] font-medium text-neutral-300">Available Cash Limit</p>
            <p
              className={`mt-1 font-mono text-2xl font-extrabold tabular-nums ${
                snap.availableCashLimit <= 0 ? 'text-rose-400' : 'text-orange-400'
              }`}
            >
              {formatINR(snap.availableCashLimit)}
            </p>
          </div>
        </div>

        <p className="text-[11px] text-neutral-400">
          Tiers: 0–19 orders = ₹0 (Prepaid Only) · 20–49 = ₹500 · 50–99 (0 disputes) = ₹1,000 · 100+ = ₹1,500 cap.
        </p>
      </section>

      {/* Deposit & Withdraw Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Deposit Card */}
        <form
          onSubmit={(e) => void handleDepositSubmit(e)}
          className="rounded-3xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19] p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
              <ArrowDownLeft className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-neutral-950 dark:text-zinc-100">
                Deposit Cash to DukanGo
              </h2>
              <p className="text-xs text-neutral-500 dark:text-zinc-400">
                Pay via UPI QR &amp; submit 12-digit UTR
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-orange-200 dark:border-orange-500/30 bg-orange-50/70 dark:bg-orange-500/10 p-3.5 text-xs text-neutral-800 dark:text-zinc-200 space-y-1">
            <p className="font-bold text-neutral-950 dark:text-white">
              Amount-Locked Online Top-Up (Razorpay)
            </p>
            <p className="text-[11px] text-neutral-600 dark:text-zinc-300 leading-relaxed">
              Direct editable UPI links are disabled for security. Use <strong>Top Up via Razorpay</strong> below for instant amount-locked online deposits, or submit a 12-digit UTR only after depositing COD cash at the DukanGo hub.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Amount (₹)</span>
              <input
                type="number"
                min={1}
                max={100000}
                required
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-3 font-mono text-sm font-bold text-neutral-950 dark:text-zinc-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">
                12-Digit UTR Number
              </span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={12}
                required
                placeholder="412345678901"
                value={utr}
                onChange={(e) => setUtr(e.target.value.replace(/\D/g, '').slice(0, 12))}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-3 font-mono text-sm font-bold tracking-wider text-neutral-950 dark:text-zinc-100 placeholder:text-neutral-400 dark:placeholder:text-zinc-500"
              />
            </label>
          </div>

          <button
            type="button"
            disabled={rzpLoading || submitting || cleanAmount < 1}
            onClick={() => void handleRazorpayTopup()}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] text-sm font-bold text-white shadow-sm hover:brightness-105 disabled:opacity-55 disabled:cursor-not-allowed transition cursor-pointer"
          >
            {rzpLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CreditCard className="h-4 w-4" />
            )}
            <span>
              {rzpLoading
                ? 'Opening Razorpay...'
                : `Top Up ${formatINR(cleanAmount)} via Razorpay`}
            </span>
          </button>

          <button
            type="submit"
            disabled={submitting || rzpLoading || utr.length !== 12}
            className="min-h-[46px] w-full rounded-xl bg-neutral-950 dark:bg-emerald-600 text-sm font-bold text-white hover:bg-neutral-800 dark:hover:bg-emerald-500 disabled:bg-neutral-300 dark:disabled:bg-white/10 disabled:text-neutral-600 dark:disabled:text-zinc-500 disabled:cursor-not-allowed transition cursor-pointer"
          >
            {submitting ? 'Submitting UTR...' : 'Submit Cash Deposit (Manual UTR)'}
          </button>
        </form>

        {/* Withdraw Card (Monday Payout) */}
        <div className="rounded-3xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19] p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300">
                <ArrowUpRight className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-neutral-950 dark:text-zinc-100">
                  Withdraw Earnings
                </h2>
                <p className="text-xs text-neutral-500 dark:text-zinc-400">
                  Automatic weekly Monday payout
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-neutral-100 dark:border-white/10 bg-neutral-50 dark:bg-[#0f1412] p-4 space-y-1.5">
              <p className="text-xs font-medium text-neutral-500 dark:text-zinc-400">
                Eligible for Next Monday Payout
              </p>
              <p className="font-mono text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatINR(withdrawable)}
              </p>
              <p className="text-[11px] text-neutral-600 dark:text-zinc-400 leading-relaxed">
                Positive pocket balance (delivery fee + pickup bonus + rain surge minus COD item bills) is settled directly to your registered UPI/bank every Monday.
              </p>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl bg-orange-50/80 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-700/60 p-3.5 text-xs text-orange-950 dark:text-orange-200">
              <CalendarDays className="h-4 w-4 shrink-0 text-orange-700 dark:text-orange-400" />
              <span>
                <strong>Payout Schedule:</strong> Every Monday · 10:00 AM – 6:00 PM IST
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-zinc-400 pt-2">
            <Wallet className="h-4 w-4 shrink-0" />
            <span>Keep COD item cash separate from delivery earnings.</span>
          </div>
        </div>
      </div>

      {/* Recent Online Wallet Top-Ups (Razorpay) */}
      <section className="overflow-hidden rounded-3xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19]">
        <div className="border-b border-neutral-100 dark:border-white/10 px-5 py-3.5">
          <h3 className="text-sm font-extrabold text-neutral-950 dark:text-zinc-100">
            Online Wallet Top-Ups (Razorpay)
          </h3>
        </div>
        {walletTopups.length === 0 ? (
          <p className="p-6 text-center text-xs text-neutral-500 dark:text-zinc-400">
            No Razorpay wallet top-ups yet.
          </p>
        ) : (
          <div className="divide-y divide-neutral-100 dark:divide-white/10">
            {walletTopups.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-bold text-neutral-950 dark:text-zinc-100 tabular-nums">
                    {formatINR(tx.amount)}
                  </p>
                  <p className="font-mono text-[11px] text-neutral-500 dark:text-zinc-400 truncate">
                    Pay ID: {tx.razorpay_payment_id}
                    {tx.razorpay_order_id ? ` · Order: ${tx.razorpay_order_id}` : ''}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold shrink-0 ${
                    tx.status === 'CREDITED'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                      : tx.status === 'FAILED'
                        ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                        : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {tx.status === 'CREDITED' ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <Clock className="h-3 w-3" />
                  )}
                  {tx.status === 'PENDING_VERIFICATION' ? 'VERIFYING' : tx.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Cash Deposit History */}
      <section className="overflow-hidden rounded-3xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19]">
        <div className="border-b border-neutral-100 dark:border-white/10 px-5 py-3.5">
          <h3 className="text-sm font-extrabold text-neutral-950 dark:text-zinc-100">
            Recent Cash Deposits
          </h3>
        </div>
        {deposits.length === 0 ? (
          <p className="p-6 text-center text-xs text-neutral-500 dark:text-zinc-400">
            No deposits submitted yet.
          </p>
        ) : (
          <div className="divide-y divide-neutral-100 dark:divide-white/10">
            {deposits.map((dep) => (
              <div key={dep.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-bold text-neutral-950 dark:text-zinc-100 tabular-nums">
                    {formatINR(dep.amount)}
                  </p>
                  <p className="font-mono text-[11px] text-neutral-500 dark:text-zinc-400 truncate">
                    UTR: {dep.utr}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold shrink-0 ${
                    dep.status === 'APPROVED'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                      : dep.status === 'REJECTED'
                        ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                        : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {dep.status === 'APPROVED' ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <Clock className="h-3 w-3" />
                  )}
                  {dep.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
