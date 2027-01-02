import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  LayoutGrid,
  List,
  Loader2,
  Package,
  Printer,
  ShieldCheck,
  Truck,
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
  hasMoreOrders?: boolean;
  loadingMoreOrders?: boolean;
  onLoadMoreOrders?: () => void;
}

type ViewMode = 'board' | 'table';
type OrderFilter = 'ALL' | 'PENDING' | 'PACKED' | 'DISPATCHED' | 'DELIVERED';

// Strictly read-only 4-column automatic order pipeline (ZERO drag-and-drop)
const KANBAN_COLUMNS: {
  id: 'to_pack' | 'packed' | 'shipped' | 'delivered';
  title: string;
  subtitle: string;
  dot: string;
  headerGlow: string;
  countBadge: string;
  match: (o: OrderDoc) => boolean;
}[] = [
  {
    id: 'to_pack',
    title: 'To pack',
    subtitle: 'Awaiting store confirm',
    dot: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]',
    headerGlow: 'border-amber-400/20',
    countBadge: 'bg-amber-500/15 text-amber-700 border-amber-400/25 dark:text-amber-300',
    match: (o) => o.status === 'PLACED',
  },
  {
    id: 'packed',
    title: 'Packed',
    subtitle: 'Accepted & rider matched',
    dot: 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.85)]',
    headerGlow: 'border-cyan-400/20',
    countBadge: 'bg-cyan-500/15 text-cyan-700 border-cyan-400/25 dark:text-cyan-300',
    match: (o) => o.status === 'ACCEPTED' || o.status === 'RIDER_ASSIGNED',
  },
  {
    id: 'shipped',
    title: 'Shipped / Out for Delivery',
    subtitle: 'On the way to customer',
    dot: 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.85)]',
    headerGlow: 'border-sky-400/20',
    countBadge: 'bg-sky-500/15 text-sky-700 border-sky-400/25 dark:text-sky-300',
    match: (o) => o.status === 'PICKED_UP' || o.status === 'RETURNING_TO_SHOP',
  },
  {
    id: 'delivered',
    title: 'Delivered',
    subtitle: 'Completed or closed',
    dot: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]',
    headerGlow: 'border-emerald-400/20',
    countBadge: 'bg-emerald-500/15 text-emerald-700 border-emerald-400/25 dark:text-emerald-300',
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
      label: 'Razorpay',
      className:
        'bg-emerald-500/15 text-emerald-700 border-emerald-400/25 dark:text-emerald-300',
    };
  }
  if (order.paymentMode === 'COD') {
    return {
      label: order.paymentStatus === 'PAID' ? 'COD Paid' : 'COD',
      className: 'bg-amber-500/15 text-amber-800 border-amber-400/25 dark:text-amber-300',
    };
  }
  return {
    label: order.paymentMode || 'Prepaid',
    className: 'bg-cyan-500/15 text-cyan-800 border-cyan-400/25 dark:text-cyan-300',
  };
}

function getLiveStatusPill(order: OrderDoc): { label: string; className: string; dot: string } {
  if (order.status === 'DELIVERED') {
    return {
      label: order.deliveryVerified ? 'OTP Verified · Delivered' : 'Delivered',
      className:
        'bg-emerald-500/15 border border-emerald-400/30 text-emerald-700 dark:text-emerald-300',
      dot: 'bg-emerald-400',
    };
  }
  if (order.status === 'PICKED_UP') {
    return {
      label: order.pickupVerified ? 'Out · OTP Verified' : 'Out for Delivery',
      className: 'bg-cyan-500/15 border border-cyan-400/30 text-cyan-700 dark:text-cyan-300',
      dot: 'bg-cyan-400',
    };
  }
  if (order.status === 'RIDER_ASSIGNED') {
    return {
      label: order.matchedRiderName
        ? `Matched · ${order.matchedRiderName.split(' ')[0]}`
        : 'Rider Assigned',
      className: 'bg-sky-500/15 border border-sky-400/30 text-sky-700 dark:text-sky-300',
      dot: 'bg-sky-400',
    };
  }
  if (order.status === 'ACCEPTED') {
    return {
      label: `Packed · ${order.prepTimeMinutes || 15}m`,
      className: 'bg-amber-500/15 border border-amber-400/30 text-amber-700 dark:text-amber-300',
      dot: 'bg-amber-400',
    };
  }
  if (
    order.status === 'CANCELLED_BY_CUSTOMER' ||
    order.status === 'REJECTED' ||
    order.status === 'RETURNING_TO_SHOP' ||
    order.status === 'RETURNED_TO_SHOP'
  ) {
    return {
      label: ORDER_STATUS_LABEL[order.status] || order.status,
      className: 'bg-rose-500/15 border border-rose-400/30 text-rose-700 dark:text-rose-300',
      dot: 'bg-rose-400',
    };
  }
  return {
    label: 'Pending',
    className: 'bg-amber-500/15 border border-amber-400/30 text-amber-700 dark:text-amber-300',
    dot: 'bg-amber-400',
  };
}

