import React, { useState } from 'react';
import { AlertTriangle, Ban, CheckCircle2, Plus, Ticket, Trash2 } from 'lucide-react';
import { SHOP_CATEGORIES } from '../../constants/categories';
import { useToast } from '../../context/ToastContext';
import {
  adminSetShopOffersDisabled,
  deleteCoupon,
  toggleCouponActive,
  upsertCoupon,
} from '../../firebase/firestoreService';
import { CouponDiscountType, ShopCategory } from '../../types/domain';
import { CouponDoc, ShopDoc } from '../../types/firebase';
import { formatINR } from '../../utils/format';

interface AdminCouponsManagerProps {
  coupons: CouponDoc[];
  shops: ShopDoc[];
}

export const AdminCouponsManager: React.FC<AdminCouponsManagerProps> = ({ coupons, shops }) => {
  const { notify } = useToast();
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<CouponDiscountType>('FLAT');
  const [discountValue, setDiscountValue] = useState('50');
  const [minOrder, setMinOrder] = useState('299');
  const [maxDiscount, setMaxDiscount] = useState('50');
  const [category, setCategory] = useState<ShopCategory | 'All'>('All');
  const [usageLimit, setUsageLimit] = useState('0');
  const [expiresAt, setExpiresAt] = useState('');
  const [saving, setSaving] = useState(false);
  const [togglingShopId, setTogglingShopId] = useState<string | null>(null);

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await upsertCoupon({
        code,
        title: title || `${code.toUpperCase()} Offer`,
        discountType,
        discountValue: Number(discountValue),
        minOrder: Number(minOrder),
        maxDiscount: Number(maxDiscount),
        active: true,
        category,
        usageLimit: Number(usageLimit),
        expiresAt,
      });
      setCode('');
      setTitle('');
      notify('Coupon saved & live for checkout!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save coupon.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const applyRewari50Preset = () => {
    setCode('REWARI50');
    setTitle('₹50 OFF on Rewari orders above ₹299');
    setDiscountType('FLAT');
    setDiscountValue('50');
    setMinOrder('299');
    setMaxDiscount('50');
    setCategory('All');
    setUsageLimit('0');
  };

  const handleToggleShopOffers = async (shop: ShopDoc) => {
    if (togglingShopId) return;
    setTogglingShopId(shop.id);
    const nextDisabled = !shop.offersDisabledByAdmin;
    try {
      await adminSetShopOffersDisabled(shop.id, nextDisabled);
      notify(
        nextDisabled
          ? `Offers disabled for ${shop.name}.`
          : `Offers re-enabled for ${shop.name}.`,
        'info'
      );
    } catch {
      notify('Could not update shop offer status.', 'error');
    } finally {
      setTogglingShopId(null);
    }
  };

  const shopsWithSalesOrFlag = [...shops].sort((a, b) => {
    const score = (s: ShopDoc) =>
      (s.offersDisabledByAdmin ? 3 : 0) +
      ((s.storeSalePercent ?? 0) > 80 ? 2 : 0) +
      (s.storeSaleActive ? 1 : 0);
    return score(b) - score(a);
  });

  return (
    <div className="space-y-5">
      {/* Coupon Creator */}
      <div className="dg-admin-surface rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900 dark:text-white">
              <Ticket className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              Coupons Manager
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Platform promo codes reduce the customer bill only — shop payable amount stays protected.
            </p>
          </div>
          <button
            type="button"
            onClick={applyRewari50Preset}
            className="rounded-xl border border-dashed border-emerald-400 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            + Quick Preset: REWARI50
          </button>
        </div>

        <form onSubmit={handleSaveCoupon} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Coupon Code *</span>
            <input
              required
              type="text"
              maxLength={32}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="REWARI50"
              className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm uppercase dark:border-white/10 dark:bg-[#0f1714] dark:text-white"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-[11px] font-bold text-slate-500">Description / Title</span>
            <input
              type="text"
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="₹50 OFF on orders above ₹299"
              className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-white/10 dark:bg-[#0f1714] dark:text-white"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Type</span>
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as CouponDiscountType)}
              className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-white/10 dark:bg-[#0f1714] dark:text-white"
            >
              <option value="FLAT">Flat ₹ Off</option>
              <option value="PERCENT">Percentage % Off</option>
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">
              {discountType === 'PERCENT' ? 'Discount % *' : 'Discount ₹ *'}
            </span>
            <input
              required
              type="number"
              min={1}
              max={discountType === 'PERCENT' ? 90 : 5000}
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm dark:border-white/10 dark:bg-[#0f1714] dark:text-white"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Min Order (₹)</span>
            <input
              type="number"
              min={0}
              value={minOrder}
              onChange={(e) => setMinOrder(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm dark:border-white/10 dark:bg-[#0f1714] dark:text-white"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Max Discount Cap (₹)</span>
            <input
              type="number"
              min={0}
              value={maxDiscount}
              onChange={(e) => setMaxDiscount(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm dark:border-white/10 dark:bg-[#0f1714] dark:text-white"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Shop Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ShopCategory | 'All')}
              className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-white/10 dark:bg-[#0f1714] dark:text-white"
            >
              <option value="All">All Categories</option>
              {SHOP_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Usage Limit (0 = ∞)</span>
            <input
              type="number"
              min={0}
              value={usageLimit}
              onChange={(e) => setUsageLimit(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm dark:border-white/10 dark:bg-[#0f1714] dark:text-white"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">Expires At (optional)</span>
            <input
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-white/10 dark:bg-[#0f1714] dark:text-white"
            />
          </label>
          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="dg-admin-btn-primary inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-5 text-xs font-bold disabled:opacity-60 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Coupon'}
            </button>
          </div>
        </form>

        {/* Coupon list */}
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 dark:divide-white/10 dark:border-white/10">
          {coupons.length === 0 ? (
            <p className="p-5 text-center text-xs text-slate-500">
              No coupons yet. Click &quot;Quick Preset: REWARI50&quot; or create one above.
            </p>
          ) : (
            coupons.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                      {c.code}
                    </span>
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                      {c.discountType === 'PERCENT'
                        ? `${c.discountValue}% OFF`
                        : `${formatINR(c.discountValue)} OFF`}
                    </span>
                    {!c.active && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                        Paused
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {c.title} · Min {formatINR(c.minOrder)}
                    {c.maxDiscount > 0 ? ` · Cap ${formatINR(c.maxDiscount)}` : ''}
                    {c.category && c.category !== 'All' ? ` · ${c.category}` : ''}
                    {c.expiresAt ? ` · Exp ${c.expiresAt}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void toggleCouponActive(c.id, !c.active)
                        .then(() =>
                          notify(`${c.code} ${c.active ? 'paused' : 'activated'}.`, 'info')
                        )
                        .catch(() => notify('Could not toggle coupon.', 'error'))
                    }
                    className={`min-h-[34px] rounded-xl px-3 text-xs font-bold cursor-pointer ${
                      c.active
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300'
                    }`}
                  >
                    {c.active ? 'Active' : 'Paused'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${c.code}`}
                    onClick={() =>
                      void deleteCoupon(c.id)
                        .then(() => notify(`${c.code} deleted.`, 'info'))
                        .catch(() => notify('Could not delete coupon.', 'error'))
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer dark:border-white/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Fake Offer Moderation */}
      <div className="dg-admin-surface rounded-3xl p-6 space-y-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900 dark:text-white">
            <AlertTriangle className="h-5 w-5 text-amber-500" />
            Shop Offer Moderation
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Disable fake or misleading store-wide sales (&gt;80% OFF flagged automatically at top).
          </p>
        </div>

        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 dark:divide-white/10 dark:border-white/10">
          {shopsWithSalesOrFlag.length === 0 ? (
            <p className="p-5 text-center text-xs text-slate-500">No shops registered yet.</p>
          ) : (
            shopsWithSalesOrFlag.slice(0, 25).map((shop) => {
              const highDiscount = (shop.storeSalePercent ?? 0) > 80;
              return (
                <div
                  key={shop.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {shop.name}
                      </p>
                      {shop.storeSaleActive && (shop.storeSalePercent ?? 0) > 0 && (
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            highDiscount
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-orange-100 text-orange-800'
                          }`}
                        >
                          {shop.storeSalePercent}% OFF SALE
                        </span>
                      )}
                      {shop.offersDisabledByAdmin && (
                        <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          Offers Blocked
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {shop.category} · {shop.address}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={togglingShopId === shop.id}
                    onClick={() => void handleToggleShopOffers(shop)}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold cursor-pointer disabled:opacity-60 ${
                      shop.offersDisabledByAdmin
                        ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                    }`}
                  >
                    {shop.offersDisabledByAdmin ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Re-enable Offers
                      </>
                    ) : (
                      <>
                        <Ban className="h-3.5 w-3.5" /> Disable Offers
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
