import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Bike,
  Home,
  LocateFixed,
  LogOut,
  MapPin,
  Minus,
  Package,
  Pill,
  Plus,
  Search,
  ShoppingCart,
  Star,
  User,
} from 'lucide-react';
import { CATEGORY_IMAGES, REWARI_DEFAULT_COORDS, SHOP_CATEGORIES } from '../constants/categories';
import {
  buildCartItemKey,
  calcPerUnitRate,
  CATEGORY_GROUPS,
  getEffectiveShopMainCategory,
  getProductVariants,
  getVariantDiscountPct,
  MAIN_CATEGORIES,
} from '../constants/catalogTree';
import { ThemeToggleButton } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../firebase/AuthContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import {
  getCustomerProfile,
  saveCustomerProfile,
  subscribeActiveCoupons,
  subscribeAllProducts,
  subscribeApprovedShops,
  subscribeCustomerOrders,
  subscribeMySupportTickets,
  subscribeRateCard,
} from '../firebase/firestoreService';
import { CartItem, MainShopCategory, ProductVariant, RateCardConfig, ShopCategory } from '../types/domain';
import {
  CouponDoc,
  CustomerProfileDoc,
  OrderDoc,
  ProductDoc,
  ShopDoc,
  SupportTicketDoc,
} from '../types/firebase';
import { DEFAULT_MASTER_RATE_CARD } from '../utils/distanceFee';
import { calcDistanceKm, formatINR, sanitizeUrl, sendLocalNotification } from '../utils/format';
import { PhoneOtpLoginCard } from '../components/auth/PhoneOtpLoginCard';
import { CameraPhotoCapture } from '../components/media/CameraPhotoCapture';
import { CustomerCategoryView } from '../components/customer/CustomerCategoryView';
import { CustomerCheckout } from '../components/customer/CustomerCheckout';
import { OrderTrackingView } from '../components/customer/OrderTrackingView';
import { ProductDetailSheet } from '../components/customer/ProductDetailSheet';
import { DukanGoLogo } from '../components/DukanGoLogo';
import { PortalSkeleton } from '../components/PortalSkeleton';
import { LocationPickerModal } from '../components/LocationPickerModal';
import { openPolicyPage } from '../components/PolicyLinksRow';
import { POLICY_LIST, POLICY_META } from '../pages/PoliciesPage';
import { PWAInstallButton } from '../components/PWAInstallButton';

type CustomerTab = 'shops' | 'search' | 'cart' | 'orders' | 'profile';

