import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ExternalLink, LayoutGrid, List } from 'lucide-react';
import { OrderDoc, RiderDoc, ShopDoc } from '../../types/firebase';
import { buildGoogleMapsDirectionsUrl, formatINR, formatTime } from '../../utils/format';
import { getInitials, ORDER_STATUS_LABEL, ProfileDrawerTarget } from './adminTypes';

interface AdminOrdersKanbanProps {
  orders: OrderDoc[];
  shops: ShopDoc[];
  riders: RiderDoc[];
  onOpenProfile: (target: ProfileDrawerTarget) => void;
}

type ViewMode = 'board' | 'list';
type OrderFilter = 'ALL' | 'ACTIVE' | 'DELIVERED' | 'ISSUES';

const COLUMNS: {
  id: string;
  title: string;
  dot: string;
  match: (status: OrderDoc['status']) => boolean;
}[] = [
  { id: 'placed', title: 'Placed', dot: 'bg-slate-400', match: (s) => s === 'PLACED' },
  {
    id: 'accepted',
    title: 'In Progress',
    dot: 'bg-amber-500',
    match: (s) => s === 'ACCEPTED' || s === 'RIDER_ASSIGNED',
  },
  {
    id: 'transit',
    title: 'Picked Up',
    dot: 'bg-sky-500',
    match: (s) => s === 'PICKED_UP' || s === 'RETURNING_TO_SHOP',
  },
  {
    id: 'done',
    title: 'Done / Closed',
    dot: 'bg-emerald-500',
    match: (s) =>
      s === 'DELIVERED' ||
      s === 'RETURNED_TO_SHOP' ||
      s === 'REJECTED' ||
      s === 'CANCELLED_BY_CUSTOMER',
  },
];

export const AdminOrdersKanban: React.FC<AdminOrdersKanbanProps> = ({
  orders,
  shops,
  riders,
  onOpenProfile,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('board');
  const [filter, setFilter] = useState<OrderFilter>('ALL');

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
            Live Orders
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Track Rewari orders across every stage from payment to drop OTP.
          </p>
        </div>

        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-[#131c18]">
          <button
            type="button"
            onClick={() => setViewMode('board')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition cursor-pointer ${
              viewMode === 'board'
                ? 'dg-admin-accent-bg'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> Board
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
            <List className="h-3.5 w-3.5" /> List
          </button>
        </div>
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'ALL', label: 'All Orders' },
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
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-[#131c18] dark:text-slate-300'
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
            Live customer orders appear here automatically in real time.
          </p>
        </div>
      ) : viewMode === 'board' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 items-start">
          {COLUMNS.map((col) => {
            const colOrders = filtered.filter((o) => col.match(o.status));
            return (
              <div
                key={col.id}
                className="rounded-3xl bg-slate-100/75 p-3 dark:bg-white/[0.03] space-y-2.5"
              >
                <div className="flex items-center justify-between px-1.5 py-1">
                  <span className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-white">
                    <span className={`h-2 w-2 rounded-full ${col.dot}`} />
                    {col.title}
                  </span>
                  <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-slate-600 tabular-nums dark:bg-white/10 dark:text-slate-300">
                    {colOrders.length}
                  </span>
                </div>

                {colOrders.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-[11px] font-medium text-slate-400 dark:border-white/10">
                    Empty
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {colOrders.map((o) => {
                      const shop = shopById.get(o.shopId);
                      const rider = o.riderId ? riderById.get(o.riderId) : undefined;
                      const mapUrl = buildGoogleMapsDirectionsUrl(
                        o.customerLat,
                        o.customerLng,
                        o.shopLat,
                        o.shopLng
                      );
                      return (
                        <div
                          key={o.id}
                          className="dg-admin-surface rounded-2xl p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                              #{o.orderNumber}
                            </span>
                            <span className="font-mono text-xs font-extrabold dg-admin-accent-text tabular-nums">
                              {formatINR(o.totalAmount)}
                            </span>
                          </div>
                          <div>
                            <button
                              type="button"
                              onClick={() => shop && onOpenProfile({ kind: 'shop', data: shop })}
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
                                onClick={() => onOpenProfile({ kind: 'rider', data: rider })}
                                className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 cursor-pointer"
                              >
                                <span className="flex h-5 w-5 items-center justify-center rounded-full dg-admin-accent-soft text-[9px] font-extrabold">
                                  {getInitials(rider.name)}
                                </span>
                                <span className="truncate max-w-[96px]">{rider.name}</span>
                              </button>
                            ) : (
                              <span className="text-slate-400">{ORDER_STATUS_LABEL[o.status]}</span>
                            )}
                            <a
                              href={mapUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="Open route map"
                              className="text-slate-400 hover:text-[var(--dg-accent)]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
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
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-500 dark:border-white/5 dark:bg-white/[0.02] dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Shop</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {filtered.map((o) => {
                  const shop = shopById.get(o.shopId);
                  return (
                    <tr
                      key={o.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-white/[0.03]"
                    >
                      <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white">
                        #{o.orderNumber}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => shop && onOpenProfile({ kind: 'shop', data: shop })}
                          className="font-semibold text-slate-800 hover:underline dark:text-slate-200 cursor-pointer"
                        >
                          {o.shopName}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {o.customerName}
                      </td>
                      <td className="px-4 py-3 font-semibold dg-admin-accent-text">
                        {ORDER_STATUS_LABEL[o.status]}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatINR(o.totalAmount)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-500 tabular-nums">
                        {formatTime(o.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </motion.div>
  );
};
