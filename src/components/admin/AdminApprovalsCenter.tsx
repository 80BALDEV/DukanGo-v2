import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Banknote,
  Bike,
  CheckCircle2,
  ShieldCheck,
  Store,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import {
  markManualRefundSent,
  markOrdersRiderPayoutPaid,
  markOrdersShopPayoutPaid,
  markRefundBankCreditReceived,
  rejectPartnerWithRemarks,
  rejectRefundRequest,
  reviewCashDeposit,
  setRiderApprovalStatus,
  setShopApprovalStatus,
} from '../../firebase/firestoreService';
import {
  CashDepositDoc,
  ManualPayoutMode,
  OrderDoc,
  RefundInternalLogDoc,
  RefundRequestDoc,
  RiderDoc,
  RiderKycDoc,
  ShopDoc,
  ShopKycDoc,
} from '../../types/firebase';
import { getShopPhotoList, wasPartnerResubmitted } from '../../utils/accountHelpers';
import { formatINR } from '../../utils/format';
import { ShopPhotosGalleryModal } from '../media/ShopPhotosGalleryModal';
import { RejectPartnerModal } from './AdminPartnerModals';
import { ProfileDrawerTarget } from './adminTypes';

interface AdminApprovalsCenterProps {
  riders: RiderDoc[];
  shops: ShopDoc[];
  orders: OrderDoc[];
  cashDeposits: CashDepositDoc[];
  refundRequests?: RefundRequestDoc[];
  refundInternalLogs?: Record<string, RefundInternalLogDoc>;
  riderKycMap: Record<string, RiderKycDoc>;
  shopKycMap: Record<string, ShopKycDoc>;
  hideSensitiveFinance?: boolean;
  onOpenProfile: (target: ProfileDrawerTarget) => void;
}

type ApprovalFilter = 'ALL' | 'RIDERS' | 'STORES' | 'DEPOSITS' | 'PAYOUTS' | 'REFUNDS';