export const CustomerPortal: React.FC = () => {
  const { user, authReady, signOutUser } = useAuth();
  const { notify } = useToast();

  const [profileLoading, setProfileLoading] = useState(false);
  const [profile, setProfile] = useState<CustomerProfileDoc | null>(null);
  const [needsRegistration, setNeedsRegistration] = useState(false);

  // Registration / Edit profile form fields
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formPhotoUrl, setFormPhotoUrl] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formLandmark, setFormLandmark] = useState('');
  const [formLat, setFormLat] = useState(REWARI_DEFAULT_COORDS.lat);
  const [formLng, setFormLng] = useState(REWARI_DEFAULT_COORDS.lng);
  const [savingProfile, setSavingProfile] = useState(false);
  const [locating, setLocating] = useState(false);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const autoGpsAttemptedRef = React.useRef(false);
  const prevOrderStatusRef = React.useRef<Record<string, string>>({});
  const ordersInitRef = React.useRef(false);

  // Live Firestore collections
  const [shops, setShops] = useState<ShopDoc[]>([]);
  const [products, setProducts] = useState<ProductDoc[]>([]);
  const [orders, setOrders] = useState<OrderDoc[]>([]);
  const [activeCoupons, setActiveCoupons] = useState<CouponDoc[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicketDoc[]>([]);
  const [rateCard, setRateCard] = useState<RateCardConfig>(DEFAULT_MASTER_RATE_CARD);

  // UI state
  const [tab, setTab] = useState<CustomerTab>('shops');
  const [selectedCategory, setSelectedCategory] = useState<ShopCategory | 'All'>('All');
  const [selectedMainCategory, setSelectedMainCategory] = useState<MainShopCategory | null>(null);
  const [selectedSubCategory, setSelectedSubCategory] = useState<string>('ALL');
  const [detailProduct, setDetailProduct] = useState<ProductDoc | null>(null);
  const [rowVariantByProd, setRowVariantByProd] = useState<Record<string, string>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 300);
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [conflictAdd, setConflictAdd] = useState<{
    product: ProductDoc;
    variant: ProductVariant;
  } | null>(null);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);

  // Load returning customer profile once authenticated
  useEffect(() => {
    if (!authReady || !user) {
      setProfile(null);
      setNeedsRegistration(false);
      return;
    }
    let cancelled = false;
    setProfileLoading(true);
    getCustomerProfile(user.uid)
      .then((existing) => {
        if (cancelled) return;
        if (existing) {
          setProfile(existing);
          setNeedsRegistration(false);
          setFormName(existing.name);
          setFormEmail(existing.email || user.email || '');
          setFormPhone(existing.phone || user.phoneNumber || '');
          setFormPhotoUrl(existing.photoUrl || user.photoURL || '');
          setFormAddress(existing.address);
          setFormLandmark(existing.landmark || '');
          setFormLat(existing.lat);
          setFormLng(existing.lng);
        } else {
          setProfile(null);
          setNeedsRegistration(true);
          setFormName(user.displayName || '');
          setFormEmail(user.email || '');
          setFormPhone(user.phoneNumber || '');
          setFormPhotoUrl(user.photoURL || '');
          setFormAddress('');
          setFormLandmark('');
          setFormLat(REWARI_DEFAULT_COORDS.lat);
          setFormLng(REWARI_DEFAULT_COORDS.lng);
        }
      })
      .catch(() => {
        if (!cancelled) notify('Failed to load your profile.', 'error');
      })
      .finally(() => {
        if (!cancelled) setProfileLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, user, notify]);

  const authUid = user?.uid;
  const profileUid = profile?.uid;

  // Subscribe to live approved shops, products, rate card, and own orders
  useEffect(() => {
    if (!authReady || !authUid || !profileUid) {
      ordersInitRef.current = false;
      return;
    }
    ordersInitRef.current = false;
    prevOrderStatusRef.current = {};

    const u1 = subscribeApprovedShops(setShops);
    const u2 = subscribeAllProducts(setProducts);
    const u3 = subscribeCustomerOrders(authUid, (list) => {
      const prevMap = prevOrderStatusRef.current;
      const initialized = ordersInitRef.current;
      const nextMap: Record<string, string> = {};
      list.forEach((o) => {
        nextMap[o.id] = o.status;
        if (initialized && prevMap[o.id] && prevMap[o.id] !== o.status) {
          sendLocalNotification(
            `Order ${o.orderNumber} Update`,
            `${o.shopName}: ${o.status.replace(/_/g, ' ')}`
          );
        }
      });
      prevOrderStatusRef.current = nextMap;
      ordersInitRef.current = true;
      setOrders(list);
      setActiveOrderId((prev) => prev || list[0]?.id || null);
    });
    const u4 = subscribeRateCard(setRateCard);
    const u5 = subscribeActiveCoupons(setActiveCoupons);
    const u6 = subscribeMySupportTickets(authUid, setSupportTickets);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
    };
  }, [authReady, authUid, profileUid]);

  const handleCaptureLocation = () => {
    if (!navigator.geolocation) {
      notify('GPS not supported on this device. Opening map picker.', 'info');
      setMapPickerOpen(true);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFormLat(Number(pos.coords.latitude.toFixed(6)));
        setFormLng(Number(pos.coords.longitude.toFixed(6)));
        notify('Current GPS location captured!', 'success');
        setLocating(false);
      },
      () => {
        notify('Could not auto-detect GPS. Pick your exact spot on the map.', 'info');
        setLocating(false);
        setMapPickerOpen(true);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Auto-detect GPS once when customer lands on onboarding / registration
  useEffect(() => {
    if (!needsRegistration || autoGpsAttemptedRef.current) return;
    autoGpsAttemptedRef.current = true;
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFormLat(Number(pos.coords.latitude.toFixed(6)));
        setFormLng(Number(pos.coords.longitude.toFixed(6)));
        setLocating(false);
        notify('Location auto-detected!', 'success');
      },
      () => {
        setLocating(false);
        notify('Auto-location off. Tap "Pick on Map" to pin your exact doorstep.', 'info');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  }, [needsRegistration, notify]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || savingProfile) return;
    if (formPhone.trim().length < 6) {
      notify('Please enter a valid mobile number.', 'error');
      return;
    }
    setSavingProfile(true);
    const isNew = !profile;
    try {
      await saveCustomerProfile(
        user.uid,
        {
          name: formName,
          email: formEmail,
          phone: user.phoneNumber || formPhone,
          photoUrl: formPhotoUrl,
          address: formAddress,
          landmark: formLandmark,
          lat: formLat,
          lng: formLng,
        },
        isNew
      );
      const updated = await getCustomerProfile(user.uid);
      if (updated) {
        setProfile(updated);
        setNeedsRegistration(false);
      }
      notify(isNew ? 'Welcome to DukanGo! Profile saved.' : 'Profile updated.', 'success');
    } catch {
      notify('Could not save profile. Please check all fields.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const shopsWithDistance = useMemo(() => {
    const custPt = profile ? { lat: profile.lat, lng: profile.lng } : REWARI_DEFAULT_COORDS;
    return shops
      .map((s) => ({
        ...s,
        distanceKm: calcDistanceKm(custPt, { lat: s.lat, lng: s.lng }),
      }))
      .sort((a, b) => {
        if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
        return a.distanceKm - b.distanceKm;
      });
  }, [shops, profile]);

  const approvedShopIds = useMemo(() => new Set(shops.map((s) => s.id)), [shops]);

  const filteredShops = useMemo(() => {
    const q = debouncedSearchQuery.trim().toLowerCase();
    return shopsWithDistance.filter((shop) => {
      const catOk = selectedCategory === 'All' || shop.category === selectedCategory;
      if (!catOk) return false;
      if (!q) return true;
      const matchesShop =
        shop.name.toLowerCase().includes(q) ||
        shop.category.toLowerCase().includes(q) ||
        shop.address.toLowerCase().includes(q);
      const matchesItem = products.some(
        (p) => p.shopId === shop.id && p.name.toLowerCase().includes(q)
      );
      return matchesShop || matchesItem;
    });
  }, [shopsWithDistance, products, selectedCategory, debouncedSearchQuery]);

  const matchingItems = useMemo(() => {
    const q = debouncedSearchQuery.trim().toLowerCase();
    if (!q) return [];
    return products.filter(
      (p) =>
        approvedShopIds.has(p.shopId) &&
        (p.name.toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q) ||
          (p.subCategory || '').toLowerCase().includes(q) ||
          (p.childCategory || '').toLowerCase().includes(q) ||
          (p.shopCategory || '').toLowerCase().includes(q))
    );
  }, [products, approvedShopIds, debouncedSearchQuery]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<MainShopCategory, { shops: number; items: number }>();
    const shopMainMap = new Map<string, MainShopCategory>();
    shops.forEach((s) => {
      const m = getEffectiveShopMainCategory(s);
      shopMainMap.set(s.id, m);
      const cur = counts.get(m) || { shops: 0, items: 0 };
      cur.shops += 1;
      counts.set(m, cur);
    });
    products.forEach((p) => {
      if (!approvedShopIds.has(p.shopId)) return;
      const m = p.shopCategory || shopMainMap.get(p.shopId);
      if (!m) return;
      const cur = counts.get(m) || { shops: 0, items: 0 };
      cur.items += 1;
      counts.set(m, cur);
    });
    return counts;
  }, [shops, products, approvedShopIds]);

  const selectedShop = useMemo(
    () => shopsWithDistance.find((s) => s.id === selectedShopId),
    [shopsWithDistance, selectedShopId]
  );

  const shopProducts = useMemo(() => {
    if (!selectedShopId) return [];
    return products.filter((p) => p.shopId === selectedShopId);
  }, [products, selectedShopId]);

  const cartShop = useMemo(
    () => (cart.length > 0 ? shops.find((s) => s.id === cart[0].shopId) : undefined),
    [cart, shops]
  );

  const cartItemCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartSubtotal = cart.reduce((sum, i) => sum + i.price * i.quantity, 0);

  const activeOrders = orders.filter(
    (o) =>
      o.status !== 'DELIVERED' &&
      o.status !== 'REJECTED' &&
      o.status !== 'CANCELLED_BY_CUSTOMER' &&
      o.status !== 'RETURNED_TO_SHOP'
  );
  const activeOrdersCount = activeOrders.length;
  const latestLiveOrder = activeOrders[0];

  const activeOrder = orders.find((o) => o.id === activeOrderId) || orders[0];

  const handleAddVariant = (product: ProductDoc, variant: ProductVariant, replace = false) => {
    if (!variant.inStock || variant.stock <= 0) return;
    const targetShop = shops.find((s) => s.id === product.shopId);
    if (targetShop && !targetShop.isOpen) {
      notify(`${targetShop.name} is currently closed. Please try another open shop.`, 'info');
      return;
    }
    if (cart.length > 0 && cart[0].shopId !== product.shopId && !replace) {
      setConflictAdd({ product, variant });
      return;
    }
    const targetKey = buildCartItemKey(product.id, variant.id);
    setCart((prev) => {
      const base = replace ? [] : prev;
      const existing = base.find((i) => buildCartItemKey(i.productId, i.variantId) === targetKey);
      if (existing) {
        return base.map((i) =>
          buildCartItemKey(i.productId, i.variantId) === targetKey
            ? { ...i, quantity: i.quantity + 1 }
            : i
        );
      }
      return [
        ...base,
        {
          productId: product.id,
          variantId: variant.id,
          variantLabel: variant.label,
          shopId: product.shopId,
          name: product.name,
          unit: variant.label || product.unit,
          price: variant.price,
          mrp: variant.mrp > variant.price ? variant.mrp : undefined,
          quantity: 1,
        },
      ];
    });
    notify(`Added ${product.name} (${variant.label})`, 'success');
  };

  const handleUpdateQty = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          buildCartItemKey(item.productId, item.variantId) === cartKey
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const renderProductRow = (product: ProductDoc, showShopName = false) => {
    const variants = getProductVariants(product);
    const chosenId = rowVariantByProd[product.id];
    const activeVariant =
      variants.find((v) => v.id === chosenId) ||
      variants.find((v) => v.inStock && v.stock > 0) ||
      variants[0];
    const cartKey = buildCartItemKey(product.id, activeVariant?.id);
    const qty =
      cart.find((c) => buildCartItemKey(c.productId, c.variantId) === cartKey)?.quantity ?? 0;
    const shop = shops.find((s) => s.id === product.shopId);
    const isShopClosed = shop ? !shop.isOpen : false;
    const offersBlocked = Boolean(product.offerDisabledByAdmin || shop?.offersDisabledByAdmin);
    const isAvailable = Boolean(activeVariant?.inStock && (activeVariant?.stock ?? 0) > 0);
    const hasDiscount =
      !offersBlocked && activeVariant && activeVariant.mrp > activeVariant.price;
    const offPct = hasDiscount
      ? getVariantDiscountPct(activeVariant.mrp, activeVariant.price)
      : 0;
    const unitRate = activeVariant
      ? calcPerUnitRate(activeVariant.quantity, activeVariant.unit, activeVariant.price)
      : null;
    const thumbSrc = sanitizeUrl(product.imageUrl);

    return (
      <div
        key={product.id}
        className="flex items-start justify-between gap-3 border-b border-neutral-100 py-4 last:border-b-0"
      >
        <div className="flex min-w-0 flex-1 items-start gap-3">
          {thumbSrc && (
            <button
              type="button"
              onClick={() => setDetailProduct(product)}
              className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-neutral-200 bg-neutral-50 cursor-pointer"
            >
              <img
                src={thumbSrc}
                alt={product.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              {hasDiscount && offPct > 0 && (
                <span className="absolute top-1 left-1 rounded bg-emerald-600 px-1 py-0.5 text-[9px] font-extrabold text-white">
                  {offPct}% OFF
                </span>
              )}
            </button>
          )}
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setDetailProduct(product)}
              className="text-left cursor-pointer group"
            >
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <p className="text-sm font-bold text-neutral-950 group-hover:text-orange-600 transition-colors">
                  {product.name}
                </p>
                {product.requiresRx && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                    <Pill className="h-2.5 w-2.5" /> Rx
                  </span>
                )}
                {product.isEggless && (
                  <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                    Eggless
                  </span>
                )}
                {!isAvailable ? (
                  <span className="text-[11px] font-semibold text-rose-700">Out of stock</span>
                ) : isShopClosed ? (
                  <span className="text-[11px] font-semibold text-neutral-500">Shop closed</span>
                ) : null}
              </div>
              {product.description && (
                <p className="mt-0.5 text-xs text-neutral-600 line-clamp-1">
                  {product.description}
                </p>
              )}
            </button>

            {variants.length > 1 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {variants.slice(0, 5).map((v) => {
                  const isSelected = v.id === activeVariant?.id;
                  const vAvail = v.inStock && v.stock > 0;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() =>
                        setRowVariantByProd((prev) => ({ ...prev, [product.id]: v.id }))
                      }
                      className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                        isSelected
                          ? 'border-neutral-950 bg-neutral-950 text-white'
                          : vAvail
                            ? 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400'
                            : 'border-neutral-200 bg-neutral-100 text-neutral-400 line-through'
                      }`}
                    >
                      {v.label}
                    </button>
                  );
                })}
              </div>
            )}

            <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-neutral-500">
              <span className="font-mono text-sm font-bold text-neutral-950 tabular-nums">
                {formatINR(activeVariant?.price ?? product.price)}
              </span>
              {hasDiscount && (
                <>
                  <span className="font-mono text-xs text-neutral-400 line-through tabular-nums">
                    {formatINR(activeVariant.mrp)}
                  </span>
                  {!thumbSrc && (
                    <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                      {offPct}% OFF
                    </span>
                  )}
                </>
              )}
              <span>· {activeVariant?.label || product.unit}</span>
              {unitRate && <span className="text-[11px] text-neutral-400">({unitRate})</span>}
              {showShopName && shop && <span>· {shop.name}</span>}
            </p>
          </div>
        </div>

        <div className="shrink-0 pt-0.5">
          {!isAvailable ? (
            <button
              type="button"
              disabled
              className="min-h-[40px] rounded-xl bg-neutral-100 px-3.5 text-xs font-semibold text-neutral-400"
            >
              Sold out
            </button>
          ) : isShopClosed ? (
            <button
              type="button"
              disabled
              className="min-h-[40px] rounded-xl bg-neutral-100 px-3.5 text-xs font-semibold text-neutral-500"
            >
              Closed
            </button>
          ) : qty > 0 ? (
            <div className="dg-pop flex items-center rounded-xl bg-neutral-950 text-white shadow-sm">
              <button
                type="button"
                onClick={() => handleUpdateQty(cartKey, -1)}
                className="flex h-10 w-9 sm:w-10 items-center justify-center hover:bg-neutral-800 active:scale-[0.92] transition-transform rounded-l-xl cursor-pointer"
                aria-label={`Decrease ${product.name}`}
              >
                <Minus className="h-4 w-4" />
              </button>
              <span
                key={qty}
                className="dg-pop w-6 text-center font-mono text-sm font-bold tabular-nums"
              >
                {qty}
              </span>
              <button
                type="button"
                onClick={() => handleUpdateQty(cartKey, 1)}
                className="flex h-10 w-9 sm:w-10 items-center justify-center hover:bg-neutral-800 active:scale-[0.92] transition-transform rounded-r-xl cursor-pointer"
                aria-label={`Increase ${product.name}`}
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => activeVariant && handleAddVariant(product, activeVariant)}
              className="min-h-[40px] rounded-xl border border-neutral-950 bg-white px-4 sm:px-5 text-xs font-bold text-neutral-950 transition-all hover:bg-neutral-950 hover:text-white active:scale-[0.97] cursor-pointer"
            >
              ADD
            </button>
          )}
        </div>
      </div>
    );
  };

  if (!authReady || profileLoading) {
    return <PortalSkeleton portal="customer" />;
  }

  if (!user) {
    return <PhoneOtpLoginCard portal="customer" />;
  }

  if (needsRegistration || !profile) {
    return (
      <div className="flex h-[100dvh] w-full flex-col overflow-y-auto overflow-x-hidden [-webkit-overflow-scrolling:touch] bg-gradient-to-b from-[#f9f2e8]/70 via-neutral-50 to-neutral-50 px-3.5 py-6 sm:px-4 sm:py-8 pt-safe pb-safe pl-safe pr-safe">
        <form
          onSubmit={handleSaveProfile}
          className="dg-slide-up mx-auto my-auto w-full max-w-lg rounded-3xl border border-neutral-200/80 bg-white/95 backdrop-blur-md p-5 sm:p-8 shadow-2xl shadow-neutral-950/5 space-y-5"
        >
          <div className="flex items-center gap-3">
            {sanitizeUrl(formPhotoUrl) ? (
              <img
                src={sanitizeUrl(formPhotoUrl)}
                alt="Profile"
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-2xl object-cover border border-neutral-200"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-700">
                <User className="h-6 w-6" />
              </div>
            )}
            <div>
              <h1 className="text-xl font-extrabold text-neutral-950">Complete Your Profile</h1>
              <p className="text-xs text-neutral-600">
                Verified via Mobile OTP. Saved once so future orders load instantly.
              </p>
            </div>
          </div>

          <CameraPhotoCapture
            label="Your Selfie / Profile Photo"
            helperText="Click a live selfie or upload a photo"
            value={formPhotoUrl}
            onChange={setFormPhotoUrl}
            facingMode="user"
            maxDimension={360}
            maxChars={42000}
          />

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">Full Name *</span>
              <input
                type="text"
                required
                maxLength={100}
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Your full name"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3.5 text-base sm:text-sm focus:border-neutral-950 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700">Verified Mobile Number *</span>
              <input
                type="tel"
                required
                readOnly={Boolean(user.phoneNumber)}
                minLength={6}
                maxLength={24}
                value={user.phoneNumber || formPhone}
                onChange={(e) => setFormPhone(e.target.value)}
                placeholder="+91 98120 00000"
                className={`mt-1 min-h-[44px] w-full rounded-xl border px-3.5 font-mono text-base sm:text-sm ${
                  user.phoneNumber
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900 font-bold'
                    : 'border-neutral-300 focus:border-neutral-950 focus:outline-none'
                }`}
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-neutral-700">Email (optional)</span>
              <input
                type="email"
                maxLength={160}
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
                placeholder="name@example.com"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3.5 text-base sm:text-sm focus:border-neutral-950 focus:outline-none"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-neutral-700">Rewari Delivery Address *</span>
              <textarea
                rows={2}
                required
                minLength={3}
                maxLength={300}
                value={formAddress}
                onChange={(e) => setFormAddress(e.target.value)}
                placeholder="House No., Colony / Sector, Rewari"
                className="mt-1 w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-base sm:text-sm focus:border-neutral-950 focus:outline-none"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-neutral-700">Landmark (optional)</span>
              <input
                type="text"
                maxLength={160}
                value={formLandmark}
                onChange={(e) => setFormLandmark(e.target.value)}
                placeholder="Near Gandhi Chowk / BMG Mall"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3.5 text-base sm:text-sm focus:border-neutral-950 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleCaptureLocation}
              disabled={locating}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-neutral-50 text-xs font-bold text-neutral-800 hover:bg-neutral-100 cursor-pointer"
            >
              <LocateFixed className="h-4 w-4 text-orange-600" />
              <span>
                {locating ? 'Detecting GPS...' : 'Auto-Detect GPS'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMapPickerOpen(true)}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-orange-300 bg-orange-50 text-xs font-bold text-orange-700 hover:bg-orange-100 cursor-pointer"
            >
              <MapPin className="h-4 w-4" />
              <span>Pick on Map</span>
            </button>
          </div>
          <p className="text-center font-mono text-[10px] text-neutral-500 tabular-nums">
            Pinned: {formLat.toFixed(4)}, {formLng.toFixed(4)}
          </p>

          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[50px] w-full rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] text-sm font-bold text-white shadow-lg shadow-[#ff5a1f]/25 transition-all hover:brightness-105 active:scale-[0.97] disabled:from-neutral-300 disabled:to-neutral-300 disabled:shadow-none cursor-pointer"
          >
            {savingProfile ? 'Saving Profile...' : 'Save & Start Shopping'}
          </button>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="w-full text-center text-xs font-semibold text-neutral-500 hover:text-neutral-900 cursor-pointer"
          >
            Sign out
          </button>
        </form>
        <LocationPickerModal
          open={mapPickerOpen}
          initialLat={formLat}
          initialLng={formLng}
          initialAddress={formAddress}
          title="Pin Delivery Location"
          subtitle="Tap or drag the pin to your exact doorstep so riders reach you easily."
          onConfirm={(loc) => {
            setFormLat(Number(loc.lat.toFixed(6)));
            setFormLng(Number(loc.lng.toFixed(6)));
            if (loc.address) setFormAddress(loc.address);
            setMapPickerOpen(false);
            notify('Exact doorstep location pinned!', 'success');
          }}
          onClose={() => setMapPickerOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-white text-neutral-950">
      {/* Standalone Customer Header — NO links to other apps */}
      <header className="shrink-0 z-30 border-b border-neutral-200/80 dg-glass-strong pt-safe pl-safe pr-safe shadow-[0_1px_12px_rgba(10,10,10,0.03)]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <DukanGoLogo size="xs" showWordmark />
            <span className="hidden md:inline text-xs font-medium text-neutral-500 truncate max-w-[260px]">
              · {profile.address}
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ThemeToggleButton />
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setTab('profile')}
              className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-neutral-200 bg-neutral-100 transition-all hover:border-neutral-950 active:scale-[0.95] cursor-pointer"
              aria-label="Customer Profile"
            >
              {sanitizeUrl(profile.photoUrl) ? (
                <img
                  src={sanitizeUrl(profile.photoUrl)}
                  alt={profile.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <User className="h-4 w-4 text-neutral-600" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="dg-scroll-body w-full pl-safe pr-safe">
        <div
          className={`mx-auto w-full max-w-6xl px-3.5 pt-4 sm:px-6 lg:pb-12 ${
            cartItemCount > 0 && (tab === 'shops' || tab === 'search')
              ? 'pb-[calc(152px+env(safe-area-inset-bottom))]'
              : 'pb-[calc(96px+env(safe-area-inset-bottom))]'
          }`}
        >
        {/* Desktop tabs */}
        <div className="mb-6 hidden lg:flex items-center justify-between border-b border-neutral-200 pb-3">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'shops', label: 'Shops' },
                { id: 'search', label: 'Search' },
                { id: 'cart', label: cartItemCount > 0 ? `Cart (${cartItemCount})` : 'Cart' },
                {
                  id: 'orders',
                  label: activeOrdersCount > 0 ? `Live Orders (${activeOrdersCount})` : 'Orders',
                },
                { id: 'profile', label: 'Profile' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  if (item.id === 'shops') {
                    setSelectedShopId(null);
                    setSelectedMainCategory(null);
                  }
                }}
                className={`min-h-[40px] rounded-xl px-4 text-sm font-semibold whitespace-nowrap shrink-0 transition-all active:scale-[0.97] cursor-pointer ${
                  tab === item.id
                    ? 'bg-neutral-950 text-white shadow-sm'
                    : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 text-sm text-neutral-600">
            <MapPin className="h-4 w-4 text-orange-600 shrink-0" />
            <span className="truncate max-w-xs">{profile.address}</span>
          </div>
        </div>

        {/* CATEGORY BROWSE (Blinkit-style left sub-category sidebar + 2-col product grid) */}
        {tab === 'shops' && !selectedShop && selectedMainCategory && (
          <CustomerCategoryView
            key={`${selectedMainCategory}-${selectedSubCategory}`}
            category={selectedMainCategory}
            initialSubCategory={selectedSubCategory}
            shops={shopsWithDistance}
            products={products}
            cart={cart}
            onBack={() => {
              setSelectedMainCategory(null);
              setSelectedSubCategory('ALL');
            }}
            onSelectProduct={(p) => setDetailProduct(p)}
            onAddVariant={(p, v) => handleAddVariant(p, v)}
            onUpdateQty={handleUpdateQty}
            onOpenShop={(shopId) => setSelectedShopId(shopId)}
          />
        )}

        {/* SHOPS */}
        {tab === 'shops' && !selectedShop && !selectedMainCategory && (
          <div className="dg-fade-up space-y-5 sm:space-y-6">
            {/* Live Order Quick-Track Banner on Dashboard */}
            {latestLiveOrder && (
              <button
                type="button"
                onClick={() => {
                  setActiveOrderId(latestLiveOrder.id);
                  setTab('orders');
                }}
                className="dg-slide-up flex w-full items-center justify-between gap-3 rounded-2xl border border-neutral-950 bg-neutral-950 px-4 py-3.5 text-left text-white shadow-lg shadow-neutral-950/15 transition-all active:scale-[0.985] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="dg-pulse-ring dg-pulse-orange flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff7a3d] to-[#ff5a1f] text-white">
                    <Bike className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-orange-400">
                      LIVE ORDER · {latestLiveOrder.status.replace(/_/g, ' ')}
                    </p>
                    <p className="truncate text-sm font-bold text-white">
                      {latestLiveOrder.shopName} ·{' '}
                      <span className="font-mono">OTP {latestLiveOrder.deliveryOtp}</span>
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-bold text-white whitespace-nowrap">
                  Track →
                </span>
              </button>
            )}

            <div className="flex flex-col gap-3.5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-orange-700">
                  <MapPin className="h-3.5 w-3.5 dg-float" /> Rewari, Haryana · Prepaid Delivery
                </p>
                <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-neutral-950 sm:text-3xl">
                  Nearby Approved Shops
                </h1>
              </div>
              <div className="relative w-full sm:max-w-sm">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search shops or items..."
                  className="min-h-[46px] w-full rounded-2xl border border-neutral-200 bg-neutral-50/90 pr-4 pl-10 text-base sm:text-sm text-neutral-950 transition-all focus:border-neutral-950 focus:bg-white focus:outline-none focus:shadow-sm"
                />
              </div>
            </div>

            {/* Grouped 4-Column Visual Category Grid (Blinkit-style balanced rows) */}
            {!debouncedSearchQuery.trim() && (
              <section className="space-y-5">
                {CATEGORY_GROUPS.map((group) => {
                  const groupCats = MAIN_CATEGORIES.filter((c) => c.group === group);
                  const tiles = groupCats.flatMap((cat) =>
                    cat.subCategories.map((sub) => ({
                      key: `${cat.id}::${sub.name}`,
                      mainId: cat.id,
                      subName: sub.name,
                      label: sub.name,
                      emoji: sub.emoji,
                      image: sub.image,
                      tileBg: `${sub.thumbTint} border-neutral-200/80`,
                    }))
                  );
                  return (
                    <div key={group} className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-sm font-extrabold tracking-tight text-neutral-950 sm:text-base">
                          {group}
                        </h2>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {groupCats.map((cat) => {
                            const cnt = categoryCounts.get(cat.id);
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => {
                                  setSelectedMainCategory(cat.id);
                                  setSelectedSubCategory('ALL');
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-neutral-50 px-2 py-1 text-[11px] font-bold text-neutral-700 hover:border-neutral-950 hover:text-neutral-950 transition cursor-pointer"
                              >
                                <span>{cat.shortLabel}</span>
                                {cnt && cnt.items > 0 && (
                                  <span className="font-mono text-[10px] text-orange-600">
                                    ({cnt.items})
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="grid grid-cols-4 gap-2 sm:gap-3">
                        {tiles.map((tile) => (
                          <button
                            key={tile.key}
                            type="button"
                            onClick={() => {
                              setSelectedMainCategory(tile.mainId);
                              setSelectedSubCategory(tile.subName);
                            }}
                            className="group flex flex-col items-center gap-1.5 text-center cursor-pointer active:scale-[0.96] transition-transform"
                          >
                            <div
                              className={`relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border p-1.5 shadow-2xs transition-all group-hover:border-neutral-950 group-hover:shadow-sm ${tile.tileBg}`}
                            >
                              <img
                                src={tile.image}
                                alt={tile.label}
                                className="h-full w-full rounded-xl object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                              <span
                                aria-hidden="true"
                                className="absolute right-1.5 bottom-1.5 flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-md bg-white/95 text-[11px] sm:text-xs shadow-xs"
                              >
                                {tile.emoji}
                              </span>
                            </div>
                            <span className="line-clamp-2 text-[10.5px] font-bold leading-tight text-neutral-800 sm:text-xs">
                              {tile.label}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {(['All', ...SHOP_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[42px] rounded-xl px-4 text-sm font-semibold whitespace-nowrap shrink-0 transition-all active:scale-[0.97] cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-neutral-950 text-white shadow-sm'
                      : 'border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-950 hover:bg-neutral-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {debouncedSearchQuery.trim() && matchingItems.length > 0 && (
              <section className="dg-fade-up rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm">
                <h2 className="text-base font-bold text-neutral-950">
                  Matching Items ({matchingItems.length})
                </h2>
                <div className="mt-2">
                  {matchingItems.slice(0, 6).map((item) => renderProductRow(item, true))}
                </div>
              </section>
            )}

            {filteredShops.length === 0 ? (
              <div className="dg-fade-up rounded-3xl border border-neutral-200 bg-neutral-50/80 py-14 text-center px-4">
                <div className="dg-float mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-orange-600 shadow-sm border border-neutral-100">
                  <Search className="h-5 w-5" />
                </div>
                <p className="text-base font-bold text-neutral-900">
                  {shops.length === 0
                    ? 'No approved shops live yet'
                    : 'No matching shops found'}
                </p>
                <p className="mt-1 text-sm text-neutral-600">
                  {shops.length === 0
                    ? 'Once shopkeepers register and get approved by Admin, they will appear here instantly.'
                    : 'Try clearing your search or choosing All categories.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredShops.map((shop) => (
                  <button
                    key={shop.id}
                    type="button"
                    onClick={() => setSelectedShopId(shop.id)}
                    className="dg-fade-up group flex flex-col overflow-hidden rounded-3xl border border-neutral-200 bg-white text-left transition-all duration-300 hover:border-neutral-950 hover:shadow-xl hover:shadow-neutral-950/5 active:scale-[0.985] cursor-pointer"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-neutral-100">
                      <img
                        src={sanitizeUrl(shop.image, CATEGORY_IMAGES[shop.category])}
                        alt={shop.name}
                        referrerPolicy="no-referrer"
                        className={`h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105 ${
                          shop.isOpen ? '' : 'grayscale opacity-70'
                        }`}
                      />
                      <span
                        className={`absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-bold shadow-md backdrop-blur-md ${
                          shop.isOpen
                            ? 'bg-emerald-700/90 text-white'
                            : 'bg-neutral-950/80 text-white'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            shop.isOpen
                              ? 'dg-pulse-ring bg-emerald-300 text-emerald-300'
                              : 'bg-rose-400'
                          }`}
                        />
                        {shop.isOpen ? 'Online' : 'Closed'}
                      </span>
                      {shop.storeSaleActive &&
                        (shop.storeSalePercent ?? 0) > 0 &&
                        !shop.offersDisabledByAdmin && (
                          <span className="absolute top-3 right-3 rounded-xl bg-orange-600/95 px-2.5 py-1 text-[11px] font-extrabold text-white shadow-md backdrop-blur-md">
                            {shop.storeSalePercent}% OFF SALE
                          </span>
                        )}
                    </div>
                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-base font-bold text-neutral-950 leading-snug">
                          {shop.name}
                        </h2>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-neutral-950 shrink-0 tabular-nums">
                          <Star className="h-3.5 w-3.5 fill-orange-500 text-orange-500" />
                          {shop.rating ?? 4.8}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-neutral-600">
                        {shop.category} · {shop.distanceKm} km · {shop.etaMinutes || '20–30 min'}
                      </p>
                      <p className="mt-1.5 text-xs text-neutral-500 truncate">{shop.address}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SHOP DETAIL */}
        {tab === 'shops' && selectedShop && (
          <div className="dg-fade-up space-y-6">
            <button
              type="button"
              onClick={() => setSelectedShopId(null)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl px-2 text-sm font-semibold text-neutral-700 transition-all hover:bg-neutral-100 active:scale-[0.97] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>All Shops</span>
            </button>

            <div className="group grid grid-cols-1 items-stretch gap-6 overflow-hidden rounded-3xl border border-neutral-200 bg-white shadow-sm lg:grid-cols-12">
              <div className="relative h-52 w-full overflow-hidden bg-neutral-100 lg:col-span-5 lg:h-full">
                <img
                  src={sanitizeUrl(selectedShop.image, CATEGORY_IMAGES[selectedShop.category])}
                  alt={selectedShop.name}
                  referrerPolicy="no-referrer"
                  className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                    selectedShop.isOpen ? '' : 'grayscale opacity-70'
                  }`}
                />
                <span
                  className={`absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-bold shadow-md backdrop-blur-md ${
                    selectedShop.isOpen
                      ? 'bg-emerald-700/90 text-white'
                      : 'bg-neutral-950/85 text-white'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      selectedShop.isOpen
                        ? 'dg-pulse-ring bg-emerald-300 text-emerald-300'
                        : 'bg-rose-400'
                    }`}
                  />
                  {selectedShop.isOpen ? 'Online' : 'Closed'}
                </span>
                {selectedShop.storeSaleActive &&
                  (selectedShop.storeSalePercent ?? 0) > 0 &&
                  !selectedShop.offersDisabledByAdmin && (
                    <span className="absolute top-3 right-3 rounded-xl bg-orange-600/95 px-2.5 py-1 text-[11px] font-extrabold text-white shadow-md backdrop-blur-md">
                      {selectedShop.storeSalePercent}% OFF SALE
                    </span>
                  )}
              </div>
              <div className="flex flex-col justify-center p-5 sm:p-6 lg:col-span-7">
                <p className="text-xs font-semibold text-orange-700">{selectedShop.category}</p>
                <h1 className="mt-1 text-2xl font-extrabold text-neutral-950 sm:text-3xl">
                  {selectedShop.name}
                </h1>
                <p className="mt-2 text-sm text-neutral-600">
                  {selectedShop.address}
                  {selectedShop.landmark ? ` · ${selectedShop.landmark}` : ''}
                </p>
                <p className="mt-3 text-sm font-medium text-neutral-800">
                  <span className="inline-flex items-center gap-1 font-bold">
                    <Star className="h-4 w-4 fill-orange-500 text-orange-500" />
                    {selectedShop.rating ?? 4.8}
                  </span>{' '}
                  · {selectedShop.distanceKm} km · {selectedShop.etaMinutes || '20–30 min'}
                </p>
                {!selectedShop.isOpen && (
                  <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-800">
                    This shop is currently closed and not accepting orders right now.
                  </p>
                )}
              </div>
            </div>

            <section className="rounded-3xl border border-neutral-200 bg-white px-5 py-3 sm:px-6">
              <h2 className="border-b border-neutral-100 py-3 text-base font-bold text-neutral-950">
                Available Items ({shopProducts.length})
              </h2>
              {shopProducts.length === 0 ? (
                <p className="py-10 text-center text-sm text-neutral-500">
                  This shop hasn&apos;t added items yet.
                </p>
              ) : (
                <div>{shopProducts.map((p) => renderProductRow(p))}</div>
              )}
            </section>
          </div>
        )}

        {/* SEARCH */}
        {tab === 'search' && (
          <div className="dg-fade-up space-y-5">
            <h1 className="text-2xl font-extrabold tracking-tight text-neutral-950">
              Search Shops &amp; Items
            </h1>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-neutral-400" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search atta, oil, kurta, bedsheet, thali..."
                className="min-h-[52px] w-full rounded-2xl border border-neutral-300 bg-white pr-4 pl-12 text-base text-neutral-950 focus:border-neutral-950 focus:outline-none"
              />
            </div>

            {debouncedSearchQuery.trim() && (
              <div className="space-y-5">
                {matchingItems.length > 0 && (
                  <section className="rounded-3xl border border-neutral-200 bg-white px-5 py-3">
                    <h2 className="border-b border-neutral-100 py-3 text-base font-bold text-neutral-950">
                      Items ({matchingItems.length})
                    </h2>
                    {matchingItems.map((item) => renderProductRow(item, true))}
                  </section>
                )}
                {filteredShops.length > 0 && (
                  <section className="space-y-3">
                    <h2 className="text-base font-bold text-neutral-950">
                      Shops ({filteredShops.length})
                    </h2>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {filteredShops.map((shop) => (
                        <button
                          key={shop.id}
                          type="button"
                          onClick={() => {
                            setSelectedShopId(shop.id);
                            setTab('shops');
                          }}
                          className="group flex items-center gap-3.5 rounded-2xl border border-neutral-200 bg-white p-3 text-left transition-all hover:border-neutral-950 hover:shadow-md active:scale-[0.98] cursor-pointer"
                        >
                          <img
                            src={sanitizeUrl(shop.image, CATEGORY_IMAGES[shop.category])}
                            alt={shop.name}
                            referrerPolicy="no-referrer"
                            className={`h-16 w-16 shrink-0 rounded-xl object-cover bg-neutral-100 transition-transform duration-300 group-hover:scale-105 ${
                              shop.isOpen ? '' : 'grayscale opacity-70'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-neutral-950 truncate">{shop.name}</p>
                            <p className="text-xs text-neutral-600">
                              {shop.category} · {shop.distanceKm} km
                            </p>
                            <p
                              className={`mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold ${
                                shop.isOpen ? 'text-emerald-700' : 'text-neutral-500'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  shop.isOpen ? 'bg-emerald-500' : 'bg-rose-400'
                                }`}
                              />
                              {shop.isOpen ? 'Online' : 'Closed'}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
                {matchingItems.length === 0 && filteredShops.length === 0 && (
                  <p className="py-10 text-center text-sm text-neutral-500">
                    No results for &quot;{debouncedSearchQuery}&quot;.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* CART */}
        {tab === 'cart' && (
          <CustomerCheckout
            cart={cart}
            cartShop={cartShop}
            profile={profile}
            rateCard={rateCard}
            activeCoupons={activeCoupons}
            onUpdateQty={handleUpdateQty}
            onClearCart={() => setCart([])}
            onBrowseShops={() => setTab('shops')}
            onOrderPlaced={(ord) => {
              setActiveOrderId(ord.id);
              setTab('orders');
            }}
          />
        )}

        {/* ORDERS */}
        {tab === 'orders' &&
          (activeOrder ? (
            <OrderTrackingView
              order={activeOrder}
              rateCard={rateCard}
              allOrders={orders}
              shops={shops}
              profile={profile}
              supportTickets={supportTickets}
              onSelectOrder={(id) => setActiveOrderId(id)}
            />
          ) : (
            <div className="dg-fade-up py-16 text-center">
              <div className="dg-float mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
                <Package className="h-6 w-6" />
              </div>
              <p className="text-base font-bold text-neutral-900">No orders yet</p>
              <button
                type="button"
                onClick={() => setTab('shops')}
                className="mt-4 min-h-[46px] rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] px-6 text-sm font-bold text-white shadow-lg shadow-[#ff5a1f]/25 transition-all hover:brightness-105 active:scale-[0.97] cursor-pointer"
              >
                Browse Shops
              </button>
            </div>
          ))}

        {/* PROFILE */}
        {tab === 'profile' && (
          <form
            onSubmit={handleSaveProfile}
            className="dg-fade-up mx-auto max-w-xl rounded-3xl border border-neutral-200 bg-white p-6 shadow-sm space-y-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {sanitizeUrl(profile.photoUrl) ? (
                  <img
                    src={sanitizeUrl(profile.photoUrl)}
                    alt={profile.name}
                    referrerPolicy="no-referrer"
                    className="h-14 w-14 rounded-2xl object-cover border border-neutral-200"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-neutral-100">
                    <User className="h-6 w-6 text-neutral-600" />
                  </div>
                )}
                <div className="min-w-0">
                  <h1 className="truncate text-xl font-extrabold text-neutral-950">{profile.name}</h1>
                  <p className="truncate font-mono text-xs font-semibold text-emerald-700">
                    {profile.phone}
                  </p>
                  {profile.email ? (
                    <p className="truncate text-xs text-neutral-500">{profile.email}</p>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-neutral-200 px-3 text-xs font-bold text-neutral-700 hover:bg-neutral-50 active:scale-[0.97] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-semibold text-neutral-600">Full Name</span>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3.5 text-base sm:text-sm focus:border-neutral-950 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-neutral-600">
                  {user.phoneNumber ? 'Verified Mobile (OTP)' : 'Phone'}
                </span>
                <input
                  type="tel"
                  required
                  readOnly={Boolean(user.phoneNumber)}
                  minLength={6}
                  maxLength={24}
                  value={user.phoneNumber || formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  className={`mt-1 min-h-[44px] w-full rounded-xl border px-3.5 font-mono text-base sm:text-sm ${
                    user.phoneNumber
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900 font-bold'
                      : 'border-neutral-300 focus:border-neutral-950 focus:outline-none'
                  }`}
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold text-neutral-600">Email (optional)</span>
                <input
                  type="email"
                  maxLength={160}
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3.5 text-base sm:text-sm focus:border-neutral-950 focus:outline-none"
                />
              </label>
              <div className="sm:col-span-2">
                <CameraPhotoCapture
                  label="Update Selfie / Profile Photo"
                  value={formPhotoUrl}
                  onChange={setFormPhotoUrl}
                  facingMode="user"
                  maxDimension={360}
                  maxChars={42000}
                />
              </div>
              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold text-neutral-600">Delivery Address</span>
                <textarea
                  rows={2}
                  required
                  minLength={3}
                  maxLength={300}
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-base sm:text-sm focus:border-neutral-950 focus:outline-none"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold text-neutral-600">Landmark</span>
                <input
                  type="text"
                  maxLength={160}
                  value={formLandmark}
                  onChange={(e) => setFormLandmark(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3.5 text-base sm:text-sm focus:border-neutral-950 focus:outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleCaptureLocation}
                disabled={locating}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-neutral-50 text-xs font-bold text-neutral-800 cursor-pointer"
              >
                <LocateFixed className="h-4 w-4 text-orange-600" />
                <span>
                  {locating ? 'Detecting GPS...' : 'Auto-Detect GPS'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMapPickerOpen(true)}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-orange-300 bg-orange-50 text-xs font-bold text-orange-700 hover:bg-orange-100 cursor-pointer"
              >
                <MapPin className="h-4 w-4" />
                <span>Pick on Map</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="min-h-[48px] w-full rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] text-sm font-bold text-white shadow-lg shadow-[#ff5a1f]/25 transition-all hover:brightness-105 active:scale-[0.97] disabled:from-neutral-300 disabled:to-neutral-300 disabled:shadow-none cursor-pointer"
            >
              {savingProfile ? 'Saving...' : 'Update Saved Profile'}
            </button>

            <div className="border-t border-neutral-100 pt-5 space-y-2.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-neutral-500">
                Policies &amp; Support
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {POLICY_LIST.map((slug) => {
                  const meta = POLICY_META[slug];
                  const Icon = meta.icon;
                  return (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => openPolicyPage(slug)}
                      className="flex min-h-[42px] items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 text-xs font-bold text-neutral-800 transition hover:border-orange-300 hover:bg-orange-50 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon className="h-4 w-4 shrink-0 text-[#ff5a1f]" />
                        <span className="truncate">{meta.label}</span>
                      </span>
                      <span className="text-neutral-400">→</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </form>
        )}

        </div>
      </main>

      {/* Floating cart strip (sits cleanly above floating bottom nav bar) */}
      {cartItemCount > 0 && (tab === 'shops' || tab === 'search') && (
        <div className="dg-slide-up fixed bottom-[calc(76px+max(12px,env(safe-area-inset-bottom)))] left-3 right-3 z-40 mx-auto max-w-md lg:bottom-6 lg:right-6 lg:left-auto lg:w-80">
          <button
            type="button"
            onClick={() => setTab('cart')}
            className="flex min-h-[54px] w-full items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] px-5 text-white shadow-2xl shadow-[#ff5a1f]/30 transition-all hover:brightness-105 active:scale-[0.97] cursor-pointer"
          >
            <div className="text-left">
              <p
                key={cartItemCount}
                className="dg-pop font-mono text-xs text-white/90 tabular-nums"
              >
                {cartItemCount} item{cartItemCount > 1 ? 's' : ''}
              </p>
              <p className="font-mono text-sm font-extrabold tabular-nums">
                {formatINR(cartSubtotal)}
              </p>
            </div>
            <span className="text-sm font-bold text-white">View Cart →</span>
          </button>
        </div>
      )}

      {/* Product Detail Sheet with Select Unit Cards */}
      <ProductDetailSheet
        product={detailProduct}
        shop={detailProduct ? shops.find((s) => s.id === detailProduct.shopId) : undefined}
        cart={cart}
        onClose={() => setDetailProduct(null)}
        onAddVariant={(p, v) => handleAddVariant(p, v)}
        onUpdateQty={handleUpdateQty}
      />

      {/* Replace Cart Modal */}
      {conflictAdd &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/50 p-4 pt-safe pb-safe pl-safe pr-safe backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-3xl border border-white/60 bg-white p-6 shadow-2xl dg-slide-up">
              <h3 className="text-lg font-bold text-neutral-950">Start a new cart?</h3>
              <p className="mt-2 text-sm text-neutral-600">
                Your cart has items from another shop. Replace them with{' '}
                <strong>
                  {conflictAdd.product.name} ({conflictAdd.variant.label})
                </strong>
                ?
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setConflictAdd(null)}
                  className="min-h-[44px] rounded-xl border border-neutral-200 bg-white text-sm font-semibold text-neutral-800 transition-all hover:border-neutral-950 active:scale-[0.97] cursor-pointer"
                >
                  Keep Current
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleAddVariant(conflictAdd.product, conflictAdd.variant, true);
                    setConflictAdd(null);
                  }}
                  className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] text-sm font-bold text-white shadow-md shadow-[#ff5a1f]/25 transition-all hover:brightness-105 active:scale-[0.97] cursor-pointer"
                >
                  Replace Cart
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Floating Mobile Bottom Nav */}
      <nav
        aria-label="Customer Navigation"
        className="fixed left-3 right-3 bottom-0 z-50 mb-[max(12px,env(safe-area-inset-bottom))] grid grid-cols-5 items-center rounded-2xl border border-neutral-200/80 dg-glass-strong py-1 shadow-[0_8px_30px_rgba(10,10,10,0.12)] lg:hidden"
      >
        {(
          [
            { id: 'shops', label: 'Shops', icon: Home, badge: 0 },
            { id: 'search', label: 'Search', icon: Search, badge: 0 },
            { id: 'cart', label: 'Cart', icon: ShoppingCart, badge: cartItemCount },
            { id: 'orders', label: 'Orders', icon: Package, badge: activeOrdersCount },
            { id: 'profile', label: 'Profile', icon: User, badge: 0 },
          ] as const
        ).map(({ id, label, icon: Icon, badge }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                if (id === 'shops') {
                  setSelectedShopId(null);
                  setSelectedMainCategory(null);
                }
              }}
              className={`relative flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold transition-all active:scale-[0.93] cursor-pointer ${
                active ? 'text-[#ff5a1f]' : 'text-neutral-500'
              }`}
            >
              <span className="relative">
                <Icon className={`h-5 w-5 transition-transform ${active ? 'scale-105' : ''}`} />
                {badge > 0 && (
                  <span
                    key={badge}
                    className="dg-pop absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] px-1 font-mono text-[10px] font-bold text-white shadow-sm tabular-nums"
                  >
                    {badge}
                  </span>
                )}
              </span>
              <span className="max-w-full truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      <LocationPickerModal
        open={mapPickerOpen}
        initialLat={formLat}
        initialLng={formLng}
        initialAddress={formAddress}
        title="Pin Delivery Location"
        subtitle="Tap or drag the pin to your exact doorstep so riders reach you easily."
        onConfirm={(loc) => {
          setFormLat(Number(loc.lat.toFixed(6)));
          setFormLng(Number(loc.lng.toFixed(6)));
          if (loc.address) setFormAddress(loc.address);
          setMapPickerOpen(false);
          notify('Exact doorstep location pinned!', 'success');
        }}
        onClose={() => setMapPickerOpen(false)}
      />
    </div>
  );
};
