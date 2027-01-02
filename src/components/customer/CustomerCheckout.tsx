import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Banknote, CheckCircle2, CloudRain, CreditCard, Loader2, LocateFixed, MapPin, QrCode, ShoppingCart, Smartphone, Ticket, X } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../firebase/AuthContext';
import { buildCartItemKey } from '../../constants/catalogTree';
import { createMultiShopPrepaidOrders, createPrepaidOrder, evaluateCouponDiscount } from '../../firebase/firestoreService';
import { CartItem, PaymentMode, RateCardConfig } from '../../types/domain';
import { CouponDoc, CustomerProfileDoc, OrderDoc, ServiceCityDoc, ShopDoc } from '../../types/firebase';
import { COD_DISABLED_THRESHOLD } from '../../utils/distanceFee';
import { calcDistanceKm, formatINR } from '../../utils/format';
import { calculateOrderSplit } from '../../utils/orderSplit';
import {
  DELIVERY_INSTRUCTION_CHIPS,
  isShopAutoPaused,
  isShopEffectivelyOpen,
} from '../../utils/orderHelpers';
import { initiateLockedPayment } from '../../services/paymentGateway';
import {
  buildServiceCityKey,
  INDIAN_STATES,
  isPointInServiceCity,
  normalizePincode,
  reverseGeocodeWithRegion,
} from '../../utils/location';
import { LocationPickerModal } from '../LocationPickerModal';
import { SparePartBadge } from '../partner/SparePartBadge';
import { useLanguage } from '../../i18n/LanguageContext';
import { getCategoryLabel } from '../../i18n/translations';

const AREA_UNAVAILABLE_MSG = 'Abhi aapke area mein delivery uplabdh nahi hai.';

interface CustomerCheckoutProps {
  cart: CartItem[];
  cartShop: ShopDoc | undefined;
  shops?: ShopDoc[];
  profile: CustomerProfileDoc;
  rateCard: RateCardConfig;
  activeCoupons?: CouponDoc[];
  serviceCities?: ServiceCityDoc[];
  serviceUnavailableReason?: string | null;
  onUpdateQty: (cartKey: string, delta: number) => void;
  onClearCart: () => void;
  onOrderPlaced: (order: OrderDoc) => void;
  onBrowseShops: () => void;
}

type CheckoutPaymentState = 'IDLE' | 'PENDING' | 'PROCESSING' | 'CONFIRMED';

const IDEMPOTENCY_STORAGE_KEY = 'dukango_checkout_idempotency_v1';

function createIdempotencyKey(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12);
  return `${Date.now().toString(36)}_${rand}`;
}