function getColumnKey(o: OrderDoc): string {
  if (o.status === 'PLACED') return 'to_pack';
  if (o.status === 'ACCEPTED' || o.status === 'RIDER_ASSIGNED') return 'packed';
  if (o.status === 'PICKED_UP' || o.status === 'RETURNING_TO_SHOP') return 'shipped';
  return 'delivered';
}

export const AdminOrdersKanban: React.FC<AdminOrdersKanbanProps> = ({
  orders,
  shops,
  riders,
  onOpenProfile,
  hasMoreOrders = false,
  loadingMoreOrders = false,
  onLoadMoreOrders,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('board');
  const [filter, setFilter] = useState<OrderFilter>('ALL');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [recentlyMovedIds, setRecentlyMovedIds] = useState<Record<string, 'cyan' | 'emerald'>>({});

  // Track previous order status per order ID for live slide + glow pulse transitions
  const prevStatusMapRef = useRef<Map<string, string>>(new Map());
  const pulseTimersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const prev = prevStatusMapRef.current;
    const isInitialMount = prev.size === 0;
    const nextMap = new Map<string, string>();
    const newlyMoved: { id: string; tone: 'cyan' | 'emerald' }[] = [];

    for (const o of orders) {
      const colKey = getColumnKey(o);
      nextMap.set(o.id, o.status);
      if (!isInitialMount) {
        const oldStatus = prev.get(o.id);
        if (oldStatus && oldStatus !== o.status) {
          newlyMoved.push({
            id: o.id,
            tone: colKey === 'delivered' && o.status === 'DELIVERED' ? 'emerald' : 'cyan',
          });
        }
      }
    }

    prevStatusMapRef.current = nextMap;

    if (newlyMoved.length > 0) {
      setRecentlyMovedIds((curr) => {
        const updated = { ...curr };
        for (const item of newlyMoved) {
          updated[item.id] = item.tone;
        }
        return updated;
      });

      for (const item of newlyMoved) {
        const existingTimer = pulseTimersRef.current.get(item.id);
        if (existingTimer) window.clearTimeout(existingTimer);
        const timerId = window.setTimeout(() => {
          setRecentlyMovedIds((curr) => {
            if (!curr[item.id]) return curr;
            const copy = { ...curr };
            delete copy[item.id];
            return copy;
          });
          pulseTimersRef.current.delete(item.id);
        }, 2200);
        pulseTimersRef.current.set(item.id, timerId);
      }
    }
  }, [orders]);

  useEffect(() => {
    const timers = pulseTimersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  const counts = useMemo(() => {
    let pending = 0;
    let packed = 0;
    let dispatched = 0;
    let delivered = 0;
    for (const o of orders) {
      const col = getColumnKey(o);
      if (col === 'to_pack') pending += 1;
      else if (col === 'packed') packed += 1;
      else if (col === 'shipped') dispatched += 1;
      else delivered += 1;
    }
    return { all: orders.length, pending, packed, dispatched, delivered };
  }, [orders]);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (filter === 'ALL') return true;
      const col = getColumnKey(o);
      if (filter === 'PENDING') return col === 'to_pack';
      if (filter === 'PACKED') return col === 'packed';
      if (filter === 'DISPATCHED') return col === 'shipped';
      return col === 'delivered';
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
      {/* Header & View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Live Orders
          </h1>
          <p className="mt-0.5 text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Real-time auto-updating pipeline · Read-only live sync
          </p>
        </div>

        {/* Pill toggle: Table View | Board (Kanban) View */}
        <div className="dg-ceo-glass inline-flex items-center rounded-full p-1">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition cursor-pointer ${
              viewMode === 'table'
                ? 'bg-cyan-500/15 border border-cyan-400/35 text-cyan-700 dark:text-cyan-300 shadow-[0_0_14px_rgba(6,182,212,0.18)]'
                : 'border border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <List className="h-3.5 w-3.5" /> Table View
          </button>
          <button
            type="button"
            onClick={() => setViewMode('board')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition cursor-pointer ${
              viewMode === 'board'
                ? 'bg-cyan-500/15 border border-cyan-400/35 text-cyan-700 dark:text-cyan-300 shadow-[0_0_14px_rgba(6,182,212,0.18)]'
                : 'border border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> Board View
          </button>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'ALL', label: 'All orders', count: counts.all },
            { id: 'PENDING', label: 'Pending', count: counts.pending },
            { id: 'PACKED', label: 'Packed', count: counts.packed },
            { id: 'DISPATCHED', label: 'Dispatched', count: counts.dispatched },
            { id: 'DELIVERED', label: 'Delivered', count: counts.delivered },
          ] as { id: OrderFilter; label: string; count: number }[]
        ).map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition cursor-pointer tabular-nums ${
                active
                  ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 shadow-[0_0_14px_rgba(6,182,212,0.16)]'
                  : 'border-slate-200 bg-white/80 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08]'
              }`}
            >
              <span>{f.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                  active
                    ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-200'
                    : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-400'
                }`}
              >
                {f.count}
              </span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="dg-ceo-glass rounded-2xl py-16 text-center px-4">
          <Package className="mx-auto h-8 w-8 text-slate-400/70" />
          <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
            No orders in this filter
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Live Firestore orders appear and advance automatically here in real time.
          </p>
        </div>
      ) : viewMode === 'board' ? (
        /* 4-Column Read-Only Auto-Updating Kanban Board */
        <LayoutGroup id="admin-live-orders-kanban">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 items-start">
            {KANBAN_COLUMNS.map((col) => {
              const colOrders = filtered.filter(col.match);
              return (
                <div
                  key={col.id}
                  className={`dg-ceo-glass rounded-2xl p-3.5 space-y-3 border ${col.headerGlow}`}
                >
                  <div className="flex items-start justify-between gap-2 px-1 pb-2 border-b border-slate-200/70 dark:border-white/[0.08]">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full shrink-0 ${col.dot}`} />
                        <h3 className="truncate text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-white">
                          {col.title}
                        </h3>
                      </div>
                      <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                        {col.subtitle}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${col.countBadge}`}
                    >
                      {colOrders.length}
                    </span>
                  </div>

                  {colOrders.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200/80 py-10 text-center text-[11px] text-slate-400 dark:border-white/10">
                      Waiting for live orders
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-[68vh] overflow-y-auto no-scrollbar pr-0.5">
                      {colOrders.map((o) => {
                        const shop = shopById.get(o.shopId);
                        const rider = o.riderId ? riderById.get(o.riderId) : undefined;
                        const payBadge = getPaymentBadge(o);
                        const statusPill = getLiveStatusPill(o);
                        const pulseTone = recentlyMovedIds[o.id];
                        const mapUrl = buildGoogleMapsDirectionsUrl(
                          o.customerLat,
                          o.customerLng,
                          o.shopLat,
                          o.shopLng
                        );

                        return (
                          <motion.div
                            key={o.id}
                            layout="position"
                            layoutId={`order-card-${o.id}`}
                            transition={{
                              layout: { type: 'spring', stiffness: 340, damping: 28 },
                            }}
                            onClick={() => setSelectedOrderId(o.id)}
                            className={`rounded-xl border p-3.5 space-y-2.5 cursor-pointer transition-colors bg-white/90 dark:bg-white/[0.04] hover:border-cyan-400/40 dark:hover:bg-white/[0.06] ${
                              pulseTone === 'emerald'
                                ? 'border-emerald-400 ring-2 ring-emerald-400/50 shadow-[0_0_24px_rgba(52,211,153,0.4)]'
                                : pulseTone === 'cyan'
                                  ? 'border-cyan-400 ring-2 ring-cyan-400/50 shadow-[0_0_24px_rgba(34,211,238,0.42)]'
                                  : 'border-slate-200/80 dark:border-white/10'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                                #{o.orderNumber}
                              </span>
                              <span className="text-sm font-semibold text-cyan-700 dark:text-cyan-300 tabular-nums">
                                {formatINR(o.totalAmount)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusPill.className}`}
                              >
                                {o.deliveryVerified || o.pickupVerified ? (
                                  <ShieldCheck className="h-2.5 w-2.5" />
                                ) : (
                                  <Clock className="h-2.5 w-2.5" />
                                )}
                                {statusPill.label}
                              </span>
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${payBadge.className}`}
                              >
                                {payBadge.label}
                              </span>
                              {o.parentOrderId && o.batchTotal && o.batchTotal > 1 && (
                                <span className="inline-flex items-center rounded-full border border-cyan-400/35 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
                                  Batch {o.batchIndex || 1}/{o.batchTotal}
                                </span>
                              )}
                              {o.deliveryInstruction && (
                                <span className="inline-flex items-center rounded-full border border-sky-400/35 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300">
                                  {o.deliveryInstruction}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2.5">
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 border border-cyan-400/20 text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
                                {getInitials(o.shopName || 'DG')}
                              </span>
                              <div className="min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (shop) onOpenProfile({ kind: 'shop', data: shop });
                                  }}
                                  className="block max-w-full truncate text-left text-xs font-semibold text-slate-900 hover:underline dark:text-white cursor-pointer"
                                >
                                  {o.shopName}
                                </button>
                                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                  {o.customerName}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center justify-between border-t border-slate-200/70 pt-2 text-[11px] dark:border-white/[0.08]">
                              {rider ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenProfile({ kind: 'rider', data: rider });
                                  }}
                                  className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-cyan-600 dark:text-slate-300 dark:hover:text-cyan-300 cursor-pointer"
                                >
                                  <Truck className="h-3 w-3 text-sky-400" />
                                  <span className="truncate max-w-[96px]">{rider.name}</span>
                                </button>
                              ) : (
                                <span className="text-[10px] text-slate-400 tabular-nums">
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
                                  className="text-slate-400 hover:text-cyan-400 cursor-pointer"
                                >
                                  <Printer className="h-3.5 w-3.5" />
                                </button>
                                <a
                                  href={mapUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  aria-label="Open route map"
                                  className="text-slate-400 hover:text-cyan-400"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              </div>
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </LayoutGroup>
      ) : (
        /* Frosted Glass Table View */
        <div className="dg-ceo-glass rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3.5">Order ID</th>
                  <th className="px-4 py-3.5">Store / Customer</th>
                  <th className="px-4 py-3.5">Payment</th>
                  <th className="px-4 py-3.5">Live Status</th>
                  <th className="px-4 py-3.5">Time</th>
                  <th className="px-4 py-3.5 text-right">Amount</th>
                  <th className="px-4 py-3.5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                {filtered.map((o) => {
                  const shop = shopById.get(o.shopId);
                  const payBadge = getPaymentBadge(o);
                  const statusPill = getLiveStatusPill(o);
                  const pulseTone = recentlyMovedIds[o.id];
                  return (
                    <tr
                      key={o.id}
                      onClick={() => setSelectedOrderId(o.id)}
                      className={`cursor-pointer transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.04] ${
                        pulseTone === 'emerald'
                          ? 'bg-emerald-500/10'
                          : pulseTone === 'cyan'
                            ? 'bg-cyan-500/10'
                            : ''
                      }`}
                    >
                      <td className="px-4 py-3.5 font-mono font-semibold text-slate-900 dark:text-white">
                        <div>#{o.orderNumber}</div>
                        {o.parentOrderId && o.batchTotal && o.batchTotal > 1 && (
                          <span className="mt-0.5 inline-flex rounded-full border border-cyan-400/35 bg-cyan-500/15 px-1.5 py-0.2 font-sans text-[9px] font-bold text-cyan-700 dark:text-cyan-300">
                            Batch {o.batchIndex || 1}/{o.batchTotal}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 border border-cyan-400/20 text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
                            {getInitials(o.shopName || 'DG')}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900 dark:text-white">
                              {o.shopName}
                            </p>
                            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {o.customerName}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${payBadge.className}`}
                        >
                          {payBadge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${statusPill.className}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${statusPill.dot}`} />
                          {statusPill.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatTime(o.createdAt)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-slate-900 dark:text-white tabular-nums">
                        {formatINR(o.totalAmount)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedOrderId(o.id);
                            }}
                            aria-label="View order details"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-cyan-400/40 hover:text-cyan-400 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              printBillOfSupply(o, shop);
                            }}
                            aria-label="Print Bill of Supply"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-cyan-400/40 hover:text-cyan-400 cursor-pointer"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {onLoadMoreOrders && hasMoreOrders && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={onLoadMoreOrders}
            disabled={loadingMoreOrders}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] px-5 text-xs font-bold text-slate-800 dark:text-slate-100 backdrop-blur-md transition hover:border-cyan-400/50 disabled:opacity-60 cursor-pointer"
          >
            {loadingMoreOrders && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{loadingMoreOrders ? 'Loading older orders...' : 'Load More Orders'}</span>
          </button>
        </div>
      )}

      {/* Frosted Glass Order Timeline Drawer / Modal */}
      <AnimatePresence>
        {selectedOrder && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-md p-0 sm:p-4"
            onClick={() => setSelectedOrderId(null)}
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-white/15 bg-white/95 dark:bg-slate-950/85 backdrop-blur-2xl p-5 sm:p-6 text-slate-900 dark:text-white shadow-[0_25px_60px_-12px_rgba(0,0,0,0.65)] space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-semibold text-cyan-600 dark:text-cyan-300">
                    #{selectedOrder.orderNumber}
                  </p>
                  <h2 className="text-xl font-semibold tracking-tight">{selectedOrder.shopName}</h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {selectedOrder.customerName} · {selectedOrder.deliveryAddress}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOrderId(null)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  aria-label="Close order details"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${getPaymentBadge(selectedOrder).className}`}
                >
                  {getPaymentBadge(selectedOrder).label}
                </span>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getLiveStatusPill(selectedOrder).className}`}
                >
                  {getLiveStatusPill(selectedOrder).label}
                </span>
                <span className="ml-auto text-sm font-semibold tabular-nums text-cyan-700 dark:text-cyan-300">
                  {formatINR(selectedOrder.totalAmount)}
                </span>
              </div>

              {selectedOrder.razorpay_payment_id && (
                <p className="rounded-xl bg-emerald-500/10 border border-emerald-400/25 px-3 py-2 font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                  Razorpay Payment ID: {selectedOrder.razorpay_payment_id}
                </p>
              )}

              <div className="space-y-2.5 border-t border-slate-200/70 dark:border-white/10 pt-3.5">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Live Timeline
                </h3>
                <ol className="space-y-2.5">
                  {(selectedOrder.timeline || []).map((ev, idx) => (
                    <li key={`${ev.status}-${idx}`} className="flex items-start gap-2.5 text-xs">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold">
                            {ORDER_STATUS_LABEL[ev.status] || ev.status}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                            {formatTime(ev.timestamp)}
                          </span>
                        </div>
                        <p className="text-slate-500 dark:text-slate-400">{ev.note}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200/70 dark:border-white/10 pt-3.5">
                <button
                  type="button"
                  onClick={() =>
                    printBillOfSupply(selectedOrder, shopById.get(selectedOrder.shopId))
                  }
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-cyan-500/20 border border-cyan-400/35 px-4 text-xs font-semibold text-cyan-700 dark:text-cyan-200 hover:bg-cyan-500/30 transition cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" /> Print Bill of Supply
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
