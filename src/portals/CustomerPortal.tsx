import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  ArrowLeft,
  Bike,
  Calendar,
  Home,
  LifeBuoy,
  Loader2,
  LocateFixed,
  LogOut,
  MapPin,
  Minus,
  Package,
  Pill,
  Plus,
  Search,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  User,
  X,
} from 'lucide-react';
import { CATEGORY_IMAGES, REWARI_DEFAULT_COORDS } from '../constants/categories';
import { parseSparePartMeta, stripSparePartTagFromDescription } from '../utils/accountHelpers';
import { SparePartBadge } from '../components/partner/SparePartBadge';
import {
  buildCartItemKey,
  calcPerUnitRate,
  getProductVariants,
  getVariantDiscountPct,
  MAIN_CATEGORIES,
} from '../constants/catalogTree';
import { IS_PACKAGED_APK } from '../config/appRelease';
import { ThemeToggleButton } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../firebase/AuthContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useLanguage } from '../i18n/LanguageContext';
import { getCategoryLabel } from '../i18n/translations';
import { LanguageSelector } from '../components/LanguageSelector';
import {
  DEFAULT_PAGE_SIZE,
  fetchProductsPage,
  getCustomerProfile,
  logMissedSearch,
  saveCustomerProfile,
  subscribeActiveCoupons,
  subscribeAllProducts,
  subscribeApprovedRiders,
  subscribeApprovedShops,
  subscribeCustomerOrders,
  subscribeMySupportTickets,
  subscribeRateCard,
  subscribeServiceCities,
  syncCustomerCartSnapshot,
} from '../firebase/firestoreService';
import { CartItem, MainShopCategory, ProductVariant, RateCardConfig, ShopCategory } from '../types/domain';
import {
  CouponDoc,
  CustomerProfileDoc,
  OrderDoc,
  ProductDoc,
  RiderDoc,
  ServiceCityDoc,
  ShopDoc,
  SupportTicketDoc,
} from '../types/firebase';
import { DEFAULT_MASTER_RATE_CARD } from '../utils/distanceFee';
import { calcDistanceKm, formatINR, formatJoinedDate, sanitizeUrl, sendLocalNotification } from '../utils/format';
import { isShopAutoPaused, isShopEffectivelyOpen } from '../utils/orderHelpers';
import { rankAndGroupProducts, scoreCatalogItemMatch } from '../utils/catalogSearch';
import {
  buildServiceCityKey,
  DEFAULT_CITY,
  DEFAULT_STATE,
  evaluateCityAvailability,
  INDIAN_STATES,
  inferStateCity,
  isPointInServiceCity,
  normalizeDistrictName,
  normalizePincode,
  reverseGeocodeWithRegion,
} from '../utils/location';
import { PhoneOtpLoginCard } from '../components/auth/PhoneOtpLoginCard';
import { CameraPhotoCapture } from '../components/media/CameraPhotoCapture';
import { CustomerCategoryView } from '../components/customer/CustomerCategoryView';
import { CustomerCheckout } from '../components/customer/CustomerCheckout';
import { OrderTrackingView } from '../components/customer/OrderTrackingView';
import { ProductDetailSheet } from '../components/customer/ProductDetailSheet';
import { DukanGoLogo } from '../components/DukanGoLogo';
import { PortalSkeleton } from '../components/PortalSkeleton';
import { OrderCardSkeletonList, ShopCardSkeletonGrid } from '../components/Skeleton';
import { LocationPickerModal } from '../components/LocationPickerModal';
import { openPolicyPage } from '../components/PolicyLinksRow';
import { POLICY_LIST, POLICY_META } from '../pages/PoliciesPage';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { HelpChatbotPanel } from '../components/support/HelpChatbotPanel';

const COMPACT_CATEGORIES: { id: ShopCategory | 'All'; label: string }[] = [
  { id: 'All', label: 'All' },
  { id: 'Kirana', label: 'Kirana' },
  { id: 'Garments', label: 'Garments' },
  { id: 'Handloom', label: 'Handloom' },
  { id: 'Medical', label: 'Medical' },
  { id: 'Food', label: 'Food' },
  { id: 'General Store', label: 'General' },
];

type CustomerTab = 'shops' | 'search' | 'cart' | 'orders' | 'profile';

