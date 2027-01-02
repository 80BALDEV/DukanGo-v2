import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Bike, Car, CheckCircle2, Loader2, Pill, Plus, Sparkles, Trash2, Wrench, X } from 'lucide-react';
import {
  calcPerUnitRate,
  getMainCategoryConfig,
  getProductVariants,
  getVariantDiscountPct,
  SPARE_PART_GROUPS,
  SPARE_PART_MODEL_SUGGESTIONS,
  SPARE_PART_VEHICLE_TYPES,
} from '../../constants/catalogTree';
import { fetchMasterCatalogByCategory } from '../../firebase/firestoreService';
import { MainShopCategory, ProductVariant, SparePartVehicleType } from '../../types/domain';
import { MasterCatalogItemDoc, ProductDoc } from '../../types/firebase';
import { parseSparePartMeta, stripSparePartTagFromDescription } from '../../utils/accountHelpers';
import { filterMasterCatalogSuggestions } from '../../utils/catalogSearch';
import { CameraPhotoCapture } from '../media/CameraPhotoCapture';
import { VoiceMicButton } from './VoiceMicButton';

interface VariantProductEditorProps {
  shopCategory: MainShopCategory;
  isApprovedShop?: boolean;
  initialProduct?: ProductDoc | null;
  saving?: boolean;
  onCancel: () => void;
  onSave: (payload: {
    name: string;
    brand?: string;
    netQuantity?: string;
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
    lowStockThreshold?: number;
    variants: ProductVariant[];
    vehicleType?: SparePartVehicleType;
    partGroup?: string;
    compatibleModels?: string;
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
  isApprovedShop = false,
  initialProduct,
  saving = false,
  onCancel,
  onSave,
}) => {
  const catConfig = useMemo(() => getMainCategoryConfig(shopCategory), [shopCategory]);
  const subCategories = catConfig.subCategories;

  const parsedInitialSpare = useMemo(() => parseSparePartMeta(initialProduct || undefined), [initialProduct]);
  const [name, setName] = useState(initialProduct?.name || '');
  const [brand, setBrand] = useState(initialProduct?.brand || '');
  const [netQuantity, setNetQuantity] = useState(initialProduct?.netQuantity || '');
  const [description, setDescription] = useState(stripSparePartTagFromDescription(initialProduct?.description));
  const [vehicleType, setVehicleType] = useState<SparePartVehicleType>(
    parsedInitialSpare.vehicleType || '2-Wheeler (Bike/Scooter)'
  );
  const [partGroup, setPartGroup] = useState<string>(parsedInitialSpare.partGroup || 'General Bike Part');
  const [compatibleModels, setCompatibleModels] = useState<string>(parsedInitialSpare.compatibleModels || '');
  const [imageUrl, setImageUrl] = useState(initialProduct?.imageUrl || '');
  const isAutoCategory = shopCategory === 'Automobile & Spare Parts';
  const [lowStockThreshold, setLowStockThreshold] = useState<string>(
    String(
      typeof initialProduct?.lowStockThreshold === 'number'
        ? initialProduct.lowStockThreshold
        : 5
    )
  );
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'hi-IN'>('en-IN');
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

  // Category-locked shared master catalog state (strictly same shopCategory only)
  const [catalogTemplates, setCatalogTemplates] = useState<MasterCatalogItemDoc[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [activeSuggestField, setActiveSuggestField] = useState<'name' | 'brand' | null>(null);
  const [autoFilledFromCatalog, setAutoFilledFromCatalog] = useState(false);
  const dropdownContainerRef = useRef<HTMLDivElement | null>(null);
  const priceInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialProduct || !isApprovedShop) {
      setCatalogTemplates([]);
      return;
    }
    let cancelled = false;
    setCatalogLoading(true);
    void fetchMasterCatalogByCategory(shopCategory)
      .then((items) => {
        if (!cancelled) setCatalogTemplates(items);
      })
      .finally(() => {
        if (!cancelled) setCatalogLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialProduct, isApprovedShop, shopCategory]);

  useEffect(() => {
    const onOutsideClick = (ev: MouseEvent) => {
      if (
        dropdownContainerRef.current &&
        !dropdownContainerRef.current.contains(ev.target as Node)
      ) {
        setActiveSuggestField(null);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  const suggestQuery =
    activeSuggestField === 'brand' ? brand.trim() || name.trim() : name.trim() || brand.trim();

  const catalogSuggestions = useMemo(() => {
    if (initialProduct || !activeSuggestField || suggestQuery.length < 2) return [];
    return filterMasterCatalogSuggestions(catalogTemplates, shopCategory, suggestQuery, 8);
  }, [initialProduct, activeSuggestField, suggestQuery, catalogTemplates, shopCategory]);

  const applyCatalogTemplate = (tpl: MasterCatalogItemDoc) => {
    setName(tpl.name);
    setBrand(tpl.brand || '');
    setNetQuantity(tpl.netQuantity || '');
    setDescription(tpl.description || '');
    if (tpl.imageUrl) {
      setImageUrl(tpl.imageUrl);
    }
    // Map sub-category & child category within this shop's category tree
    const nextSub =
      tpl.subCategory && subCategories.find((s) => s.name === tpl.subCategory);
    if (nextSub) {
      setSubCategory(nextSub.name);
      if (tpl.category && nextSub.childCategories.includes(tpl.category)) {
        setChildCategory(tpl.category);
      } else {
        setChildCategory(nextSub.childCategories[0] || '');
      }
    } else if (tpl.category) {
      const parentOfChild = subCategories.find((s) => s.childCategories.includes(tpl.category));
      if (parentOfChild) {
        setSubCategory(parentOfChild.name);
        setChildCategory(tpl.category);
      }
    }
    // Reusable variant templates ONLY — clear price, mrp & stock for manual entry
    if (Array.isArray(tpl.variants) && tpl.variants.length > 0) {
      setVariants(
        tpl.variants.slice(0, 15).map((tv) => ({
          id: makeVariantId(),
          quantity: tv.quantity > 0 ? tv.quantity : 1,
          unit: tv.unit || catConfig.defaultUnits[0] || 'piece',
          label: tv.label || `${tv.quantity} ${tv.unit}`.trim(),
          mrp: 0,
          price: 0,
          stock: 0,
          inStock: false,
          color: tv.color || '',
        }))
      );
    } else {
      const fallback = createDefaultVariant(catConfig.defaultUnits[0] || 'piece');
      setVariants([
        {
          ...fallback,
          label: tpl.netQuantity || fallback.label,
          mrp: 0,
          price: 0,
          stock: 0,
          inStock: false,
        },
      ]);
    }
    setAutoFilledFromCatalog(true);
    setActiveSuggestField(null);
    window.setTimeout(() => {
      priceInputRef.current?.focus();
    }, 80);
  };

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
        } else if ('stock' in patch && Number(patch.stock) > 0 && !('inStock' in patch) && v.stock <= 0) {
          next.inStock = true;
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
      brand: brand.trim() || undefined,
      netQuantity: netQuantity.trim() || primary.label || undefined,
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
      lowStockThreshold: Math.max(0, Math.min(1000, Math.round(Number(lowStockThreshold) || 0))),
      variants: validVariants,
      ...(isAutoCategory
        ? {
            vehicleType,
            partGroup: partGroup.trim() || undefined,
            compatibleModels: compatibleModels.trim() || undefined,
          }
        : {}),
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

      {/* Bike-delivery bulky item guardrail banner for Automobile & Spare Parts */}
      {isAutoCategory && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 dark:border-amber-500/50 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-3 text-xs font-semibold text-amber-900 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            Only 2-wheeler parts &amp; compact car items (brake pads, filters, bulbs, horns, stickers) allowed — bulky car parts (tyres, bumpers, batteries, body panels) are not permitted for bike delivery.
          </span>
        </div>
      )}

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

      {/* Auto-filled helper banner */}
      {autoFilledFromCatalog && !initialProduct && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
          <span className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>Auto-filled from DukanGo Catalog — just set your price &amp; stock</span>
          </span>
          <button
            type="button"
            onClick={() => setAutoFilledFromCatalog(false)}
            aria-label="Dismiss notice"
            className="text-emerald-700/80 hover:text-emerald-900 dark:text-emerald-300 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Core Product Info + Category-Locked Master Catalog Instant Dropdown */}
      <div ref={dropdownContainerRef} className="relative space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="flex items-center justify-between gap-2 text-xs font-semibold text-neutral-700 dark:text-zinc-300">
              <span>Product Name *</span>
              <span className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setVoiceLang((l) => (l === 'en-IN' ? 'hi-IN' : 'en-IN'));
                  }}
                  title="Switch voice language between English (India) and Hindi"
                  className="rounded border border-neutral-200 dark:border-white/15 px-1.5 py-0.5 text-[10px] font-bold text-neutral-600 dark:text-zinc-300 hover:bg-neutral-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  {voiceLang === 'en-IN' ? 'EN' : 'हि'}
                </button>
                {!initialProduct && isApprovedShop && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-orange-600 dark:text-orange-400">
                    {catalogLoading ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Sparkles className="h-3 w-3" />
                    )}
                    Auto-Fill
                  </span>
                )}
              </span>
            </span>
            <div className="relative mt-1 flex items-center">
              <input
                required
                type="text"
                maxLength={120}
                value={name}
                autoComplete="off"
                onFocus={() => !initialProduct && setActiveSuggestField('name')}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!initialProduct) setActiveSuggestField('name');
                }}
                placeholder={
                  catConfig.unitProfile === 'medical'
                    ? 'e.g. Dolo 650mg Tablet'
                    : catConfig.unitProfile === 'garments'
                      ? 'e.g. Cotton Round-Neck T-Shirt'
                      : catConfig.unitProfile === 'fresh'
                        ? 'e.g. Fresh Alphonso Mango / Kaju Katli'
                        : 'e.g. Aashirvaad Shudh Chakki Atta'
                }
                className="min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] pl-3 pr-11 text-sm text-neutral-950 dark:text-zinc-100 placeholder:text-neutral-400 dark:placeholder:text-zinc-500 focus:border-neutral-950 dark:focus:border-emerald-500 focus:outline-none"
              />
              <div className="absolute right-1.5 flex items-center">
                <VoiceMicButton
                  lang={voiceLang}
                  title={`Speak product name (${voiceLang === 'hi-IN' ? 'Hindi' : 'English/Hinglish'})`}
                  onTranscript={(spoken) => {
                    setName(spoken);
                    if (!initialProduct) setActiveSuggestField('name');
                  }}
                />
              </div>
            </div>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Brand</span>
            <input
              type="text"
              maxLength={80}
              value={brand}
              autoComplete="off"
              onFocus={() => !initialProduct && setActiveSuggestField('brand')}
              onChange={(e) => {
                setBrand(e.target.value);
                if (!initialProduct) setActiveSuggestField('brand');
              }}
              placeholder={
                catConfig.unitProfile === 'medical'
                  ? 'e.g. Micro Labs, Cipla, Dabur'
                  : 'e.g. Dabur, Tata, Amul, Aashirvaad'
              }
              className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] px-3 text-sm text-neutral-950 dark:text-zinc-100 placeholder:text-neutral-400 dark:placeholder:text-zinc-500 focus:border-neutral-950 dark:focus:border-emerald-500 focus:outline-none"
            />
          </label>
        </div>

        {/* Category-Locked Instant Suggestions Dropdown */}
        {!initialProduct && activeSuggestField && catalogSuggestions.length > 0 && (
          <div className="absolute left-0 right-0 top-[76px] z-30 max-h-72 overflow-y-auto rounded-2xl border border-neutral-200 dark:border-white/15 bg-white dark:bg-[#161b19] shadow-xl">
            <div className="sticky top-0 flex items-center justify-between border-b border-neutral-100 dark:border-white/10 bg-neutral-50/95 dark:bg-[#121715]/95 px-3 py-1.5 backdrop-blur-sm">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-zinc-400">
                DukanGo {catConfig.shortLabel} Catalog · Tap to auto-fill
              </span>
              <button
                type="button"
                onClick={() => setActiveSuggestField(null)}
                className="text-[10px] font-semibold text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <ul className="divide-y divide-neutral-100 dark:divide-white/5">
              {catalogSuggestions.map((tpl) => (
                <li key={tpl.id}>
                  <button
                    type="button"
                    onClick={() => applyCatalogTemplate(tpl)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-orange-50/70 dark:hover:bg-white/5 cursor-pointer"
                  >
                    {tpl.imageUrl ? (
                      <img
                        src={tpl.imageUrl}
                        alt={tpl.name}
                        className="h-10 w-10 shrink-0 rounded-lg border border-neutral-200 dark:border-white/10 object-cover bg-neutral-100 dark:bg-zinc-900"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-100 dark:bg-zinc-900 text-sm">
                        {catConfig.emoji}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-neutral-950 dark:text-zinc-100">
                        {tpl.name}
                      </p>
                      <p className="truncate text-xs text-neutral-500 dark:text-zinc-400">
                        {[tpl.brand, tpl.netQuantity || tpl.variants?.[0]?.label, tpl.category]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-lg bg-orange-50 dark:bg-orange-500/15 px-2 py-1 text-[10px] font-bold text-orange-700 dark:text-orange-300">
                      Auto-fill
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Net Quantity / Pack</span>
            <input
              type="text"
              maxLength={60}
              value={netQuantity}
              onChange={(e) => setNetQuantity(e.target.value)}
              placeholder="e.g. 500 g, 1 L, 10 Tablets, Size L"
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
              placeholder="Quality note, ingredients, usage..."
              className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] px-3 text-sm text-neutral-950 dark:text-zinc-100 placeholder:text-neutral-400 dark:placeholder:text-zinc-500 focus:border-neutral-950 dark:focus:border-emerald-500 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">
              Alert when stock falls below
            </span>
            <input
              type="number"
              min={0}
              max={1000}
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(e.target.value)}
              placeholder="5"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#161b19] px-3 font-mono text-sm font-bold text-neutral-950 dark:text-zinc-100 placeholder:text-neutral-400 dark:placeholder:text-zinc-500 focus:border-neutral-950 dark:focus:border-emerald-500 focus:outline-none"
            />
            <span className="mt-0.5 block text-[10px] text-neutral-500 dark:text-zinc-400">
              Private shop alert (default 5, 0 to disable)
            </span>
          </label>
        </div>
      </div>

      {/* Automobile & Spare Parts specific selector */}
      {isAutoCategory && (
        <div className="space-y-3 rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19] p-3.5 sm:p-4">
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-neutral-800 dark:text-zinc-200">Vehicle Type *</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {SPARE_PART_VEHICLE_TYPES.map((vt) => {
                const active = vehicleType === vt;
                const Icon = vt.startsWith('2-') ? Bike : vt.startsWith('4-') ? Car : Wrench;
                const colorClass = vt.startsWith('2-')
                  ? active
                    ? 'border-sky-500 bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200'
                    : 'border-neutral-200 dark:border-white/15 text-neutral-700 dark:text-zinc-300'
                  : vt.startsWith('4-')
                    ? active
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200'
                      : 'border-neutral-200 dark:border-white/15 text-neutral-700 dark:text-zinc-300'
                    : active
                      ? 'border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                      : 'border-neutral-200 dark:border-white/15 text-neutral-700 dark:text-zinc-300';
                return (
                  <button
                    key={vt}
                    type="button"
                    onClick={() => setVehicleType(vt)}
                    className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition cursor-pointer ${colorClass}`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{vt}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-bold text-neutral-800 dark:text-zinc-200">Part Group</p>
            <div className="flex flex-wrap gap-1.5">
              {SPARE_PART_GROUPS.map((grp) => (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setPartGroup(grp)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                    partGroup === grp
                      ? 'border-neutral-900 bg-neutral-900 text-white dark:border-emerald-500 dark:bg-emerald-600'
                      : 'border-neutral-200 dark:border-white/15 bg-neutral-50 dark:bg-[#0f1412] text-neutral-700 dark:text-zinc-300'
                  }`}
                >
                  {grp}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block">
              <span className="text-xs font-bold text-neutral-800 dark:text-zinc-200">
                Compatible Models (comma-separated)
              </span>
              <input
                type="text"
                maxLength={140}
                value={compatibleModels}
                onChange={(e) => setCompatibleModels(e.target.value)}
                placeholder="e.g. Splendor, Activa, Pulsar, Swift, WagonR, Universal"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-3 text-sm text-neutral-950 dark:text-zinc-100 placeholder:text-neutral-400 focus:border-neutral-900 dark:focus:border-emerald-500 focus:outline-none"
              />
            </label>
            <div className="flex flex-wrap gap-1">
              {SPARE_PART_MODEL_SUGGESTIONS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    const current = compatibleModels
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean);
                    if (!current.includes(m)) {
                      setCompatibleModels([...current, m].join(', '));
                    }
                  }}
                  className="rounded-md border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold text-neutral-600 dark:text-zinc-300 hover:border-emerald-400 cursor-pointer"
                >
                  + {m}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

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
                      ref={idx === 0 ? priceInputRef : undefined}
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
