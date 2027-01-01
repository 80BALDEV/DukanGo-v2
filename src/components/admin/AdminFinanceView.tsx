import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  History,
  Lock,
  Save,
  Send,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import {
  DEFAULT_PROFIT_GUARD_CONFIG,
  dispatchAutomatedWeeklyPayout,
  getShopPayoutBank,
  logRateAuditChange,
  saveProfitGuardConfig,
  upsertWeeklyPayoutAdmin,
  verifyShopPayoutBankAdmin,
} from '../../firebase/firestoreService';
import {
  ACTIVE_PAYOUT_PROVIDER,
  PAYOUT_PROVIDER_LABELS,
  PayoutProvider,
} from '../../services/paymentGateway';
import {
  FinanceLedgerDoc,
  OrderDoc,
  ProfitGuardConfigDoc,
  RateAuditLogDoc,
  RefundRequestDoc,
  ShopDoc,
  ShopPayoutBankDoc,
  WeeklyPayoutDoc,
  WeeklyPayoutStatus,
} from '../../types/firebase';
import { formatINR } from '../../utils/format';

interface AdminFinanceViewProps {
  orders: OrderDoc[];
  shops: ShopDoc[];
  refundRequests: RefundRequestDoc[];
  financeLedger: FinanceLedgerDoc[];
  weeklyPayouts: WeeklyPayoutDoc[];
  profitGuardConfig: ProfitGuardConfigDoc;
  rateAuditLogs: RateAuditLogDoc[];
}

function getCurrentWeekKey(): string {
  const now = new Date();
  const oneJan = new Date(now.getFullYear(), 0, 1);
  const weekNum = Math.ceil(((now.getTime() - oneJan.getTime()) / 86400000 + oneJan.getDay() + 1) / 7);
  return `${now.getFullYear()}-W${String(weekNum).padStart(2, '0')}`;
}

