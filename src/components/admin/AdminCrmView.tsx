import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  EyeOff,
  MessageCircle,
  RotateCcw,
  ShoppingCart,
  Star,
  Tag,
  Users,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import {
  markAbandonedCartWhatsappSent,
  updateReturnRequestStatus,
  updateReviewStatus,
} from '../../firebase/firestoreService';
import {
  AbandonedCartDoc,
  CouponDoc,
  CustomerProfileDoc,
  OrderDoc,
  OrderReviewDoc,
  ReturnRequestDoc,
} from '../../types/firebase';
import { formatINR } from '../../utils/format';
import { toJsDate } from './adminTypes';

interface AdminCrmViewProps {
  customers: CustomerProfileDoc[];
  orders: OrderDoc[];
  abandonedCarts: AbandonedCartDoc[];
  reviews: OrderReviewDoc[];
  returnRequests: ReturnRequestDoc[];
  coupons: CouponDoc[];
  onOpenCoupons: () => void;
}

type CrmSubTab = 'segments' | 'abandoned' | 'reviews' | 'returns';

export const AdminCrmView: React.FC<AdminCrmViewProps> = ({
  customers,
  orders,
  abandonedCarts,
  reviews,
  returnRequests,
  coupons,
  onOpenCoupons,
}) => {
  const { notify } = useToast();
  const [subTab, setSubTab] = useState<CrmSubTab>('segments');
  const [segmentFilter, setSegmentFilter] = useState<'ALL' | 'VIP' | 'NEW' | 'AT_RISK'>('ALL');
  const [selectedCouponCode, setSelectedCouponCode] = useState<string>(
    coupons.find((c) => c.active)?.code || ''
  );

  const segmented = useMemo(() => {
    const now = Date.now();
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    const monthMs = 30 * 24 * 60 * 60 * 1000;
    const stats = new Map<string, { count: number; spent: number; lastOrderMs: number }>();

    for (const o of orders) {
      if (o.status === 'REJECTED' || o.status === 'CANCELLED_BY_CUSTOMER') continue;
      const cur = stats.get(o.customerId) || { count: 0, spent: 0, lastOrderMs: 0 };
      cur.count += 1;
      cur.spent += o.totalAmount || 0;
      const dt = toJsDate(o.createdAt)?.getTime() || 0;
      if (dt > cur.lastOrderMs) cur.lastOrderMs = dt;
      stats.set(o.customerId, cur);
    }

    return customers.map((c) => {
      const s = stats.get(c.uid) || { count: 0, spent: 0, lastOrderMs: 0 };
      const createdMs = toJsDate(c.createdAt)?.getTime() || 0;
      let segment: 'VIP' | 'NEW' | 'AT_RISK' | 'REGULAR' = 'REGULAR';
      if (s.spent >= 2500 || s.count >= 5) segment = 'VIP';
      else if (s.count > 0 && now - s.lastOrderMs > monthMs) segment = 'AT_RISK';
      else if (createdMs && now - createdMs <= weekMs) segment = 'NEW';
      return { customer: c, ...s, segment };
    });
  }, [customers, orders]);

  const counts = useMemo(() => ({
    vip: segmented.filter((x) => x.segment === 'VIP').length,
    newUsers: segmented.filter((x) => x.segment === 'NEW').length,
    atRisk: segmented.filter((x) => x.segment === 'AT_RISK').length,
  }), [segmented]);

  const filteredCustomers = useMemo(
    () => (segmentFilter === 'ALL' ? segmented : segmented.filter((x) => x.segment === segmentFilter)),
    [segmented, segmentFilter]
  );

  const buildWhatsappHref = (cart: AbandonedCartDoc) => {
    const digits = (cart.phone || '').replace(/\D/g, '');
    const waDigits = digits.length === 10 ? `91${digits}` : digits;
    const code = selectedCouponCode || coupons.find((c) => c.active)?.code || '';
    const msg = code
      ? `Hi ${cart.customerName}! You left ${cart.itemsCount} item(s) worth ${formatINR(cart.cartValue)} in your DukanGo cart${cart.shopName ? ` from ${cart.shopName}` : ''}. Use coupon ${code} for instant discount!`
      : `Hi ${cart.customerName}! Complete your DukanGo cart (${cart.itemsCount} item(s) · ${formatINR(cart.cartValue)}) now for fast doorstep delivery.`;
    return waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(msg)}` : '';
  };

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
            <Users className="h-3 w-3" /> Customer CRM &amp; Marketing
          </span>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            CRM, Offers &amp; Reviews
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Smart segments, silent abandoned cart recovery, return requests, and customer reviews.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCoupons}
          className="dg-admin-btn-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold cursor-pointer"
        >
          <Tag className="h-3.5 w-3.5" /> Manage Coupons ({coupons.filter((c) => c.active).length})
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'segments', label: 'Customer Segments', count: customers.length, icon: Users },
            { id: 'abandoned', label: 'Abandoned Carts', count: abandonedCarts.length, icon: ShoppingCart },
            { id: 'reviews', label: 'Reviews', count: reviews.length, icon: Star },
            { id: 'returns', label: 'Return Requests', count: returnRequests.length, icon: RotateCcw },
          ] as const
        ).map(({ id, label, count, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition cursor-pointer ${
              subTab === id
                ? 'border-transparent dg-admin-accent-bg'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
            <span className="rounded-md bg-black/15 px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
              {count}
            </span>
          </button>
        ))}
      </div>

      {subTab === 'segments' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setSegmentFilter(segmentFilter === 'VIP' ? 'ALL' : 'VIP')}
              className={`dg-admin-surface rounded-3xl p-4 text-left transition cursor-pointer ${
                segmentFilter === 'VIP' ? 'ring-2 ring-[var(--dg-accent)]' : ''
              }`}
            >
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">VIP Customers</p>
              <p className="mt-1 text-2xl sm:text-3xl font-extrabold text-amber-500 tabular-nums">
                {counts.vip}
              </p>
              <p className="text-[11px] text-slate-400">5+ orders or ₹2,500+ spent</p>
            </button>
            <button
              type="button"
              onClick={() => setSegmentFilter(segmentFilter === 'NEW' ? 'ALL' : 'NEW')}
              className={`dg-admin-surface rounded-3xl p-4 text-left transition cursor-pointer ${
                segmentFilter === 'NEW' ? 'ring-2 ring-[var(--dg-accent)]' : ''
              }`}
            >
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">New (7d)</p>
              <p className="mt-1 text-2xl sm:text-3xl font-extrabold text-emerald-500 tabular-nums">
                {counts.newUsers}
              </p>
              <p className="text-[11px] text-slate-400">Recently signed up</p>
            </button>
            <button
              type="button"
              onClick={() => setSegmentFilter(segmentFilter === 'AT_RISK' ? 'ALL' : 'AT_RISK')}
              className={`dg-admin-surface rounded-3xl p-4 text-left transition cursor-pointer ${
                segmentFilter === 'AT_RISK' ? 'ring-2 ring-[var(--dg-accent)]' : ''
              }`}
            >
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">At Risk</p>
              <p className="mt-1 text-2xl sm:text-3xl font-extrabold text-rose-500 tabular-nums">
                {counts.atRisk}
              </p>
              <p className="text-[11px] text-slate-400">No order in 30+ days</p>
            </button>
          </div>

          <div className="dg-admin-surface rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="border-b border-slate-100 dark:border-white/5 text-[11px] font-bold uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Segment</th>
                    <th className="px-4 py-3 text-right">Orders</th>
                    <th className="px-4 py-3 text-right">Total Spent</th>
                    <th className="px-4 py-3">City</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {filteredCustomers.slice(0, 60).map((item) => (
                    <tr key={item.customer.uid} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.03]">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900 dark:text-white">{item.customer.name || 'Customer'}</p>
                        <p className="font-mono text-[11px] text-slate-400">{item.customer.phone || '-'}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            item.segment === 'VIP'
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                              : item.segment === 'NEW'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                : item.segment === 'AT_RISK'
                                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                  : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {item.segment}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">{item.count}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                        {formatINR(item.spent)}
                      </td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                        {item.customer.city || 'Rewari'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'abandoned' && (
        <div className="space-y-4">
          <div className="dg-admin-surface rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Silent WhatsApp Recovery Coupon:
            </p>
            <select
              value={selectedCouponCode}
              onChange={(e) => setSelectedCouponCode(e.target.value)}
              className="min-h-[38px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141923] px-3 font-mono text-xs font-bold"
            >
              <option value="">No coupon code</option>
              {coupons
                .filter((c) => c.active)
                .map((c) => (
                  <option key={c.id} value={c.code}>
                    {c.code} — {c.title}
                  </option>
                ))}
            </select>
          </div>

          {abandonedCarts.length === 0 ? (
            <div className="dg-admin-surface rounded-3xl py-16 text-center text-xs text-slate-400">
              No abandoned carts right now. Active customer carts sync here silently.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {abandonedCarts.map((cart) => {
                const href = buildWhatsappHref(cart);
                return (
                  <article key={cart.id} className="dg-admin-surface rounded-3xl p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white truncate">
                        {cart.customerName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {cart.itemsCount} item(s) · {formatINR(cart.cartValue)}
                        {cart.shopName ? ` · ${cart.shopName}` : ''}
                      </p>
                      {cart.whatsappTriggeredAt && (
                        <p className="mt-1 text-[10px] font-bold text-emerald-500">
                          WhatsApp nudge sent
                        </p>
                      )}
                    </div>
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => void markAbandonedCartWhatsappSent(cart.id)}
                        className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <MessageCircle className="h-3.5 w-3.5" /> WhatsApp Coupon
                      </a>
                    ) : (
                      <span className="text-[11px] text-slate-400">No phone</span>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'reviews' && (
        <div className="space-y-3">
          {reviews.length === 0 ? (
            <div className="dg-admin-surface rounded-3xl py-16 text-center text-xs text-slate-400">
              No customer reviews submitted yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {reviews.map((rev) => (
                <article key={rev.id} className="dg-admin-surface rounded-3xl p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">{rev.customerName}</p>
                      <p className="text-[11px] text-slate-400">
                        {rev.shopName || 'DukanGo Order'} · {rev.rating}/5 ★
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void updateReviewStatus(
                          rev.id,
                          rev.status === 'PUBLISHED' ? 'HIDDEN' : 'PUBLISHED'
                        ).then(() => notify('Review status updated.', 'success'))
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                    >
                      <EyeOff className="h-3 w-3" />
                      {rev.status === 'PUBLISHED' ? 'Hide' : 'Publish'}
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{rev.comment}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'returns' && (
        <div className="space-y-3">
          {returnRequests.length === 0 ? (
            <div className="dg-admin-surface rounded-3xl py-16 text-center text-xs text-slate-400">
              No return requests pending.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {returnRequests.map((req) => (
                <article key={req.id} className="dg-admin-surface rounded-3xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-bold dg-admin-accent-text">
                        #{req.orderNumber}
                      </p>
                      <p className="font-bold text-slate-900 dark:text-white">{req.customerName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{req.reason}</p>
                    </div>
                    <span className="font-mono font-extrabold text-sm tabular-nums">
                      {formatINR(req.amount)}
                    </span>
                  </div>
                  {req.status === 'PENDING' ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void updateReturnRequestStatus(req.id, 'APPROVED').then(() =>
                            notify('Return approved.', 'success')
                          )
                        }
                        className="dg-admin-btn-primary inline-flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void updateReturnRequestStatus(req.id, 'REJECTED').then(() =>
                            notify('Return rejected.', 'info')
                          )
                        }
                        className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-rose-300 dark:border-rose-500/30 px-4 text-xs font-bold text-rose-600 dark:text-rose-300 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>
                  ) : (
                    <span className="inline-block rounded-md bg-slate-500/15 px-2 py-0.5 text-[10px] font-bold">
                      {req.status}
                    </span>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
};
