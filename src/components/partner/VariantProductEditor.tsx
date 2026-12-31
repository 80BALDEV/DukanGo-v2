import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Pill, Plus, Trash2, X } from 'lucide-react';
import {
  calcPerUnitRate,
  getMainCategoryConfig,
  getProductVariants,
  getVariantDiscountPct,
} from '../../constants/catalogTree';
import { MainShopCategory, ProductVariant } from '../../types/domain';
import { ProductDoc } from '../../types/firebase';
import { CameraPhotoCapture } from '../media/CameraPhotoCapture';

interface VariantProductEditorProps {
  shopCategory: MainShopCategory;
  initialProduct?: ProductDoc | null;
  saving?: boolean;
  onCancel: () => void;
  onSave: (payload: {
    name: string;
    description: string;
    unit: string;
    price: number;
    mrp?: number;
    inStock: boolean;
    shopCategory: MainShopCategory;
    subCategory: string;
    childCategory: string;
    color?: string;
    requiresRx?: boolean;
    isEggless?: boolean;
    veg?: boolean;
    imageUrl?: string;
    variants: ProductVariant[];
  }) => Promise<void>;
}

const makeVariantId = () => `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

function createDefaultVariant(defaultUnit: string): ProductVariant {
  const isCompound = /^\d+(?:\.\d+)?(g|kg|ml|l)$/i.test(defaultUnit);
  return {
    id: makeVariantId(),
    quantity: 1,
    unit: defaultUnit,
    label: isCompound ? defaultUnit : `1 ${defaultUnit}`,
    mrp: 0,
    price: 0,
    stock: 20,
    inStock: true,
    color: '',
  };
}

export const VariantProductEditor: React.FC<VariantProductEditorProps> = ({
  shopCategory,
  initialProduct,
  saving = false,
  onCancel,
  onSave,
}) => {
  const catConfig = useMemo(() => getMainCategoryConfig(shopCategory), [shopCategory]);
  const subCategories = catConfig.subCategories;

  const [name, setName] = useState(initialProduct?.name || '');
  const [description, setDescription] = useState(initialProduct?.description || '');
  const [imageUrl, setImageUrl] = useState(initialProduct?.imageUrl || '');
  const [subCategory, setSubCategory] = useState(
    initialProduct?.subCategory && subCategories.some((s) => s.name === initialProduct.subCategory)
      ? initialProduct.subCategory
      : subCategories[0]?.name || ''
  );

  const activeSubNode = useMemo(
    () => subCategories.find((s) => s.name === subCategory) || subCategories[0],
    [subCategories, subCategory]
  );

  const [childCategory, setChildCategory] = useState(
    initialProduct?.childCategory &&
      activeSubNode?.childCategories.includes(initialProduct.childCategory)
      ? initialProduct.childCategory
      : activeSubNode?.childCategories[0] || ''
  );

  const [color, setColor] = useState(initialProduct?.color || '');
  const [requiresRx, setRequiresRx] = useState(Boolean(initialProduct?.requiresRx));
  const [isEggless, setIsEggless] = useState(
    typeof initialProduct?.isEggless === 'boolean' ? initialProduct.isEggless : true
  );
  const [veg, setVeg] = useState(
    typeof initialProduct?.veg === 'boolean' ? initialProduct.veg : true
  );

  const [variants, setVariants] = useState<ProductVariant[]>(() => {
    if (initialProduct) {
      return getProductVariants(initialProduct);
    }
    return [createDefaultVariant(catConfig.defaultUnits[0] || 'piece')];
  });

  useEffect(() => {
    if (activeSubNode && !activeSubNode.childCategories.includes(childCategory)) {
      setChildCategory(activeSubNode.childCategories[0] || '');
    }
  }, [activeSubNode, childCategory]);

  const updateVariant = (idx: number, patch: Partial<ProductVariant>) => {
    setVariants((prev) =>
      prev.map((v, i) => {
        if (i !== idx) return v;
        const next = { ...v, ...patch };
        // Auto-sync label when unit or quantity changes if label matched previous auto-format
        if ('quantity' in patch || 'unit' in patch) {
          const prevIsCompound = /^\d+(?:\.\d+)?(g|kg|ml|l)$/i.test(v.unit);
          const prevAuto = prevIsCompound && v.quantity === 1 ? v.unit : `${v.quantity} ${v.unit}`.trim();
          const nextIsCompound = /^\d+(?:\.\d+)?(g|kg|ml|l)$/i.test(next.unit);
          if (!v.label || v.label === prevAuto) {
            next.label =
              nextIsCompound && next.quantity === 1
                ? next.unit
                : `${next.quantity} ${next.unit}`.trim();
          }
        }
        if ('stock' in patch && Number(patch.stock) <= 0) {
          next.inStock = false;
        } else if ('inStock' in patch && patch.inStock && next.stock <= 0) {
          next.stock = 1;
        }
        return next;
      })
    );
  };

  const addVariantRow = () => {
    if (variants.length >= 15) return;
    const usedUnits = new Set(variants.map((v) => v.unit));
    const nextUnit =
      catConfig.defaultUnits.find((u) => !usedUnits.has(u)) || catConfig.defaultUnits[0] || 'piece';
    setVariants((prev) => [...prev, createDefaultVariant(nextUnit)]);
  };

  const removeVariantRow = (idx: number) => {
    if (variants.length <= 1) return;
    setVariants((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    const validVariants = variants
      .filter((v) => Number(v.price) > 0)
      .map((v) => ({
        ...v,
        quantity: Math.max(0.01, Number(v.quantity) || 1),
        price: Math.max(1, Math.round(Number(v.price))),
        mrp: Number(v.mrp) > Number(v.price) ? Math.round(Number(v.mrp)) : 0,
        stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
        inStock: Boolean(v.inStock) && Math.max(0, Math.floor(Number(v.stock) || 0)) > 0,
        label: v.label.trim() || `${v.quantity} ${v.unit}`.trim(),
        color: catConfig.hasColorOption ? (v.color || color || '').trim() || undefined : undefined,
      }));
    if (validVariants.length === 0) return;
    const primary = validVariants.find((v) => v.inStock) || validVariants[0];

    await onSave({
      name: name.trim(),
      description: description.trim(),
      unit: primary.label,
      price: primary.price,
      mrp: primary.mrp > primary.price ? primary.mrp : undefined,
      inStock: validVariants.some((v) => v.inStock),
      shopCategory,
      subCategory,
      childCategory,
      color: catConfig.hasColorOption ? color.trim() : undefined,
      requiresRx: catConfig.hasRxToggle ? requiresRx : undefined,
      isEggless: catConfig.hasEgglessVegToggle ? isEggless : undefined,
      veg: catConfig.hasEgglessVegToggle ? veg : undefined,
      imageUrl: imageUrl || undefined,
      variants: validVariants,
    });
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="dg-slide-up rounded-3xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0f1412] p-4 sm:p-5 space-y-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-extrabold text-neutral-950 dark:text-zinc-100">
            {initialProduct ? 'Edit Product & Variants' : 'Add Product with Variants'}
          </h3>
          <p className="text-xs text-neutral-500 dark:text-zinc-400">
            {catConfig.emoji} {catConfig.id} · Units preset: {catConfig.defaultUnits.join(', ')}
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close editor"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-neutral-200 dark:border-white/15 bg-white dark:bg-[#161b19] text-neutral-500 dark:text-zinc-300 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Category Hierarchy */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Sub-Category *</span>
          <select
            value={subCategory}
            onChange={(e) => setSubCategory(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] px-3 text-sm font-medium text-neutral-950 dark:text-zinc-100 focus:border-neutral-950 dark:focus:border-emerald-500 focus:outline-none"
          >
            {subCategories.map((sub) => (
              <option key={sub.name} value={sub.name}>
                {sub.emoji} {sub.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Child Category *</span>
          <select
            value={childCategory}
            onChange={(e) => setChildCategory(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] px-3 text-sm font-medium text-neutral-950 dark:text-zinc-100 focus:border-neutral-950 dark:focus:border-emerald-500 focus:outline-none"
          >
            {(activeSubNode?.childCategories || []).map((child) => (
              <option key={child} value={child}>
                {child}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Core Product Info */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Product Name *</span>
          <input
            required
            type="text"
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              catConfig.unitProfile === 'medical'
                ? 'e.g. Dolo 650mg Tablet'
                : catConfig.unitProfile === 'garments'
                  ? 'e.g. Cotton Round-Neck T-Shirt'
                  : catConfig.unitProfile === 'fresh'
                    ? 'e.g. Fresh Alphonso Mango / Kaju Katli'
                    : 'e.g. Aashirvaad Shudh Chakki Atta'
            }
            className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] px-3 text-sm text-neutral-950 dark:text-zinc-100 placeholder:text-neutral-400 dark:placeholder:text-zinc-500 focus:border-neutral-950 dark:focus:border-emerald-500 focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Short Description</span>
          <input
            type="text"
            maxLength={300}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brand, quality note, ingredients..."
            className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] px-3 text-sm text-neutral-950 dark:text-zinc-100 placeholder:text-neutral-400 dark:placeholder:text-zinc-500 focus:border-neutral-950 dark:focus:border-emerald-500 focus:outline-none"
          />
        </label>
      </div>

      {/* Category-specific attribute controls */}
      {(catConfig.hasColorOption || catConfig.hasRxToggle || catConfig.hasEgglessVegToggle) && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19] p-3.5">
          {catConfig.hasColorOption && (
            <label className="flex items-center gap-2">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Default Color</span>
              <input
                type="text"
                maxLength={32}
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="e.g. Navy Blue"
                className="min-h-[38px] w-36 rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-3 text-xs font-medium text-neutral-950 dark:text-zinc-100 placeholder:text-neutral-400 dark:placeholder:text-zinc-500"
              />
            </label>
          )}
          {catConfig.hasRxToggle && (
            <button
              type="button"
              onClick={() => setRequiresRx((v) => !v)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold border transition cursor-pointer ${
                requiresRx
                  ? 'border-rose-300 dark:border-rose-700/60 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300'
                  : 'border-neutral-200 dark:border-white/15 bg-neutral-50 dark:bg-[#0f1412] text-neutral-600 dark:text-zinc-300'
              }`}
            >
              <Pill className="h-3.5 w-3.5" />
              {requiresRx ? 'Rx Prescription Required ✓' : 'OTC (No Rx Required)'}
            </button>
          )}
          {catConfig.hasEgglessVegToggle && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setVeg((v) => !v)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold border transition cursor-pointer ${
                  veg
                    ? 'border-emerald-300 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                    : 'border-rose-300 dark:border-rose-700/60 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300'
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${veg ? 'bg-emerald-600' : 'bg-rose-600'}`}
                />
                {veg ? 'Pure Veg' : 'Non-Veg'}
              </button>
              <button
                type="button"
                onClick={() => setIsEggless((v) => !v)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold border transition cursor-pointer ${
                  isEggless
                    ? 'border-emerald-300 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                    : 'border-neutral-200 dark:border-white/15 bg-neutral-50 dark:bg-[#0f1412] text-neutral-600 dark:text-zinc-300'
                }`}
              >
                {isEggless ? 'Eggless ✓' : 'Contains Egg'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Optional Product Photo */}
      <CameraPhotoCapture
        label="Product Photo (optional)"
        helperText="Clear photo boosts orders in the 2-column grid"
        value={imageUrl}
        onChange={setImageUrl}
        facingMode="environment"
        maxDimension={420}
        maxChars={52000}
      />

      {/* Multi-Variant Builder */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-extrabold text-neutral-950 dark:text-zinc-100">
              Variants &amp; Pack Sizes ({variants.length}/15)
            </h4>
            <p className="text-[11px] text-neutral-500 dark:text-zinc-400">
              Add multiple sizes/packs (e.g. 500 ml, 1 L or S, M, L). Auto % OFF &amp; per-unit rate shown live.
            </p>
          </div>
          <button
            type="button"
            disabled={variants.length >= 15}
            onClick={addVariantRow}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-neutral-950 dark:bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-neutral-800 dark:hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Add Variant
          </button>
        </div>

        <div className="space-y-2.5">
          {variants.map((v, idx) => {
            const offPct = getVariantDiscountPct(v.mrp, v.price);
            const perUnit = calcPerUnitRate(v.quantity, v.unit, v.price);
            return (
              <div
                key={v.id}
                className="rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19] p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold text-neutral-500 dark:text-zinc-400">
                      Variant #{idx + 1}
                    </span>
                    {offPct > 0 && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          offPct > 80
                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300'
                            : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {offPct}% OFF
                      </span>
                    )}
                    {offPct > 80 && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-400">
                        <AlertTriangle className="h-3 w-3" /> Check MRP (&gt;80%)
                      </span>
                    )}
                    {perUnit && (
                      <span className="rounded-md bg-neutral-100 dark:bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-neutral-700 dark:text-zinc-300">
                        {perUnit}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateVariant(idx, { inStock: !v.inStock })}
                      className={`min-h-[30px] rounded-lg px-2.5 text-[11px] font-bold cursor-pointer ${
                        v.inStock
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                      }`}
                    >
                      {v.inStock ? 'In Stock' : 'Out of Stock'}
                    </button>
                    {variants.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove variant ${idx + 1}`}
                        onClick={() => removeVariantRow(idx)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 dark:border-white/15 text-neutral-400 dark:text-zinc-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  <label className="block">
                    <span className="text-[10px] font-semibold text-neutral-500 dark:text-zinc-400">Qty</span>
                    <input
                      type="number"
                      min={0.01}
                      step="any"
                      value={v.quantity || ''}
                      onChange={(e) => updateVariant(idx, { quantity: Number(e.target.value) })}
                      className="mt-0.5 min-h-[38px] w-full rounded-lg border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-2 font-mono text-xs font-bold text-neutral-950 dark:text-zinc-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-semibold text-neutral-500 dark:text-zinc-400">Unit</span>
                    <select
                      value={v.unit}
                      onChange={(e) => updateVariant(idx, { unit: e.target.value })}
                      className="mt-0.5 min-h-[38px] w-full rounded-lg border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-2 text-xs font-semibold text-neutral-950 dark:text-zinc-100"
                    >
                      {catConfig.defaultUnits.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-semibold text-neutral-500 dark:text-zinc-400">Display Label</span>
                    <input
                      type="text"
                      maxLength={40}
                      value={v.label}
                      onChange={(e) => updateVariant(idx, { label: e.target.value })}
                      placeholder="e.g. 500 ml"
                      className="mt-0.5 min-h-[38px] w-full rounded-lg border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-2 text-xs font-semibold text-neutral-950 dark:text-zinc-100 placeholder:text-neutral-400 dark:placeholder:text-zinc-500"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-semibold text-neutral-500 dark:text-zinc-400">MRP (₹)</span>
                    <input
                      type="number"
                      min={0}
                      max={500000}
                      value={v.mrp || ''}
                      onChange={(e) => updateVariant(idx, { mrp: Number(e.target.value) })}
                      placeholder="0"
                      className="mt-0.5 min-h-[38px] w-full rounded-lg border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-2 font-mono text-xs text-neutral-950 dark:text-zinc-100 placeholder:text-neutral-400 dark:placeholder:text-zinc-500"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-semibold text-neutral-500 dark:text-zinc-400">Selling Price (₹) *</span>
                    <input
                      required
                      type="number"
                      min={1}
                      max={500000}
                      value={v.price || ''}
                      onChange={(e) => updateVariant(idx, { price: Number(e.target.value) })}
                      placeholder="e.g. 65"
                      className="mt-0.5 min-h-[38px] w-full rounded-lg border border-neutral-950 dark:border-emerald-500 bg-white dark:bg-[#0f1412] px-2 font-mono text-xs font-bold text-neutral-950 dark:text-zinc-100 placeholder:text-neutral-400 dark:placeholder:text-zinc-500"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-semibold text-neutral-500 dark:text-zinc-400">Stock Qty</span>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      value={v.stock}
                      onChange={(e) => updateVariant(idx, { stock: Number(e.target.value) })}
                      className="mt-0.5 min-h-[38px] w-full rounded-lg border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-2 font-mono text-xs font-bold text-neutral-950 dark:text-zinc-100"
                    />
                  </label>
                </div>

                {catConfig.hasColorOption && (
                  <label className="block max-w-[200px]">
                    <span className="text-[10px] font-semibold text-neutral-500 dark:text-zinc-400">Variant Color</span>
                    <input
                      type="text"
                      maxLength={32}
                      value={v.color || ''}
                      onChange={(e) => updateVariant(idx, { color: e.target.value })}
                      placeholder={color || 'e.g. Maroon'}
                      className="mt-0.5 min-h-[36px] w-full rounded-lg border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-2.5 text-xs text-neutral-950 dark:text-zinc-100 placeholder:text-neutral-400 dark:placeholder:text-zinc-500"
                    />
                  </label>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="submit"
          disabled={saving}
          className="min-h-[46px] rounded-xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] px-6 text-sm font-bold text-white shadow-sm hover:brightness-105 active:scale-[0.97] disabled:opacity-60 transition cursor-pointer"
        >
          {saving
            ? 'Saving...'
            : initialProduct
              ? 'Save Product Changes'
              : 'Publish Product Live'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[46px] rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] px-5 text-sm font-semibold text-neutral-700 dark:text-zinc-200 hover:bg-neutral-50 dark:hover:bg-white/10 cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </form>
  );
};
