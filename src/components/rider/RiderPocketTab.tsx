import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import {
  createCashDepositRequest,
  subscribeMyCashDeposits,
} from '../../firebase/firestoreService';
import { CashDepositDoc, RiderDoc } from '../../types/firebase';
import { DUKANGO_DEPOSIT_UPI_ID } from '../../utils/distanceFee';
import { formatINR } from '../../utils/format';
import { computeRiderPocketSnapshot } from '../../utils/orderSplit';
import { SimulatedQR } from '../SimulatedQR';

interface RiderPocketTabProps {
  rider: RiderDoc;
}

export const RiderPocketTab: React.FC<RiderPocketTabProps> = ({ rider }) => {
  const { notify } = useToast();
  const [deposits, setDeposits] = useState<CashDepositDoc[]>([]);
  const [depositAmount, setDepositAmount] = useState('500');
  const [utr, setUtr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const unsub = subscribeMyCashDeposits(rider.uid, setDeposits);
    return () => unsub();
  }, [rider.uid]);

  const snap = computeRiderPocketSnapshot({
    completedOrdersCount: rider.completedOrdersCount ?? 0,
    disputesCount: rider.disputesCount ?? 0,
    pocketBalance: rider.pocketBalance ?? 0,
  });

  const cleanAmount = Math.max(0, Math.round(Number(depositAmount) || 0));
  const upiUri = `upi://pay?pa=${encodeURIComponent(DUKANGO_DEPOSIT_UPI_ID)}&pn=${encodeURIComponent('DukanGo Rewari')}&am=${cleanAmount > 0 ? cleanAmount.toFixed(2) : '500.00'}&cu=INR&tn=${encodeURIComponent('Pocket-' + rider.uid.slice(0, 8))}`;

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

  const withdrawable = Math.max(0, snap.pocketBalance);

  return (
    <div className="space-y-5">
      {/* Deposit Warning when limit hits <= 0 */}
      {snap.shouldAutoOffline && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border-2 border-rose-500 bg-rose-50 p-4 text-rose-950"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
          <div className="space-y-0.5">
            <p className="text-sm font-extrabold">Auto-Offline: Cash Deposit Required</p>
            <p className="text-xs text-rose-800 leading-relaxed">
              Your Available Cash Limit is {formatINR(snap.availableCashLimit)}. Deposit collected COD cash via DukanGo UPI QR and submit the 12-digit UTR below to go back Online.
            </p>
          </div>
        </div>
      )}

      {/* Trust Tier & Pocket Balances */}
      <section className="rounded-3xl bg-neutral-950 p-5 sm:p-6 text-white space-y-4">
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
            <p className="text-[11px] font-medium text-neutral-300">Pocket Balance</p>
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
          className="rounded-3xl border border-neutral-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <ArrowDownLeft className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-neutral-950">Deposit Cash to DukanGo</h2>
              <p className="text-xs text-neutral-500">Pay via UPI QR &amp; submit 12-digit UTR</p>
            </div>
          </div>

          <div className="flex flex-col items-center rounded-2xl bg-neutral-50 py-4 px-3">
            <SimulatedQR value={upiUri} size={148} label={DUKANGO_DEPOSIT_UPI_ID} />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">Amount (₹)</span>
              <input
                type="number"
                min={1}
                max={100000}
                required
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3 font-mono text-sm font-bold text-neutral-950"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">12-Digit UTR Number</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={12}
                required
                placeholder="412345678901"
                value={utr}
                onChange={(e) => setUtr(e.target.value.replace(/\D/g, '').slice(0, 12))}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3 font-mono text-sm font-bold tracking-wider text-neutral-950"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting || utr.length !== 12}
            className="min-h-[46px] w-full rounded-xl bg-neutral-950 text-sm font-bold text-white hover:bg-neutral-800 disabled:bg-neutral-300 disabled:text-neutral-600 disabled:cursor-not-allowed transition cursor-pointer"
          >
            {submitting ? 'Submitting UTR...' : 'Submit Cash Deposit'}
          </button>
        </form>

        {/* Withdraw Card (Monday Payout) */}
        <div className="rounded-3xl border border-neutral-200 bg-white p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-700">
                <ArrowUpRight className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-neutral-950">Withdraw Earnings</h2>
                <p className="text-xs text-neutral-500">Automatic weekly Monday payout</p>
              </div>
            </div>

            <div className="rounded-2xl border border-neutral-100 bg-neutral-50 p-4 space-y-1.5">
              <p className="text-xs font-medium text-neutral-500">Eligible for Next Monday Payout</p>
              <p className="font-mono text-3xl font-extrabold text-emerald-700 tabular-nums">
                {formatINR(withdrawable)}
              </p>
              <p className="text-[11px] text-neutral-600 leading-relaxed">
                Positive pocket balance (delivery fee + pickup bonus + rain surge minus COD item bills) is settled directly to your registered UPI/bank every Monday.
              </p>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl bg-orange-50/80 border border-orange-200 p-3.5 text-xs text-orange-950">
              <CalendarDays className="h-4 w-4 shrink-0 text-orange-700" />
              <span>
                <strong>Payout Schedule:</strong> Every Monday · 10:00 AM – 6:00 PM IST
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-neutral-500 pt-2">
            <Wallet className="h-4 w-4 shrink-0" />
            <span>Keep COD item cash separate from delivery earnings.</span>
          </div>
        </div>
      </div>

      {/* Recent Cash Deposit History */}
      <section className="overflow-hidden rounded-3xl border border-neutral-200 bg-white">
        <div className="border-b border-neutral-100 px-5 py-3.5">
          <h3 className="text-sm font-extrabold text-neutral-950">Recent Cash Deposits</h3>
        </div>
        {deposits.length === 0 ? (
          <p className="p-6 text-center text-xs text-neutral-500">No deposits submitted yet.</p>
        ) : (
          <div className="divide-y divide-neutral-100">
            {deposits.map((dep) => (
              <div key={dep.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-bold text-neutral-950 tabular-nums">
                    {formatINR(dep.amount)}
                  </p>
                  <p className="font-mono text-[11px] text-neutral-500 truncate">UTR: {dep.utr}</p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold shrink-0 ${
                    dep.status === 'APPROVED'
                      ? 'bg-emerald-50 text-emerald-800'
                      : dep.status === 'REJECTED'
                        ? 'bg-rose-50 text-rose-800'
                        : 'bg-amber-50 text-amber-800'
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
