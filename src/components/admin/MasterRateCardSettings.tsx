import React, { useEffect, useState } from 'react';
import { CloudRain, Lock, Percent, Save, ShieldCheck, Truck } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { updateRateCard } from '../../firebase/firestoreService';
import { MasterRateCard, ShopCategory } from '../../types/domain';
import {
  DEFAULT_MASTER_RATE_CARD,
  FIXED_PLATFORM_FEE,
  HANDLING_FEE_SLABS,
  normalizeMasterRateCard,
} from '../../utils/distanceFee';
import { formatINR } from '../../utils/format';
import { calculateOrderSplit } from '../../utils/orderSplit';

const CATEGORY_LABELS: { key: ShopCategory; label: string }[] = [
  { key: 'Kirana', label: 'Kirana / Daily Needs' },
  { key: 'Medical', label: 'Medical / Pharmacy' },
  { key: 'Food', label: 'Bakery / Sweets / Food' },
  { key: 'Garments', label: 'Garments / Footwear' },
  { key: 'Handloom', label: 'Handloom' },
  { key: 'General Store', label: 'General Store' },
];

interface MasterRateCardSettingsProps {
  rateCard: MasterRateCard;
  readOnlySyncing?: boolean;
}

export const MasterRateCardSettings: React.FC<MasterRateCardSettingsProps> = ({
  rateCard,
  readOnlySyncing = false,
}) => {
  const { notify } = useToast();
  const [draft, setDraft] = useState<MasterRateCard>(() => normalizeMasterRateCard(rateCard));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(normalizeMasterRateCard(rateCard));
  }, [rateCard]);

  const setNum = (field: keyof MasterRateCard, value: string) => {
    const n = Number(value);
    setDraft((prev) => ({
      ...prev,
      [field]: Number.isFinite(n) ? n : 0,
    }));
  };

  const setComm = (cat: ShopCategory, field: 'pct' | 'cap', value: string) => {
    const n = Number(value);
    setDraft((prev) => ({
      ...prev,
      commissions: {
        ...prev.commissions,
        [cat]: {
          ...prev.commissions[cat],
          [field]: Number.isFinite(n) ? n : 0,
        },
      },
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnlySyncing || saving) return;
    setSaving(true);
    try {
      await updateRateCard(draft);
      notify('Master Rate Card & Commissions saved to app_settings/rate_card!', 'success');
    } catch {
      notify('Could not save Rate Card. Check Admin permissions.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const previewSample = calculateOrderSplit({
    itemSubtotal: 600,
    shopDiscount: 0,
    category: 'Kirana',
    dropDistanceKm: 4,
    pickupDistanceKm: 1.5,
    rateCard: draft,
  });

  const inputClass =
    'mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-sm font-bold text-slate-900 focus:border-[var(--dg-accent)] focus:outline-none dark:border-white/15 dark:bg-white/5 dark:text-white';

  return (
    <form onSubmit={(e) => void handleSave(e)} className="dg-admin-surface rounded-3xl p-5 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            Rate Card &amp; Commission
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Live config stored in <span className="font-mono">app_settings/rate_card</span>. Future edits never alter past order snapshots.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDraft(normalizeMasterRateCard(DEFAULT_MASTER_RATE_CARD))}
          className="min-h-[38px] rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5 cursor-pointer"
        >
          Reset Defaults
        </button>
      </div>

      {/* Customer Delivery Fee Slabs */}
      <section className="space-y-3 border-t border-slate-100 pt-4 dark:border-white/10">
        <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <Truck className="h-4 w-4 dg-admin-accent-text" />
          <span>Customer Delivery Fee Slabs</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              0–{draft.deliveryTier1MaxKm} km Fee (₹)
            </span>
            <input
              type="number"
              min={0}
              required
              value={draft.deliveryTier1Fee}
              onChange={(e) => setNum('deliveryTier1Fee', e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {draft.deliveryTier1MaxKm}–{draft.deliveryTier2MaxKm} km Fee (₹)
            </span>
            <input
              type="number"
              min={0}
              required
              value={draft.deliveryTier2Fee}
              onChange={(e) => setNum('deliveryTier2Fee', e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Extra / km above {draft.deliveryTier2MaxKm} km (₹)
            </span>
            <input
              type="number"
              min={0}
              required
              value={draft.deliveryExtraPerKm}
              onChange={(e) => setNum('deliveryExtraPerKm', e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Min Order &gt;{draft.deliveryTier2MaxKm} km (₹)
            </span>
            <input
              type="number"
              min={0}
              required
              value={draft.minOrderAbove5Km}
              onChange={(e) => setNum('minOrderAbove5Km', e.target.value)}
              className={inputClass}
            />
          </label>
        </div>
      </section>

      {/* Rider Payout, Pickup Bonus & Rain Surge */}
      <section className="space-y-3 border-t border-slate-100 pt-4 dark:border-white/10">
        <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <ShieldCheck className="h-4 w-4 dg-admin-accent-text" />
          <span>Rider Payout &amp; Pickup Bonus</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              0–{draft.deliveryTier1MaxKm} km Pay (₹)
            </span>
            <input
              type="number"
              min={0}
              required
              value={draft.riderTier1Pay}
              onChange={(e) => setNum('riderTier1Pay', e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {draft.deliveryTier1MaxKm}–{draft.deliveryTier2MaxKm} km Pay (₹)
            </span>
            <input
              type="number"
              min={0}
              required
              value={draft.riderTier2Pay}
              onChange={(e) => setNum('riderTier2Pay', e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Extra / km above {draft.deliveryTier2MaxKm} km (₹)
            </span>
            <input
              type="number"
              min={0}
              required
              value={draft.riderExtraPerKm}
              onChange={(e) => setNum('riderExtraPerKm', e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Return Trip / km (₹)
            </span>
            <input
              type="number"
              min={0}
              required
              value={draft.returnPerKmRate}
              onChange={(e) => setNum('returnPerKmRate', e.target.value)}
              className={inputClass}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Pickup Bonus Free km
            </span>
            <input
              type="number"
              step="0.1"
              min={0}
              required
              value={draft.pickupBonusFreeKm}
              onChange={(e) => setNum('pickupBonusFreeKm', e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Pickup Bonus / extra km (₹)
            </span>
            <input
              type="number"
              min={0}
              required
              value={draft.pickupBonusPerKm}
              onChange={(e) => setNum('pickupBonusPerKm', e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Pickup Bonus Cap (₹)
            </span>
            <input
              type="number"
              min={0}
              required
              value={draft.pickupBonusMax}
              onChange={(e) => setNum('pickupBonusMax', e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Max Assign Distance (km)
            </span>
            <input
              type="number"
              step="0.1"
              min={0.5}
              required
              value={draft.pickupMaxAssignKm}
              onChange={(e) => setNum('pickupMaxAssignKm', e.target.value)}
              className={inputClass}
            />
          </label>
        </div>

        {/* Rain / Weather Surge Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
              <CloudRain className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                Rain / Weather Surge (+₹{draft.rainSurgeAmount})
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                100% goes directly to the rider on every new order while active.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <input
              type="number"
              min={0}
              max={200}
              aria-label="Rain surge amount"
              value={draft.rainSurgeAmount}
              onChange={(e) => setNum('rainSurgeAmount', e.target.value)}
              className="min-h-[40px] w-20 rounded-xl border border-slate-200 bg-white px-2.5 text-center font-mono text-sm font-bold text-slate-900 dark:border-white/15 dark:bg-white/5 dark:text-white"
            />
            <button
              type="button"
              role="switch"
              aria-checked={draft.rainSurgeEnabled}
              onClick={() =>
                setDraft((prev) => ({ ...prev, rainSurgeEnabled: !prev.rainSurgeEnabled }))
              }
              className={`min-h-[40px] rounded-xl px-4 text-xs font-extrabold transition cursor-pointer ${
                draft.rainSurgeEnabled
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'border border-slate-300 bg-white text-slate-700 dark:border-white/15 dark:bg-white/5 dark:text-slate-300'
              }`}
            >
              {draft.rainSurgeEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      </section>

      {/* Category-Wise Commissions */}
      <section className="space-y-3 border-t border-slate-100 pt-4 dark:border-white/10">
        <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <Percent className="h-4 w-4 dg-admin-accent-text" />
          <span>Category-Wise Commissions (Deducted from Shop Payable)</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORY_LABELS.map(({ key, label }) => {
            const c = draft.commissions[key];
            return (
              <div
                key={key}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-white/10 dark:bg-white/[0.03]"
              >
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{label}</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[11px] text-slate-500">Rate (%)</span>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={50}
                      required
                      value={c.pct}
                      onChange={(e) => setComm(key, 'pct', e.target.value)}
                      className="mt-0.5 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs font-bold text-slate-900 dark:border-white/15 dark:bg-white/5 dark:text-white"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-slate-500">Cap (₹)</span>
                    <input
                      type="number"
                      min={0}
                      max={5000}
                      required
                      value={c.cap}
                      onChange={(e) => setComm(key, 'cap', e.target.value)}
                      className="mt-0.5 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs font-bold text-slate-900 dark:border-white/15 dark:bg-white/5 dark:text-white"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Fixed Read-Only Fees */}
      <section className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-3 dark:border-white/10 dark:bg-white/[0.03]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-slate-700 dark:text-slate-200">
            <Lock className="h-4 w-4 text-slate-500" />
            <span>Fixed Read-Only Fees (Not Editable)</span>
          </div>
          <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-white/10 dark:text-slate-300">
            LOCKED
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs dark:border-white/10 dark:bg-white/5">
          <span className="font-semibold text-slate-600 dark:text-slate-300">Platform Fee (per order)</span>
          <span className="font-mono font-extrabold text-slate-900 dark:text-white">
            {formatINR(FIXED_PLATFORM_FEE)} fixed
          </span>
        </div>
        <div>
          <p className="mb-1.5 text-[11px] font-bold text-slate-500">Handling Fee Slabs (on itemSubtotal)</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {HANDLING_FEE_SLABS.map((slab) => (
              <div
                key={slab.label}
                className="flex items-center justify-between rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-[11px] dark:border-white/10 dark:bg-white/5"
              >
                <span className="text-slate-500">{slab.label}</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {formatINR(slab.fee)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Live Split Preview */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 text-xs dark:border-white/5 dark:bg-white/[0.03]">
        <div>
          <p className="text-slate-500">Sample: ₹600 Kirana · 4 km</p>
          <p className="mt-0.5 font-mono text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
            {formatINR(previewSample.customerTotal)}
          </p>
          <p className="text-[10px] text-slate-500">Customer Pays</p>
        </div>
        <div>
          <p className="text-slate-500">Shop Payable</p>
          <p className="mt-0.5 font-mono text-base font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatINR(previewSample.shopPayableAmount)}
          </p>
          <p className="text-[10px] text-slate-500">-{formatINR(previewSample.platformCommission)} comm.</p>
        </div>
        <div>
          <p className="text-slate-500">Rider Earning</p>
          <p className="mt-0.5 font-mono text-base font-extrabold text-orange-600 dark:text-orange-400 tabular-nums">
            {formatINR(previewSample.riderEarningAmount)}
          </p>
          <p className="text-[10px] text-slate-500">
            incl. +{formatINR(previewSample.pickupBonus)} pickup
            {previewSample.rainSurge > 0 ? ` +${formatINR(previewSample.rainSurge)} rain` : ''}
          </p>
        </div>
        <div>
          <p className="text-slate-500">Platform Fees</p>
          <p className="mt-0.5 font-mono text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
            {formatINR(previewSample.platformFee + previewSample.handlingFee)}
          </p>
          <p className="text-[10px] text-slate-500">₹10 plat. + ₹{previewSample.handlingFee} hand.</p>
        </div>
      </div>

      <button
        type="submit"
        disabled={saving || readOnlySyncing}
        className="dg-admin-btn-primary inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-6 text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
      >
        <Save className="h-4 w-4" />
        <span>
          {readOnlySyncing
            ? 'Syncing...'
            : saving
              ? 'Saving Live Config...'
              : 'Save Rate Card & Commissions'}
        </span>
      </button>
    </form>
  );
};
