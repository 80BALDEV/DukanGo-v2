import React, { useMemo, useState } from 'react';
import { ArrowLeft, Bike, Car, Minus, Pill, Plus, Store, Wrench } from 'lucide-react';
import { CATEGORY_IMAGES } from '../../constants/categories';
import {
  buildCartItemKey,
  calcPerUnitRate,
  getEffectiveShopMainCategory,
  getMainCategoryConfig,
  getProductVariants,
  getVariantDiscountPct,
} from '../../constants/catalogTree';
import { CartItem, MainShopCategory, ProductVariant, SparePartVehicleType } from '../../types/domain';
import { ProductDoc, ShopDoc } from '../../types/firebase';
import { parseSparePartMeta } from '../../utils/accountHelpers';
import { formatINR, sanitizeUrl } from '../../utils/format';
import { SparePartBadge } from '../partner/SparePartBadge';

interface CustomerCategoryViewProps {
  category: MainShopCategory;
  initialSubCategory?: string;
  shops: ShopDoc[];
  products: ProductDoc[];
  cart: CartItem[];
  onBack: () => void;
  onSelectProduct: (product: ProductDoc) => void;
  onAddVariant: (product: ProductDoc, variant: ProductVariant) => void;
  onUpdateQty: (cartKey: string, delta: number) => void;
  onOpenShop: (shopId: string) => void;
}

