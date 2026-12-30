import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Pill, Plus, Store, X } from 'lucide-react';
import { CATEGORY_IMAGES } from '../../constants/categories';
import {
  buildCartItemKey,
  calcPerUnitRate,
  getProductVariants,
  getVariantDiscountPct,
} from '../../constants/catalogTree';
import { CartItem, ProductVariant } from '../../types/domain';
import { ProductDoc, ShopDoc } from '../../types/firebase';
import { formatINR, sanitizeUrl } from '../../utils/format';

interface ProductDetailSheetProps {
  product: ProductDoc | null;
  shop?: ShopDoc;
  cart: CartItem[];
  onClose: () => void;
  onAddVariant: (product: ProductDoc, variant: ProductVariant) => void;
  onUpdateQty: (cartKey: string, delta: number) => void;
}

export const ProductDetailSheet: React.FC<ProductDetailSheetProps> = ({
  product,
  shop,
  cart,
  onClose,
  onAddVariant,
  onUpdateQty,
}) => {
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');

  useEffect(() => {
    if (!product) return;
    const vars = getProductVariants(product);
    const firstInStock = vars.find((v) => v.inStock && v.stock > 0) || vars[0];
    setSelectedVariantId(firstInStock?.id || '');
  }, [product?.id]);

  if (!product) return null;

  const variants = getProductVariants(product);
  const offersBlocked = Boolean(product.offerDisabledByAdmin || shop?.offersDisabledByAdmin);
  const isShopClosed = Boolean(shop && !shop.isOpen);
  const heroSrc = sanitizeUrl(
    product.imageUrl || shop?.image,
    shop ? CATEGORY_IMAGES[shop.category] : CATEGORY_IMAGES.Kirana
  );

  const activeVariant =
    variants.find((v) => v.id === selectedVariantId) ||
    variants.find((v) => v.inStock && v.stock > 0) ||
    variants[0];
  const activeKey = buildCartItemKey(product.id, activeVariant?.id);
  const activeQty =
    cart.find((c) => buildCartItemKey(c.productId, c.variantId) === activeKey)?.quantity ?? 0;
  const activeAvailable = Boolean(activeVariant?.inStock && (activeVariant?.stock ?? 0) > 0);

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-neutral-950/60 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      <div
        className="dg-slide-up flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Image */}
        <div className="relative h-52 w-full shrink-0 bg-neutral-100">
          <img
            src={heroSrc}
            alt={product.name}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-neutral-900 shadow-md hover:bg-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
          {product.requiresRx && (
            <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-xl bg-rose-700/95 px-2.5 py-1 text-[11px] font-bold text-white shadow">
              <Pill className="h-3.5 w-3.5" /> Prescription Required (Rx)
            </span>
          )}
        </div>

        {/* Scrollable Details */}
        <div className="overflow-y-auto px-5 py-4 space-y-4">
          <div className="space-y-1">
            {(product.subCategory || product.childCategory) && (
              <p className="text-[11px] font-semibold text-orange-700">
                {[product.subCategory, product.childCategory].filter(Boolean).join(' › ')}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold text-neutral-950 leading-tight">
                {product.name}
              </h2>
              {typeof product.veg === 'boolean' && (
                <span
                  className={`inline-flex h-4 w-4 items-center justify-center rounded border ${
                    product.veg ? 'border-emerald-600' : 'border-rose-600'
                  }`}
                  title={product.veg ? 'Vegetarian' : 'Non-Veg'}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      product.veg ? 'bg-emerald-600' : 'bg-rose-600'
                    }`}
                  />
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600">
              {shop && (
                <span className="inline-flex items-center gap-1 font-semibold text-neutral-800">
                  <Store className="h-3.5 w-3.5 text-orange-600" /> {shop.name}
                </span>
              )}
              {product.isEggless && (
                <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                  Eggless
                </span>
              )}
              {product.color && (
                <span className="rounded-md bg-neutral-100 px-1.5 py-0.5 text-[10px] font-bold text-neutral-700">
                  Color: {product.color}
                </span>
              )}
            </div>
            {product.description && (
              <p className="pt-1 text-xs leading-relaxed text-neutral-600">{product.description}</p>
            )}
          </div>

          {/* Select Unit Cards */}
          <div className="space-y-2.5">
            <p className="text-xs font-extrabold uppercase tracking-wider text-neutral-500">
              Select Unit
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {variants.map((v) => {
                const inStock = v.inStock && v.stock > 0;
                const isSelected = activeVariant?.id === v.id;
                const offPct = offersBlocked ? 0 : getVariantDiscountPct(v.mrp, v.price);
                const perUnit = calcPerUnitRate(v.quantity, v.unit, v.price);

                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={!inStock}
                    onClick={() => setSelectedVariantId(v.id)}
                    className={`relative flex flex-col justify-between rounded-2xl border-2 p-3 text-left transition ${
                      !inStock
                        ? 'border-neutral-200 bg-neutral-100 text-neutral-400 cursor-not-allowed opacity-70'
                        : isSelected
                          ? 'border-emerald-600 bg-emerald-50/70 text-neutral-950 shadow-sm cursor-pointer'
                          : 'border-neutral-200 bg-white text-neutral-900 hover:border-neutral-400 cursor-pointer'
                    }`}
                  >
                    {offPct > 0 && inStock && (
                      <span className="absolute -top-2.5 right-2.5 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white shadow-xs">
                        {offPct}% OFF
                      </span>
                    )}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className={`text-sm font-extrabold ${!inStock ? 'line-through' : ''}`}>
                          {v.label}
                        </p>
                        {v.color && (
                          <p className="text-[10px] font-semibold text-neutral-500">{v.color}</p>
                        )}
                      </div>
                      {!inStock && (
                        <span className="rounded-md bg-neutral-200 px-1.5 py-0.5 text-[10px] font-bold text-neutral-600">
                          Out of stock
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono text-base font-extrabold tabular-nums">
                          {formatINR(v.price)}
                        </span>
                        {v.mrp > v.price && !offersBlocked && (
                          <span className="font-mono text-xs text-neutral-400 line-through tabular-nums">
                            {formatINR(v.mrp)}
                          </span>
                        )}
                      </div>
                      {perUnit && inStock && (
                        <span className="font-mono text-[10px] font-semibold text-neutral-500">
                          {perUnit}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sticky Bottom Add Bar */}
        <div className="shrink-0 flex items-center justify-between gap-3 border-t border-neutral-200 bg-white px-5 py-3.5 pb-[max(14px,env(safe-area-inset-bottom))]">
          <div>
            <p className="text-[11px] font-semibold text-neutral-500">{activeVariant?.label}</p>
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-lg font-extrabold text-neutral-950 tabular-nums">
                {formatINR(activeVariant?.price ?? product.price)}
              </span>
              {(activeVariant?.mrp ?? 0) > (activeVariant?.price ?? 0) && !offersBlocked && (
                <span className="font-mono text-xs text-neutral-400 line-through tabular-nums">
                  {formatINR(activeVariant?.mrp ?? 0)}
                </span>
              )}
            </div>
          </div>

          {isShopClosed ? (
            <button
              type="button"
              disabled
              className="min-h-[46px] rounded-2xl bg-neutral-200 px-6 text-sm font-bold text-neutral-500"
            >
              Shop Closed
            </button>
          ) : !activeAvailable ? (
            <button
              type="button"
              disabled
              className="min-h-[46px] rounded-2xl bg-neutral-200 px-6 text-sm font-bold text-neutral-500"
            >
              Out of Stock
            </button>
          ) : activeQty > 0 ? (
            <div className="flex items-center rounded-2xl bg-emerald-700 text-white shadow-md">
              <button
                type="button"
                onClick={() => onUpdateQty(activeKey, -1)}
                className="flex h-11 w-11 items-center justify-center rounded-l-2xl hover:bg-emerald-800 cursor-pointer"
                aria-label="Decrease quantity"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-8 text-center font-mono text-sm font-extrabold tabular-nums">
                {activeQty}
              </span>
              <button
                type="button"
                onClick={() => onUpdateQty(activeKey, 1)}
                className="flex h-11 w-11 items-center justify-center rounded-r-2xl hover:bg-emerald-800 cursor-pointer"
                aria-label="Increase quantity"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => activeVariant && onAddVariant(product, activeVariant)}
              className="min-h-[46px] rounded-2xl bg-emerald-700 px-7 text-sm font-extrabold text-white shadow-md hover:bg-emerald-800 active:scale-[0.97] transition cursor-pointer"
            >
              Add to Cart
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