export const CustomerPortal: React.FC = () => {
  const { user, authReady, signOutUser } = useAuth();
  const { notify } = useToast();
  const { t } = useLanguage();

  const [profileLoading, setProfileLoading] = useState(false);
  const [profile, setProfile] = useState<CustomerProfileDoc | null>(null);
  const [needsRegistration, setNeedsRegistration] = useState(false);

  // Registration / Edit profile form fields
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formPhotoUrl, setFormPhotoUrl] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formStreetNumber, setFormStreetNumber] = useState('');
  const [formLandmark, setFormLandmark] = useState('');
  const [formPincode, setFormPincode] = useState('');
  const [formState, setFormState] = useState(DEFAULT_STATE);
  const [formDistrict, setFormDistrict] = useState('');
  const [formCity, setFormCity] = useState(DEFAULT_CITY);
  const [formLat, setFormLat] = useState(REWARI_DEFAULT_COORDS.lat);
  const [formLng, setFormLng] = useState(REWARI_DEFAULT_COORDS.lng);
  const [savingProfile, setSavingProfile] = useState(false);
  const [locating, setLocating] = useState(false);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const autoGpsAttemptedRef = React.useRef(false);
  const prevOrderStatusRef = React.useRef<Record<string, string>>({});
  const ordersInitRef = React.useRef(false);
  const loggedMissedQueriesRef = React.useRef<Set<string>>(new Set());

  // Live Firestore collections
  const [shops, setShops] = useState<ShopDoc[]>([]);
  const [shopsLoading, setShopsLoading] = useState(true);
  const [approvedRiders, setApprovedRiders] = useState<RiderDoc[]>([]);
  const [serviceCities, setServiceCities] = useState<ServiceCityDoc[]>([]);
  const [liveProducts, setLiveProducts] = useState<ProductDoc[]>([]);
  const [extraProducts, setExtraProducts] = useState<ProductDoc[]>([]);
  const [productsLastDoc, setProductsLastDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [productsHasMore, setProductsHasMore] = useState(false);
  const [loadingMoreProducts, setLoadingMoreProducts] = useState(false);
  const products = useMemo(() => {
    if (extraProducts.length === 0) return liveProducts;
    const map = new Map<string, ProductDoc>();
    for (const p of liveProducts) map.set(p.id, p);
    for (const p of extraProducts) {
      if (!map.has(p.id)) map.set(p.id, p);
    }
    return Array.from(map.values());
  }, [liveProducts, extraProducts]);
  const [orders, setOrders] = useState<OrderDoc[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [activeCoupons, setActiveCoupons] = useState<CouponDoc[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicketDoc[]>([]);
  const [rateCard, setRateCard] = useState<RateCardConfig>(DEFAULT_MASTER_RATE_CARD);

  // UI state
  const [tab, setTab] = useState<CustomerTab>('shops');
  const [selectedCategory, setSelectedCategory] = useState<ShopCategory | 'All'>('All');
  const [selectedMainCategory, setSelectedMainCategory] = useState<MainShopCategory | null>(null);
  const [selectedSubCategory, setSelectedSubCategory] = useState<string>('ALL');
  const [seeAllCategoriesOpen, setSeeAllCategoriesOpen] = useState(false);
  const [detailProduct, setDetailProduct] = useState<ProductDoc | null>(null);
  const [highlightedProductId, setHighlightedProductId] = useState<string | null>(null);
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
  const [helpOpen, setHelpOpen] = useState(false);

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
          const region = inferStateCity({
            state: existing.state,
            city: existing.city,
            address: existing.address,
            lat: existing.lat,
            lng: existing.lng,
          });
          setProfile(existing);
          setNeedsRegistration(false);
          setFormName(existing.name);
          setFormEmail(existing.email || user.email || '');
          setFormPhone(existing.phone || user.phoneNumber || '');
          setFormPhotoUrl(existing.photoUrl || user.photoURL || '');
          setFormAddress(existing.address);
          setFormStreetNumber(existing.streetNumber || '');
          setFormLandmark(existing.landmark || '');
          setFormPincode(existing.pincode || '');
          setFormState(region.state);
          setFormDistrict(existing.district || '');
          setFormCity(region.city);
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
          setFormStreetNumber('');
          setFormLandmark('');
          setFormPincode('');
          setFormState(DEFAULT_STATE);
          setFormDistrict('');
          setFormCity(DEFAULT_CITY);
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

    setShopsLoading(true);
    setOrdersLoading(true);
    const u1 = subscribeApprovedShops((list) => {
      setShops(list);
      setShopsLoading(false);
    });
    setExtraProducts([]);
    const u2 = subscribeAllProducts(
      setLiveProducts,
      undefined,
      (meta) => {
        setProductsLastDoc((prev) => prev || meta.lastDoc);
        if (meta.hasMore) setProductsHasMore(true);
      },
      DEFAULT_PAGE_SIZE
    );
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
      setOrdersLoading(false);
      setActiveOrderId((prev) => prev || list[0]?.id || null);
    });
    const u4 = subscribeRateCard(setRateCard);
    const u5 = subscribeActiveCoupons(setActiveCoupons);
    const u6 = subscribeMySupportTickets(authUid, setSupportTickets);
    const u7 = subscribeApprovedRiders(setApprovedRiders);
    const u8 = subscribeServiceCities(setServiceCities);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
      u7();
      u8();
    };
  }, [authReady, authUid, profileUid]);

  const handleLoadMoreProducts = async () => {
    if (loadingMoreProducts || !productsHasMore || !productsLastDoc) return;
    setLoadingMoreProducts(true);
    try {
      const page = await fetchProductsPage(DEFAULT_PAGE_SIZE, productsLastDoc);
      setExtraProducts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const next = [...prev];
        for (const item of page.items) {
          if (!seen.has(item.id)) next.push(item);
        }
        return next;
      });
      setProductsLastDoc(page.lastDoc);
      setProductsHasMore(page.hasMore);
    } catch {
      notify('Could not load more products right now.', 'error');
    } finally {
      setLoadingMoreProducts(false);
    }
  };

  const applyDetectedGps = (lat: number, lng: number, successMsg: string) => {
    const fixedLat = Number(lat.toFixed(6));
    const fixedLng = Number(lng.toFixed(6));
    setFormLat(fixedLat);
    setFormLng(fixedLng);
    setLocating(false);
    notify(successMsg, 'success');
    void reverseGeocodeWithRegion(fixedLat, fixedLng).then((region) => {
      if (region.state) setFormState(region.state);
      if (region.district) setFormDistrict(region.district);
      if (region.city) setFormCity(region.city);
      if (region.pincode) setFormPincode(region.pincode);
      if (region.streetNumber) setFormStreetNumber((prev) => prev || region.streetNumber || '');
      if (region.address && !formAddress.trim()) setFormAddress(region.address);
    });
  };

  const handleCaptureLocation = () => {
    if (!navigator.geolocation) {
      notify('GPS not supported on this device. Opening map picker.', 'info');
      setMapPickerOpen(true);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        applyDetectedGps(pos.coords.latitude, pos.coords.longitude, 'Current GPS location captured!');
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
        applyDetectedGps(pos.coords.latitude, pos.coords.longitude, 'Location auto-detected!');
      },
      () => {
        setLocating(false);
        notify('Auto-location off. Tap "Pick on Map" to pin your exact doorstep.', 'info');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
          address: formAddress.trim() || [formCity, formState].filter(Boolean).join(', ') || 'India',
          streetNumber: formStreetNumber.trim(),
          landmark: formLandmark,
          pincode: normalizePincode(formPincode),
          state: formState,
          district: normalizeDistrictName(formDistrict),
          city: formCity,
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

  const customerRegion = useMemo(() => {
    if (!profile) return { state: DEFAULT_STATE, city: DEFAULT_CITY };
    return inferStateCity({
      state: profile.state,
      city: profile.city,
      address: profile.address,
      lat: profile.lat,
      lng: profile.lng,
    });
  }, [profile]);

  const customerCityKey = useMemo(
    () => buildServiceCityKey(customerRegion.state, customerRegion.city),
    [customerRegion]
  );

  // Strict "Shopkeeper + Rider" live city availability check
  const cityAvailability = useMemo(() => {
    const approvedShopsInCity = shops.filter((s) => {
      const r = inferStateCity({ state: s.state, city: s.city, address: s.address, lat: s.lat, lng: s.lng });
      return buildServiceCityKey(r.state, r.city) === customerCityKey;
    }).length;
    const approvedRidersInCity = approvedRiders.filter((ri) => {
      const r = inferStateCity({ state: ri.state, city: ri.city, address: ri.area, lat: ri.lat, lng: ri.lng });
      return buildServiceCityKey(r.state, r.city) === customerCityKey;
    }).length;
    const override = serviceCities.find((sc) => sc.key === customerCityKey);
    const adminActive = override ? (override.isActive ?? override.isServiceActive) !== false : true;
    return evaluateCityAvailability({
      state: customerRegion.state,
      city: customerRegion.city,
      approvedShops: approvedShopsInCity,
      approvedRiders: approvedRidersInCity,
      adminServiceActive: adminActive,
    });
  }, [shops, approvedRiders, serviceCities, customerCityKey, customerRegion]);

  const serviceUnavailableReason = useMemo(() => {
    if (serviceCities.length > 0 && profile) {
      const matched = serviceCities.find((sc) => sc.key === customerCityKey);
      if (matched) {
        const isActive = matched.isActive ?? matched.isServiceActive;
        if (!isActive) return 'Abhi aapke area mein delivery uplabdh nahi hai.';
        const hasBoundary =
          (matched.boundaryPoints && matched.boundaryPoints.length >= 3) ||
          (matched.pincodes && matched.pincodes.length > 0);
        if (
          hasBoundary &&
          !isPointInServiceCity({
            lat: profile.lat,
            lng: profile.lng,
            pincode: profile.pincode,
            serviceCity: matched,
          })
        ) {
          return 'Abhi aapke area mein delivery uplabdh nahi hai.';
        }
      }
    }
    if (cityAvailability.isLive) return null;
    return 'Abhi aapke area mein delivery uplabdh nahi hai.';
  }, [cityAvailability, serviceCities, profile, customerCityKey]);

  const isShopPromoted = (s: ShopDoc) =>
    Boolean(s.isPromoted || s.isFeatured || s.subscriptionActive);

  // Smart Shop Ranking: (1) Promoted/Featured/Subscribed FIRST -> (2) Rating DESC -> (3) Nearest distance
  const shopsWithDistance = useMemo(() => {
    const custPt = profile ? { lat: profile.lat, lng: profile.lng } : REWARI_DEFAULT_COORDS;
    return shops
      .map((s) => ({
        ...s,
        distanceKm: calcDistanceKm(custPt, { lat: s.lat, lng: s.lng }),
      }))
      .sort((a, b) => {
        const promoDiff = (isShopPromoted(b) ? 1 : 0) - (isShopPromoted(a) ? 1 : 0);
        if (promoDiff !== 0) return promoDiff;
        const ratingDiff = (b.rating ?? 4.8) - (a.rating ?? 4.8);
        if (Math.abs(ratingDiff) > 0.01) return ratingDiff;
        return a.distanceKm - b.distanceKm;
      });
  }, [shops, profile]);

  const recommendedShops = useMemo(() => shopsWithDistance.slice(0, 8), [shopsWithDistance]);

  const approvedShopIds = useMemo(() => new Set(shops.map((s) => s.id)), [shops]);

  const inStockApprovedProducts = useMemo(
    () => products.filter((p) => p.inStock !== false && approvedShopIds.has(p.shopId)),
    [products, approvedShopIds]
  );

  const searchResults = useMemo(
    () => rankAndGroupProducts(debouncedSearchQuery, inStockApprovedProducts),
    [debouncedSearchQuery, inStockApprovedProducts]
  );

  const matchingItems = searchResults.matches;
  const relatedItems = searchResults.related;

  const filteredShops = useMemo(() => {
    const q = debouncedSearchQuery.trim();
    const matchedShopIds = new Set(matchingItems.map((p) => p.shopId));
    return shopsWithDistance.filter((shop) => {
      const catOk = selectedCategory === 'All' || shop.category === selectedCategory;
      if (!catOk) return false;
      if (!q) return true;
      const shopScore = scoreCatalogItemMatch(q, {
        name: shop.name,
        category: shop.category,
        shopCategory: shop.shopCategory,
        description: shop.address,
      });
      return shopScore.score > 0 || matchedShopIds.has(shop.id);
    });
  }, [shopsWithDistance, matchingItems, selectedCategory, debouncedSearchQuery]);

  const selectedShop = useMemo(
    () => shopsWithDistance.find((s) => s.id === selectedShopId),
    [shopsWithDistance, selectedShopId]
  );

  // Order shop products so any tapped/highlighted item sits at the top (auto-hide out-of-stock)
  const shopProducts = useMemo(() => {
    if (!selectedShopId) return [];
    const list = products.filter((p) => p.shopId === selectedShopId && p.inStock !== false);
    if (!highlightedProductId) return list;
    const pinned = list.find((p) => p.id === highlightedProductId);
    if (!pinned) return list;
    return [pinned, ...list.filter((p) => p.id !== highlightedProductId)];
  }, [products, selectedShopId, highlightedProductId]);

  const cartShop = useMemo(
    () => (cart.length > 0 ? shops.find((s) => s.id === cart[0].shopId) : undefined),
    [cart, shops]
  );

  const openProductInShop = (product: ProductDoc) => {
    setSelectedShopId(product.shopId);
    setHighlightedProductId(product.id);
    setTab('shops');
    setSelectedMainCategory(null);
  };

  const openPartnerRole = (rolePath: '/shopkeeper' | '/rider') => {
    if (IS_PACKAGED_APK) {
      notify(
        rolePath === '/shopkeeper'
          ? 'Open the DukanGo Partner app or visit dukango.app/shopkeeper to register your shop!'
          : 'Open the DukanGo Rider app or visit dukango.app/rider to join as a rider!',
        'info'
      );
      openPolicyPage('contact');
      return;
    }
    try {
      window.location.assign(rolePath);
    } catch {
      openPolicyPage('contact');
    }
  };

  const cartItemCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartSubtotal = cart.reduce((sum, i) => sum + i.price * i.quantity, 0);

  // Silently sync active cart snapshot for abandoned cart CRM recovery
  useEffect(() => {
    if (!user?.uid) return;
    const timer = window.setTimeout(() => {
      void syncCustomerCartSnapshot({
        customerId: user.uid,
        customerName: profile?.name || user.displayName || 'Customer',
        phone: profile?.phone || user.phoneNumber || '',
        shopId: cartShop?.id || cart[0]?.shopId || '',
        shopName: cartShop?.name || '',
        itemsCount: cartItemCount,
        cartValue: cartSubtotal,
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [user?.uid, user?.displayName, user?.phoneNumber, profile?.name, profile?.phone, cartShop?.id, cartShop?.name, cart, cartItemCount, cartSubtotal]);

  const activeOrders = orders.filter(
    (o) =>
      o.status !== 'DELIVERED' &&
      o.status !== 'REJECTED' &&
      o.status !== 'CANCELLED_BY_CUSTOMER' &&
      o.status !== 'RETURNED_TO_SHOP'
  );
  const activeOrdersCount = activeOrders.length;
  const latestLiveOrder = activeOrders[0];
  const lastCompletedOrder = useMemo(
    () => orders.find((o) => o.status === 'DELIVERED') || null,
    [orders]
  );

  // Background logger for zero-result search queries (deduplicated per session)
  useEffect(() => {
    const q = debouncedSearchQuery.trim();
    if (shopsLoading || q.length < 3 || products.length === 0) return;
    if (matchingItems.length > 0 || filteredShops.length > 0) return;
    const area = customerRegion.city || 'Rewari';
    const dedupeKey = `${area.toLowerCase()}|${q.toLowerCase()}`;
    if (loggedMissedQueriesRef.current.has(dedupeKey)) return;
    loggedMissedQueriesRef.current.add(dedupeKey);
    void logMissedSearch(q, area);
  }, [debouncedSearchQuery, shopsLoading, products.length, matchingItems.length, filteredShops.length, customerRegion.city]);

  const handleReorder = (pastOrder: OrderDoc) => {
    if (serviceUnavailableReason) {
      notify(serviceUnavailableReason, 'info');
      return;
    }
    const targetShop = shops.find((s) => s.id === pastOrder.shopId);
    if (!targetShop) {
      notify(`${pastOrder.shopName} is currently unavailable on DukanGo.`, 'info');
      return;
    }
    if (!isShopEffectivelyOpen(targetShop)) {
      notify(
        isShopAutoPaused(targetShop)
          ? `${targetShop.name} is temporarily offline. Please try another nearby shop.`
          : `${targetShop.name} is currently closed. Please try again when it opens.`,
        'info'
      );
      return;
    }

    const nextCart: CartItem[] = [];
    const outOfStockNames: string[] = [];

    for (const pastItem of pastOrder.items) {
      const liveProd = products.find(
        (p) => p.id === pastItem.productId && p.shopId === pastOrder.shopId
      );
      if (!liveProd || liveProd.inStock === false) {
        outOfStockNames.push(pastItem.name);
        continue;
      }
      const variants = getProductVariants(liveProd);
      const matchedVariant =
        (pastItem.variantId && variants.find((v) => v.id === pastItem.variantId)) ||
        variants.find((v) => v.inStock && v.stock > 0) ||
        variants[0];
      if (!matchedVariant || !matchedVariant.inStock || matchedVariant.stock <= 0) {
        outOfStockNames.push(pastItem.name);
        continue;
      }
      const qty = Math.min(pastItem.quantity, Math.max(1, matchedVariant.stock));
      const spareMeta = parseSparePartMeta(liveProd);
      nextCart.push({
        productId: liveProd.id,
        variantId: matchedVariant.id,
        variantLabel: matchedVariant.label,
        shopId: liveProd.shopId,
        name: liveProd.name,
        unit: matchedVariant.label || liveProd.unit,
        price: matchedVariant.price,
        mrp: matchedVariant.mrp > matchedVariant.price ? matchedVariant.mrp : undefined,
        quantity: qty,
        ...(spareMeta.vehicleType ? { vehicleType: spareMeta.vehicleType } : {}),
        ...(spareMeta.partGroup ? { partGroup: spareMeta.partGroup } : {}),
        ...(spareMeta.compatibleModels ? { compatibleModels: spareMeta.compatibleModels } : {}),
      });
    }

    if (nextCart.length === 0) {
      notify(
        `Items from ${pastOrder.orderNumber} are currently out of stock.`,
        'info'
      );
      return;
    }

    setCart(nextCart);
    setTab('cart');
    if (outOfStockNames.length > 0) {
      notify(
        `Added ${nextCart.length} item(s) at current prices. Out of stock: ${outOfStockNames.slice(0, 2).join(', ')}${outOfStockNames.length > 2 ? ` +${outOfStockNames.length - 2}` : ''}.`,
        'info'
      );
    } else {
      notify(
        `Added ${nextCart.length} item(s) from ${pastOrder.orderNumber} to cart at current prices!`,
        'success'
      );
    }
  };

  const activeOrder = orders.find((o) => o.id === activeOrderId) || orders[0];

  const handleAddVariant = (product: ProductDoc, variant: ProductVariant, replace = false) => {
    if (!variant.inStock || variant.stock <= 0) return;
    if (serviceUnavailableReason) {
      notify(serviceUnavailableReason, 'info');
      return;
    }
    const targetShop = shops.find((s) => s.id === product.shopId);
    if (targetShop && !isShopEffectivelyOpen(targetShop)) {
      notify(
        isShopAutoPaused(targetShop)
          ? `${targetShop.name} is temporarily offline. Please try another nearby shop.`
          : `${targetShop.name} is currently closed. Please try another open shop.`,
        'info'
      );
      return;
    }
    const targetKey = buildCartItemKey(product.id, variant.id);
    const hasOtherShop = cart.some((i) => i.shopId !== product.shopId);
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
      const spareMeta = parseSparePartMeta(product);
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
          ...(spareMeta.vehicleType ? { vehicleType: spareMeta.vehicleType } : {}),
          ...(spareMeta.partGroup ? { partGroup: spareMeta.partGroup } : {}),
          ...(spareMeta.compatibleModels ? { compatibleModels: spareMeta.compatibleModels } : {}),
        },
      ];
    });
    const uniqueShopCount = new Set(
      (replace ? [product.shopId] : [...cart.map((c) => c.shopId), product.shopId])
    ).size;
    notify(
      hasOtherShop && !replace
        ? `Added ${product.name} — ${uniqueShopCount} shops in cart (separate delivery fees apply)`
        : `Added ${product.name} (${variant.label})`,
      hasOtherShop && !replace ? 'info' : 'success'
    );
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
    const isShopClosed = shop ? !isShopEffectivelyOpen(shop) : false;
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

    const isHighlighted = highlightedProductId === product.id && !showShopName;
    return (
      <div
        key={product.id}
        className={`flex items-start justify-between gap-3 border-b border-neutral-100 py-4 last:border-b-0 dark:border-white/10 ${
          isHighlighted
            ? 'rounded-2xl border border-orange-300/80 bg-orange-50/70 px-3 my-2 dark:border-orange-500/40 dark:bg-orange-500/10'
            : ''
        }`}
      >
        <div className="flex min-w-0 flex-1 items-start gap-3">
          {thumbSrc && (
            <button
              type="button"
              onClick={() => (showShopName ? openProductInShop(product) : setDetailProduct(product))}
              className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-neutral-200 bg-neutral-50 dark:border-white/10 dark:bg-zinc-900 cursor-pointer"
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
              onClick={() => (showShopName ? openProductInShop(product) : setDetailProduct(product))}
              className="text-left cursor-pointer group"
            >
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                {isHighlighted && (
                  <span className="rounded bg-orange-600 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-white">
                    Selected
                  </span>
                )}
                <p className="text-sm font-bold text-neutral-950 dark:text-zinc-100 group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors">
                  {product.name}
                </p>
                {product.requiresRx && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                    <Pill className="h-2.5 w-2.5" /> Rx
                  </span>
                )}
                {product.isEggless && (
                  <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    Eggless
                  </span>
                )}
                {!isAvailable ? (
                  <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">Out of stock</span>
                ) : isShopClosed ? (
                  <span className="text-[11px] font-semibold text-neutral-500 dark:text-zinc-400">Shop closed</span>
                ) : null}
              </div>
              <div className="mt-1">
                <SparePartBadge product={product} compact />
              </div>
              {stripSparePartTagFromDescription(product.description) && (
                <p className="mt-0.5 text-xs text-neutral-600 dark:text-zinc-400 line-clamp-1">
                  {stripSparePartTagFromDescription(product.description)}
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
                          ? 'border-neutral-950 bg-neutral-950 text-white dark:border-orange-500 dark:bg-orange-600'
                          : vAvail
                            ? 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-200'
                            : 'border-neutral-200 bg-neutral-100 text-neutral-400 line-through dark:border-white/10 dark:bg-zinc-900/50 dark:text-zinc-500'
                      }`}
                    >
                      {v.label}
                    </button>
                  );
                })}
              </div>
            )}

            <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-neutral-500 dark:text-zinc-400">
              <span className="font-mono text-sm font-bold text-neutral-950 dark:text-white tabular-nums">
                {formatINR(activeVariant?.price ?? product.price)}
              </span>
              {hasDiscount && (
                <>
                  <span className="font-mono text-xs text-neutral-400 dark:text-zinc-500 line-through tabular-nums">
                    {formatINR(activeVariant.mrp)}
                  </span>
                  {!thumbSrc && (
                    <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      {offPct}% OFF
                    </span>
                  )}
                </>
              )}
              <span>· {activeVariant?.label || product.unit}</span>
              {unitRate && <span className="text-[11px] text-neutral-400 dark:text-zinc-500">({unitRate})</span>}
              {showShopName && shop && (
                <span className="text-orange-700 dark:text-orange-400 font-semibold">· {shop.name}</span>
              )}
            </p>
          </div>
        </div>

        <div className="shrink-0 pt-0.5">
          {!isAvailable ? (
            <button
              type="button"
              disabled
              className="min-h-[40px] rounded-xl bg-neutral-100 px-3.5 text-xs font-semibold text-neutral-400 dark:bg-white/5 dark:text-zinc-500"
            >
              Sold out
            </button>
          ) : isShopClosed ? (
            <button
              type="button"
              disabled
              className="min-h-[40px] rounded-xl bg-neutral-100 px-3.5 text-xs font-semibold text-neutral-500 dark:bg-white/5 dark:text-zinc-400"
            >
              Closed
            </button>
          ) : qty > 0 ? (
            <div className="dg-pop flex items-center rounded-xl bg-neutral-950 text-white shadow-sm dark:bg-orange-600">
              <button
                type="button"
                onClick={() => handleUpdateQty(cartKey, -1)}
                className="flex h-10 w-9 sm:w-10 items-center justify-center hover:bg-neutral-800 dark:hover:bg-orange-700 active:scale-[0.92] transition-transform rounded-l-xl cursor-pointer"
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
                className="flex h-10 w-9 sm:w-10 items-center justify-center hover:bg-neutral-800 dark:hover:bg-orange-700 active:scale-[0.92] transition-transform rounded-r-xl cursor-pointer"
                aria-label={`Increase ${product.name}`}
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => activeVariant && handleAddVariant(product, activeVariant)}
              className="min-h-[40px] rounded-xl border border-neutral-950 bg-white px-4 sm:px-5 text-xs font-bold text-neutral-950 transition-all hover:bg-neutral-950 hover:text-white active:scale-[0.97] dark:border-orange-500 dark:bg-transparent dark:text-orange-400 dark:hover:bg-orange-600 dark:hover:text-white cursor-pointer"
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
      <div className="flex h-[100dvh] w-full flex-col overflow-y-auto overflow-x-hidden [-webkit-overflow-scrolling:touch] bg-gradient-to-b from-[#f9f2e8]/70 via-neutral-50 to-neutral-50 dark:from-[#0d1110] dark:via-[#0d1110] dark:to-[#121715] px-3.5 py-6 sm:px-4 sm:py-8 pt-safe pb-safe pl-safe pr-safe">
        <form
          onSubmit={handleSaveProfile}
          className="dg-slide-up mx-auto my-auto w-full max-w-lg rounded-3xl border border-neutral-200/80 bg-white/95 backdrop-blur-md p-5 sm:p-8 shadow-2xl shadow-neutral-950/5 space-y-5 dark:border-white/10 dark:bg-[#161b19]"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {sanitizeUrl(formPhotoUrl) ? (
                <img
                  src={sanitizeUrl(formPhotoUrl)}
                  alt="Profile"
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 rounded-2xl object-cover border border-neutral-200 dark:border-white/15"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-400">
                  <User className="h-6 w-6" />
                </div>
              )}
              <div className="min-w-0">
                <h1 className="text-xl font-extrabold text-neutral-950 dark:text-white">Complete Your Profile</h1>
                <p className="text-xs text-neutral-600 dark:text-zinc-400">
                  Available across India. Saved once for instant ordering.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <LanguageSelector variant="compact" />
              <ThemeToggleButton />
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
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Full Name *</span>
              <input
                type="text"
                required
                maxLength={100}
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Your full name"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Verified Mobile Number *</span>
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
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900 font-bold dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'border-neutral-300 bg-white text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100'
                }`}
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">Email (optional)</span>
              <input
                type="email"
                maxLength={160}
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
                placeholder="name@example.com"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-neutral-700 dark:text-zinc-300">
                Delivery Address (optional — you can auto-fill at checkout)
              </span>
              <textarea
                rows={2}
                maxLength={300}
                value={formAddress}
                onChange={(e) => setFormAddress(e.target.value)}
                placeholder="House No., Street, Landmark"
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleCaptureLocation}
              disabled={locating}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-neutral-50 text-xs font-bold text-neutral-800 hover:bg-neutral-100 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-white/10 cursor-pointer"
            >
              <LocateFixed className="h-4 w-4 text-orange-600 dark:text-orange-400" />
              <span>{locating ? 'Detecting Location...' : 'Use Current Location'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMapPickerOpen(true)}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-orange-300 bg-orange-50 text-xs font-bold text-orange-700 hover:bg-orange-100 dark:border-orange-500/40 dark:bg-orange-500/15 dark:text-orange-300 cursor-pointer"
            >
              <MapPin className="h-4 w-4" />
              <span>Pick on Map</span>
            </button>
          </div>
          <p className="text-center font-mono text-[10px] text-neutral-500 dark:text-zinc-400 tabular-nums">
            Detected: {[formCity, formDistrict, formState, formPincode].filter(Boolean).join(', ') || 'Set at checkout'}
          </p>

          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[50px] w-full rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] text-sm font-bold text-white shadow-lg shadow-[#ff5a1f]/25 transition-all hover:brightness-105 active:scale-[0.97] disabled:from-neutral-300 disabled:to-neutral-300 disabled:shadow-none cursor-pointer"
          >
            {savingProfile ? t('common.loading') : t('common.save')}
          </button>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="w-full text-center text-xs font-semibold text-neutral-500 hover:text-neutral-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer"
          >
            {t('common.signOut')}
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
            if (loc.state) setFormState(loc.state);
            if (loc.district) setFormDistrict(loc.district);
            if (loc.city) setFormCity(loc.city);
            if (loc.pincode) setFormPincode(loc.pincode);
            if (loc.streetNumber) setFormStreetNumber((prev) => prev || loc.streetNumber || '');
            setMapPickerOpen(false);
            notify('Exact doorstep location pinned!', 'success');
          }}
          onClose={() => setMapPickerOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-white text-neutral-950 dark:bg-[#0d1110] dark:text-zinc-100">
      {/* Standalone Customer Header — NO links to other apps */}
      <header className="shrink-0 z-30 border-b border-neutral-200/80 dark:border-white/10 dg-header-edge pt-safe pl-safe pr-safe shadow-[0_1px_12px_rgba(10,10,10,0.03)]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <DukanGoLogo size="xs" showWordmark />
            <span className="hidden md:inline text-xs font-medium text-neutral-500 dark:text-zinc-400 truncate max-w-[260px]">
              · {customerRegion.city}, {customerRegion.state}
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LanguageSelector variant="compact" />
            <ThemeToggleButton />
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setTab('profile')}
              className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-neutral-200 bg-neutral-100 transition-all hover:border-neutral-950 active:scale-[0.95] dark:border-white/15 dark:bg-zinc-800 cursor-pointer"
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
                <User className="h-4 w-4 text-neutral-600 dark:text-zinc-300" />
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
        <div className="mb-6 hidden lg:flex items-center justify-between border-b border-neutral-200 dark:border-white/10 pb-3">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'shops', label: t('nav.shops') },
                { id: 'search', label: t('nav.home') },
                { id: 'cart', label: cartItemCount > 0 ? `${t('nav.cart')} (${cartItemCount})` : t('nav.cart') },
                {
                  id: 'orders',
                  label: activeOrdersCount > 0 ? `${t('nav.liveOrders')} (${activeOrdersCount})` : t('nav.orders'),
                },
                { id: 'profile', label: t('nav.profile') },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  if (item.id === 'shops') {
                    setSelectedShopId(null);
                    setHighlightedProductId(null);
                    setSelectedMainCategory(null);
                  }
                }}
                className={`min-h-[40px] rounded-xl px-4 text-sm font-semibold whitespace-nowrap shrink-0 transition-all active:scale-[0.97] cursor-pointer ${
                  tab === item.id
                    ? 'bg-neutral-950 text-white shadow-sm dark:bg-orange-600'
                    : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 text-sm text-neutral-600 dark:text-zinc-400">
            <MapPin className="h-4 w-4 text-orange-600 dark:text-orange-400 shrink-0" />
            <span className="truncate max-w-xs">
              {customerRegion.city}, {customerRegion.state}
            </span>
          </div>
        </div>

        {/* CATEGORY BROWSE (DukanGo split sub-category sidebar + 2-col product grid) */}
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
        {tab === 'shops' && !selectedShop && selectedMainCategory && productsHasMore && (
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => void handleLoadMoreProducts()}
              disabled={loadingMoreProducts}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl border border-neutral-200 bg-white px-5 text-xs font-bold text-neutral-900 shadow-xs transition hover:border-neutral-950 disabled:opacity-60 dark:border-white/15 dark:bg-[#161b19] dark:text-zinc-100 cursor-pointer"
            >
              {loadingMoreProducts && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{loadingMoreProducts ? 'Loading...' : 'Load More Products'}</span>
            </button>
          </div>
        )}

        {/* SHOPS — DukanGo Shop-First Local Marketplace */}
        {tab === 'shops' && !selectedShop && !selectedMainCategory && (
          <div className="dg-fade-up space-y-5 sm:space-y-6">
            {/* Strict Pan-India Service Availability Gate */}
            {!cityAvailability.isLive && (
              <section className="rounded-3xl border border-amber-300/80 bg-amber-50 p-5 sm:p-6 text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-700 dark:text-amber-300">
                    <MapPin className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-extrabold tracking-tight">
                      {t('service.comingSoonTitle', { city: cityAvailability.city })}
                    </h2>
                    <p className="mt-1 text-xs sm:text-sm text-amber-900/85 dark:text-amber-200/90 leading-relaxed">
                      {t('service.comingSoonDesc')}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={() => openPartnerRole('/shopkeeper')}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-neutral-950 px-4 text-xs font-bold text-white hover:bg-neutral-800 dark:bg-orange-600 dark:hover:bg-orange-500 cursor-pointer"
                      >
                        <Store className="h-3.5 w-3.5" />
                        <span>{t('service.joinPartner')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openPartnerRole('/rider')}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-700/30 bg-white px-4 text-xs font-bold text-neutral-900 hover:bg-amber-100/70 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <Bike className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                        <span>{t('service.joinRider')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Live Order Quick-Track Banner on Dashboard */}
            {latestLiveOrder && (
              <button
                type="button"
                onClick={() => {
                  setActiveOrderId(latestLiveOrder.id);
                  setTab('orders');
                }}
                className="dg-slide-up flex w-full items-center justify-between gap-3 rounded-2xl border border-neutral-950 bg-neutral-950 px-4 py-3.5 text-left text-white shadow-lg shadow-neutral-950/15 transition-all active:scale-[0.985] dark:border-orange-500/40 dark:bg-[#1a1f1d] cursor-pointer"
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

            {/* 1-Tap Reorder Last Completed Order on Home Screen */}
            {lastCompletedOrder && !debouncedSearchQuery.trim() && (() => {
              const unavailableCount = lastCompletedOrder.items.filter((it) => {
                const liveProd = products.find(
                  (p) => p.id === it.productId && p.shopId === lastCompletedOrder.shopId
                );
                if (!liveProd || liveProd.inStock === false) return true;
                const vars = getProductVariants(liveProd);
                const mv =
                  (it.variantId && vars.find((v) => v.id === it.variantId)) ||
                  vars.find((v) => v.inStock && v.stock > 0);
                return !mv || !mv.inStock || mv.stock <= 0;
              }).length;
              return (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white px-4 py-3 shadow-sm dark:border-white/10 dark:bg-[#161b19]">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                      Order Again · {lastCompletedOrder.shopName}
                    </p>
                    <p className="truncate text-xs text-neutral-600 dark:text-zinc-400">
                      {lastCompletedOrder.items.slice(0, 2).map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                      {lastCompletedOrder.items.length > 2 ? ` +${lastCompletedOrder.items.length - 2} more` : ''}
                      {unavailableCount > 0 && (
                        <span className="ml-1.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          {unavailableCount} out of stock
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleReorder(lastCompletedOrder)}
                    className="min-h-[38px] shrink-0 rounded-xl bg-neutral-950 px-4 text-xs font-bold text-white transition hover:bg-neutral-800 active:scale-[0.97] dark:bg-orange-600 dark:hover:bg-orange-500 cursor-pointer"
                  >
                    Reorder
                  </button>
                </div>
              );
            })()}

            <div className="flex flex-col gap-3.5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-orange-700 dark:text-orange-400">
                  <MapPin className="h-3.5 w-3.5" /> {customerRegion.city}, {customerRegion.state}
                </p>
                <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-neutral-950 dark:text-white sm:text-3xl">
                  {t('home.nearbyShops')}
                </h1>
              </div>
              <div className="relative w-full sm:max-w-sm">
                <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('home.searchPlaceholder')}
                  className="min-h-[46px] w-full rounded-2xl border border-neutral-200 bg-neutral-50/90 pe-4 ps-10 text-base sm:text-sm text-neutral-950 transition-all focus:border-neutral-950 focus:bg-white focus:outline-none focus:shadow-sm dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-orange-500 dark:focus:bg-zinc-900"
                />
              </div>
            </div>

            {/* Compact Horizontal Scrollable Category Strip + "See All" Sheet */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {COMPACT_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`min-h-[40px] rounded-xl px-3.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all active:scale-[0.97] cursor-pointer ${
                    selectedCategory === cat.id
                      ? 'bg-neutral-950 text-white shadow-sm dark:bg-orange-600'
                      : 'border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-950 hover:bg-neutral-50 dark:border-white/15 dark:bg-[#161b19] dark:text-zinc-200 dark:hover:border-white/30'
                  }`}
                >
                  {getCategoryLabel(t, cat.label)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSeeAllCategoriesOpen(true)}
                className="min-h-[40px] rounded-xl border border-dashed border-orange-300 bg-orange-50 px-3.5 text-xs sm:text-sm font-bold text-orange-700 whitespace-nowrap shrink-0 hover:bg-orange-100 dark:border-orange-500/40 dark:bg-orange-500/10 dark:text-orange-300 cursor-pointer"
              >
                {t('common.seeAll')}
              </button>
            </div>

            {/* Matching Search Items (tapping opens item's Shop Store Page highlighted at top) */}
            {debouncedSearchQuery.trim() && (matchingItems.length > 0 || relatedItems.length > 0) && (
              <section className="dg-fade-up rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#161b19] space-y-4">
                {matchingItems.length > 0 && (
                  <div>
                    <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                      Matching Items ({matchingItems.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-neutral-500 dark:text-zinc-400">
                      {searchResults.fuzzyUsed && searchResults.exactBrandCount === 0
                        ? `Showing closest matches for "${debouncedSearchQuery.trim()}". Tap any item to open its shop.`
                        : 'Tap any item to open its shop store page.'}
                    </p>
                    <div className="mt-2">
                      {matchingItems.slice(0, 6).map((item) => renderProductRow(item, true))}
                    </div>
                  </div>
                )}
                {relatedItems.length > 0 && (
                  <div className="border-t border-neutral-100 pt-3 dark:border-white/10">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-zinc-400">
                      Related from same brand &amp; category
                    </h3>
                    <div className="mt-1">
                      {relatedItems.slice(0, 4).map((item) => renderProductRow(item, true))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Recommended for You — Horizontal Carousel */}
            {!debouncedSearchQuery.trim() && selectedCategory === 'All' && recommendedShops.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-neutral-950 dark:text-white">
                    {t('home.recommended')}
                  </h2>
                  <span className="text-xs font-medium text-neutral-500 dark:text-zinc-400">
                    {t('common.featured')}
                  </span>
                </div>
                <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2">
                  {recommendedShops.map((shop) => {
                    const promoted = isShopPromoted(shop);
                    return (
                      <button
                        key={`rec-${shop.id}`}
                        type="button"
                        onClick={() => {
                          setSelectedShopId(shop.id);
                          setHighlightedProductId(null);
                        }}
                        className="group flex w-[236px] shrink-0 flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white text-start transition-all hover:border-neutral-950 hover:shadow-md dark:border-white/10 dark:bg-[#161b19] dark:hover:border-orange-500/60 cursor-pointer"
                      >
                        <div className="relative h-32 w-full overflow-hidden bg-neutral-100 dark:bg-zinc-900">
                          <img
                            src={sanitizeUrl(shop.image, CATEGORY_IMAGES[shop.category])}
                            alt={shop.name}
                            referrerPolicy="no-referrer"
                            className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                              shop.isOpen ? '' : 'grayscale opacity-70'
                            }`}
                          />
                          {promoted && (
                            <span className="absolute top-2.5 start-2.5 inline-flex items-center gap-1 rounded-lg bg-amber-500/95 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-sm">
                              <Sparkles className="h-2.5 w-2.5" />
                              {shop.isFeatured ? t('common.featured') : t('common.promoted')}
                            </span>
                          )}
                          {shop.storeSaleActive &&
                            (shop.storeSalePercent ?? 0) > 0 &&
                            !shop.offersDisabledByAdmin && (
                              <span className="absolute bottom-2 start-2 rounded-md bg-orange-600/95 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-sm">
                                {shop.storeSalePercent}% OFF
                              </span>
                            )}
                        </div>
                        <div className="p-3">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-bold text-neutral-950 dark:text-white truncate">
                              {shop.name}
                            </p>
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-neutral-900 dark:text-zinc-100 shrink-0 tabular-nums">
                              <Star className="h-3 w-3 fill-orange-500 text-orange-500" />
                              {(shop.rating ?? 4.8).toFixed(1)}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-neutral-600 dark:text-zinc-400 truncate">
                            {getCategoryLabel(t, shop.category)} · {shop.distanceKm} km · {shop.etaMinutes || '20–30 min'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Vertical Nearby Approved Shops Feed */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-neutral-950 dark:text-white">
                  {selectedCategory === 'All'
                    ? t('home.allApprovedShops')
                    : `${getCategoryLabel(t, selectedCategory)} · ${t('home.shopsSuffix')}`}
                </h2>
                <span className="text-xs font-medium text-neutral-500 dark:text-zinc-400 tabular-nums">
                  {filteredShops.length} {t('home.shopsSuffix')}
                </span>
              </div>

              {shopsLoading && shops.length === 0 ? (
                <ShopCardSkeletonGrid count={6} />
              ) : filteredShops.length === 0 ? (
                <div className="dg-fade-up rounded-3xl border border-neutral-200 bg-neutral-50/80 py-14 text-center px-4 dark:border-white/10 dark:bg-[#161b19]">
                  <div className="dg-float mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-orange-600 shadow-sm border border-neutral-100 dark:bg-zinc-900 dark:border-white/10 dark:text-orange-400">
                    <Search className="h-5 w-5" />
                  </div>
                  <p className="text-base font-bold text-neutral-900 dark:text-white">
                    {t('home.noShops')}
                  </p>
                  <p className="mt-1 text-sm text-neutral-600 dark:text-zinc-400">
                    {shops.length === 0
                      ? 'Once shopkeepers register and get approved by Admin, they will appear here instantly.'
                      : 'Try clearing your search or choosing All categories.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredShops.map((shop) => {
                    const promoted = isShopPromoted(shop);
                    return (
                      <button
                        key={shop.id}
                        type="button"
                        onClick={() => {
                          setSelectedShopId(shop.id);
                          setHighlightedProductId(null);
                        }}
                        className="dg-fade-up group flex flex-col overflow-hidden rounded-3xl border border-neutral-200 bg-white text-left transition-all duration-300 hover:border-neutral-950 hover:shadow-xl hover:shadow-neutral-950/5 active:scale-[0.985] dark:border-white/10 dark:bg-[#161b19] dark:hover:border-orange-500/60 cursor-pointer"
                      >
                        <div className="relative aspect-[16/10] w-full overflow-hidden bg-neutral-100 dark:bg-zinc-900">
                          <img
                            src={sanitizeUrl(shop.image, CATEGORY_IMAGES[shop.category])}
                            alt={shop.name}
                            referrerPolicy="no-referrer"
                            className={`h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105 ${
                              shop.isOpen ? '' : 'grayscale opacity-70'
                            }`}
                          />
                          <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold shadow-md backdrop-blur-md ${
                                isShopEffectivelyOpen(shop)
                                  ? 'bg-emerald-700/90 text-white'
                                  : isShopAutoPaused(shop)
                                    ? 'bg-amber-600/95 text-white'
                                    : 'bg-neutral-950/80 text-white'
                              }`}
                            >
                              {isShopEffectivelyOpen(shop)
                                ? 'Open'
                                : isShopAutoPaused(shop)
                                  ? 'Temp Offline'
                                  : 'Closed'}
                            </span>
                            {promoted && (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/95 px-2 py-1 text-[10px] font-extrabold text-white shadow-md">
                                <Sparkles className="h-2.5 w-2.5" />
                                {shop.isFeatured ? 'Featured' : 'Promoted'}
                              </span>
                            )}
                          </div>
                          {shop.storeSaleActive &&
                            (shop.storeSalePercent ?? 0) > 0 &&
                            !shop.offersDisabledByAdmin && (
                              <span className="absolute top-3 right-3 rounded-lg bg-orange-600/95 px-2.5 py-1 text-[11px] font-extrabold text-white shadow-md backdrop-blur-md">
                                {shop.storeSalePercent}% OFF
                              </span>
                            )}
                        </div>
                        <div className="flex flex-1 flex-col p-4">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-base font-bold text-neutral-950 dark:text-white leading-snug">
                              {shop.name}
                            </h3>
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-neutral-950 dark:text-zinc-100 shrink-0 tabular-nums">
                              <Star className="h-3.5 w-3.5 fill-orange-500 text-orange-500" />
                              {(shop.rating ?? 4.8).toFixed(1)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-neutral-600 dark:text-zinc-400">
                            {shop.category} · {shop.distanceKm} km · {shop.etaMinutes || '20–30 min'}
                          </p>
                          <p className="mt-1.5 text-xs text-neutral-500 dark:text-zinc-500 truncate">
                            {shop.address}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* SHOP DETAIL */}
        {tab === 'shops' && selectedShop && (
          <div className="dg-fade-up space-y-6">
            <button
              type="button"
              onClick={() => {
                setSelectedShopId(null);
                setHighlightedProductId(null);
              }}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl px-2 text-sm font-semibold text-neutral-700 transition-all hover:bg-neutral-100 active:scale-[0.97] dark:text-zinc-300 dark:hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>All Shops</span>
            </button>

            <div className="group grid grid-cols-1 items-stretch gap-6 overflow-hidden rounded-3xl border border-neutral-200 bg-white shadow-sm lg:grid-cols-12 dark:border-white/10 dark:bg-[#161b19]">
              <div className="relative h-52 w-full overflow-hidden bg-neutral-100 dark:bg-zinc-900 lg:col-span-5 lg:h-full">
                <img
                  src={sanitizeUrl(selectedShop.image, CATEGORY_IMAGES[selectedShop.category])}
                  alt={selectedShop.name}
                  referrerPolicy="no-referrer"
                  className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                    selectedShop.isOpen ? '' : 'grayscale opacity-70'
                  }`}
                />
                <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold shadow-md backdrop-blur-md ${
                      selectedShop.isOpen
                        ? 'bg-emerald-700/90 text-white'
                        : 'bg-neutral-950/85 text-white'
                    }`}
                  >
                    {selectedShop.isOpen ? 'Open' : 'Closed'}
                  </span>
                  {isShopPromoted(selectedShop) && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/95 px-2 py-1 text-[10px] font-extrabold text-white shadow-md">
                      <Sparkles className="h-2.5 w-2.5" />
                      {selectedShop.isFeatured ? 'Featured' : 'Promoted'}
                    </span>
                  )}
                </div>
                {selectedShop.storeSaleActive &&
                  (selectedShop.storeSalePercent ?? 0) > 0 &&
                  !selectedShop.offersDisabledByAdmin && (
                    <span className="absolute top-3 right-3 rounded-lg bg-orange-600/95 px-2.5 py-1 text-[11px] font-extrabold text-white shadow-md backdrop-blur-md">
                      {selectedShop.storeSalePercent}% OFF SALE
                    </span>
                  )}
              </div>
              <div className="flex flex-col justify-center p-5 sm:p-6 lg:col-span-7">
                <p className="text-xs font-semibold text-orange-700 dark:text-orange-400">
                  {selectedShop.category}
                </p>
                <h1 className="mt-1 text-2xl font-extrabold text-neutral-950 dark:text-white sm:text-3xl">
                  {selectedShop.name}
                </h1>
                <p className="mt-2 text-sm text-neutral-600 dark:text-zinc-400">
                  {selectedShop.address}
                  {selectedShop.landmark ? ` · ${selectedShop.landmark}` : ''}
                </p>
                <p className="mt-3 text-sm font-medium text-neutral-800 dark:text-zinc-200 tabular-nums">
                  <span className="inline-flex items-center gap-1 font-bold">
                    <Star className="h-4 w-4 fill-orange-500 text-orange-500" />
                    {(selectedShop.rating ?? 4.8).toFixed(1)}
                  </span>{' '}
                  · {selectedShop.distanceKm} km · {selectedShop.etaMinutes || '20–30 min'}
                </p>
                {!selectedShop.isOpen && (
                  <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
                    This shop is currently closed and not accepting orders right now.
                  </p>
                )}
              </div>
            </div>

            <section className="rounded-3xl border border-neutral-200 bg-white px-5 py-3 sm:px-6 dark:border-white/10 dark:bg-[#161b19]">
              <h2 className="border-b border-neutral-100 py-3 text-base font-bold text-neutral-950 dark:border-white/10 dark:text-white">
                Available Items ({shopProducts.length})
              </h2>
              {shopProducts.length === 0 ? (
                <p className="py-10 text-center text-sm text-neutral-500 dark:text-zinc-400">
                  This shop hasn&apos;t added items yet.
                </p>
              ) : (
                <div>{shopProducts.map((p) => renderProductRow(p))}</div>
              )}
              {productsHasMore && (
                <div className="flex justify-center border-t border-neutral-100 py-3 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => void handleLoadMoreProducts()}
                    disabled={loadingMoreProducts}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-4 text-xs font-bold text-neutral-900 transition hover:border-neutral-950 disabled:opacity-60 dark:border-white/15 dark:bg-white/5 dark:text-zinc-100 cursor-pointer"
                  >
                    {loadingMoreProducts && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{loadingMoreProducts ? 'Loading...' : 'Load More Products'}</span>
                  </button>
                </div>
              )}
            </section>
          </div>
        )}

        {/* SEARCH */}
        {tab === 'search' && (
          <div className="dg-fade-up space-y-5">
            <h1 className="text-2xl font-extrabold tracking-tight text-neutral-950 dark:text-white">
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
                className="min-h-[52px] w-full rounded-2xl border border-neutral-300 bg-white pr-4 pl-12 text-base text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-orange-500"
              />
            </div>

            {debouncedSearchQuery.trim() && (
              <div className="space-y-5">
                {matchingItems.length > 0 && (
                  <section className="rounded-3xl border border-neutral-200 bg-white px-5 py-3 dark:border-white/10 dark:bg-[#161b19]">
                    <div className="border-b border-neutral-100 py-3 dark:border-white/10">
                      <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                        Items ({matchingItems.length})
                      </h2>
                      {searchResults.fuzzyUsed && searchResults.exactBrandCount === 0 && (
                        <p className="mt-0.5 text-xs text-neutral-500 dark:text-zinc-400">
                          Showing closest spelling matches for &quot;{debouncedSearchQuery.trim()}&quot;.
                        </p>
                      )}
                    </div>
                    {matchingItems.map((item) => renderProductRow(item, true))}
                  </section>
                )}
                {relatedItems.length > 0 && (
                  <section className="rounded-3xl border border-neutral-200 bg-white px-5 py-3 dark:border-white/10 dark:bg-[#161b19]">
                    <h2 className="border-b border-neutral-100 py-3 text-sm font-bold text-neutral-700 dark:border-white/10 dark:text-zinc-200">
                      Related from same brand &amp; category ({relatedItems.length})
                    </h2>
                    {relatedItems.map((item) => renderProductRow(item, true))}
                  </section>
                )}
                {filteredShops.length > 0 && (
                  <section className="space-y-3">
                    <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                      Shops ({filteredShops.length})
                    </h2>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {filteredShops.map((shop) => (
                        <button
                          key={shop.id}
                          type="button"
                          onClick={() => {
                            setSelectedShopId(shop.id);
                            setHighlightedProductId(null);
                            setTab('shops');
                          }}
                          className="group flex items-center gap-3.5 rounded-2xl border border-neutral-200 bg-white p-3 text-left transition-all hover:border-neutral-950 hover:shadow-md active:scale-[0.98] dark:border-white/10 dark:bg-[#161b19] dark:hover:border-orange-500/60 cursor-pointer"
                        >
                          <img
                            src={sanitizeUrl(shop.image, CATEGORY_IMAGES[shop.category])}
                            alt={shop.name}
                            referrerPolicy="no-referrer"
                            className={`h-16 w-16 shrink-0 rounded-xl object-cover bg-neutral-100 dark:bg-zinc-900 transition-transform duration-300 group-hover:scale-105 ${
                              shop.isOpen ? '' : 'grayscale opacity-70'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-neutral-950 dark:text-white truncate">{shop.name}</p>
                            <p className="text-xs text-neutral-600 dark:text-zinc-400">
                              {shop.category} · {shop.distanceKm} km
                            </p>
                            <p
                              className={`mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold ${
                                isShopEffectivelyOpen(shop)
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : isShopAutoPaused(shop)
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-neutral-500 dark:text-zinc-500'
                              }`}
                            >
                              {isShopEffectivelyOpen(shop)
                                ? 'Open'
                                : isShopAutoPaused(shop)
                                  ? 'Temporarily Offline'
                                  : 'Closed'}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
                {matchingItems.length === 0 && filteredShops.length === 0 && (
                  <p className="py-10 text-center text-sm text-neutral-500 dark:text-zinc-400">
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
            shops={shops}
            profile={profile}
            rateCard={rateCard}
            activeCoupons={activeCoupons}
            serviceCities={serviceCities}
            serviceUnavailableReason={serviceUnavailableReason}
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
              products={products}
              profile={profile}
              supportTickets={supportTickets}
              onSelectOrder={(id) => setActiveOrderId(id)}
              onReorder={handleReorder}
            />
          ) : ordersLoading && orders.length === 0 ? (
            <OrderCardSkeletonList count={2} />
          ) : (
            <div className="dg-fade-up py-16 text-center">
              <div className="dg-float mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400">
                <Package className="h-6 w-6" />
              </div>
              <p className="text-base font-bold text-neutral-900 dark:text-white">No orders yet</p>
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
            className="dg-fade-up mx-auto max-w-xl rounded-3xl border border-neutral-200 bg-white p-6 shadow-sm space-y-5 dark:border-white/10 dark:bg-[#161b19]"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {sanitizeUrl(profile.photoUrl) ? (
                  <img
                    src={sanitizeUrl(profile.photoUrl)}
                    alt={profile.name}
                    referrerPolicy="no-referrer"
                    className="h-14 w-14 rounded-2xl object-cover border border-neutral-200 dark:border-white/15"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-neutral-100 dark:bg-zinc-800">
                    <User className="h-6 w-6 text-neutral-600 dark:text-zinc-300" />
                  </div>
                )}
                <div className="min-w-0">
                  <h1 className="truncate text-xl font-extrabold text-neutral-950 dark:text-white">{profile.name}</h1>
                  <p className="truncate font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {profile.phone}
                  </p>
                  {profile.email ? (
                    <p className="truncate text-xs text-neutral-500 dark:text-zinc-400">{profile.email}</p>
                  ) : null}
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-500 dark:text-zinc-400">
                    <Calendar className="h-3 w-3 shrink-0" />
                    <span>
                      Joined on: {formatJoinedDate(profile.joinedAt || profile.createdAt || profile.registeredAt)}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-neutral-200 px-3 text-xs font-bold text-neutral-700 hover:bg-neutral-50 active:scale-[0.97] dark:border-white/15 dark:text-zinc-200 dark:hover:bg-white/10 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{t('common.signOut')}</span>
              </button>
            </div>

            <LanguageSelector variant="card" />

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-semibold text-neutral-600 dark:text-zinc-400">Full Name</span>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-neutral-600 dark:text-zinc-400">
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
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900 font-bold dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'border-neutral-300 bg-white text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100'
                  }`}
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-neutral-600 dark:text-zinc-400">State</span>
                <select
                  required
                  value={formState}
                  onChange={(e) => setFormState(e.target.value)}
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
                <span className="text-xs font-semibold text-neutral-600 dark:text-zinc-400">City / Town</span>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={formCity}
                  onChange={(e) => setFormCity(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-neutral-600 dark:text-zinc-400">District</span>
                <input
                  type="text"
                  maxLength={80}
                  value={formDistrict}
                  onChange={(e) => setFormDistrict(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-neutral-600 dark:text-zinc-400">6-Digit Pincode</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={formPincode}
                  onChange={(e) => setFormPincode(normalizePincode(e.target.value))}
                  placeholder="e.g. 123401"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 font-mono text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold text-neutral-600 dark:text-zinc-400">Email (optional)</span>
                <input
                  type="email"
                  maxLength={160}
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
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
              <label className="block">
                <span className="text-xs font-semibold text-neutral-600 dark:text-zinc-400">House No. / गली नंबर</span>
                <input
                  type="text"
                  maxLength={120}
                  value={formStreetNumber}
                  onChange={(e) => setFormStreetNumber(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-neutral-600 dark:text-zinc-400">Landmark</span>
                <input
                  type="text"
                  maxLength={160}
                  value={formLandmark}
                  onChange={(e) => setFormLandmark(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold text-neutral-600 dark:text-zinc-400">Delivery Address</span>
                <textarea
                  rows={2}
                  required
                  minLength={3}
                  maxLength={300}
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleCaptureLocation}
                disabled={locating}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-neutral-50 text-xs font-bold text-neutral-800 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-200 cursor-pointer"
              >
                <LocateFixed className="h-4 w-4 text-orange-600 dark:text-orange-400" />
                <span>{locating ? 'Detecting Location...' : 'Use Current Location'}</span>
              </button>
              <button
                type="button"
                onClick={() => setMapPickerOpen(true)}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-orange-300 bg-orange-50 text-xs font-bold text-orange-700 hover:bg-orange-100 dark:border-orange-500/40 dark:bg-orange-500/15 dark:text-orange-300 cursor-pointer"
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
              {savingProfile ? t('common.loading') : t('common.save')}
            </button>

            <div className="border-t border-neutral-100 dark:border-white/10 pt-5 space-y-2.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-neutral-500 dark:text-zinc-400">
                {t('policy.policiesSupport')}
              </p>
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff6a45] to-[#e03e1a] px-4 text-xs font-extrabold text-white shadow-sm hover:brightness-105 cursor-pointer"
              >
                <LifeBuoy className="h-4 w-4" />
                <span>Instant Help &amp; Live Support Chat</span>
              </button>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {POLICY_LIST.map((slug) => {
                  const meta = POLICY_META[slug];
                  const Icon = meta.icon;
                  return (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => openPolicyPage(slug)}
                      className="flex min-h-[42px] items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 text-xs font-bold text-neutral-800 transition hover:border-orange-300 hover:bg-orange-50 dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-orange-500/40 dark:hover:bg-orange-500/10 cursor-pointer"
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
            <span className="text-sm font-bold text-white whitespace-nowrap">{t('common.viewCart')} →</span>
          </button>
        </div>
      )}

      {/* See All Categories Bottom Sheet */}
      {seeAllCategoriesOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[135] flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 backdrop-blur-xs">
            <div className="w-full max-w-lg max-h-[82dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl dark:bg-[#161b19] dark:border dark:border-white/10">
              <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-white/10">
                <h3 className="text-base font-extrabold text-neutral-950 dark:text-white">
                  {t('cat.categories')}
                </h3>
                <button
                  type="button"
                  onClick={() => setSeeAllCategoriesOpen(false)}
                  aria-label={t('common.close')}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-100 text-neutral-700 dark:bg-zinc-800 dark:text-zinc-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 overflow-y-auto p-5 pb-safe">
                {MAIN_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSeeAllCategoriesOpen(false);
                      setSelectedMainCategory(cat.id);
                      setSelectedSubCategory('ALL');
                    }}
                    className="flex flex-col items-start gap-1 rounded-2xl border border-neutral-200 bg-neutral-50 p-3.5 text-left transition hover:border-orange-400 hover:bg-orange-50 dark:border-white/10 dark:bg-zinc-900 dark:hover:border-orange-500/50 dark:hover:bg-orange-500/10 cursor-pointer"
                  >
                    <span className="text-sm font-extrabold text-neutral-950 dark:text-white">
                      {cat.shortLabel}
                    </span>
                    <span className="text-[11px] text-neutral-500 dark:text-zinc-400 line-clamp-1">
                      {cat.group}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body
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

      {/* Strict Single-Shop Replace Cart Modal */}
      {conflictAdd &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/55 p-4 pt-safe pb-safe pl-safe pr-safe backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-3xl border border-white/60 bg-white p-6 shadow-2xl dg-slide-up dark:border-white/15 dark:bg-[#161b19]">
              <h3 className="text-lg font-extrabold text-neutral-950 dark:text-white">
                {t('cart.modalTitle')}
              </h3>
              <p className="mt-2 text-sm text-neutral-600 dark:text-zinc-300">
                {t('cart.modalDesc', {
                  currentShop: cartShop?.name || 'another shop',
                  newShop:
                    shops.find((s) => s.id === conflictAdd.product.shopId)?.name || 'this shop',
                })}
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setConflictAdd(null)}
                  className="min-h-[44px] rounded-xl border border-neutral-200 bg-white text-sm font-semibold text-neutral-800 transition-all hover:border-neutral-950 active:scale-[0.97] dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-white/10 cursor-pointer"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleAddVariant(conflictAdd.product, conflictAdd.variant, true);
                    setConflictAdd(null);
                  }}
                  className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] text-sm font-bold text-white shadow-md shadow-[#ff5a1f]/25 transition-all hover:brightness-105 active:scale-[0.97] cursor-pointer"
                >
                  {t('cart.replaceCart')}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Floating Mobile Bottom Nav */}
      <nav
        aria-label="Customer Navigation"
        className="fixed left-3 right-3 bottom-0 z-50 mb-[max(12px,env(safe-area-inset-bottom))] grid grid-cols-5 items-center rounded-2xl border border-neutral-200/80 dark:border-white/10 dg-glass-strong py-1 shadow-[0_8px_30px_rgba(10,10,10,0.12)] lg:hidden"
      >
        {(
          [
            { id: 'shops', label: t('nav.shops'), icon: Home, badge: 0 },
            { id: 'search', label: t('nav.home'), icon: Search, badge: 0 },
            { id: 'cart', label: t('nav.cart'), icon: ShoppingCart, badge: cartItemCount },
            { id: 'orders', label: t('nav.orders'), icon: Package, badge: activeOrdersCount },
            { id: 'profile', label: t('nav.profile'), icon: User, badge: 0 },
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
                  setHighlightedProductId(null);
                  setSelectedMainCategory(null);
                }
              }}
              className={`relative flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold transition-all active:scale-[0.93] cursor-pointer ${
                active ? 'text-[#ff5a1f]' : 'text-neutral-500 dark:text-zinc-400'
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
          if (loc.state) setFormState(loc.state);
          if (loc.district) setFormDistrict(loc.district);
          if (loc.city) setFormCity(loc.city);
          if (loc.pincode) setFormPincode(loc.pincode);
          if (loc.streetNumber) setFormStreetNumber((prev) => prev || loc.streetNumber || '');
          setMapPickerOpen(false);
          notify('Exact doorstep location pinned!', 'success');
        }}
        onClose={() => setMapPickerOpen(false)}
      />

      <HelpChatbotPanel
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        userId={user?.uid || ''}
        userName={profile?.name || user?.displayName || 'Customer'}
        userPhone={profile?.phone || user?.phoneNumber || ''}
        role="customer"
      />
    </div>
  );
};
