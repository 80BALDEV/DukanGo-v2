import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  LayoutGrid,
  List,
  Printer,
  ShieldCheck,
  X,
} from 'lucide-react';
import { OrderDoc, RiderDoc, ShopDoc } from '../../types/firebase';
import { buildGoogleMapsDirectionsUrl, formatINR, formatTime } from '../../utils/format';
import { printBillOfSupply } from '../../utils/reports';
import { getInitials, ORDER_STATUS_LABEL, ProfileDrawerTarget } from './adminTypes';

interface AdminOrdersKanbanProps {
  orders: OrderDoc[];
  shops: ShopDoc[];
  riders: RiderDoc[];
  onOpenProfile: (target: ProfileDrawerTarget) => void;
}

type ViewMode = 'board' | 'list';
type OrderFilter = 'ALL' | 'ACTIVE' | 'DELIVERED' | 'ISSUES';

// 5-stage automatic order flow — zero drag-and-drop
const STAGES: {
  id: string;
  title: string;
  dot: string;
  match: (o: OrderDoc) => boolean;
}[] = [
  {
    id: 'received',
    title: 'Auto-Received',
    dot: 'bg-slate-400',
    match: (o) => o.status === 'PLACED',
  },
  {
    id: 'preparing',
    title: 'Store Preparing',
    dot: 'bg-amber-400',
    match: (o) => o.status === 'ACCEPTED' && !o.riderId,
  },
  {
    id: 'assigning',
    title: 'Rider Auto-Assigning',
    dot: 'bg-violet-400',
    match: (o) =>
      o.status === 'RIDER_ASSIGNED' || (o.status === 'ACCEPTED' && Boolean(o.riderId)),
  },
  {
    id: 'transit',
    title: 'Out for Delivery',
    dot: 'bg-sky-400',
    match: (o) => o.status === 'PICKED_UP' || o.status === 'RETURNING_TO_SHOP',
  },
  {
    id: 'delivered',
    title: 'Delivered',
    dot: 'bg-emerald-400',
    match: (o) =>
      o.status === 'DELIVERED' ||
      o.status === 'RETURNED_TO_SHOP' ||
      o.status === 'REJECTED' ||
      o.status === 'CANCELLED_BY_CUSTOMER',
  },
];

function getPaymentBadge(order: OrderDoc): { label: string; className: string } {
  if (order.paymentMode === 'RAZORPAY') {
    return {
      label: 'Paid via Razorpay',
      className:
        'bg-emerald-500/15 text-emerald-700 border-emerald-500/25 dark:text-emerald-300',
    };
  }
  if (order.paymentMode === 'COD') {
    return {
      label: order.paymentStatus === 'PAID' ? 'COD Paid' : 'COD',
      className: 'bg-amber-500/15 text-amber-800 border-amber-500/25 dark:text-amber-300',
    };
  }
  return {
    label: `Prepaid · ${order.paymentMode}`,
    className: 'bg-sky-500/15 text-sky-800 border-sky-500/25 dark:text-sky-300',
  };
}

function getLiveStatusTag(order: OrderDoc): { label: string; className: string } {
  if (order.status === 'DELIVERED') {
    return {
      label: order.deliveryVerified ? 'OTP Verified · Delivered' : 'Delivered',
      className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    };
  }
  if (order.status === 'PICKED_UP') {
    return {
      label: order.pickupVerified ? 'OTP Verified' : 'Out for Delivery',
      className: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    };
  }
  if (order.status === 'ACCEPTED') {
    return {
      label: `Ready in ${order.prepTimeMinutes || 15}m`,
      className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    };
  }
  if (order.status === 'RIDER_ASSIGNED') {
    return {
      label: order.matchedRiderName ? `Matched · ${order.matchedRiderName.split(' ')[0]}` : 'Rider Assigned',
      className: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
    };
  }
  if (
    order.status === 'CANCELLED_BY_CUSTOMER' ||
    order.status === 'REJECTED' ||
    order.status === 'RETURNING_TO_SHOP' ||
    order.status === 'RETURNED_TO_SHOP'
  ) {
    return {
      label: ORDER_STATUS_LABEL[order.status],
      className: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    };
  }
  return {
    label: 'Auto-Received',
    className: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
  };
}