export const AdminFinanceView: React.FC<AdminFinanceViewProps> = ({
  orders,
  shops,
  refundRequests,
  financeLedger,
  weeklyPayouts,
  profitGuardConfig,
  rateAuditLogs,
}) => {
  const { notify } = useToast();
  const [provider, setProvider] = useState<PayoutProvider>(ACTIVE_PAYOUT_PROVIDER);
  const [draft, setDraft] = useState<Omit<ProfitGuardConfigDoc, 'updatedAt'>>({
    ...DEFAULT_PROFIT_GUARD_CONFIG,
    ...profitGuardConfig,
  });
  const [savingCfg, setSavingCfg] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bankMap, setBankMap] = useState<Record<string, ShopPayoutBankDoc | null>>({});
  const [ledgerStatusFilter, setLedgerStatusFilter] = useState<'all' | WeeklyPayoutStatus>('all');
  const [ledgerSearch, setLedgerSearch] = useState('');

  useEffect(() => {
    setDraft({ ...DEFAULT_PROFIT_GUARD_CONFIG, ...profitGuardConfig });
  }, [profitGuardConfig]);

  // Fetch bank account verification records for shops
  useEffect(() => {
    let active = true;
    const loadBanks = async () => {
      const entries = await Promise.all(
        shops.slice(0, 60).map(async (s) => [s.id, await getShopPayoutBank(s.id)] as const)
      );
      if (!active) return;
      const next: Record<string, ShopPayoutBankDoc | null> = {};
      for (const [id, bank] of entries) {
        next[id] = bank;
      }
      setBankMap(next);
    };
    if (shops.length > 0) void loadBanks();
    return () => {
      active = false;
    };
  }, [shops]);

  const cashflow = useMemo(() => {
    const validOrders = orders.filter(
      (o) => o.status !== 'REJECTED' && o.status !== 'CANCELLED_BY_CUSTOMER'
    );
    const deliveredOrders = orders.filter((o) => o.status === 'DELIVERED');

    const grossRazorpay = validOrders
      .filter((o) => o.paymentMode === 'RAZORPAY' || o.paymentMode === 'UPI' || o.paymentMode === 'QR')
      .reduce((s, o) => s + (o.totalAmount || 0), 0);
    const grossCod = validOrders
      .filter((o) => o.paymentMode === 'COD')
      .reduce((s, o) => s + (o.totalAmount || 0), 0);

    const platformFees = deliveredOrders.reduce((s, o) => s + (o.platformFee || 0), 0);
    const deliveryFees = deliveredOrders.reduce((s, o) => s + (o.deliveryFee || 0), 0);
    const riderPayouts = deliveredOrders.reduce(
      (s, o) => s + (o.riderEarningAmount ?? o.riderEarning ?? 0),
      0
    );
    const commissionTotal = deliveredOrders.reduce((s, o) => {
      if (typeof o.platformCommission === 'number') return s + o.platformCommission;
      return s + Math.round(((o.subtotal || 0) * draft.activeCommissionPercent) / 100);
    }, 0);
    const deliveryMargin = deliveryFees - riderPayouts;

    const gatewayFees = Number(((grossRazorpay * (draft.gatewayFeePercent || 0)) / 100).toFixed(2));
    const gstOnFees = Number(((gatewayFees * (draft.gstPercentOnFee || 0)) / 100).toFixed(2));

    const pendingRefundAmt = refundRequests
      .filter((r) => r.publicStatus === 'pending')
      .reduce((s, r) => s + (r.amount || 0), 0);
    const completedRefundAmt = refundRequests
      .filter((r) => r.publicStatus === 'completed')
      .reduce((s, r) => s + (r.amount || 0), 0);
    const rejectedRefundAmt = refundRequests
      .filter((r) => r.publicStatus === 'rejected')
      .reduce((s, r) => s + (r.amount || 0), 0);

    const settledInBank = financeLedger
      .filter((l) => l.settledInBank && l.grossAmount > 0)
      .reduce((s, l) => s + l.netAmount, 0);
    const pendingSettlement = Math.max(0, grossRazorpay - settledInBank);

    const subscriptionsTotal = financeLedger
      .filter((l) => l.type === 'SHOP_SUBSCRIPTION')
      .reduce((s, l) => s + l.grossAmount, 0);
    const mismatchFlags = financeLedger.filter((l) => l.type === 'AMOUNT_MISMATCH_FLAG');

    const realNetProfit = Number(
      (
        platformFees +
        deliveryMargin +
        commissionTotal +
        subscriptionsTotal -
        gatewayFees -
        gstOnFees -
        completedRefundAmt
      ).toFixed(2)
    );

    return {
      grossRazorpay,
      grossCod,
      settledInBank,
      pendingSettlement,
      platformFees,
      deliveryFees,
      riderPayouts,
      commissionTotal,
      deliveryMargin,
      gatewayFees,
      gstOnFees,
      pendingRefundAmt,
      completedRefundAmt,
      rejectedRefundAmt,
      subscriptionsTotal,
      mismatchFlags,
      realNetProfit,
    };
  }, [orders, refundRequests, financeLedger, draft.activeCommissionPercent, draft.gatewayFeePercent, draft.gstPercentOnFee]);

  const weekKey = getCurrentWeekKey();

  const weeklyRows = useMemo(() => {
    const existingByShop = new Map<string, WeeklyPayoutDoc>();
    for (const wp of weeklyPayouts) {
      if (wp.weekKey === weekKey) existingByShop.set(wp.shopId, wp);
    }
    return shops
      .map((shop) => {
        const shopOrders = orders.filter((o) => o.shopId === shop.id && o.status === 'DELIVERED');
        const totalSales = shopOrders.reduce((s, o) => s + (o.subtotal || 0), 0);
        const commissionDeducted = shopOrders.reduce((s, o) => {
          if (typeof o.platformCommission === 'number') return s + o.platformCommission;
          return s + Number((((o.subtotal || 0) * draft.activeCommissionPercent) / 100).toFixed(2));
        }, 0);
        const shopOrderIds = new Set(shopOrders.map((o) => o.id));
        const refundsDeducted = refundRequests
          .filter((r) => r.publicStatus === 'completed' && shopOrderIds.has(r.orderId))
          .reduce((s, r) => s + (r.amount || 0), 0);
        const netPayable = Math.max(0, Number((totalSales - commissionDeducted - refundsDeducted).toFixed(2)));
        const existing = existingByShop.get(shop.id);
        const bank = bankMap[shop.id];
        return {
          shop,
          bank,
          totalSales,
          commissionDeducted,
          refundsDeducted,
          netPayable,
          existing,
        };
      })
      .filter((r) => r.totalSales > 0 || r.existing || r.bank);
  }, [shops, orders, refundRequests, weeklyPayouts, weekKey, bankMap, draft.activeCommissionPercent]);

  const handleSaveProfitGuard = async (nextCfg: Omit<ProfitGuardConfigDoc, 'updatedAt'>) => {
    setSavingCfg(true);
    try {
      await saveProfitGuardConfig(nextCfg);
      notify('Finance & Profit-Guard settings saved!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save config.', 'error');
    } finally {
      setSavingCfg(false);
    }
  };

  const handleEvaluateProfitGuard = async () => {
    if (!draft.enabled) {
      notify('Enable Auto Profit-Guard first to evaluate rate adjustments.', 'info');
      return;
    }
    const net = cashflow.realNetProfit;
    let nextComm = draft.activeCommissionPercent;
    let nextPlat = draft.activePlatformFee;
    let nextRider = draft.activeRiderPerKmRate;
    let nextMode: 'normal' | 'safe_bounds' = draft.mode;
    let trigger: 'LOSS_GUARD_STEP_UP' | 'RECOVERY_REVERT' | null = null;
    let note = '';

    if (net <= draft.lossTriggerMargin) {
      const targetComm = Math.min(draft.maxCommissionPercent, Number((draft.activeCommissionPercent + 1).toFixed(1)));
      const targetPlat = Math.min(draft.maxPlatformFee, draft.activePlatformFee + 2);
      const targetRider = Math.max(draft.minRiderPerKmRate, Number((draft.activeRiderPerKmRate - 0.5).toFixed(1)));
      if (targetComm !== nextComm || targetPlat !== nextPlat || targetRider !== nextRider || draft.mode !== 'safe_bounds') {
        nextComm = targetComm;
        nextPlat = targetPlat;
        nextRider = targetRider;
        nextMode = 'safe_bounds';
        trigger = 'LOSS_GUARD_STEP_UP';
        note = `Net profit ${formatINR(net)} <= trigger ${formatINR(draft.lossTriggerMargin)}. Stepped rates safely inside configured caps.`;
      }
    } else if (net >= draft.recoveryTargetMargin && draft.mode === 'safe_bounds') {
      nextComm = draft.defaultCommissionPercent;
      nextPlat = draft.defaultPlatformFee;
      nextRider = draft.defaultRiderPerKmRate;
      nextMode = 'normal';
      trigger = 'RECOVERY_REVERT';
      note = `Net profit ${formatINR(net)} >= recovery ${formatINR(draft.recoveryTargetMargin)}. Reverted to default fixed rates.`;
    }

    const updated = {
      ...draft,
      mode: nextMode,
      activeCommissionPercent: nextComm,
      activePlatformFee: nextPlat,
      activeRiderPerKmRate: nextRider,
      lastEvaluatedNetProfit: net,
      lastActionNote: trigger ? note : `Evaluated at ${formatINR(net)} — no adjustment needed.`,
    };
    await handleSaveProfitGuard(updated);
    if (trigger) {
      await logRateAuditChange({
        trigger,
        previousCommissionPercent: draft.activeCommissionPercent,
        nextCommissionPercent: nextComm,
        previousPlatformFee: draft.activePlatformFee,
        nextPlatformFee: nextPlat,
        previousRiderPerKmRate: draft.activeRiderPerKmRate,
        nextRiderPerKmRate: nextRider,
        netProfitAtTrigger: net,
        note,
      });
      notify(note, 'info');
    } else {
      notify('Profit-Guard evaluated — rates remain optimal.', 'success');
    }
  };

  const handleVerifyBank = async (shopId: string, status: 'verified' | 'rejected') => {
    setBusyKey(`bk-${shopId}`);
    try {
      await verifyShopPayoutBankAdmin(
        shopId,
        status,
        status === 'verified' ? 'Verified by Admin' : 'Bank details mismatch — please update'
      );
      const refreshed = await getShopPayoutBank(shopId);
      setBankMap((prev) => ({ ...prev, [shopId]: refreshed }));
      notify(`Shop bank details marked ${status}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update bank status.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const formatPayoutDate = (val?: WeeklyPayoutDoc['payoutDate']): string => {
    if (!val) return '—';
    if (typeof val === 'string') {
      const d = new Date(val);
      return Number.isNaN(d.getTime()) ? val : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    if (typeof val.toDate === 'function') {
      return val.toDate().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    return '—';
  };

  const handleScheduleWeeklyPayout = async (row: (typeof weeklyRows)[number]) => {
    if (row.bank?.verificationStatus !== 'verified') {
      notify('Payout locked: verify shop bank details first.', 'error');
      return;
    }
    setBusyKey(`wps-${row.shop.id}`);
    try {
      await upsertWeeklyPayoutAdmin({
        weekKey,
        shopId: row.shop.id,
        shopName: row.shop.name,
        totalSales: row.totalSales,
        commissionDeducted: row.commissionDeducted,
        refundsDeducted: row.refundsDeducted,
        netPayableAmount: row.netPayable,
        amountAutomaticallySent: 0,
        payoutDate: null,
        provider,
        status: 'scheduled',
        payoutRefUtr: '',
        failureReason: '',
      });
      notify(`Scheduled automated ${provider} payout of ${formatINR(row.netPayable)} for ${row.shop.name}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to schedule payout.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDispatchWeeklyPayout = async (row: (typeof weeklyRows)[number]) => {
    if (row.bank?.verificationStatus !== 'verified') {
      notify('Payout locked: verify shop bank details first.', 'error');
      return;
    }
    setBusyKey(`wp-${row.shop.id}`);
    try {
      const result = await dispatchAutomatedWeeklyPayout({
        weekKey,
        shopId: row.shop.id,
        shopName: row.shop.name,
        totalSales: row.totalSales,
        commissionDeducted: row.commissionDeducted,
        refundsDeducted: row.refundsDeducted,
        netPayableAmount: row.netPayable,
        provider,
      });
      notify(
        result.message,
        result.status === 'paid' ? 'success' : result.status === 'failed' ? 'error' : 'info'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to dispatch automated payout.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const filteredAuditLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return weeklyPayouts.filter((wp) => {
      if (ledgerStatusFilter !== 'all' && wp.status !== ledgerStatusFilter) return false;
      if (q) {
        const hay = `${wp.shopName} ${wp.shopId} ${wp.weekKey} ${wp.payoutRefUtr || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [weeklyPayouts, ledgerStatusFilter, ledgerSearch]);

  const auditTotals = useMemo(() => {
    return filteredAuditLedger.reduce(
      (acc, wp) => ({
        owed: acc.owed + (wp.netPayableAmount || 0),
        sent: acc.sent + (wp.amountAutomaticallySent || 0),
        commission: acc.commission + (wp.commissionDeducted || 0),
      }),
      { owed: 0, sent: 0, commission: 0 }
    );
  }, [filteredAuditLedger]);

  const statusBadgeClass = (status: WeeklyPayoutStatus): string => {
    if (status === 'paid') return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    if (status === 'processing') return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    if (status === 'failed') return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
    return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  };

  const handleExportBatchCsv = () => {
    const header = [
      'Week',
      'Shop ID',
      'Shop Name',
      'Account Holder',
      'Bank Name',
      'Account Number',
      'IFSC',
      'Bank Status',
      'Total Sales',
      'Commission Deducted',
      'Refunds Deducted',
      'Net Payable (INR)',
      'Amount Automatically Sent (INR)',
      'Payout Date',
      'UTR / Reference ID',
      'Status',
      'Provider',
    ];
    const rows = weeklyRows.map((r) => [
      weekKey,
      r.shop.id,
      r.shop.name,
      r.bank?.accountHolderName || '',
      r.bank?.bankName || '',
      r.bank?.accountNumber || '',
      r.bank?.ifscCode || '',
      r.bank?.verificationStatus || 'missing',
      r.totalSales.toFixed(2),
      r.commissionDeducted.toFixed(2),
      r.refundsDeducted.toFixed(2),
      r.netPayable.toFixed(2),
      (r.existing?.amountAutomaticallySent ?? 0).toFixed(2),
      formatPayoutDate(r.existing?.payoutDate),
      r.existing?.payoutRefUtr || '',
      r.existing?.status || 'scheduled',
      r.existing?.provider || provider,
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dukango-auto-payout-audit-${weekKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${weeklyRows.length} payout rows for ${weekKey}.`, 'success');
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--dg-accent-soft)] px-2.5 py-0.5 text-[11px] font-bold dg-admin-accent-text">
            <Wallet className="h-3 w-3" /> Live Ledger &amp; Profit-Guard
          </span>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Finance &amp; Settlements
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Real Net Profit/Loss, Razorpay/COD cashflow, shop bank verification, and weekly payouts.
          </p>
        </div>
        {draft.mode === 'safe_bounds' && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-extrabold text-amber-300">
            <ShieldAlert className="h-4 w-4" /> Profit-Guard Protection Mode Active
          </span>
        )}
      </div>

      {/* KPI Cashflow Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="dg-admin-surface rounded-3xl p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Gross Online (Razorpay)
          </p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-white tabular-nums">
            {formatINR(cashflow.grossRazorpay)}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-400">
            Settled: {formatINR(cashflow.settledInBank)} · Pending: {formatINR(cashflow.pendingSettlement)}
          </p>
        </div>

        <div className="dg-admin-surface rounded-3xl p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Gross COD &amp; Subscriptions
          </p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-white tabular-nums">
            {formatINR(cashflow.grossCod)}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-400">
            Shop Subscriptions: {formatINR(cashflow.subscriptionsTotal)}
          </p>
        </div>

        <div className="dg-admin-surface rounded-3xl p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Refunds (Manual Only)
          </p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-rose-400 tabular-nums">
            {formatINR(cashflow.completedRefundAmt)}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-400">
            Pending: {formatINR(cashflow.pendingRefundAmt)} · Rejected: {formatINR(cashflow.rejectedRefundAmt)}
          </p>
        </div>

        <div className="dg-admin-surface rounded-3xl p-5 border border-emerald-500/25">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Real Net Profit / Loss
            </p>
            {cashflow.realNetProfit >= 0 ? (
              <TrendingUp className="h-4 w-4 text-emerald-400" />
            ) : (
              <TrendingDown className="h-4 w-4 text-rose-400" />
            )}
          </div>
          <p
            className={`mt-2 font-mono text-2xl font-extrabold tabular-nums ${
              cashflow.realNetProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatINR(cashflow.realNetProfit)}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-400">
            Fees+GST: −{formatINR(cashflow.gatewayFees + cashflow.gstOnFees)}
          </p>
        </div>
      </div>

      {/* Profit Breakdown Formula Strip */}
      <div className="dg-admin-surface rounded-3xl p-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
        <div>
          <p className="text-slate-400">Platform Fees</p>
          <p className="font-mono font-bold text-emerald-400 mt-0.5">+{formatINR(cashflow.platformFees)}</p>
        </div>
        <div>
          <p className="text-slate-400">Commission</p>
          <p className="font-mono font-bold text-emerald-400 mt-0.5">+{formatINR(cashflow.commissionTotal)}</p>
        </div>
        <div>
          <p className="text-slate-400">Delivery Margin</p>
          <p className="font-mono font-bold text-sky-400 mt-0.5">{formatINR(cashflow.deliveryMargin)}</p>
        </div>
        <div>
          <p className="text-slate-400">Rider Payout</p>
          <p className="font-mono font-bold text-amber-400 mt-0.5">−{formatINR(cashflow.riderPayouts)}</p>
        </div>
        <div>
          <p className="text-slate-400">Gateway Fee ({draft.gatewayFeePercent}%)</p>
          <p className="font-mono font-bold text-rose-400 mt-0.5">−{formatINR(cashflow.gatewayFees)}</p>
        </div>
        <div>
          <p className="text-slate-400">GST on Fee ({draft.gstPercentOnFee}%)</p>
          <p className="font-mono font-bold text-rose-400 mt-0.5">−{formatINR(cashflow.gstOnFees)}</p>
        </div>
      </div>

      {cashflow.mismatchFlags.length > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200">
          <AlertTriangle className="h-5 w-5 shrink-0 text-rose-400" />
          <div>
            <p className="font-extrabold">
              {cashflow.mismatchFlags.length} Payment Amount Mismatch Flag(s) Detected
            </p>
            <p className="mt-0.5 text-rose-200/80">
              Server verification flagged captured Razorpay amounts that did not match locked Firestore order totals. Review immediately in Razorpay Dashboard.
            </p>
          </div>
        </div>
      )}

      {/* Automated Weekly Shopkeeper Payouts Queue */}
      <section className="dg-admin-surface rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Building2 className="h-4 w-4 text-sky-400" /> Weekly Shopkeeper Payouts — Automated ({weekKey})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Powered by <strong className="text-sky-300">{PAYOUT_PROVIDER_LABELS[provider]}</strong> (RazorpayX default, Cashfree-ready). Locked until bank verification. Customer refunds remain strictly manual-only.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Active automated payout provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value as PayoutProvider)}
              className="min-h-[38px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f1412] px-3 text-xs font-bold text-slate-900 dark:text-white"
            >
              {Object.entries(PAYOUT_PROVIDER_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleExportBatchCsv}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 text-xs font-bold text-white hover:bg-white/10 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> Export Audit CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-3">Shop</th>
                <th className="py-2.5 pr-3">Bank Account &amp; Verification</th>
                <th className="py-2.5 pr-3 text-right">Sales</th>
                <th className="py-2.5 pr-3 text-right">Comm.</th>
                <th className="py-2.5 pr-3 text-right">Refunds</th>
                <th className="py-2.5 pr-3 text-right">Net Payable</th>
                <th className="py-2.5 pr-3 text-right">Status</th>
                <th className="py-2.5 text-right">Automated Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {weeklyRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No shop sales or bank details recorded yet for {weekKey}.
                  </td>
                </tr>
              ) : (
                weeklyRows.map((row) => {
                  const status = row.bank?.verificationStatus;
                  const existingStatus = row.existing?.status;
                  const paid = existingStatus === 'paid';
                  const canRun = status === 'verified' && row.netPayable > 0 && !paid;
                  return (
                    <tr key={row.shop.id}>
                      <td className="py-3 pr-3">
                        <p className="font-bold text-white">{row.shop.name}</p>
                        <p className="text-[10px] text-slate-400">{row.shop.city || row.shop.address}</p>
                      </td>
                      <td className="py-3 pr-3 space-y-1">
                        {row.bank ? (
                          <>
                            <p className="font-mono text-[11px] text-slate-200">
                              {row.bank.bankName} · ••••{row.bank.accountNumber.slice(-4)} · {row.bank.ifscCode}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  status === 'verified'
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : status === 'rejected'
                                      ? 'bg-rose-500/15 text-rose-300'
                                      : 'bg-amber-500/15 text-amber-300'
                                }`}
                              >
                                {status === 'verified' ? (
                                  <CheckCircle2 className="h-3 w-3" />
                                ) : status === 'rejected' ? (
                                  <XCircle className="h-3 w-3" />
                                ) : (
                                  <Lock className="h-3 w-3" />
                                )}
                                {status?.replace('_', ' ')}
                              </span>
                              {status !== 'verified' && (
                                <button
                                  type="button"
                                  disabled={busyKey === `bk-${row.shop.id}`}
                                  onClick={() => void handleVerifyBank(row.shop.id, 'verified')}
                                  className="rounded-md bg-emerald-600/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 hover:bg-emerald-600/35 cursor-pointer"
                                >
                                  Verify
                                </button>
                              )}
                              {status !== 'rejected' && (
                                <button
                                  type="button"
                                  disabled={busyKey === `bk-${row.shop.id}`}
                                  onClick={() => void handleVerifyBank(row.shop.id, 'rejected')}
                                  className="rounded-md bg-rose-600/20 px-2 py-0.5 text-[10px] font-bold text-rose-300 hover:bg-rose-600/35 cursor-pointer"
                                >
                                  Reject
                                </button>
                              )}
                            </div>
                          </>
                        ) : (
                          <span className="text-[11px] text-amber-300">Bank details not submitted</span>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-200">
                        {formatINR(row.totalSales)}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-amber-300">
                        −{formatINR(row.commissionDeducted)}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-rose-300">
                        −{formatINR(row.refundsDeducted)}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono font-extrabold tabular-nums text-emerald-400">
                        {formatINR(row.netPayable)}
                      </td>
                      <td className="py-3 pr-3 text-right">
                        {existingStatus ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass(existingStatus)}`}
                          >
                            {existingStatus}
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-slate-500">Not queued</span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        {paid ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" /> Auto Paid
                          </span>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={!canRun || busyKey === `wps-${row.shop.id}`}
                              onClick={() => void handleScheduleWeeklyPayout(row)}
                              className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-[10px] font-bold text-slate-200 hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                              <Clock className="h-3 w-3" /> Schedule
                            </button>
                            <button
                              type="button"
                              disabled={!canRun || busyKey === `wp-${row.shop.id}`}
                              onClick={() => void handleDispatchWeeklyPayout(row)}
                              className="dg-admin-btn-primary inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[10px] font-bold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                            >
                              <Send className="h-3 w-3" />
                              {busyKey === `wp-${row.shop.id}` ? 'Sending...' : 'Dispatch Auto'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Permanent Historical Payout Audit Ledger */}
      <section className="dg-admin-surface rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <History className="h-4 w-4 text-emerald-400" /> Permanent Historical Payout Audit Ledger
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Immutable weekly settlement history showing amount owed, automatically sent, DukanGo commission earned, date, and UTR reference.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={ledgerSearch}
              onChange={(e) => setLedgerSearch(e.target.value)}
              placeholder="Search shop, week, UTR..."
              className="min-h-[36px] rounded-xl border border-white/10 bg-[#0f1412] px-3 text-xs text-white placeholder:text-slate-500"
            />
            <select
              aria-label="Filter payout ledger status"
              value={ledgerStatusFilter}
              onChange={(e) => setLedgerStatusFilter(e.target.value as 'all' | WeeklyPayoutStatus)}
              className="min-h-[36px] rounded-xl border border-white/10 bg-[#0f1412] px-3 text-xs font-bold text-white"
            >
              <option value="all">All Statuses</option>
              <option value="scheduled">Scheduled</option>
              <option value="processing">Processing</option>
              <option value="paid">Paid</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <p className="text-[11px] font-semibold text-slate-400">Total Owed (Filtered)</p>
            <p className="mt-1 font-mono text-lg font-extrabold text-white tabular-nums">
              {formatINR(auditTotals.owed)}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3">
            <p className="text-[11px] font-semibold text-emerald-300/80">Total Automatically Sent</p>
            <p className="mt-1 font-mono text-lg font-extrabold text-emerald-400 tabular-nums">
              {formatINR(auditTotals.sent)}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 px-4 py-3">
            <p className="text-[11px] font-semibold text-amber-300/80">Total Commission Earned</p>
            <p className="mt-1 font-mono text-lg font-extrabold text-amber-300 tabular-nums">
              {formatINR(auditTotals.commission)}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-3">Shopkeeper &amp; Week</th>
                <th className="py-2.5 pr-3 text-right">Total Sales</th>
                <th className="py-2.5 pr-3 text-right">Commission</th>
                <th className="py-2.5 pr-3 text-right">Refunds</th>
                <th className="py-2.5 pr-3 text-right">Net Payable</th>
                <th className="py-2.5 pr-3 text-right">Auto Sent</th>
                <th className="py-2.5 pr-3">Payout Date</th>
                <th className="py-2.5 pr-3">UTR / Reference</th>
                <th className="py-2.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredAuditLedger.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    No historical payout ledger entries match the current filter.
                  </td>
                </tr>
              ) : (
                filteredAuditLedger.map((wp) => (
                  <tr key={wp.id}>
                    <td className="py-3 pr-3">
                      <p className="font-bold text-white">{wp.shopName}</p>
                      <p className="font-mono text-[10px] text-slate-400">
                        {wp.weekKey} · {wp.provider}
                      </p>
                    </td>
                    <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-200">
                      {formatINR(wp.totalSales)}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono tabular-nums text-amber-300">
                      {formatINR(wp.commissionDeducted)}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono tabular-nums text-rose-300">
                      −{formatINR(wp.refundsDeducted)}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono font-bold tabular-nums text-white">
                      {formatINR(wp.netPayableAmount)}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono font-extrabold tabular-nums text-emerald-400">
                      {formatINR(wp.amountAutomaticallySent ?? 0)}
                    </td>
                    <td className="py-3 pr-3 text-[11px] text-slate-300">
                      {formatPayoutDate(wp.payoutDate)}
                    </td>
                    <td className="py-3 pr-3 font-mono text-[11px] text-slate-300">
                      {wp.payoutRefUtr || '—'}
                      {wp.failureReason ? (
                        <p className="mt-0.5 font-sans text-[10px] text-rose-300 max-w-[200px] truncate" title={wp.failureReason}>
                          {wp.failureReason}
                        </p>
                      ) : null}
                    </td>
                    <td className="py-3 text-right">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass(wp.status)}`}
                      >
                        {wp.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Smart Auto Profit-Guard Rules */}
      <section className="dg-admin-surface rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" /> Profit-Guard Rules (Safe Bounds Mode)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Configurable Gateway Fee %, GST %, Default Fixed Rates, and auto step-up/revert safety caps.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) => setDraft((p) => ({ ...p, enabled: e.target.checked }))}
              className="h-4 w-4 accent-orange-500"
            />
            <span className="text-xs font-bold text-white">
              {draft.enabled ? 'Auto Profit-Guard ON' : 'Auto Profit-Guard OFF'}
            </span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { key: 'gatewayFeePercent', label: 'Gateway Fee (%)' },
            { key: 'gstPercentOnFee', label: 'GST on Fee (%)' },
            { key: 'defaultCommissionPercent', label: 'Default Comm. (%)' },
            { key: 'defaultPlatformFee', label: 'Default Plat. Fee (₹)' },
            { key: 'defaultRiderPerKmRate', label: 'Default Rider ₹/km' },
            { key: 'lossTriggerMargin', label: 'Loss Trigger (₹)' },
            { key: 'recoveryTargetMargin', label: 'Recovery Target (₹)' },
            { key: 'maxCommissionPercent', label: 'Max Comm. Cap (%)' },
            { key: 'maxPlatformFee', label: 'Max Plat. Fee (₹)' },
            { key: 'minRiderPerKmRate', label: 'Min Rider ₹/km' },
          ].map(({ key, label }) => (
            <label key={key} className="block">
              <span className="text-[11px] font-semibold text-slate-400">{label}</span>
              <input
                type="number"
                step="0.1"
                value={Number(draft[key as keyof typeof draft] ?? 0)}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    [key]: Number(e.target.value),
                  }))
                }
                className="mt-1 min-h-[38px] w-full rounded-xl border border-white/10 bg-[#0f1412] px-3 font-mono text-xs font-bold text-white"
              />
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs">
          <div className="space-y-0.5">
            <p className="font-bold text-white">
              Active Rates: {draft.activeCommissionPercent}% Comm · ₹{draft.activePlatformFee} Plat Fee · ₹{draft.activeRiderPerKmRate}/km Rider
            </p>
            <p className="text-slate-400">{draft.lastActionNote || 'Normal fixed rates active.'}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={savingCfg}
              onClick={() => void handleSaveProfitGuard(draft)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-bold text-white hover:bg-white/10 disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" /> {savingCfg ? 'Saving...' : 'Save Rules'}
            </button>
            <button
              type="button"
              disabled={savingCfg}
              onClick={() => void handleEvaluateProfitGuard()}
              className="dg-admin-btn-primary inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" /> Evaluate &amp; Apply Guard
            </button>
          </div>
        </div>

        {rateAuditLogs.length > 0 && (
          <div className="space-y-2 pt-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
              Rate Audit Logs ({rateAuditLogs.length})
            </h3>
            <div className="divide-y divide-white/5 rounded-2xl border border-white/10 overflow-hidden">
              {rateAuditLogs.slice(0, 12).map((log) => (
                <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs bg-white/[0.02]">
                  <div>
                    <p className="font-bold text-white">{log.trigger.replace(/_/g, ' ')}</p>
                    <p className="text-[11px] text-slate-400">{log.note}</p>
                  </div>
                  <span className="font-mono text-[11px] text-amber-300">
                    {log.previousCommissionPercent}%→{log.nextCommissionPercent}% · ₹{log.previousPlatformFee}→₹{log.nextPlatformFee}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </motion.div>
  );
};