export const CustomerCategoryView: React.FC<CustomerCategoryViewProps> = ({
  category,
  initialSubCategory,
  shops,
  products,
  cart,
  onBack,
  onSelectProduct,
  onAddVariant,
  onUpdateQty,
  onOpenShop,
}) => {
  const catConfig = useMemo(() => getMainCategoryConfig(category), [category]);
  const [selectedSub, setSelectedSub] = useState<string>(initialSubCategory || 'ALL');
  const [selectedChild, setSelectedChild] = useState<string>('ALL');
  const [selectedVehicleType, setSelectedVehicleType] = useState<'ALL' | SparePartVehicleType>('ALL');
  const [selectedVariantByProd, setSelectedVariantByProd] = useState<Record<string, string>>({});
  const isAutoCategory = category === 'Automobile & Spare Parts';

  const shopMap = useMemo(() => new Map(shops.map((s) => [s.id, s])), [shops]);

  // All products belonging to this main category (via product.shopCategory OR shop's effective main category)
  const categoryProducts = useMemo(() => {
    return products.filter((p) => {
      const shop = shopMap.get(p.shopId);
      if (!shop) return false;
      const pCat = p.shopCategory || getEffectiveShopMainCategory(shop);
      return pCat === category;
    });
  }, [products, shopMap, category]);

  const categoryShops = useMemo(
    () => shops.filter((s) => getEffectiveShopMainCategory(s) === category),
    [shops, category]
  );

  const activeSubNode = useMemo(
    () => catConfig.subCategories.find((s) => s.name === selectedSub) || null,
    [catConfig, selectedSub]
  );

  const visibleProducts = useMemo(() => {
    return categoryProducts.filter((p) => {
      if (selectedSub !== 'ALL' && p.subCategory && p.subCategory !== selectedSub) {
        return false;
      }
      if (selectedSub !== 'ALL' && !p.subCategory) {
        return false;
      }
      if (selectedChild !== 'ALL' && p.childCategory !== selectedChild) {
        return false;
      }
      if (isAutoCategory && selectedVehicleType !== 'ALL') {
        const meta = parseSparePartMeta(p);
        if (meta.vehicleType !== selectedVehicleType) {
          return false;
        }
      }
      return true;
    });
  }, [categoryProducts, selectedSub, selectedChild, isAutoCategory, selectedVehicleType]);

  return (
    <div className="dg-fade-up space-y-3">
      {/* Category Header */}
      <div className="flex items-center justify-between gap-2 pb-1">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200 dark:border-white/15 bg-white dark:bg-[#161b19] text-neutral-800 dark:text-zinc-100 hover:bg-neutral-50 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Back to categories"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-lg sm:text-xl font-extrabold text-neutral-950 dark:text-zinc-100">
              {catConfig.emoji} {catConfig.id}
            </h1>
            <p className="text-[11px] font-medium text-neutral-500 dark:text-zinc-400">
              {categoryShops.length} shop{categoryShops.length === 1 ? '' : 's'} ·{' '}
              {categoryProducts.length} item{categoryProducts.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>
      </div>

      {/* Prominent Vehicle Type Filter Pills for Automobile & Spare Parts */}
      {isAutoCategory && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {[
            { id: 'ALL' as const, label: 'All Parts', Icon: null, activeCls: 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950' },
            { id: '2-Wheeler (Bike/Scooter)' as const, label: '2-Wheeler', Icon: Bike, activeCls: 'bg-sky-600 text-white border-sky-600' },
            { id: '4-Wheeler (Car - Compact)' as const, label: '4-Wheeler (Compact)', Icon: Car, activeCls: 'bg-indigo-600 text-white border-indigo-600' },
            { id: 'Universal (Bike & Car)' as const, label: 'Universal', Icon: Wrench, activeCls: 'bg-amber-600 text-white border-amber-600' },
          ].map((pill) => {
            const active = selectedVehicleType === pill.id;
            const Icon = pill.Icon;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setSelectedVehicleType(pill.id)}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-extrabold transition cursor-pointer ${
                  active
                    ? `${pill.activeCls} shadow-sm`
                    : 'border-neutral-200 dark:border-white/15 bg-white dark:bg-[#161b19] text-neutral-700 dark:text-zinc-300 hover:bg-neutral-50'
                }`}
              >
                {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
                <span>{pill.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* DukanGo Split Layout: Left Scrollable Sub-Category Sidebar + Right 2-Col Product Grid */}
      <div className="flex items-start gap-2.5 sm:gap-4">
        {/* Left Sidebar */}
        <aside
          aria-label="Sub-categories"
          className="sticky top-2 w-[78px] sm:w-[96px] shrink-0 max-h-[calc(100dvh-210px)] overflow-y-auto no-scrollbar rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-neutral-50/70 dark:bg-[#0f1412] py-1.5"
        >
          <button
            type="button"
            onClick={() => {
              setSelectedSub('ALL');
              setSelectedChild('ALL');
            }}
            className={`relative flex w-full flex-col items-center gap-1 px-1.5 py-2.5 text-center transition cursor-pointer ${
              selectedSub === 'ALL'
                ? 'bg-white dark:bg-[#161b19] text-emerald-800 dark:text-emerald-300 font-bold'
                : 'text-neutral-600 dark:text-zinc-400'
            }`}
          >
            {selectedSub === 'ALL' && (
              <span className="absolute top-2 bottom-2 left-0 w-1 rounded-r-full bg-emerald-600" />
            )}
            <span
              className={`flex h-11 w-11 items-center justify-center rounded-xl text-lg ${
                selectedSub === 'ALL'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 ring-2 ring-emerald-500/40'
                  : 'bg-white dark:bg-[#161b19] border border-neutral-200 dark:border-white/10'
              }`}
            >
              {catConfig.emoji}
            </span>
            <span className="text-[10px] leading-tight line-clamp-2">All Items</span>
          </button>

          {catConfig.subCategories.map((sub) => {
            const active = selectedSub === sub.name;
            const count = categoryProducts.filter((p) => p.subCategory === sub.name).length;
            return (
              <button
                key={sub.name}
                type="button"
                onClick={() => {
                  setSelectedSub(sub.name);
                  setSelectedChild('ALL');
                }}
                className={`relative flex w-full flex-col items-center gap-1 px-1.5 py-2.5 text-center transition cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#161b19] text-emerald-800 dark:text-emerald-300 font-bold'
                    : 'text-neutral-600 dark:text-zinc-400'
                }`}
              >
                {active && (
                  <span className="absolute top-2 bottom-2 left-0 w-1 rounded-r-full bg-emerald-600" />
                )}
                <span
                  className={`relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl text-lg ${
                    active ? 'ring-2 ring-emerald-500/50 ' : 'border border-neutral-200/80 dark:border-white/10 '
                  }${sub.thumbTint}`}
                >
                  <span>{sub.emoji}</span>
                  {count > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-neutral-900 dark:bg-emerald-500 px-1 font-mono text-[9px] font-bold text-white dark:text-neutral-950">
                      {count}
                    </span>
                  )}
                </span>
                <span className="text-[10px] leading-tight line-clamp-2">{sub.name}</span>
              </button>
            );
          })}
        </aside>

        {/* Right Product Area */}
        <div className="min-w-0 flex-1 space-y-3">
          {/* Optional Child Category Chips */}
          {activeSubNode && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedChild('ALL')}
                className={`min-h-[30px] shrink-0 rounded-xl px-3 text-[11px] font-bold transition cursor-pointer ${
                  selectedChild === 'ALL'
                    ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950'
                    : 'border border-neutral-200 dark:border-white/15 bg-white dark:bg-[#161b19] text-neutral-700 dark:text-zinc-300'
                }`}
              >
                All {activeSubNode.name}
              </button>
              {activeSubNode.childCategories.map((child) => (
                <button
                  key={child}
                  type="button"
                  onClick={() => setSelectedChild(child)}
                  className={`min-h-[30px] shrink-0 rounded-xl px-3 text-[11px] font-bold transition cursor-pointer ${
                    selectedChild === child
                      ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950'
                      : 'border border-neutral-200 dark:border-white/15 bg-white dark:bg-[#161b19] text-neutral-700 dark:text-zinc-300'
                  }`}
                >
                  {child}
                </button>
              ))}
            </div>
          )}

          {/* 2-Column Product Grid */}
          {visibleProducts.length === 0 ? (
            <div className="rounded-3xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#161b19] py-10 px-4 text-center space-y-3">
              <p className="text-2xl">{activeSubNode?.emoji || catConfig.emoji}</p>
              <p className="text-sm font-bold text-neutral-900 dark:text-zinc-100">
                No items listed under this filter yet
              </p>
              {categoryShops.length > 0 && (
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  {categoryShops.slice(0, 4).map((shop) => (
                    <button
                      key={shop.id}
                      type="button"
                      onClick={() => onOpenShop(shop.id)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-3 text-xs font-bold text-neutral-900 dark:text-zinc-100 cursor-pointer"
                    >
                      <Store className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                      {shop.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
              {visibleProducts.map((product) => {
                const shop = shopMap.get(product.shopId);
                const variants = getProductVariants(product);
                const chosenId = selectedVariantByProd[product.id];
                const activeVar =
                  variants.find((v) => v.id === chosenId) ||
                  variants.find((v) => v.inStock && v.stock > 0) ||
                  variants[0];
                const varAvailable = Boolean(activeVar?.inStock && (activeVar?.stock ?? 0) > 0);
                const isShopClosed = Boolean(shop && !shop.isOpen);
                const offersBlocked = Boolean(
                  product.offerDisabledByAdmin || shop?.offersDisabledByAdmin
                );
                const offPct = offersBlocked
                  ? 0
                  : getVariantDiscountPct(activeVar?.mrp, activeVar?.price);
                const perUnit = activeVar
                  ? calcPerUnitRate(activeVar.quantity, activeVar.unit, activeVar.price)
                  : null;
                const cartKey = buildCartItemKey(product.id, activeVar?.id);
                const qty =
                  cart.find((c) => buildCartItemKey(c.productId, c.variantId) === cartKey)
                    ?.quantity ?? 0;

                const imgSrc = sanitizeUrl(
                  product.imageUrl || shop?.image,
                  catConfig.image || CATEGORY_IMAGES.Kirana
                );

                return (
                  <article
                    key={product.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19] shadow-[0_1px_6px_rgba(0,0,0,0.03)] dark:shadow-none"
                  >
                    {/* Thumbnail */}
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="relative aspect-square w-full overflow-hidden bg-neutral-100 dark:bg-[#0f1412] text-left cursor-pointer"
                    >
                      <img
                        src={imgSrc}
                        alt={product.name}
                        referrerPolicy="no-referrer"
                        className={`h-full w-full object-cover ${
                          !varAvailable || isShopClosed ? 'grayscale opacity-70' : ''
                        }`}
                      />
                      {offPct > 0 && (
                        <span className="absolute top-1.5 left-1.5 rounded-lg bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white shadow-xs">
                          {offPct}% OFF
                        </span>
                      )}
                      {product.requiresRx && (
                        <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 rounded-md bg-rose-700 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                          <Pill className="h-2.5 w-2.5" /> Rx
                        </span>
                      )}
                      {typeof product.veg === 'boolean' && !product.requiresRx && (
                        <span
                          className={`absolute bottom-1.5 left-1.5 flex h-4 w-4 items-center justify-center rounded bg-white/95 border ${
                            product.veg ? 'border-emerald-600' : 'border-rose-600'
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              product.veg ? 'bg-emerald-600' : 'bg-rose-600'
                            }`}
                          />
                        </span>
                      )}
                    </button>

                    {/* Body */}
                    <div className="flex flex-1 flex-col p-2.5 space-y-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="text-left cursor-pointer"
                      >
                        <h3 className="text-xs font-extrabold leading-snug text-neutral-950 dark:text-zinc-100 line-clamp-2">
                          {product.name}
                        </h3>
                        {shop && (
                          <p className="mt-0.5 truncate text-[10px] font-medium text-neutral-500 dark:text-zinc-400">
                            {shop.name}
                          </p>
                        )}
                      </button>

                      {isAutoCategory && <SparePartBadge product={product} compact />}

                      {/* Compact Variant Pills */}
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {variants.slice(0, 4).map((v) => {
                          const selected = activeVar?.id === v.id;
                          const oos = !v.inStock || v.stock <= 0;
                          return (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() =>
                                setSelectedVariantByProd((prev) => ({
                                  ...prev,
                                  [product.id]: v.id,
                                }))
                              }
                              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                                oos
                                  ? 'border-neutral-200 dark:border-white/10 bg-neutral-100 dark:bg-white/5 text-neutral-400 dark:text-zinc-500 line-through'
                                  : selected
                                    ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                    : 'border-neutral-200 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-700 dark:text-zinc-300'
                              }`}
                            >
                              {v.label}
                            </button>
                          );
                        })}
                        {variants.length > 4 && (
                          <button
                            type="button"
                            onClick={() => onSelectProduct(product)}
                            className="rounded-md bg-neutral-100 dark:bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-neutral-600 dark:text-zinc-300 cursor-pointer"
                          >
                            +{variants.length - 4}
                          </button>
                        )}
                      </div>

                      {perUnit && (
                        <p className="font-mono text-[10px] font-semibold text-neutral-500 dark:text-zinc-400">
                          {perUnit}
                        </p>
                      )}

                      {/* Price + ADD button row */}
                      <div className="mt-auto flex items-center justify-between gap-1.5 pt-1">
                        <div className="min-w-0">
                          <p className="font-mono text-xs sm:text-sm font-extrabold text-neutral-950 dark:text-zinc-100 tabular-nums leading-none">
                            {formatINR(activeVar?.price ?? product.price)}
                          </p>
                          {(activeVar?.mrp ?? 0) > (activeVar?.price ?? 0) && !offersBlocked && (
                            <p className="mt-0.5 font-mono text-[10px] text-neutral-400 dark:text-zinc-500 line-through tabular-nums leading-none">
                              {formatINR(activeVar?.mrp ?? 0)}
                            </p>
                          )}
                        </div>

                        {isShopClosed ? (
                          <span className="rounded-lg bg-neutral-100 dark:bg-white/10 px-2 py-1.5 text-[10px] font-bold text-neutral-500 dark:text-zinc-400">
                            Closed
                          </span>
                        ) : !varAvailable ? (
                          <span className="rounded-lg bg-neutral-100 dark:bg-white/10 px-2 py-1.5 text-[10px] font-bold text-neutral-400 dark:text-zinc-500">
                            OOS
                          </span>
                        ) : qty > 0 ? (
                          <div className="flex items-center rounded-lg bg-emerald-700 text-white">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(cartKey, -1)}
                              className="flex h-8 w-7 items-center justify-center rounded-l-lg hover:bg-emerald-800 cursor-pointer"
                              aria-label={`Decrease ${product.name}`}
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-5 text-center font-mono text-[11px] font-extrabold tabular-nums">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQty(cartKey, 1)}
                              className="flex h-8 w-7 items-center justify-center rounded-r-lg hover:bg-emerald-800 cursor-pointer"
                              aria-label={`Increase ${product.name}`}
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => activeVar && onAddVariant(product, activeVar)}
                            className="min-h-[32px] rounded-lg border border-emerald-600 dark:border-emerald-500 bg-white dark:bg-emerald-950/40 px-3 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-700 hover:text-white active:scale-[0.96] transition cursor-pointer"
                          >
                            ADD
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