export const AdminOrdersKanban: React.FC<AdminOrdersKanbanProps> = ({
  orders,
  shops,
  riders,
  onOpenProfile,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('board');
  const [filter, setFilter] = useState<OrderFilter>('ALL');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (filter === 'ALL') return true;
      if (filter === 'ACTIVE') {
        return (
          o.status === 'PLACED' ||
          o.status === 'ACCEPTED' ||
          o.status === 'RIDER_ASSIGNED' ||
          o.status === 'PICKED_UP' ||
          o.status === 'RETURNING_TO_SHOP'
        );
      }
      if (filter === 'DELIVERED') return o.status === 'DELIVERED';
      return (
        o.status === 'CANCELLED_BY_CUSTOMER' ||
        o.status === 'REJECTED' ||
        o.status === 'RETURNING_TO_SHOP' ||
        o.status === 'RETURNED_TO_SHOP'
      );
    });
  }, [orders, filter]);

  const shopById = useMemo(() => new Map(shops.map((s) => [s.id, s])), [shops]);
  const riderById = useMemo(() => new Map(riders.map((r) => [r.uid, r])), [riders]);
  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || null,
    [orders, selectedOrderId]
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Automated Order Pipeline
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Real-time 5-stage automatic order flow — no manual drag-and-drop needed.
          </p>
        </div>

        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-white/[0.04]">
          <button
            type="button"
            onClick={() => setViewMode('board')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition cursor-pointer ${
              viewMode === 'board'
                ? 'dg-admin-accent-bg'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> Pipeline
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition cursor-pointer ${
              viewMode === 'list'
                ? 'dg-admin-accent-bg'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <List className="h-3.5 w-3.5" /> Table
          </button>
        </div>
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'ALL', label: `All (${orders.length})` },
            { id: 'ACTIVE', label: 'Active' },
            { id: 'DELIVERED', label: 'Delivered' },
            { id: 'ISSUES', label: 'Cancelled / Return' },
          ] as { id: OrderFilter; label: string }[]
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`min-h-[34px] rounded-full border px-3.5 text-xs font-bold transition cursor-pointer ${
              filter === f.id
                ? 'border-transparent dg-admin-accent-bg'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="dg-admin-surface rounded-3xl py-16 text-center px-4">
          <p className="text-sm font-bold text-slate-900 dark:text-white">No orders in this view</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Live customer orders appear here automatically as they progress.
          </p>
        </div>
      ) : viewMode === 'board' ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-5 items-start">
          {STAGES.map((stage) => {
            const stageOrders = filtered.filter(stage.match);
            return (
              <div
                key={stage.id}
                className="rounded-3xl border border-slate-200/70 bg-slate-100/70 p-3 dark:border-white/8 dark:bg-white/[0.025] space-y-2.5"
              >
                <div className="flex items-center justify-between px-1.5 py-1">
                  <span className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-white">
                    <span className={`h-2 w-2 rounded-full ${stage.dot}`} />
                    {stage.title}
                  </span>
                  <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-slate-600 tabular-nums dark:bg-white/10 dark:text-slate-300">
                    {stageOrders.length}
                  </span>
                </div>

                {stageOrders.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-[11px] font-medium text-slate-400 dark:border-white/10">
                    Auto-synced
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {stageOrders.map((o) => {
                      const shop = shopById.get(o.shopId);
                      const rider = o.riderId ? riderById.get(o.riderId) : undefined;
                      const payBadge = getPaymentBadge(o);
                      const liveTag = getLiveStatusTag(o);
                      const mapUrl = buildGoogleMapsDirectionsUrl(
                        o.customerLat,
                        o.customerLng,
                        o.shopLat,
                        o.shopLng
                      );
                      return (
                        <div
                          key={o.id}
                          onClick={() => setSelectedOrderId(o.id)}
                          className="dg-admin-surface rounded-2xl p-3 space-y-2 cursor-pointer transition hover:border-[var(--dg-accent)]/50"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                              #{o.orderNumber}
                            </span>
                            <span className="font-mono text-xs font-extrabold dg-admin-accent-text tabular-nums">
                              {formatINR(o.totalAmount)}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-1">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${liveTag.className}`}
                            >
                              {o.deliveryVerified || o.pickupVerified ? (
                                <ShieldCheck className="h-2.5 w-2.5" />
                              ) : (
                                <Clock className="h-2.5 w-2.5" />
                              )}
                              {liveTag.label}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${payBadge.className}`}
                            >
                              {payBadge.label}
                            </span>
                          </div>

                          <div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (shop) onOpenProfile({ kind: 'shop', data: shop });
                              }}
                              className="text-left text-xs font-bold text-slate-800 hover:underline dark:text-slate-100 cursor-pointer"
                            >
                              {o.shopName}
                            </button>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              To: {o.customerName}
                            </p>
                          </div>

                          <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] dark:border-white/5">
                            {rider ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenProfile({ kind: 'rider', data: rider });
                                }}
                                className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 cursor-pointer"
                              >
                                <span className="flex h-5 w-5 items-center justify-center rounded-full dg-admin-accent-soft text-[9px] font-extrabold">
                                  {getInitials(rider.name)}
                                </span>
                                <span className="truncate max-w-[82px]">{rider.name}</span>
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-400">
                                {formatTime(o.createdAt)}
                              </span>
                            )}
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  printBillOfSupply(o, shop);
                                }}
                                aria-label="Print Bill of Supply"
                                className="text-slate-400 hover:text-[var(--dg-accent)] cursor-pointer"
                              >
                                <Printer className="h-3.5 w-3.5" />
                              </button>
                              <a
                                href={mapUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                aria-label="Open route map"
                                className="text-slate-400 hover:text-[var(--dg-accent)]"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="dg-admin-surface rounded-3xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-500 dark:border-white/5 dark:bg-white/[0.02] dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Shop</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Live Tag</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {filtered.map((o) => {
                  const shop = shopById.get(o.shopId);
                  const payBadge = getPaymentBadge(o);
                  const liveTag = getLiveStatusTag(o);
                  return (
                    <tr
                      key={o.id}
                      onClick={() => setSelectedOrderId(o.id)}
                      className="cursor-pointer hover:bg-slate-50/70 dark:hover:bg-white/[0.03]"
                    >
                      <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white">
                        #{o.orderNumber}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-200">
                        {o.shopName}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {o.customerName}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-bold ${payBadge.className}`}
                        >
                          {payBadge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold ${liveTag.className}`}
                        >
                          {liveTag.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatINR(o.totalAmount)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            printBillOfSupply(o, shop);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <Printer className="h-3 w-3" /> Receipt
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Full Order Timeline Drawer/Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setSelectedOrderId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0e131b] p-5 text-slate-900 dark:text-white shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-bold dg-admin-accent-text">
                  #{selectedOrder.orderNumber}
                </p>
                <h2 className="text-xl font-extrabold">{selectedOrder.shopName}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Customer: {selectedOrder.customerName} · {selectedOrder.deliveryAddress}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrderId(null)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Close timeline"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${getPaymentBadge(selectedOrder).className}`}
              >
                {getPaymentBadge(selectedOrder).label}
              </span>
              <span
                className={`rounded-lg px-2.5 py-1 text-xs font-bold ${getLiveStatusTag(selectedOrder).className}`}
              >
                {getLiveStatusTag(selectedOrder).label}
              </span>
              <span className="font-mono text-xs font-extrabold tabular-nums">
                Total: {formatINR(selectedOrder.totalAmount)}
              </span>
            </div>

            {selectedOrder.razorpay_payment_id && (
              <p className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                Razorpay Payment ID: {selectedOrder.razorpay_payment_id}
              </p>
            )}

            <div className="space-y-2 border-t border-slate-100 dark:border-white/10 pt-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Automatic Timeline
              </h3>
              <ol className="space-y-2.5">
                {(selectedOrder.timeline || []).map((ev, idx) => (
                  <li key={`${ev.status}-${idx}`} className="flex items-start gap-2.5 text-xs">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">
                          {ORDER_STATUS_LABEL[ev.status] || ev.status}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          {formatTime(ev.timestamp)}
                        </span>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400">{ev.note}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 dark:border-white/10 pt-3">
              <button
                type="button"
                onClick={() => printBillOfSupply(selectedOrder, shopById.get(selectedOrder.shopId))}
                className="dg-admin-btn-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" /> Print Bill of Supply
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};