export const CustomerCheckout: React.FC<CustomerCheckoutProps> = ({
  cart,
  cartShop,
  shops = [],
  profile,
  rateCard,
  activeCoupons = [],
  serviceCities = [],
  serviceUnavailableReason = null,
  onUpdateQty,
  onClearCart,
  onOrderPlaced,
  onBrowseShops,
}) => {
  const { notify } = useToast();
  const { user } = useAuth();
  const { t } = useLanguage();
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('RAZORPAY');
  const [upiId, setUpiId] = useState('');
  const [paymentState, setPaymentState] = useState<CheckoutPaymentState>('IDLE');
  const [razorpayPayment, setRazorpayPayment] = useState<{
    razorpay_payment_id: string;
    razorpay_order_id?: string;
    verified: boolean;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const paymentLockRef = useRef(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const [customerName, setCustomerName] = useState(profile.name);
  const [customerPhone, setCustomerPhone] = useState(profile.phone);
  const [deliveryAddress, setDeliveryAddress] = useState(profile.address);
  const [deliveryStreetNumber, setDeliveryStreetNumber] = useState(profile.streetNumber || '');
  const [deliveryLandmark, setDeliveryLandmark] = useState(profile.landmark || '');
  const [deliveryState, setDeliveryState] = useState(profile.state || 'Haryana');
  const [deliveryDistrict, setDeliveryDistrict] = useState(profile.district || '');
  const [deliveryCity, setDeliveryCity] = useState(profile.city || 'Rewari');
  const [deliveryPincode, setDeliveryPincode] = useState(profile.pincode || '');
  const [deliveryLat, setDeliveryLat] = useState(profile.lat);
  const [deliveryLng, setDeliveryLng] = useState(profile.lng);
  const [locatingGps, setLocatingGps] = useState(false);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponDoc | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [deliveryInstruction, setDeliveryInstruction] = useState<string>('');

  const isPaymentConfirmed = paymentState === 'CONFIRMED';
  const isPaymentBusy = paymentState === 'PENDING' || paymentState === 'PROCESSING';
  const setIsPaymentConfirmed = (confirmed: boolean) => {
    setPaymentState(confirmed ? 'CONFIRMED' : 'IDLE');
    if (!confirmed) setRazorpayPayment(null);
  };

  // Group cart items by shop for single-shop OR multi-shop unified checkout
  const shopGroups = useMemo(() => {
    const map = new Map<string, CartItem[]>();
    for (const item of cart) {
      const list = map.get(item.shopId) || [];
      list.push(item);
      map.set(item.shopId, list);
    }
    return Array.from(map.entries())
      .map(([shopId, items]) => {
        const shop =
          shops.find((s) => s.id === shopId) ||
          (cartShop?.id === shopId ? cartShop : undefined);
        const subtotal = items.reduce((sum, it) => sum + it.price * it.quantity, 0);
        const distKm = shop
          ? calcDistanceKm(
              { lat: shop.lat, lng: shop.lng },
              { lat: deliveryLat, lng: deliveryLng }
            )
          : 1;
        const groupSplit = calculateOrderSplit({
          itemSubtotal: subtotal,
          shopDiscount: 0,
          category: shop?.category || 'Kirana',
          dropDistanceKm: distKm,
          pickupDistanceKm: 0,
          rateCard,
        });
        return {
          shopId,
          shop,
          items,
          subtotal,
          distKm,
          split: groupSplit,
        };
      })
      .filter((g): g is typeof g & { shop: ShopDoc } => Boolean(g.shop));
  }, [cart, shops, cartShop, deliveryLat, deliveryLng, rateCard]);

  const isMultiShop = shopGroups.length > 1;
  const closedShopNames = useMemo(
    () =>
      shopGroups
        .filter((g) => !isShopEffectivelyOpen(g.shop))
        .map((g) =>
          isShopAutoPaused(g.shop)
            ? `${g.shop.name} (Temporarily Offline)`
            : `${g.shop.name} (Closed)`
        ),
    [shopGroups]
  );
  const blockedMinOrderGroup = shopGroups.find((g) => g.split.minOrderBlocked) || null;

  const cartSubtotal = shopGroups.reduce((sum, g) => sum + g.subtotal, 0);
  const dropDistanceKm = shopGroups[0]?.distKm ?? 1;

  // Enforce city ON/OFF and auto-fetched boundary polygon / pincode geofence at checkout
  const geofenceBlockedReason = useMemo<string | null>(() => {
    if (serviceCities.length > 0) {
      const targetKey = buildServiceCityKey(deliveryState, deliveryCity);
      const matchedCity = serviceCities.find((sc) => sc.key === targetKey);
      if (matchedCity) {
        const isActive = matchedCity.isActive ?? matchedCity.isServiceActive;
        if (!isActive) return AREA_UNAVAILABLE_MSG;
        const hasBoundary =
          (matchedCity.boundaryPoints && matchedCity.boundaryPoints.length >= 3) ||
          (matchedCity.pincodes && matchedCity.pincodes.length > 0);
        if (
          hasBoundary &&
          !isPointInServiceCity({
            lat: deliveryLat,
            lng: deliveryLng,
            pincode: deliveryPincode,
            serviceCity: matchedCity,
          })
        ) {
          return AREA_UNAVAILABLE_MSG;
        }
      } else {
        // Check if customer pin lies inside ANY active service city polygon/pincode
        const insideAnyActive = serviceCities.some((sc) => {
          const isActive = sc.isActive ?? sc.isServiceActive;
          if (!isActive) return false;
          return isPointInServiceCity({
            lat: deliveryLat,
            lng: deliveryLng,
            pincode: deliveryPincode,
            serviceCity: sc,
          });
        });
        if (!insideAnyActive) {
          return AREA_UNAVAILABLE_MSG;
        }
      }
    }
    return serviceUnavailableReason;
  }, [serviceCities, deliveryState, deliveryCity, deliveryLat, deliveryLng, deliveryPincode, serviceUnavailableReason]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      notify('GPS not supported on this device. Opening map picker.', 'info');
      setMapPickerOpen(true);
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        setDeliveryLat(nextLat);
        setDeliveryLng(nextLng);
        void reverseGeocodeWithRegion(nextLat, nextLng)
          .then((geo) => {
            if (geo.state) setDeliveryState(geo.state);
            if (geo.district) setDeliveryDistrict(geo.district);
            if (geo.city) setDeliveryCity(geo.city);
            if (geo.pincode) setDeliveryPincode(geo.pincode);
            if (geo.streetNumber) setDeliveryStreetNumber((prev) => prev || geo.streetNumber || '');
            if (geo.address) setDeliveryAddress(geo.address);
            notify('Delivery location & address auto-filled!', 'success');
          })
          .catch(() => {
            notify('GPS pin updated. Please verify your address fields.', 'info');
          })
          .finally(() => setLocatingGps(false));
      },
      () => {
        setLocatingGps(false);
        notify('Could not detect GPS. Please adjust your pin on the map.', 'info');
        setMapPickerOpen(true);
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const split = useMemo(() => {
    if (shopGroups.length === 1) return shopGroups[0].split;
    const agg = shopGroups.reduce(
      (acc, g) => ({
        itemSubtotal: acc.itemSubtotal + g.split.itemSubtotal,
        shopDiscount: acc.shopDiscount + g.split.shopDiscount,
        customerDeliveryFee: acc.customerDeliveryFee + g.split.customerDeliveryFee,
        platformFee: acc.platformFee + g.split.platformFee,
        handlingFee: acc.handlingFee + g.split.handlingFee,
        rainSurge: acc.rainSurge + g.split.rainSurge,
        customerTotal: acc.customerTotal + g.split.customerTotal,
        dropDistanceKm: Math.max(acc.dropDistanceKm, g.split.dropDistanceKm),
        minOrderRequired: Math.max(acc.minOrderRequired, g.split.minOrderRequired),
        codAllowed: acc.codAllowed && g.split.codAllowed,
        minOrderBlocked: acc.minOrderBlocked || g.split.minOrderBlocked,
      }),
      {
        itemSubtotal: 0,
        shopDiscount: 0,
        customerDeliveryFee: 0,
        platformFee: 0,
        handlingFee: 0,
        rainSurge: 0,
        customerTotal: 0,
        dropDistanceKm: 0,
        minOrderRequired: 0,
        codAllowed: true,
        minOrderBlocked: false,
      }
    );
    return {
      ...(shopGroups[0]?.split ||
        calculateOrderSplit({
          itemSubtotal: cartSubtotal,
          shopDiscount: 0,
          category: cartShop?.category || 'Kirana',
          dropDistanceKm,
          pickupDistanceKm: 0,
          rateCard,
        })),
      ...agg,
    };
  }, [shopGroups, cartSubtotal, cartShop?.category, dropDistanceKm, rateCard]);

  // If any shop order crosses ₹1,500 while COD is selected, automatically switch back to Online
  useEffect(() => {
    if (!split.codAllowed && paymentMode === 'COD') {
      setPaymentMode('RAZORPAY');
      setIsPaymentConfirmed(false);
    }
  }, [split.codAllowed, paymentMode]);

  const couponEval = appliedCoupon
    ? evaluateCouponDiscount(appliedCoupon, cartSubtotal, cartShop?.category)
    : null;
  const couponDiscount = couponEval?.valid ? couponEval.discount : 0;
  const appliedCouponCode = couponEval?.valid && appliedCoupon ? appliedCoupon.code : undefined;

  useEffect(() => {
    if (appliedCoupon && couponEval && !couponEval.valid) {
      setAppliedCoupon(null);
      setCouponError(couponEval.reason || 'Coupon no longer valid for this cart.');
      if (!isCodValue(paymentMode)) setIsPaymentConfirmed(false);
    }
  }, [appliedCoupon, couponEval, paymentMode]);

  function isCodValue(m: PaymentMode) {
    return m === 'COD';
  }

  const total = Math.max(1, split.customerTotal - couponDiscount);
  const isCod = paymentMode === 'COD';

  const checkoutFingerprint = useMemo(
    () =>
      [
        profile.uid,
        cartShop?.id || '',
        paymentMode,
        total,
        appliedCouponCode || '',
        ...cart.map((c) => `${buildCartItemKey(c.productId, c.variantId)}:${c.quantity}:${c.price}`),
      ].join('|'),
    [profile.uid, cartShop?.id, paymentMode, total, appliedCouponCode, cart]
  );

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(IDEMPOTENCY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { fingerprint?: string; key?: string };
        if (parsed.fingerprint === checkoutFingerprint && parsed.key) {
          idempotencyKeyRef.current = parsed.key;
          return;
        }
      }
    } catch {
      // Ignore storage failures in restricted WebViews
    }
    const freshKey = createIdempotencyKey();
    idempotencyKeyRef.current = freshKey;
    try {
      sessionStorage.setItem(
        IDEMPOTENCY_STORAGE_KEY,
        JSON.stringify({ fingerprint: checkoutFingerprint, key: freshKey })
      );
    } catch {
      // Ignore storage failures
    }
  }, [checkoutFingerprint]);

  const canSubmit =
    (isCod || isPaymentConfirmed) &&
    !submitting &&
    !isPaymentBusy &&
    shopGroups.length > 0 &&
    closedShopNames.length === 0 &&
    !split.minOrderBlocked &&
    !geofenceBlockedReason;

  if (cart.length === 0 || shopGroups.length === 0) {
    return (
      <div className="dg-fade-up mx-auto max-w-md py-16 text-center">
        <div className="dg-float mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-50 text-orange-600 shadow-sm dark:bg-orange-500/15 dark:text-orange-400">
          <ShoppingCart className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-xl font-bold text-neutral-950 dark:text-zinc-100">{t('cart.emptyTitle')}</h2>
        <p className="mt-1.5 text-sm text-neutral-600 dark:text-zinc-400">
          {t('cart.emptyDesc')}
        </p>
        <button
          type="button"
          onClick={onBrowseShops}
          className="mt-6 min-h-[48px] rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] px-6 text-sm font-bold text-white shadow-lg shadow-[#ff5a1f]/25 transition-all hover:brightness-105 active:scale-[0.97] cursor-pointer"
        >
          {t('cart.browseShops')}
        </button>
      </div>
    );
  }

  const handleModeChange = (mode: PaymentMode) => {
    if (isPaymentBusy || submitting) {
      notify('Payment is currently processing. Please wait before switching methods.', 'info');
      return;
    }
    if (mode === 'COD' && !split.codAllowed) {
      notify(
        `COD is disabled for orders of ${formatINR(COD_DISABLED_THRESHOLD)} or above. Please pay online.`,
        'error'
      );
      return;
    }
    setPaymentMode(mode);
    setRazorpayPayment(null);
    setPaymentState(mode === 'COD' ? 'CONFIRMED' : 'IDLE');
  };

  const persistOrder = async (rzp?: {
    razorpay_payment_id: string;
    razorpay_order_id?: string;
    verified: boolean;
  }) => {
    if (submittingRef.current) return;
    if (geofenceBlockedReason) {
      notify(geofenceBlockedReason, 'error');
      return;
    }
    if (closedShopNames.length > 0) {
      notify(
        `${closedShopNames.join(', ')} cannot accept new orders right now. Please remove those items or try later.`,
        'error'
      );
      return;
    }
    if (blockedMinOrderGroup) {
      notify(
        `Minimum order ${formatINR(blockedMinOrderGroup.split.minOrderRequired)} required for ${blockedMinOrderGroup.shop.name} (${blockedMinOrderGroup.distKm} km).`,
        'error'
      );
      return;
    }
    if (customerPhone.trim().length < 6) {
      notify('Please enter a valid phone number.', 'error');
      return;
    }

    const activeKey = idempotencyKeyRef.current || createIdempotencyKey();
    idempotencyKeyRef.current = activeKey;
    const formattedAddress = [
      deliveryStreetNumber.trim(),
      deliveryAddress.trim() || profile.address,
      deliveryLandmark.trim() ? `Near ${deliveryLandmark.trim()}` : '',
      deliveryPincode ? `PIN ${deliveryPincode}` : '',
    ]
      .filter(Boolean)
      .join(', ');
    const cleanNote = deliveryInstruction.trim() || undefined;

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const activeRzp = rzp || razorpayPayment || undefined;
      let primaryPlacedOrder: OrderDoc;

      if (isMultiShop) {
        const result = await createMultiShopPrepaidOrders({
          groups: shopGroups.map((g, idx) => ({
            shop: g.shop,
            items: g.items.map((c) => ({
              productId: c.productId,
              variantId: c.variantId,
              name:
                c.variantLabel && c.variantLabel !== c.unit
                  ? `${c.name} (${c.variantLabel})`
                  : c.name,
              unit: c.variantLabel || c.unit,
              price: c.price,
              quantity: c.quantity,
            })),
            // Apply coupon cleanly to the first eligible shop order so totals match exact checkout math
            couponCode: idx === 0 ? appliedCouponCode : undefined,
            couponDiscount: idx === 0 && couponDiscount > 0 ? couponDiscount : undefined,
          })),
          customerUid: profile.uid,
          customerName: customerName.trim() || profile.name,
          customerPhone: customerPhone.trim(),
          deliveryAddress: formattedAddress,
          customerStreetNumber: deliveryStreetNumber.trim(),
          customerLandmark: deliveryLandmark.trim(),
          customerPincode: normalizePincode(deliveryPincode),
          customerLat: deliveryLat,
          customerLng: deliveryLng,
          deliveryInstruction: cleanNote,
          paymentMode,
          ...(activeRzp
            ? {
                razorpay_payment_id: activeRzp.razorpay_payment_id,
                razorpay_order_id: activeRzp.razorpay_order_id,
                razorpay_verified: activeRzp.verified,
              }
            : {}),
          rateCard,
          idempotencyKey: activeKey,
        });
        primaryPlacedOrder = result.orders[0];
        try {
          sessionStorage.removeItem(IDEMPOTENCY_STORAGE_KEY);
        } catch {
          // Ignore storage failures
        }
        idempotencyKeyRef.current = null;
        setRazorpayPayment(null);
        onClearCart();
        notify(
          `${result.orders.length} linked orders placed from ${result.orders.length} shops! (${result.orders.map((o) => o.orderNumber).join(', ')})`,
          'success'
        );
        onOrderPlaced(primaryPlacedOrder);
      } else {
        const singleGroup = shopGroups[0];
        primaryPlacedOrder = await createPrepaidOrder({
          shop: singleGroup.shop,
          customerUid: profile.uid,
          customerName: customerName.trim() || profile.name,
          customerPhone: customerPhone.trim(),
          deliveryAddress: formattedAddress,
          customerStreetNumber: deliveryStreetNumber.trim(),
          customerLandmark: deliveryLandmark.trim(),
          customerPincode: normalizePincode(deliveryPincode),
          customerLat: deliveryLat,
          customerLng: deliveryLng,
          deliveryInstruction: cleanNote,
          items: singleGroup.items.map((c) => ({
            productId: c.productId,
            variantId: c.variantId,
            name:
              c.variantLabel && c.variantLabel !== c.unit
                ? `${c.name} (${c.variantLabel})`
                : c.name,
            unit: c.variantLabel || c.unit,
            price: c.price,
            quantity: c.quantity,
          })),
          couponCode: appliedCouponCode,
          couponDiscount: couponDiscount > 0 ? couponDiscount : undefined,
          paymentMode,
          ...(activeRzp
            ? {
                razorpay_payment_id: activeRzp.razorpay_payment_id,
                razorpay_order_id: activeRzp.razorpay_order_id,
                razorpay_verified: activeRzp.verified,
              }
            : {}),
          rateCard,
          idempotencyKey: activeKey,
        });
        try {
          sessionStorage.removeItem(IDEMPOTENCY_STORAGE_KEY);
        } catch {
          // Ignore storage failures
        }
        idempotencyKeyRef.current = null;
        setRazorpayPayment(null);
        onClearCart();
        notify(
          isCod
            ? `Order ${primaryPlacedOrder.orderNumber} placed with Cash on Delivery!`
            : activeRzp
              ? `Order ${primaryPlacedOrder.orderNumber} paid via Razorpay (${activeRzp.razorpay_payment_id})!`
              : `Order ${primaryPlacedOrder.orderNumber} placed & paid online!`,
          'success'
        );
        onOrderPlaced(primaryPlacedOrder);
      }
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : rzp
            ? 'Payment succeeded, but saving the order failed. Tap Place Order to retry without paying again.'
            : 'Could not place order. Please try again.',
        'error'
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleConfirmPayment = async () => {
    if (paymentLockRef.current || isPaymentBusy || submitting) {
      notify('Payment is already processing. Please do not tap twice.', 'info');
      return;
    }

    if (paymentMode === 'RAZORPAY') {
      if (geofenceBlockedReason) {
        notify(geofenceBlockedReason, 'error');
        return;
      }
      if (closedShopNames.length > 0) {
        notify(`${closedShopNames.join(', ')} is closed/offline right now.`, 'error');
        return;
      }
      if (blockedMinOrderGroup) {
        notify(
          `Minimum order ${formatINR(blockedMinOrderGroup.split.minOrderRequired)} required for ${blockedMinOrderGroup.shop.name}.`,
          'error'
        );
        return;
      }
      if (customerPhone.trim().length < 6) {
        notify('Please enter a valid phone number before paying.', 'error');
        return;
      }

      paymentLockRef.current = true;
      setPaymentState('PROCESSING');
      try {
        let authToken: string | undefined;
        try {
          authToken = user ? await user.getIdToken() : undefined;
        } catch {
          authToken = undefined;
        }

        const activeKey = idempotencyKeyRef.current || createIdempotencyKey();
        idempotencyKeyRef.current = activeKey;

        const result = await initiateLockedPayment({
          purpose: 'customer_order',
          referenceId: activeKey,
          expectedAmountInr: total,
          description: isMultiShop
            ? `Multi-shop order (${shopGroups.length} shops)`
            : `Order payment — ${shopGroups[0]?.shop.name || 'DukanGo'}`,
          receipt: activeKey,
          prefill: {
            name: customerName.trim() || profile.name,
            contact: user?.phoneNumber || customerPhone.trim(),
            email: user?.email || undefined,
          },
          notes: {
            portal: 'customer',
            shopId: shopGroups.map((g) => g.shopId).join(','),
            customerUid: profile.uid,
          },
          authToken,
        });

        if (result.status === 'success') {
          const rzpData = {
            razorpay_payment_id: result.paymentId,
            razorpay_order_id: result.orderId,
            verified: result.verified,
          };
          setRazorpayPayment(rzpData);
          setPaymentState('CONFIRMED');
          paymentLockRef.current = false;
          await persistOrder(rzpData);
          return;
        }

        if (result.status === 'cancelled') {
          setPaymentState('IDLE');
          notify('Payment cancelled. No order was placed.', 'info');
        } else {
          setPaymentState('IDLE');
          notify(result.error || 'Payment failed. Please try again.', 'error');
        }
      } catch {
        setPaymentState('IDLE');
        notify('Could not open Razorpay checkout. Please try again.', 'error');
      } finally {
        paymentLockRef.current = false;
      }
      return;
    }

    notify('All online payments must use DukanGo Secure Checkout (Razorpay).', 'error');
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || paymentLockRef.current || isPaymentBusy) {
      return;
    }
    if (!canSubmit) return;
    await persistOrder();
  };

  const handleApplyCoupon = (rawCode?: string) => {
    const code = (rawCode ?? couponInput).trim().toUpperCase();
    setCouponError(null);
    if (!code) {
      setCouponError('Enter a coupon code (e.g. REWARI50).');
      return;
    }
    const found = activeCoupons.find((c) => c.code.toUpperCase() === code);
    if (!found) {
      setAppliedCoupon(null);
      setCouponError(`Coupon "${code}" is invalid or expired.`);
      return;
    }
    const res = evaluateCouponDiscount(found, cartSubtotal, cartShop?.category);
    if (!res.valid) {
      setAppliedCoupon(null);
      setCouponError(res.reason || 'Coupon cannot be applied to this order.');
      return;
    }
    setAppliedCoupon(found);
    setCouponInput(found.code);
    if (!isCod) setIsPaymentConfirmed(false);
    notify(`Coupon ${found.code} applied! You save ${formatINR(res.discount)}.`, 'success');
  };

  return (
    <form onSubmit={handlePlaceOrder} className="dg-fade-up grid grid-cols-1 gap-6 pb-10 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-7">
        {/* Multi-Shop Single Cart Notice Banner */}
        {isMultiShop && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs sm:text-sm font-bold text-amber-950 dark:border-amber-600/60 dark:bg-amber-950/40 dark:text-amber-200">
            You have {shopGroups.length} orders from {shopGroups.length} different shops — delivery fees for {shopGroups.length} separate orders apply.
          </div>
        )}

        {serviceUnavailableReason && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
            {serviceUnavailableReason}
          </div>
        )}

        {/* Grouped Cart Cards — one card per shop */}
        {shopGroups.map((group, gIdx) => {
          const gOpen = isShopEffectivelyOpen(group.shop);
          const gPaused = isShopAutoPaused(group.shop);
          return (
            <div
              key={group.shopId}
              className="rounded-3xl border border-neutral-200 bg-white/95 backdrop-blur-md p-5 shadow-sm sm:p-6 dark:border-white/10 dark:bg-[#161b19]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isMultiShop && (
                      <span className="rounded-md bg-orange-100 dark:bg-orange-950/60 px-1.5 py-0.5 text-[10px] font-extrabold text-orange-800 dark:text-orange-300">
                        Order {gIdx + 1} of {shopGroups.length}
                      </span>
                    )}
                    <p className="text-xs font-semibold text-orange-700 dark:text-orange-400">
                      {getCategoryLabel(t, group.shop.category)}
                    </p>
                  </div>
                  <h2 className="mt-0.5 text-xl font-extrabold text-neutral-950 dark:text-white">
                    {group.shop.name}
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-zinc-400">
                    {group.shop.address} · {group.split.dropDistanceKm} km · {group.shop.etaMinutes || '20–30 min'} · Delivery {formatINR(group.split.customerDeliveryFee)}
                  </p>
                </div>
                {gIdx === 0 && (
                  <button
                    type="button"
                    disabled={submitting || isPaymentBusy}
                    onClick={onClearCart}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-neutral-500 hover:bg-neutral-100 hover:text-rose-700 disabled:opacity-45 disabled:cursor-not-allowed dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-rose-400 cursor-pointer"
                  >
                    <span>{t('common.clear')}</span>
                  </button>
                )}
              </div>
              {!gOpen && (
                <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
                  {gPaused
                    ? `${group.shop.name} is temporarily offline. Remove these items or try again shortly.`
                    : t('cart.shopClosedBanner')}
                </div>
              )}

              <ul className="mt-4 divide-y divide-neutral-100 dark:divide-white/10">
                {group.items.map((item) => {
                  const cartKey = buildCartItemKey(item.productId, item.variantId);
                  const showMrp = typeof item.mrp === 'number' && item.mrp > item.price;
                  return (
                    <li key={cartKey} className="flex items-center justify-between gap-2 sm:gap-3 py-3.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm font-semibold text-neutral-950 dark:text-zinc-100 truncate">
                            {item.name}
                          </p>
                          {item.variantLabel && (
                            <span className="rounded-md bg-neutral-100 px-1.5 py-0.5 text-[10px] font-bold text-neutral-700 dark:bg-white/10 dark:text-zinc-200">
                              {item.variantLabel}
                            </span>
                          )}
                        </div>
                        {(item.vehicleType || item.partGroup || item.compatibleModels) && (
                          <div className="mt-1">
                            <SparePartBadge product={item} compact />
                          </div>
                        )}
                        <p className="text-xs text-neutral-500 dark:text-zinc-400 font-mono tabular-nums">
                          {formatINR(item.price)}
                          {showMrp && (
                            <span className="ml-1.5 text-neutral-400 dark:text-zinc-500 line-through">
                              {formatINR(item.mrp!)}
                            </span>
                          )}
                          {!item.variantLabel ? ` · ${item.unit}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                        <div className="flex items-center rounded-xl border border-neutral-200 bg-neutral-50 dark:border-white/15 dark:bg-zinc-900">
                          <button
                            type="button"
                            disabled={submitting || isPaymentBusy}
                            onClick={() => {
                              if (!isCod) setIsPaymentConfirmed(false);
                              onUpdateQty(cartKey, -1);
                            }}
                            className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center text-neutral-800 hover:bg-neutral-200 disabled:opacity-40 disabled:cursor-not-allowed dark:text-zinc-200 dark:hover:bg-white/10 rounded-l-xl font-bold cursor-pointer"
                            aria-label={`Decrease ${item.name}`}
                          >
                            −
                          </button>
                          <span className="w-6 sm:w-7 text-center font-mono text-sm font-bold text-neutral-950 dark:text-white tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={submitting || isPaymentBusy}
                            onClick={() => {
                              if (!isCod) setIsPaymentConfirmed(false);
                              onUpdateQty(cartKey, 1);
                            }}
                            className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center text-neutral-800 hover:bg-neutral-200 disabled:opacity-40 disabled:cursor-not-allowed dark:text-zinc-200 dark:hover:bg-white/10 rounded-r-xl font-bold cursor-pointer"
                            aria-label={`Increase ${item.name}`}
                          >
                            +
                          </button>
                        </div>
                        <span className="w-14 sm:w-16 text-right font-mono text-xs sm:text-sm font-bold text-neutral-950 dark:text-white tabular-nums">
                          {formatINR(item.price * item.quantity)}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}

        <div className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6 dark:border-white/10 dark:bg-[#161b19]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-neutral-950 dark:text-white">{t('checkout.deliveryDetails')}</h3>
            <span className="font-mono text-[10px] font-semibold text-neutral-500 dark:text-zinc-400 tabular-nums">
              {deliveryLat.toFixed(5)}, {deliveryLng.toFixed(5)}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={locatingGps || submitting || isPaymentBusy}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-neutral-50 text-xs font-bold text-neutral-800 hover:bg-neutral-100 disabled:opacity-50 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-white/10 cursor-pointer"
            >
              {locatingGps ? (
                <Loader2 className="h-4 w-4 animate-spin text-orange-600" />
              ) : (
                <LocateFixed className="h-4 w-4 text-orange-600 dark:text-orange-400" />
              )}
              <span>{locatingGps ? 'Detecting Location...' : 'Use Current Location'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMapPickerOpen(true)}
              disabled={submitting || isPaymentBusy}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-orange-300 bg-orange-50 text-xs font-bold text-orange-700 hover:bg-orange-100 disabled:opacity-50 dark:border-orange-500/40 dark:bg-orange-500/15 dark:text-orange-300 cursor-pointer"
            >
              <MapPin className="h-4 w-4" />
              <span>Adjust Pin on Map</span>
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-neutral-600 dark:text-zinc-400">{t('checkout.fullName')}</span>
              <input
                type="text"
                required
                maxLength={100}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-orange-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-neutral-600 dark:text-zinc-400">{t('checkout.phoneNumber')}</span>
              <input
                type="tel"
                required
                minLength={6}
                maxLength={24}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-orange-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-neutral-600 dark:text-zinc-400">House No. / गली नंबर</span>
              <input
                type="text"
                maxLength={120}
                value={deliveryStreetNumber}
                onChange={(e) => setDeliveryStreetNumber(e.target.value)}
                placeholder="e.g. H.No. 14, Gali No. 2"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-orange-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-neutral-600 dark:text-zinc-400">Landmark</span>
              <input
                type="text"
                maxLength={160}
                value={deliveryLandmark}
                onChange={(e) => setDeliveryLandmark(e.target.value)}
                placeholder="Near temple / school / chowk"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-orange-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-neutral-600 dark:text-zinc-400">State</span>
              <select
                value={deliveryState}
                onChange={(e) => setDeliveryState(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-neutral-600 dark:text-zinc-400">District</span>
              <input
                type="text"
                maxLength={80}
                value={deliveryDistrict}
                onChange={(e) => setDeliveryDistrict(e.target.value)}
                placeholder="e.g. Rewari"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-neutral-600 dark:text-zinc-400">City</span>
              <input
                type="text"
                maxLength={80}
                value={deliveryCity}
                onChange={(e) => setDeliveryCity(e.target.value)}
                placeholder="e.g. Rewari"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-neutral-600 dark:text-zinc-400">6-Digit Pincode</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={deliveryPincode}
                onChange={(e) => setDeliveryPincode(normalizePincode(e.target.value))}
                placeholder="e.g. 123401"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 font-mono text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-neutral-600 dark:text-zinc-400">
                {t('checkout.deliveryAddress')} ({[deliveryCity, deliveryDistrict, deliveryState, deliveryPincode].filter(Boolean).join(', ') || 'India'})
              </span>
              <textarea
                rows={2}
                required
                minLength={3}
                maxLength={300}
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-orange-500"
              />
            </label>
          </div>

          {/* Quick Delivery Instruction Chips */}
          <div className="mt-4 border-t border-neutral-100 dark:border-white/10 pt-4">
            <p className="text-xs font-bold text-neutral-800 dark:text-zinc-200">
              Delivery Instructions (optional)
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {DELIVERY_INSTRUCTION_CHIPS.map((chip) => {
                const selected = deliveryInstruction === chip;
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setDeliveryInstruction((prev) => (prev === chip ? '' : chip))}
                    className={`min-h-[36px] rounded-xl border px-3 text-xs font-bold transition cursor-pointer ${
                      selected
                        ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                        : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-white/10'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-5 lg:col-span-5">
        <div className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6 dark:border-white/10 dark:bg-[#161b19]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-neutral-950 dark:text-white">{t('checkout.paymentMethod')}</h3>
              <p className="mt-0.5 text-xs text-neutral-600 dark:text-zinc-400">
                Shop bill &amp; delivery charges are itemized separately on your receipt.
              </p>
            </div>
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
              {t('checkout.exactSplit')}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            {(
              [
                { id: 'RAZORPAY', label: 'Razorpay', sub: 'Locked UPI · Card · Bank', icon: CreditCard, disabled: false },
                {
                  id: 'COD',
                  label: t('checkout.cod'),
                  sub: split.codAllowed ? t('checkout.payOnDrop') : 'Online ≥₹1.5k',
                  icon: Banknote,
                  disabled: !split.codAllowed,
                },
              ] as const
            ).map(({ id, label, sub, icon: Icon, disabled }) => {
              const selected = paymentMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={disabled || isPaymentBusy || submitting}
                  onClick={() => handleModeChange(id)}
                  className={`flex min-h-[60px] flex-col justify-center rounded-2xl border px-2.5 py-2 text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    selected
                      ? 'border-neutral-950 bg-neutral-950 text-white dark:border-orange-500 dark:bg-orange-600'
                      : 'border-neutral-200 bg-white text-neutral-900 hover:bg-neutral-50 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        selected ? 'text-orange-400 dark:text-white' : 'text-neutral-600 dark:text-zinc-400'
                      }`}
                    />
                    <span className="text-xs font-bold">{label}</span>
                  </div>
                  <p
                    className={`mt-0.5 text-[10px] truncate ${
                      selected ? 'text-neutral-300 dark:text-orange-100' : 'text-neutral-500 dark:text-zinc-400'
                    }`}
                  >
                    {sub}
                  </p>
                </button>
              );
            })}
          </div>

          {!split.codAllowed && (
            <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
              Online Payment required: Cash on Delivery is disabled for orders with item subtotal of{' '}
              {formatINR(COD_DISABLED_THRESHOLD)} or above.
            </p>
          )}

          {paymentMode === 'RAZORPAY' && (
            <div className="mt-4 rounded-2xl border border-orange-200 bg-orange-50/70 p-3.5 text-xs text-neutral-800 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-zinc-200">
              <p className="font-bold text-neutral-950 dark:text-white">DukanGo Secure Checkout (Razorpay)</p>
              <p className="mt-0.5 text-neutral-600 dark:text-zinc-300">
                Pay {formatINR(total)} securely with UPI, Debit/Credit Cards, Wallets, or Netbanking. Your payment ID is saved straight to your order.
              </p>
            </div>
          )}

          {(paymentMode === 'UPI' || paymentMode === 'QR') && (
            <div className="mt-4 rounded-2xl border border-orange-200 bg-orange-50/70 p-3.5 text-xs text-neutral-800 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-zinc-200">
              <p className="font-bold text-neutral-950 dark:text-white">Amount-Locked Online Payment</p>
              <p className="mt-0.5 text-neutral-600 dark:text-zinc-300">
                Direct manual UPI links are disabled to prevent amount tampering. Please select <strong>Razorpay</strong> to pay exact locked {formatINR(total)}.
              </p>
            </div>
          )}

          {paymentMode === 'COD' && (
            <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200">
              <p className="font-bold">Cash on Delivery Selected</p>
              <p className="mt-0.5 text-emerald-800 dark:text-emerald-300">
                Pay exact {formatINR(total)} when your order arrives &amp; share the 4-digit Drop OTP with the rider.
              </p>
            </div>
          )}

          {!isCod && (
            <div className="mt-4 border-t border-neutral-100 dark:border-white/10 pt-4">
              {isPaymentConfirmed ? (
                <div className="dg-pop flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold">Paid (Prepaid)</p>
                      <p className="text-xs text-emerald-800 dark:text-emerald-300 truncate">
                        {formatINR(total)} confirmed via {paymentMode}
                        {razorpayPayment ? ` · ${razorpayPayment.razorpay_payment_id}` : ''}
                      </p>
                    </div>
                  </div>
                  {!razorpayPayment && (
                    <button
                      type="button"
                      disabled={submitting || isPaymentBusy}
                      onClick={() => setIsPaymentConfirmed(false)}
                      className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 underline disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shrink-0"
                    >
                      Change
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isPaymentBusy || submitting}
                  onClick={() => void handleConfirmPayment()}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-neutral-950 bg-white text-sm font-bold text-neutral-950 transition-all hover:bg-neutral-950 hover:text-white active:scale-[0.97] disabled:opacity-60 disabled:cursor-not-allowed dark:border-white/25 dark:bg-zinc-900 dark:text-white dark:hover:bg-white dark:hover:text-neutral-950 cursor-pointer"
                >
                  {isPaymentBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    {isPaymentBusy
                      ? 'Processing Payment...'
                      : paymentMode === 'RAZORPAY'
                        ? `Pay ${formatINR(total)} with Razorpay`
                        : paymentMode === 'UPI'
                          ? `Confirm ${formatINR(total)} Paid via UPI`
                          : `Mark ${formatINR(total)} Paid via QR`}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Apply Coupon Card */}
        <div className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6 space-y-3 dark:border-white/10 dark:bg-[#161b19]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-2 text-base font-bold text-neutral-950 dark:text-white">
              <Ticket className="h-4 w-4 text-orange-600 dark:text-orange-400" />
              {t('checkout.applyCoupon')}
            </h3>
            {appliedCouponCode && (
              <button
                type="button"
                onClick={() => {
                  setAppliedCoupon(null);
                  setCouponError(null);
                  if (!isCod) setIsPaymentConfirmed(false);
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 dark:text-rose-400 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" /> {t('common.remove')}
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={couponInput}
              onChange={(e) => {
                setCouponInput(e.target.value.toUpperCase());
                setCouponError(null);
              }}
              placeholder="e.g. REWARI50"
              maxLength={32}
              className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-neutral-300 bg-white px-3.5 font-mono text-sm uppercase text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-orange-500"
            />
            <button
              type="button"
              onClick={() => handleApplyCoupon()}
              className="min-h-[42px] shrink-0 rounded-xl bg-neutral-950 px-4 text-xs font-bold text-white hover:bg-neutral-800 dark:bg-orange-600 dark:hover:bg-orange-500 cursor-pointer"
            >
              {t('common.apply')}
            </button>
          </div>

          {couponError && (
            <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">{couponError}</p>
          )}
          {appliedCouponCode && couponDiscount > 0 && (
            <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
              {appliedCouponCode} applied — saving {formatINR(couponDiscount)} on this order!
            </p>
          )}

          {activeCoupons.length > 0 && !appliedCouponCode && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {activeCoupons.slice(0, 4).map((c) => {
                const label =
                  c.discountType === 'PERCENT'
                    ? `${c.code} (${c.discountValue}% OFF)`
                    : `${c.code} (₹${c.discountValue} OFF)`;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleApplyCoupon(c.code)}
                    className="rounded-lg border border-dashed border-orange-300 bg-orange-50 px-2.5 py-1 font-mono text-[11px] font-bold text-orange-800 hover:bg-orange-100 dark:border-orange-500/40 dark:bg-orange-500/10 dark:text-orange-300 dark:hover:bg-orange-500/20 cursor-pointer"
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Itemized Customer Receipt — Strict Payment Split */}
        <div className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6 dark:border-white/10 dark:bg-[#161b19]">
          <h3 className="text-base font-bold text-neutral-950 dark:text-white">{t('checkout.billDetails')}</h3>
          <div className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between text-neutral-700 dark:text-zinc-300">
              <span>{t('checkout.itemSubtotal')}</span>
              <span className="font-mono font-semibold tabular-nums">{formatINR(split.itemSubtotal)}</span>
            </div>
            {split.shopDiscount > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                <span>{t('checkout.shopDiscount')}</span>
                <span className="font-mono tabular-nums">−{formatINR(split.shopDiscount)}</span>
              </div>
            )}
            {appliedCouponCode && couponDiscount > 0 && (
              <div className="flex justify-between font-semibold text-emerald-700 dark:text-emerald-400">
                <span>Coupon ({appliedCouponCode})</span>
                <span className="font-mono tabular-nums">−{formatINR(couponDiscount)}</span>
              </div>
            )}
            {isMultiShop ? (
              <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-xs dark:border-amber-700/50 dark:bg-amber-950/30">
                <p className="font-bold text-amber-900 dark:text-amber-200">
                  Separate Delivery Fees ({shopGroups.length} orders)
                </p>
                {shopGroups.map((g) => (
                  <div
                    key={g.shopId}
                    className="flex justify-between text-neutral-700 dark:text-zinc-300"
                  >
                    <span className="truncate pr-2">
                      {g.shop.name} ({g.split.dropDistanceKm} km)
                    </span>
                    <span className="font-mono font-semibold tabular-nums shrink-0">
                      {formatINR(g.split.customerDeliveryFee)}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between border-t border-amber-200/80 pt-1.5 font-bold text-neutral-900 dark:border-amber-700/40 dark:text-white">
                  <span>Total Delivery Fees</span>
                  <span className="font-mono tabular-nums">
                    {formatINR(split.customerDeliveryFee)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex justify-between text-neutral-600 dark:text-zinc-400">
                <span>{t('checkout.deliveryFee')} ({split.dropDistanceKm} km)</span>
                <span className="font-mono tabular-nums">{formatINR(split.customerDeliveryFee)}</span>
              </div>
            )}
            <div className="flex justify-between text-neutral-600 dark:text-zinc-400">
              <span>{t('checkout.platformFee')}</span>
              <span className="font-mono tabular-nums">{formatINR(split.platformFee)}</span>
            </div>
            <div className="flex justify-between text-neutral-600 dark:text-zinc-400">
              <span>{t('checkout.handlingFee')}</span>
              <span className="font-mono tabular-nums">
                {split.handlingFee === 0 ? '₹0' : formatINR(split.handlingFee)}
              </span>
            </div>
            {split.rainSurge > 0 && (
              <div className="flex justify-between text-sky-700 dark:text-sky-400 font-semibold">
                <span className="inline-flex items-center gap-1">
                  <CloudRain className="h-3.5 w-3.5" /> {t('checkout.rainSurge')}
                </span>
                <span className="font-mono tabular-nums">{formatINR(split.rainSurge)}</span>
              </div>
            )}
            {split.minOrderBlocked && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
                Add {formatINR(split.minOrderRequired - split.itemSubtotal)} more items — minimum order for &gt;{rateCard.deliveryTier2MaxKm || 5} km delivery is {formatINR(split.minOrderRequired)}.
              </p>
            )}
            <div className="flex justify-between border-t border-neutral-200 dark:border-white/10 pt-3 text-lg font-extrabold text-neutral-950 dark:text-white">
              <span>{isCod ? t('checkout.totalPayable') : t('checkout.totalPaid')}</span>
              <span className="font-mono tabular-nums">{formatINR(total)}</span>
            </div>
          </div>

          {geofenceBlockedReason && (
            <p className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-200">
              {geofenceBlockedReason}
            </p>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] px-3 text-sm font-bold text-white shadow-lg shadow-[#ff5a1f]/25 transition-all hover:brightness-105 active:scale-[0.97] disabled:from-neutral-200 disabled:to-neutral-200 disabled:text-neutral-500 disabled:shadow-none disabled:cursor-not-allowed dark:disabled:from-white/10 dark:disabled:to-white/10 dark:disabled:text-zinc-500 cursor-pointer"
          >
            {(submitting || isPaymentBusy) && <Loader2 className="h-4 w-4 animate-spin shrink-0" />}
            <span>
              {geofenceBlockedReason
                ? AREA_UNAVAILABLE_MSG
                : closedShopNames.length > 0
                  ? t('common.closed')
                  : split.minOrderBlocked
                    ? `Min Order ${formatINR(split.minOrderRequired)}`
                    : isPaymentBusy
                      ? 'Processing Payment...'
                      : submitting
                        ? t('checkout.placingOrder')
                        : isCod
                          ? `${isMultiShop ? `Place ${shopGroups.length} Orders (COD)` : t('checkout.placeOrderCod')} · ${formatINR(total)}`
                          : isPaymentConfirmed
                            ? `${isMultiShop ? `Place ${shopGroups.length} Orders (Prepaid)` : t('checkout.placeOrderPrepaid')} · ${formatINR(total)}`
                            : t('checkout.completePrepaidFirst')}
            </span>
          </button>
          <p className="mt-2.5 text-center text-xs text-neutral-500 dark:text-zinc-400">
            {t('checkout.otpHelper')}
          </p>
        </div>
      </div>

      <LocationPickerModal
        open={mapPickerOpen}
        initialLat={deliveryLat}
        initialLng={deliveryLng}
        initialAddress={deliveryAddress}
        title="Pin Exact Delivery Location"
        subtitle="Drag the pin to your exact doorstep for accurate rider delivery."
        onConfirm={(loc) => {
          setDeliveryLat(Number(loc.lat.toFixed(6)));
          setDeliveryLng(Number(loc.lng.toFixed(6)));
          if (loc.address) setDeliveryAddress(loc.address);
          if (loc.state) setDeliveryState(loc.state);
          if (loc.district) setDeliveryDistrict(loc.district);
          if (loc.city) setDeliveryCity(loc.city);
          if (loc.pincode) setDeliveryPincode(loc.pincode);
          if (loc.streetNumber) setDeliveryStreetNumber((prev) => prev || loc.streetNumber || '');
          setMapPickerOpen(false);
          notify('Exact delivery pin updated!', 'success');
        }}
        onClose={() => setMapPickerOpen(false)}
      />
    </form>
  );
};