export const AdminApprovalsCenter: React.FC<AdminApprovalsCenterProps> = ({
  riders,
  shops,
  orders,
  cashDeposits,
  refundRequests = [],
  refundInternalLogs = {},
  riderKycMap,
  shopKycMap,
  hideSensitiveFinance = false,
  onOpenProfile,
}) => {
  const { notify } = useToast();
  const [filter, setFilter] = useState<ApprovalFilter>('ALL');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [refundModeMap, setRefundModeMap] = useState<Record<string, ManualPayoutMode>>({});
  const [refundUtrMap, setRefundUtrMap] = useState<Record<string, string>>({});
  const [refundNoteMap, setRefundNoteMap] = useState<Record<string, string>>({});
  const [rejectTarget, setRejectTarget] = useState<{ kind: 'shop' | 'rider'; id: string; name: string } | null>(null);
  const [galleryTarget, setGalleryTarget] = useState<{ shopName: string; photos: string[]; index: number } | null>(null);

  const pendingRiders = useMemo(
    () => riders.filter((r) => r.approvalStatus === 'PENDING_KYC'),
    [riders]
  );
  const pendingShops = useMemo(
    () => shops.filter((s) => s.approvalStatus === 'PENDING_KYC'),
    [shops]
  );
  const pendingDeposits = useMemo(
    () => cashDeposits.filter((d) => d.status === 'PENDING'),
    [cashDeposits]
  );

  const shopPayoutGroups = useMemo(() => {
    const map = new Map<string, { shopId: string; shopName: string; amount: number; orders: OrderDoc[] }>();
    for (const o of orders) {
      if (o.status !== 'DELIVERED' || o.shopPayoutSettled) continue;
      const amt = o.shopPayableAmount ?? o.subtotal ?? 0;
      const cur = map.get(o.shopId) || { shopId: o.shopId, shopName: o.shopName, amount: 0, orders: [] };
      cur.amount += amt;
      cur.orders.push(o);
      map.set(o.shopId, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
  }, [orders]);

  const riderPayoutGroups = useMemo(() => {
    const map = new Map<string, { riderId: string; riderName: string; amount: number; orders: OrderDoc[] }>();
    for (const o of orders) {
      if (!o.riderId || o.status !== 'DELIVERED' || o.riderPayoutSettled) continue;
      const amt = o.riderEarningAmount ?? o.riderEarning ?? 0;
      const cur = map.get(o.riderId) || {
        riderId: o.riderId,
        riderName: o.riderName || 'Rider',
        amount: 0,
        orders: [],
      };
      cur.amount += amt;
      cur.orders.push(o);
      map.set(o.riderId, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
  }, [orders]);

  const pendingRefunds = useMemo(
    () => refundRequests.filter((r) => r.publicStatus === 'pending'),
    [refundRequests]
  );

  const payoutsTotalCount = hideSensitiveFinance
    ? 0
    : shopPayoutGroups.length + riderPayoutGroups.length;
  const totalPending =
    pendingRiders.length +
    pendingShops.length +
    (hideSensitiveFinance ? 0 : pendingDeposits.length + pendingRefunds.length) +
    payoutsTotalCount;

  const runAction = async (key: string, fn: () => Promise<void>, successMsg: string) => {
    if (busyKey) return;
    setBusyKey(key);
    try {
      await fn();
      notify(successMsg, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const filters: { id: ApprovalFilter; label: string; count: number }[] = [
    { id: 'ALL', label: 'All Pending', count: totalPending },
    { id: 'RIDERS', label: 'Riders KYC', count: pendingRiders.length },
    { id: 'STORES', label: 'Stores', count: pendingShops.length },
    ...(hideSensitiveFinance
      ? []
      : [
          { id: 'REFUNDS' as ApprovalFilter, label: 'Refunds', count: pendingRefunds.length },
          { id: 'DEPOSITS' as ApprovalFilter, label: 'Cash Deposits', count: pendingDeposits.length },
          { id: 'PAYOUTS' as ApprovalFilter, label: 'Payouts', count: payoutsTotalCount },
        ]),
  ];

  const showRiders = filter === 'ALL' || filter === 'RIDERS';
  const showStores = filter === 'ALL' || filter === 'STORES';
  const showRefunds = !hideSensitiveFinance && (filter === 'ALL' || filter === 'REFUNDS');
  const showDeposits = !hideSensitiveFinance && (filter === 'ALL' || filter === 'DEPOSITS');
  const showPayouts = !hideSensitiveFinance && (filter === 'ALL' || filter === 'PAYOUTS');

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-5"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--dg-accent-soft)] px-2.5 py-0.5 text-[11px] font-bold dg-admin-accent-text">
            <ShieldCheck className="h-3 w-3" /> Unified Verification Desk
          </span>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Approvals &amp; Settlements
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            1-click approval for Rider KYC, Partner Stores, COD Cash Deposits, and Weekly Payouts.
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition cursor-pointer ${
              filter === f.id
                ? 'border-transparent dg-admin-accent-bg shadow-sm'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300'
            }`}
          >
            <span>{f.label}</span>
            <span className="rounded-md bg-black/15 px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
              {f.count}
            </span>
          </button>
        ))}
      </div>

      {totalPending === 0 && (
        <div className="dg-admin-surface rounded-3xl py-16 text-center px-4">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
          <p className="mt-3 text-base font-extrabold text-slate-900 dark:text-white">
            All caught up!
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Zero pending KYC requests, deposits, or settlements right now.
          </p>
        </div>
      )}

      {/* Pending Riders KYC */}
      {showRiders && pendingRiders.length > 0 && (
        <section className="space-y-3">
          <h2 className="inline-flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <Bike className="h-4 w-4 text-amber-400" /> Pending Rider KYC ({pendingRiders.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {pendingRiders.map((r) => {
              const kyc = riderKycMap[r.uid];
              const isBusy = busyKey === `r-${r.uid}`;
              return (
                <article key={r.uid} className="dg-admin-surface rounded-3xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-bold text-slate-900 dark:text-white truncate">{r.name}</p>
                        {wasPartnerResubmitted(r, kyc) && (
                          <span className="rounded-md bg-sky-500/15 border border-sky-400/40 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-700 dark:text-sky-300">
                            Resubmitted
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {r.vehicle} · {[r.city, r.state].filter(Boolean).join(', ') || r.area}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenProfile({ kind: 'rider', data: r })}
                      className="rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1 text-[11px] font-bold hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      Docs
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                    <span className={kyc?.aadhaarPhotoUrl ? 'rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-700 dark:text-emerald-300' : 'rounded-md bg-rose-500/15 px-2 py-0.5 text-rose-700 dark:text-rose-300'}>
                      Aadhaar {kyc?.aadhaarPhotoUrl ? '✓' : 'Missing'}
                    </span>
                    <span className={kyc?.panPhotoUrl ? 'rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-700 dark:text-emerald-300' : 'rounded-md bg-slate-500/15 px-2 py-0.5 text-slate-600 dark:text-slate-300'}>
                      PAN {kyc?.panPhotoUrl ? '✓' : 'Pending'}
                    </span>
                    <span className={kyc?.licensePhotoUrl || kyc?.idCardUrl ? 'rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-700 dark:text-emerald-300' : 'rounded-md bg-rose-500/15 px-2 py-0.5 text-rose-700 dark:text-rose-300'}>
                      DL {kyc?.licensePhotoUrl || kyc?.idCardUrl ? '✓' : 'Missing'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(
                          `r-${r.uid}`,
                          () => setRiderApprovalStatus(r.uid, 'APPROVED'),
                          `${r.name} approved live!`
                        )
                      }
                      className="dg-admin-btn-primary inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-bold disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setRejectTarget({ kind: 'rider', id: r.uid, name: r.name })}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/40 px-4 text-xs font-bold text-rose-700 dark:text-rose-300 disabled:opacity-60 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Pending Stores */}
      {showStores && pendingShops.length > 0 && (
        <section className="space-y-3">
          <h2 className="inline-flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <Store className="h-4 w-4 text-sky-400" /> Pending Store Onboarding ({pendingShops.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {pendingShops.map((s) => {
              const kyc = shopKycMap[s.id];
              const isBusy = busyKey === `s-${s.id}`;
              return (
                <article key={s.id} className="dg-admin-surface rounded-3xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-bold text-slate-900 dark:text-white truncate">{s.name}</p>
                        {wasPartnerResubmitted(s, kyc) && (
                          <span className="rounded-md bg-sky-500/15 border border-sky-400/40 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-700 dark:text-sky-300">
                            Resubmitted
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {s.shopCategory || s.category} · {[s.city, s.district, s.state].filter(Boolean).join(', ')}
                      </p>
                      {kyc?.ownerName && (
                        <p className="text-[11px] text-slate-400 mt-0.5">Owner: {kyc.ownerName}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenProfile({ kind: 'shop', data: s })}
                      className="rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1 text-[11px] font-bold hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      Review
                    </button>
                  </div>
                  {(() => {
                    const anglePhotos = getShopPhotoList(s, kyc);
                    if (anglePhotos.length === 0) return null;
                    return (
                      <div className="space-y-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Shop Photos ({anglePhotos.length} angle{anglePhotos.length === 1 ? '' : 's'})
                        </p>
                        <div className="grid grid-cols-4 gap-1.5">
                          {anglePhotos.slice(0, 4).map((url, idx) => (
                            <button
                              key={`${s.id}-ang-${idx}`}
                              type="button"
                              onClick={() => setGalleryTarget({ shopName: s.name, photos: anglePhotos, index: idx })}
                              className="overflow-hidden rounded-xl border border-slate-200 dark:border-white/10 hover:border-emerald-400 cursor-pointer"
                            >
                              <img
                                src={url}
                                alt={`${s.name} angle ${idx + 1}`}
                                className="h-12 w-full object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(
                          `s-${s.id}`,
                          () => setShopApprovalStatus(s.id, 'APPROVED'),
                          `${s.name} approved live!`
                        )
                      }
                      className="dg-admin-btn-primary inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-bold disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve Store
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setRejectTarget({ kind: 'shop', id: s.id, name: s.name })}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/40 px-4 text-xs font-bold text-rose-700 dark:text-rose-300 disabled:opacity-60 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Pending Cash Deposits */}
      {showDeposits && pendingDeposits.length > 0 && (
        <section className="space-y-3">
          <h2 className="inline-flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <Banknote className="h-4 w-4 text-emerald-400" /> Rider COD Cash Deposits ({pendingDeposits.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {pendingDeposits.map((d) => {
              const isBusy = busyKey === `d-${d.id}`;
              return (
                <article key={d.id} className="dg-admin-surface rounded-3xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">{d.riderName}</p>
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        UTR: {d.utr}
                      </p>
                    </div>
                    <span className="font-mono text-lg font-extrabold dg-admin-accent-text tabular-nums">
                      {formatINR(d.amount)}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(
                          `d-${d.id}`,
                          () => reviewCashDeposit(d, 'APPROVED'),
                          `Approved ${formatINR(d.amount)} deposit for ${d.riderName}.`
                        )
                      }
                      className="dg-admin-btn-primary inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-bold disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve Deposit
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(
                          `d-${d.id}`,
                          () => reviewCashDeposit(d, 'REJECTED'),
                          `Rejected deposit from ${d.riderName}.`
                        )
                      }
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/40 px-4 text-xs font-bold text-rose-700 dark:text-rose-300 disabled:opacity-60 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Pending Weekly Settlements / Payouts */}
      {showPayouts && payoutsTotalCount > 0 && (
        <section className="space-y-3">
          <h2 className="inline-flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <Wallet className="h-4 w-4 text-violet-400" /> Pending Weekly Payouts ({payoutsTotalCount})
          </h2>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {shopPayoutGroups.map((g) => {
              const isBusy = busyKey === `sp-${g.shopId}`;
              return (
                <article key={`sp-${g.shopId}`} className="dg-admin-surface rounded-3xl p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-sky-500">
                      Store Payout
                    </p>
                    <p className="truncate font-bold text-slate-900 dark:text-white">{g.shopName}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {g.orders.length} delivered orders · {formatINR(g.amount)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void runAction(
                        `sp-${g.shopId}`,
                        () => markOrdersShopPayoutPaid(g.orders),
                        `Marked ${g.shopName} payout settled!`
                      )
                    }
                    className="dg-admin-btn-primary shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-60 cursor-pointer"
                  >
                    Mark Paid
                  </button>
                </article>
              );
            })}
            {riderPayoutGroups.map((g) => {
              const isBusy = busyKey === `rp-${g.riderId}`;
              return (
                <article key={`rp-${g.riderId}`} className="dg-admin-surface rounded-3xl p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-500">
                      Rider Payout
                    </p>
                    <p className="truncate font-bold text-slate-900 dark:text-white">{g.riderName}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {g.orders.length} delivered trips · {formatINR(g.amount)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void runAction(
                        `rp-${g.riderId}`,
                        () => markOrdersRiderPayoutPaid(g.orders),
                        `Marked ${g.riderName} payout settled!`
                      )
                    }
                    className="dg-admin-btn-primary shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-60 cursor-pointer"
                  >
                    Mark Paid
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}
      {/* Pending Manual Refund Requests (Privacy-First Internal Desk) */}
      {showRefunds && pendingRefunds.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
              <Banknote className="h-4 w-4 text-rose-400" /> Manual Refund Queue ({pendingRefunds.length})
            </h2>
            <span className="text-[11px] text-slate-400">
              ONLY Customer Refunds are manual (IMPS/NEFT/UPI). Zero automatic gateway refund APIs are called.
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {pendingRefunds.map((req) => {
              const internal = refundInternalLogs[req.requestId];
              const isBusy = busyKey === `ref-${req.requestId}`;
              const mode = refundModeMap[req.requestId] || 'IMPS';
              const utr = refundUtrMap[req.requestId] || '';
              const note = refundNoteMap[req.requestId] || '';
              const bankCredited = Boolean(internal?.bankCreditReceived);
              const linkedOrder = orders.find((o) => o.id === req.orderId);
              const gwPaymentId =
                internal?.gatewayPaymentId || linkedOrder?.razorpay_payment_id || '';
              return (
                <article
                  key={req.requestId}
                  className="dg-admin-surface rounded-3xl p-4 space-y-3 border border-rose-500/20"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-rose-400">
                        {req.role} · {req.orderNumber || req.orderId}
                      </p>
                      <p className="font-bold text-slate-900 dark:text-white truncate">
                        {req.userName} {req.phone ? `· ${req.phone}` : ''}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <strong>{req.reason}</strong> — {req.description}
                      </p>
                    </div>
                    <span className="font-mono text-lg font-extrabold text-rose-400 tabular-nums shrink-0">
                      {formatINR(req.amount)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                    <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-amber-300">
                      User Sees: PENDING
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 ${
                        bankCredited
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-slate-500/20 text-slate-300'
                      }`}
                    >
                      Bank Credit: {bankCredited ? 'RECEIVED ✓' : 'AWAITING'}
                    </span>
                    {gwPaymentId && (
                      <span className="rounded-md bg-white/5 px-2 py-0.5 font-mono text-slate-300">
                        PayID: {gwPaymentId}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <select
                      aria-label="Manual payout mode"
                      value={mode}
                      onChange={(e) =>
                        setRefundModeMap((prev) => ({
                          ...prev,
                          [req.requestId]: e.target.value as ManualPayoutMode,
                        }))
                      }
                      className="min-h-[36px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f1412] px-2.5 text-xs font-semibold text-slate-900 dark:text-white"
                    >
                      <option value="IMPS">IMPS</option>
                      <option value="NEFT">NEFT</option>
                      <option value="UPI">UPI</option>
                      <option value="bank_transfer">Bank Transfer</option>
                    </select>
                    <input
                      type="text"
                      placeholder="UTR / Ref (Optional)"
                      value={utr}
                      onChange={(e) =>
                        setRefundUtrMap((prev) => ({ ...prev, [req.requestId]: e.target.value }))
                      }
                      className="min-h-[36px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f1412] px-2.5 font-mono text-xs text-slate-900 dark:text-white sm:col-span-2"
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Internal admin note (never visible to user)"
                    value={note}
                    onChange={(e) =>
                      setRefundNoteMap((prev) => ({ ...prev, [req.requestId]: e.target.value }))
                    }
                    className="min-h-[36px] w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f1412] px-3 text-xs text-slate-900 dark:text-white"
                  />

                  <div className="flex flex-wrap gap-2">
                    {!bankCredited && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void runAction(
                            `ref-${req.requestId}`,
                            () =>
                              markRefundBankCreditReceived({
                                requestId: req.requestId,
                                gatewaySource: 'razorpay',
                                gatewayPaymentId: gwPaymentId,
                                adminInternalNote: note || 'Bank credit confirmed internally.',
                              }),
                            'Internal bank credit marked received. User still sees PENDING.'
                          )
                        }
                        className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 text-[11px] font-bold text-sky-300 disabled:opacity-60 cursor-pointer"
                      >
                        Mark Bank Credit Received
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy || !bankCredited}
                      title={
                        !bankCredited
                          ? 'Step 1 required: Mark Bank Credit Received first.'
                          : 'Confirm manual IMPS/NEFT/UPI refund sent'
                      }
                      onClick={() =>
                        void runAction(
                          `ref-${req.requestId}`,
                          () =>
                            markManualRefundSent({
                              request: req,
                              gatewaySource: 'razorpay',
                              gatewayPaymentId: gwPaymentId,
                              mode,
                              refUtr: utr,
                              adminInternalNote: note,
                            }),
                          `Manual ${mode} refund completed for ${req.userName}.`
                        )
                      }
                      className="dg-admin-btn-primary inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-[11px] font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark Manual Refund Sent
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(
                          `ref-${req.requestId}`,
                          () =>
                            rejectRefundRequest({
                              requestId: req.requestId,
                              publicReason:
                                'Your refund request could not be approved after review. Contact support for help.',
                              adminInternalNote: note || 'Rejected by admin review',
                              gatewaySource: 'razorpay',
                              gatewayPaymentId: gwPaymentId,
                            }),
                          `Refund request ${req.requestId} rejected.`
                        )
                      }
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/40 px-3 text-[11px] font-bold text-rose-700 dark:text-rose-300 disabled:opacity-60 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                  {!bankCredited && (
                    <p className="text-[11px] text-amber-300/90">
                      Step 1 required: mark bank credit received before sending manual refund.
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      <RejectPartnerModal
        open={Boolean(rejectTarget)}
        kind={rejectTarget?.kind || 'shop'}
        partnerName={rejectTarget?.name || ''}
        busy={Boolean(rejectTarget && busyKey === `${rejectTarget.kind === 'shop' ? 's' : 'r'}-${rejectTarget.id}`)}
        onClose={() => setRejectTarget(null)}
        onConfirm={async ({ reason, flaggedFields }) => {
          if (!rejectTarget) return;
          const target = rejectTarget;
          await runAction(
            `${target.kind === 'shop' ? 's' : 'r'}-${target.id}`,
            () => rejectPartnerWithRemarks(target.kind, target.id, { reason, flaggedFields }),
            `${target.name} rejected with remarks.`
          );
          setRejectTarget(null);
        }}
      />

      <ShopPhotosGalleryModal
        open={Boolean(galleryTarget)}
        shopName={galleryTarget?.shopName || ''}
        photos={galleryTarget?.photos || []}
        initialIndex={galleryTarget?.index || 0}
        onClose={() => setGalleryTarget(null)}
      />
    </motion.div>
  );
};
