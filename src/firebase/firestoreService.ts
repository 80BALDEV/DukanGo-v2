import {
  collection,
  deleteDoc,
  doc,
  type DocumentData,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  type QueryDocumentSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

export const DEFAULT_PAGE_SIZE = 20;

export interface PaginatedResult<T> {
  items: T[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

export interface PageMeta {
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

export const ACTIVE_ORDER_STATUSES = [
  'PLACED',
  'ACCEPTED',
  'RIDER_ASSIGNED',
  'PICKED_UP',
  'RETURNING_TO_SHOP',
] as const;
import { calculateTripEarnings, RIDER_PAY_CONFIG } from '../config/pricing';
import { CATEGORY_IMAGES, REWARI_DEFAULT_COORDS } from '../constants/categories';
import { getCommissionCategoryForMain } from '../constants/catalogTree';
import {
  CouponDiscountType,
  MainShopCategory,
  OrderItem,
  OrderTimelineEvent,
  PaymentMode,
  ProductVariant,
  RateCardConfig,
  ShopCategory,
  SparePartVehicleType,
  SupportTicketStatus,
} from '../types/domain';
import {
  AbandonedCartDoc,
  AppReleaseEntry,
  AppReleasesDoc,
  CashDepositDoc,
  CouponDoc,
  CustomerProfileDoc,
  OrderDoc,
  OrderReviewDoc,
  PartnerAccountStatus,
  ProductDoc,
  RateCardDoc,
  ReturnRequestDoc,
  RiderApprovalStatus,
  RiderDoc,
  RiderKycDoc,
  RiderWalletTopupDoc,
  ServiceCityDoc,
  ShopApprovalStatus,
  ShopDoc,
  ShopKycDoc,
  BankVerificationStatus,
  DEFAULT_REFUND_PENDING_MESSAGE,
  FinanceLedgerDoc,
  ManualPayoutMode,
  MasterCatalogItemDoc,
  MasterCatalogVariantTemplate,
  MissedSearchDoc,
  OrderItemIssue,
  ProfitGuardConfigDoc,
  RateAuditLogDoc,
  RefundInternalLogDoc,
  RefundRequestDoc,
  ShopPayoutBankDoc,
  ShopSubscriptionPaymentDoc,
  StaffMemberDoc,
  StaffRoleType,
  SupportTicketDoc,
  SupportTicketMessageDoc,
  SupportUserRole,
  SystemErrorDoc,
  WeeklyPayoutDoc,
  WeeklyPayoutStatus,
} from '../types/firebase';
import { encodeSparePartMetaIntoDescription } from '../utils/accountHelpers';
import {
  buildMasterCatalogDocId,
  buildSearchKeywords,
} from '../utils/catalogSearch';
import {
  calculatePickupBonus,
  DEFAULT_MASTER_RATE_CARD,
  DUKANGO_DEPOSIT_UPI_ID,
  normalizeMasterRateCard,
} from '../utils/distanceFee';
import {
  calcDistanceKm,
  clampStr,
  generateDocId,
  generateOtp4,
  sanitizeUrl,
} from '../utils/format';
import {
  buildServiceCityKey,
  evaluateRiderZoneStatus,
  fetchCityBoundaryFromNominatim,
  inferFullLocation,
  inferStateCity,
  normalizeCityName,
  normalizeDistrictName,
  normalizePincode,
  normalizeStateName,
  reverseGeocodeWithRegion,
  RIDER_OUT_OF_ZONE_MESSAGE,
} from '../utils/location';
import {
  EntityRole,
  formatIdCode,
  ID_CODE_START_SEQ,
  isValidIdCode,
  maxSequenceFromDocs,
} from '../utils/idCode';
import {
  calculateOrderSplit,
  computeDropOtpPocketDelta,
  computeRiderPocketSnapshot,
  isCodAllowedForSubtotal,
} from '../utils/orderSplit';
import { WEEKLY_PAYOUT_ENDPOINT } from '../services/paymentGateway';
import { auth, db, handleFirestoreError, OperationType } from './config';

// Helper to ensure valid non-NaN coordinates within WGS84 bounds
function safeLat(v: number): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < -90 || n > 90) return REWARI_DEFAULT_COORDS.lat;
  return Number(n.toFixed(6));
}

function safeLng(v: number): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < -180 || n > 180) return REWARI_DEFAULT_COORDS.lng;
  return Number(n.toFixed(6));
}

function safePositiveNumber(v: number, fallback: number, maxVal: number): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(maxVal, Number(n.toFixed(2)));
}

function buildOrderTimestampSort(orders: OrderDoc[]): OrderDoc[] {
  return [...orders].sort((a, b) => {
    const ta = a.createdAt?.toMillis?.() ?? 0;
    const tb = b.createdAt?.toMillis?.() ?? 0;
    return tb - ta;
  });
}

function logListenerError(
  error: unknown,
  operationType: OperationType,
  path: string,
  onError?: (err: unknown) => void
): void {
  console.warn(`Firestore listener error (${operationType} ${path}):`, error);
  onError?.(error);
}

// ------------------------------------------------------------------
// Master Rate Card (/app_settings/rate_card)
// ------------------------------------------------------------------
export function subscribeRateCard(onChange: (card: RateCardConfig) => void): Unsubscribe {
  const ref = doc(db, 'app_settings', 'rate_card');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<RateCardDoc>;
        onChange(normalizeMasterRateCard(data));
      } else {
        onChange(normalizeMasterRateCard(DEFAULT_MASTER_RATE_CARD));
      }
    },
    (error) => {
      console.warn('Rate card listener fallback (using defaults):', error);
      onChange(normalizeMasterRateCard(DEFAULT_MASTER_RATE_CARD));
    }
  );
}

export async function updateRateCard(card: RateCardConfig): Promise<void> {
  const path = 'app_settings/rate_card';
  const normalized = normalizeMasterRateCard(card);
  try {
    await setDoc(doc(db, 'app_settings', 'rate_card'), {
      deliveryTier1MaxKm: normalized.deliveryTier1MaxKm,
      deliveryTier1Fee: normalized.deliveryTier1Fee,
      deliveryTier2MaxKm: normalized.deliveryTier2MaxKm,
      deliveryTier2Fee: normalized.deliveryTier2Fee,
      deliveryExtraPerKm: normalized.deliveryExtraPerKm,
      minOrderAbove5Km: normalized.minOrderAbove5Km,
      riderTier1Pay: normalized.riderTier1Pay,
      riderTier2Pay: normalized.riderTier2Pay,
      riderExtraPerKm: normalized.riderExtraPerKm,
      returnPerKmRate: normalized.returnPerKmRate,
      pickupBonusFreeKm: normalized.pickupBonusFreeKm,
      pickupBonusPerKm: normalized.pickupBonusPerKm,
      pickupBonusMax: normalized.pickupBonusMax,
      pickupMaxAssignKm: normalized.pickupMaxAssignKm,
      rainSurgeEnabled: normalized.rainSurgeEnabled,
      rainSurgeAmount: normalized.rainSurgeAmount,
      commissions: normalized.commissions,
      BASE_PAY: normalized.riderTier1Pay,
      BASE_DISTANCE_KM: normalized.deliveryTier1MaxKm,
      PER_KM_RATE: normalized.riderExtraPerKm,
      RETURN_PER_KM_RATE: normalized.returnPerKmRate,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ------------------------------------------------------------------
// In-App Self-Update Releases (/settings/appReleases)
// ------------------------------------------------------------------
function sanitizeReleaseEntry(entry: Partial<AppReleaseEntry> | undefined): AppReleaseEntry {
  const versionName = clampStr(entry?.versionName || '1.0.0', 32) || '1.0.0';
  const rawCode = Math.round(Number(entry?.versionCode ?? 1));
  const versionCode = Number.isFinite(rawCode) ? Math.max(1, Math.min(100000, rawCode)) : 1;
  const rawUrl = clampStr(entry?.apkUrl || '', 500);
  let apkUrl = '';
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'https:') {
        apkUrl = parsed.toString().slice(0, 500);
      }
    } catch {
      apkUrl = '';
    }
  }
  const notes = clampStr(entry?.notes || '', 600);
  const forceUpdate = Boolean(entry?.forceUpdate);
  return { versionName, versionCode, apkUrl, notes, forceUpdate };
}

export function subscribeAppReleases(
  onChange: (releases: AppReleasesDoc | null) => void
): Unsubscribe {
  const ref = doc(db, 'settings', 'appReleases');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      const data = snap.data() as Partial<AppReleasesDoc>;
      onChange({
        customer: sanitizeReleaseEntry(data.customer),
        shopkeeper: sanitizeReleaseEntry(data.shopkeeper),
        rider: sanitizeReleaseEntry(data.rider),
        admin: sanitizeReleaseEntry(data.admin),
        updatedAt: data.updatedAt ?? null,
      });
    },
    (error) => {
      console.warn('App releases listener skipped:', error);
      onChange(null);
    }
  );
}

export async function saveAppReleases(
  releases: Omit<AppReleasesDoc, 'updatedAt'>
): Promise<void> {
  const path = 'settings/appReleases';
  try {
    await setDoc(doc(db, 'settings', 'appReleases'), {
      customer: sanitizeReleaseEntry(releases.customer),
      shopkeeper: sanitizeReleaseEntry(releases.shopkeeper),
      rider: sanitizeReleaseEntry(releases.rider),
      admin: sanitizeReleaseEntry(releases.admin),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ------------------------------------------------------------------
// Customer Profile (/customers/{uid})
// ------------------------------------------------------------------
export async function getCustomerProfile(uid: string): Promise<CustomerProfileDoc | null> {
  const path = `customers/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'customers', uid));
    return snap.exists() ? (snap.data() as CustomerProfileDoc) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeAllCustomers(
  onChange: (customers: CustomerProfileDoc[]) => void,
  onError?: (err: unknown) => void,
  onPageMeta?: (meta: PageMeta) => void,
  pageLimit = DEFAULT_PAGE_SIZE
): Unsubscribe {
  const q = query(collection(db, 'customers'), limit(pageLimit));
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        snap.docs.map((d) => {
          const data = d.data() as CustomerProfileDoc;
          return { ...data, uid: data.uid || d.id };
        })
      );
      onPageMeta?.({
        lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
        hasMore: snap.docs.length >= pageLimit,
      });
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'customers', onError);
    }
  );
}

export async function fetchAdminCustomersPage(
  pageSize = DEFAULT_PAGE_SIZE,
  lastDoc?: QueryDocumentSnapshot<DocumentData> | null
): Promise<PaginatedResult<CustomerProfileDoc>> {
  const constraints = lastDoc
    ? [startAfter(lastDoc), limit(pageSize)]
    : [limit(pageSize)];
  const snap = await getDocs(query(collection(db, 'customers'), ...constraints));
  return {
    items: snap.docs.map((d) => {
      const data = d.data() as CustomerProfileDoc;
      return { ...data, uid: data.uid || d.id };
    }),
    lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
    hasMore: snap.docs.length >= pageSize,
  };
}

export async function saveCustomerProfile(
  uid: string,
  input: {
    name: string;
    email?: string;
    phone: string;
    photoUrl?: string;
    address: string;
    streetNumber?: string;
    landmark?: string;
    pincode?: string;
    state?: string;
    district?: string;
    city?: string;
    village?: string;
    lat: number;
    lng: number;
  },
  isNew: boolean
): Promise<void> {
  const path = `customers/${uid}`;
  const fullLoc = inferFullLocation({
    state: input.state,
    district: input.district,
    city: input.city,
    village: input.village,
    address: input.address,
    landmark: input.landmark,
    lat: input.lat,
    lng: input.lng,
  });
  const cleanPin = normalizePincode(input.pincode);
  const payload = {
    uid,
    name: clampStr(input.name, 100) || 'Customer',
    email: clampStr(input.email, 160),
    phone: clampStr(input.phone, 24),
    photoUrl: sanitizeUrl(input.photoUrl, '', 100000),
    address: clampStr(input.address, 300),
    streetNumber: clampStr(input.streetNumber, 120),
    landmark: clampStr(input.landmark, 160),
    pincode: cleanPin,
    state: clampStr(fullLoc.state, 80),
    district: clampStr(fullLoc.district, 80),
    city: clampStr(fullLoc.city, 80),
    village: clampStr(fullLoc.village, 100),
    lat: safeLat(input.lat),
    lng: safeLng(input.lng),
    updatedAt: serverTimestamp(),
  };
  try {
    if (isNew) {
      const idCode = await allocateIdCode('customer');
      await setDoc(doc(db, 'customers', uid), {
        ...payload,
        ...(idCode ? { idCode } : {}),
        joinedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'customers', uid), {
        name: payload.name,
        email: payload.email,
        phone: payload.phone,
        photoUrl: payload.photoUrl,
        address: payload.address,
        streetNumber: payload.streetNumber,
        landmark: payload.landmark,
        pincode: payload.pincode,
        state: payload.state,
        district: payload.district,
        city: payload.city,
        village: payload.village,
        lat: payload.lat,
        lng: payload.lng,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

// ------------------------------------------------------------------
// Shops & Shop KYC (/shops/{uid}, /shopKyc/{uid})
// ------------------------------------------------------------------
export async function getShopKyc(uid: string): Promise<ShopKycDoc | null> {
  const path = `shopKyc/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'shopKyc', uid));
    return snap.exists() ? (snap.data() as ShopKycDoc) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeMyShop(
  uid: string,
  onChange: (shop: ShopDoc | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `shops/${uid}`;
  return onSnapshot(
    doc(db, 'shops', uid),
    (snap) => {
      onChange(snap.exists() ? (snap.data() as ShopDoc) : null);
    },
    (error) => {
      logListenerError(error, OperationType.GET, path, onError);
    }
  );
}

export function subscribeApprovedShops(
  onChange: (shops: ShopDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'shops'),
    where('approvalStatus', '==', 'APPROVED'),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        snap.docs.map((d) => {
          const data = d.data() as ShopDoc;
          return { ...data, id: data.id || d.id };
        })
      );
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'shops', onError);
    }
  );
}

export function subscribeAllShops(
  onChange: (shops: ShopDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'shops'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        snap.docs.map((d) => {
          const data = d.data() as ShopDoc;
          return { ...data, id: data.id || d.id };
        })
      );
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'shops', onError);
    }
  );
}

export function subscribeAllShopKyc(
  onChange: (kycMap: Record<string, ShopKycDoc>) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'shopKyc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, ShopKycDoc> = {};
      snap.docs.forEach((d) => {
        map[d.id] = d.data() as ShopKycDoc;
      });
      onChange(map);
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'shopKyc', onError);
    }
  );
}

export async function submitShopRegistration(
  uid: string,
  input: {
    ownerName: string;
    email?: string;
    phone: string;
    profilePhotoUrl?: string;
    shopName: string;
    shopNumber: string;
    category: ShopCategory;
    shopCategory?: MainShopCategory;
    address: string;
    streetNumber?: string;
    landmark?: string;
    pincode?: string;
    state?: string;
    district?: string;
    city?: string;
    village?: string;
    lat: number;
    lng: number;
    upiId: string;
    image?: string;
    bannerPhotoUrl?: string;
    shopPhotos?: string[];
    cardType: string;
    cardNumber: string;
    cardImageUrl?: string;
    aadhaarNumber?: string;
    aadhaarPhotoUrl?: string;
    panNumber?: string;
    panPhotoUrl?: string;
    shopLicenseNumber?: string;
    shopLicensePhotoUrl?: string;
    drugLicenseNumber?: string;
    drugLicensePhotoUrl?: string;
    fssaiNumber?: string;
    fssaiPhotoUrl?: string;
  },
  isResubmit = false
): Promise<void> {
  const path = `shops/${uid}`;
  const batch = writeBatch(db);
  const shopRef = doc(db, 'shops', uid);
  const kycRef = doc(db, 'shopKyc', uid);

  const safeShopPhotos = (input.shopPhotos || [])
    .slice(0, 4)
    .map((u) => sanitizeUrl(u, '', 100000))
    .filter((u): u is string => Boolean(u));
  const safeBanner = sanitizeUrl(
    safeShopPhotos[0] || input.bannerPhotoUrl || input.image,
    CATEGORY_IMAGES[input.category],
    100000
  );
  const safeProfile = sanitizeUrl(input.profilePhotoUrl, '', 90000);
  const safeCardImg = sanitizeUrl(input.cardImageUrl, '', 90000);
  const safeAadhaarImg = sanitizeUrl(input.aadhaarPhotoUrl, '', 90000);
  const safePanImg = sanitizeUrl(input.panPhotoUrl, '', 90000);
  const safeShopLicImg = sanitizeUrl(input.shopLicensePhotoUrl, '', 90000);
  const safeDrugLicImg = sanitizeUrl(input.drugLicensePhotoUrl, '', 90000);
  const safeFssaiImg = sanitizeUrl(input.fssaiPhotoUrl, '', 90000);

  const kycFields: Record<string, unknown> = {
    ownerName: clampStr(input.ownerName, 100),
    email: clampStr(input.email, 160),
    phone: clampStr(input.phone, 24),
    shopNumber: clampStr(input.shopNumber, 40),
    cardType: clampStr(input.cardType, 60),
    cardNumber: clampStr(input.cardNumber, 60),
    cardImageUrl: safeCardImg || safeShopLicImg,
    profilePhotoUrl: safeProfile,
    bannerPhotoUrl: safeBanner,
    ...(safeShopPhotos.length > 0 ? { shopPhotos: safeShopPhotos } : {}),
    aadhaarNumber: clampStr(input.aadhaarNumber, 32),
    aadhaarPhotoUrl: safeAadhaarImg,
    panNumber: clampStr(input.panNumber?.toUpperCase(), 24),
    panPhotoUrl: safePanImg,
    shopLicenseNumber: clampStr(input.shopLicenseNumber, 60),
    shopLicensePhotoUrl: safeShopLicImg,
    drugLicenseNumber: clampStr(input.drugLicenseNumber, 60),
    drugLicensePhotoUrl: safeDrugLicImg,
    fssaiNumber: clampStr(input.fssaiNumber, 60),
    fssaiPhotoUrl: safeFssaiImg,
    ...(isResubmit ? { resubmittedAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  };

  const resolvedCategory = input.shopCategory
    ? getCommissionCategoryForMain(input.shopCategory)
    : input.category;
  const fullLoc = inferFullLocation({
    state: input.state,
    district: input.district,
    city: input.city,
    village: input.village,
    address: input.address,
    landmark: input.landmark,
    lat: input.lat,
    lng: input.lng,
  });

  const cleanPin = normalizePincode(input.pincode);
  const cleanStreet = clampStr(input.streetNumber || input.shopNumber, 120);

  if (isResubmit) {
    // Strictly keep owner resubmit keys within firestore.rules hasOnly(...) list
    batch.update(shopRef, {
      name: clampStr(input.shopName, 120),
      category: resolvedCategory,
      ...(input.shopCategory ? { shopCategory: input.shopCategory } : {}),
      address: clampStr(input.address, 260),
      streetNumber: cleanStreet,
      landmark: clampStr(input.landmark, 160),
      pincode: cleanPin,
      state: clampStr(fullLoc.state, 80),
      district: clampStr(fullLoc.district, 80),
      city: clampStr(fullLoc.city, 80),
      village: clampStr(fullLoc.village, 100),
      lat: safeLat(input.lat),
      lng: safeLng(input.lng),
      image: safeBanner,
      upiId: clampStr(input.upiId, 100),
      etaMinutes: '20–30 min',
      approvalStatus: 'PENDING_KYC',
      updatedAt: serverTimestamp(),
    });
    batch.update(kycRef, kycFields);
  } else {
    const idCode = await allocateIdCode('shop');
    batch.set(shopRef, {
      id: uid,
      ...(idCode ? { idCode } : {}),
      ownerUid: uid,
      name: clampStr(input.shopName, 120),
      category: resolvedCategory,
      ...(input.shopCategory ? { shopCategory: input.shopCategory } : {}),
      address: clampStr(input.address, 260),
      streetNumber: cleanStreet,
      landmark: clampStr(input.landmark, 160),
      pincode: cleanPin,
      state: clampStr(fullLoc.state, 80),
      district: clampStr(fullLoc.district, 80),
      city: clampStr(fullLoc.city, 80),
      village: clampStr(fullLoc.village, 100),
      lat: safeLat(input.lat),
      lng: safeLng(input.lng),
      image: safeBanner,
      ...(safeShopPhotos.length > 0 ? { shopPhotos: safeShopPhotos } : {}),
      upiId: clampStr(input.upiId, 100),
      etaMinutes: '20–30 min',
      rating: 4.8,
      reviewCount: 0,
      isOpen: true,
      isPromoted: false,
      isFeatured: false,
      subscriptionActive: false,
      approvalStatus: 'PENDING_KYC',
      accountStatus: 'active',
      joinedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(kycRef, {
      ownerUid: uid,
      ...kycFields,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  // Non-blocking: auto-discover city in /serviceCities with OSM boundary (defaults OFF until Admin enables)
  void ensureServiceCityWithBoundary({
    state: fullLoc.state,
    district: fullLoc.district,
    city: fullLoc.city,
    pincode: cleanPin,
  }).catch(() => {
    // Non-fatal if Nominatim or city sync is temporarily unavailable
  });
}

export async function updateShopOpenToggle(shopId: string, isOpen: boolean): Promise<void> {
  const path = `shops/${shopId}`;
  try {
    await updateDoc(doc(db, 'shops', shopId), {
      isOpen,
      ...(isOpen
        ? {
            pausedUntil: null,
            consecutiveMissedOrders: 0,
            autoPausedReason: '',
          }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordShopMissedOrder(
  shop: Pick<ShopDoc, 'id' | 'consecutiveMissedOrders'>,
  reason = 'Missed incoming orders without accepting'
): Promise<{ missedCount: number; autoPaused: boolean; pausedUntil: string | null }> {
  const path = `shops/${shop.id}`;
  const current = Math.max(0, Math.min(99, Math.round(shop.consecutiveMissedOrders || 0)));
  const nextCount = current + 1;
  const shouldPause = nextCount >= 3;
  const pausedUntil = shouldPause ? new Date(Date.now() + 30 * 60_000).toISOString() : null;
  try {
    await updateDoc(doc(db, 'shops', shop.id), {
      consecutiveMissedOrders: nextCount,
      ...(shouldPause
        ? {
            isOpen: false,
            pausedUntil,
            autoPausedReason: clampStr(reason, 160),
          }
        : {}),
      updatedAt: serverTimestamp(),
    });
    return { missedCount: nextCount, autoPaused: shouldPause, pausedUntil };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resetShopMissedOrders(shopId: string): Promise<void> {
  const path = `shops/${shopId}`;
  try {
    await updateDoc(doc(db, 'shops', shopId), {
      consecutiveMissedOrders: 0,
      pausedUntil: null,
      autoPausedReason: '',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal reset
  }
}

export async function setShopApprovalStatus(
  shopId: string,
  approvalStatus: ShopApprovalStatus,
  verifiedShopCategory?: MainShopCategory
): Promise<void> {
  const path = `shops/${shopId}`;
  try {
    const shopRef = doc(db, 'shops', shopId);
    const patch: Record<string, unknown> = {
      approvalStatus,
      ...(verifiedShopCategory
        ? {
            shopCategory: verifiedShopCategory,
            category: getCommissionCategoryForMain(verifiedShopCategory),
          }
        : {}),
      ...(approvalStatus !== 'APPROVED' ? { isOpen: false } : {}),
      ...(approvalStatus === 'APPROVED'
        ? {
            rejectionReason: '',
            flaggedFields: [],
            resubmittedAt: null,
          }
        : {}),
      updatedAt: serverTimestamp(),
    };
    if (approvalStatus === 'APPROVED') {
      const [existingSnap, kycSnap] = await Promise.all([
        getDoc(shopRef),
        getDoc(doc(db, 'shopKyc', shopId)).catch(() => null),
      ]);
      const existing = existingSnap.exists() ? (existingSnap.data() as Partial<ShopDoc>) : null;
      if (!existing?.joinedAt) {
        patch.joinedAt = existing?.createdAt || existing?.registeredAt || serverTimestamp();
      }
      // Mirror multi-angle shop photos from private shopKyc onto public shop doc for Riders
      const kycData = kycSnap && kycSnap.exists() ? (kycSnap.data() as Partial<ShopKycDoc>) : null;
      if (Array.isArray(kycData?.shopPhotos) && kycData.shopPhotos.length > 0) {
        patch.shopPhotos = kycData.shopPhotos.slice(0, 4);
        if (kycData.shopPhotos[0]) {
          patch.image = kycData.shopPhotos[0];
        }
      }
    }
    await updateDoc(shopRef, patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateShopPhotosForOwner(
  shopId: string,
  photos: string[]
): Promise<void> {
  const safePhotos = photos
    .slice(0, 4)
    .map((u) => sanitizeUrl(u, '', 100000))
    .filter((u): u is string => Boolean(u));
  if (safePhotos.length === 0) {
    throw new Error('Please upload at least one valid shop photo.');
  }
  const batch = writeBatch(db);
  batch.update(doc(db, 'shopKyc', shopId), {
    shopPhotos: safePhotos,
    bannerPhotoUrl: safePhotos[0],
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'shops', shopId), {
    image: safePhotos[0],
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `shopKyc/${shopId}`);
  }
}

export async function rejectPartnerWithRemarks(
  kind: 'shop' | 'rider',
  id: string,
  input: {
    reason: string;
    flaggedFields?: string[];
  }
): Promise<void> {
  const cleanReason = clampStr(input.reason, 400);
  if (!cleanReason) {
    throw new Error('Please enter remarks explaining why this application was rejected.');
  }
  const cleanFields = (input.flaggedFields || []).map((f) => clampStr(f, 60)).filter(Boolean).slice(0, 10);
  const collectionName = kind === 'shop' ? 'shops' : 'riders';
  const path = `${collectionName}/${id}`;
  try {
    await updateDoc(doc(db, collectionName, id), {
      approvalStatus: 'REJECTED',
      rejectionReason: cleanReason,
      rejectedAt: serverTimestamp(),
      flaggedFields: cleanFields,
      resubmittedAt: null,
      ...(kind === 'shop' ? { isOpen: false } : { isOnline: false }),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePartnerAccountStatus(
  kind: 'shop' | 'rider',
  id: string,
  input: {
    status: PartnerAccountStatus;
    blockedDays?: number;
    reason?: string;
  }
): Promise<void> {
  const collectionName = kind === 'shop' ? 'shops' : 'riders';
  const path = `${collectionName}/${id}`;
  const cleanReason = clampStr(input.reason || '', 400);
  const patch: Record<string, unknown> = {
    accountStatus: input.status,
    updatedAt: serverTimestamp(),
  };

  if (input.status === 'active') {
    patch.blockedUntil = null;
    patch.blockedDays = null;
    patch.blockReason = '';
    patch.blockedAt = null;
    if (kind === 'rider') {
      // Restore legacy BLOCKED status back to APPROVED if present
      const snap = await getDoc(doc(db, 'riders', id)).catch(() => null);
      if (snap?.exists() && (snap.data() as Partial<RiderDoc>).approvalStatus === 'BLOCKED') {
        patch.approvalStatus = 'APPROVED';
      }
    }
  } else if (input.status === 'temp_blocked') {
    if (!cleanReason) throw new Error('Please enter a reason for suspending this account.');
    const days = Math.max(1, Math.min(3650, Math.round(Number(input.blockedDays) || 7)));
    const blockedUntilIso = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    patch.blockedDays = days;
    patch.blockedUntil = blockedUntilIso;
    patch.blockReason = cleanReason;
    patch.blockedAt = serverTimestamp();
    patch[kind === 'shop' ? 'isOpen' : 'isOnline'] = false;
  } else {
    if (!cleanReason) throw new Error('Please enter a reason for permanently blocking this account.');
    patch.blockedDays = null;
    patch.blockedUntil = null;
    patch.blockReason = cleanReason;
    patch.blockedAt = serverTimestamp();
    patch[kind === 'shop' ? 'isOpen' : 'isOnline'] = false;
  }

  try {
    await updateDoc(doc(db, collectionName, id), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateShopStoreSale(
  shopId: string,
  storeSaleActive: boolean,
  storeSalePercent: number
): Promise<void> {
  const path = `shops/${shopId}`;
  const pct = Math.max(0, Math.min(95, Math.round(Number(storeSalePercent) || 0)));
  try {
    await updateDoc(doc(db, 'shops', shopId), {
      storeSaleActive: Boolean(storeSaleActive && pct > 0),
      storeSalePercent: pct,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminSetShopOffersDisabled(
  shopId: string,
  disabled: boolean
): Promise<void> {
  const path = `shops/${shopId}`;
  try {
    await updateDoc(doc(db, 'shops', shopId), {
      offersDisabledByAdmin: disabled,
      ...(disabled ? { storeSaleActive: false } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateShopPromotion(
  shopId: string,
  patch: {
    isPromoted?: boolean;
    isFeatured?: boolean;
    subscriptionActive?: boolean;
  }
): Promise<void> {
  const path = `shops/${shopId}`;
  try {
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (typeof patch.isPromoted === 'boolean') cleanPatch.isPromoted = patch.isPromoted;
    if (typeof patch.isFeatured === 'boolean') cleanPatch.isFeatured = patch.isFeatured;
    if (typeof patch.subscriptionActive === 'boolean') {
      cleanPatch.subscriptionActive = patch.subscriptionActive;
    }
    await updateDoc(doc(db, 'shops', shopId), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeShopAndKyc(shopId: string): Promise<void> {
  const path = `shops/${shopId}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'shops', shopId));
  batch.delete(doc(db, 'shopKyc', shopId));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Products (/products/{productId})
// ------------------------------------------------------------------
export function subscribeAllProducts(
  onChange: (products: ProductDoc[]) => void,
  onError?: (err: unknown) => void,
  onPageMeta?: (meta: PageMeta) => void,
  pageLimit = DEFAULT_PAGE_SIZE
): Unsubscribe {
  const q = query(collection(db, 'products'), limit(pageLimit));
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        snap.docs.map((d) => {
          const data = d.data() as ProductDoc;
          return { ...data, id: data.id || d.id };
        })
      );
      onPageMeta?.({
        lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
        hasMore: snap.docs.length >= pageLimit,
      });
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'products', onError);
    }
  );
}

export async function fetchProductsPage(
  pageSize = DEFAULT_PAGE_SIZE,
  lastDoc?: QueryDocumentSnapshot<DocumentData> | null
): Promise<PaginatedResult<ProductDoc>> {
  const constraints = lastDoc
    ? [startAfter(lastDoc), limit(pageSize)]
    : [limit(pageSize)];
  const snap = await getDocs(query(collection(db, 'products'), ...constraints));
  return {
    items: snap.docs.map((d) => {
      const data = d.data() as ProductDoc;
      return { ...data, id: data.id || d.id };
    }),
    lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
    hasMore: snap.docs.length >= pageSize,
  };
}

export function subscribeShopProducts(
  shopId: string,
  onChange: (products: ProductDoc[]) => void,
  onError?: (err: unknown) => void,
  onPageMeta?: (meta: PageMeta) => void,
  pageLimit = DEFAULT_PAGE_SIZE
): Unsubscribe {
  const q = query(collection(db, 'products'), where('shopId', '==', shopId), limit(pageLimit));
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        snap.docs.map((d) => {
          const data = d.data() as ProductDoc;
          return { ...data, id: data.id || d.id };
        })
      );
      onPageMeta?.({
        lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
        hasMore: snap.docs.length >= pageLimit,
      });
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'products', onError);
    }
  );
}

export async function fetchShopProductsPage(
  shopId: string,
  pageSize = DEFAULT_PAGE_SIZE,
  lastDoc?: QueryDocumentSnapshot<DocumentData> | null
): Promise<PaginatedResult<ProductDoc>> {
  const q = lastDoc
    ? query(
        collection(db, 'products'),
        where('shopId', '==', shopId),
        startAfter(lastDoc),
        limit(pageSize)
      )
    : query(collection(db, 'products'), where('shopId', '==', shopId), limit(pageSize));
  const snap = await getDocs(q);
  return {
    items: snap.docs.map((d) => {
      const data = d.data() as ProductDoc;
      return { ...data, id: data.id || d.id };
    }),
    lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
    hasMore: snap.docs.length >= pageSize,
  };
}

function sanitizeProductVariants(variants?: ProductVariant[]): ProductVariant[] {
  if (!Array.isArray(variants) || variants.length === 0) return [];
  return variants.slice(0, 15).map((v, idx) => {
    const cleanPrice = Math.max(1, safePositiveNumber(v.price, 1, 500000));
    const cleanMrp =
      Number(v.mrp) > cleanPrice ? safePositiveNumber(v.mrp, cleanPrice, 500000) : 0;
    const cleanQty = Math.max(0.01, Math.min(10000, Number(v.quantity) || 1));
    const cleanUnit = clampStr(v.unit, 24) || 'piece';
    const cleanStock = Math.max(0, Math.min(100000, Math.floor(Number(v.stock) || 0)));
    const cleanLabel = clampStr(v.label, 40) || `${cleanQty} ${cleanUnit}`.trim();
    const out: ProductVariant = {
      id: clampStr(v.id, 40).replace(/[^a-zA-Z0-9_-]/g, '') || `v-${idx + 1}`,
      quantity: Number(cleanQty.toFixed(2)),
      unit: cleanUnit,
      label: cleanLabel,
      mrp: cleanMrp,
      price: cleanPrice,
      stock: cleanStock,
      inStock: Boolean(v.inStock) && cleanStock > 0,
    };
    if (v.color && v.color.trim()) {
      out.color = clampStr(v.color, 32);
    }
    return out;
  });
}

export async function addProduct(input: {
  shopId: string;
  ownerUid: string;
  name: string;
  brand?: string;
  netQuantity?: string;
  description?: string;
  unit: string;
  price: number;
  mrp?: number;
  inStock: boolean;
  shopCategory?: MainShopCategory;
  subCategory?: string;
  childCategory?: string;
  color?: string;
  requiresRx?: boolean;
  isEggless?: boolean;
  veg?: boolean;
  imageUrl?: string;
  lowStockThreshold?: number;
  variants?: ProductVariant[];
  vehicleType?: SparePartVehicleType;
  partGroup?: string;
  compatibleModels?: string;
}): Promise<void> {
  const id = generateDocId('prod');
  const path = `products/${id}`;
  const cleanVariants = sanitizeProductVariants(input.variants);
  const primaryVariant =
    cleanVariants.find((v) => v.inStock) || cleanVariants[0] || null;
  const cleanPrice = primaryVariant
    ? primaryVariant.price
    : Math.max(1, safePositiveNumber(input.price, 1, 500000));
  const rawMrp = primaryVariant ? primaryVariant.mrp : input.mrp;
  const cleanMrp =
    typeof rawMrp === 'number' && rawMrp > 0
      ? Math.max(cleanPrice, safePositiveNumber(rawMrp, cleanPrice, 500000))
      : 0;
  const cleanUnit = primaryVariant
    ? clampStr(primaryVariant.label, 40)
    : clampStr(input.unit, 40) || '1 pc';
  const cleanInStock = primaryVariant
    ? cleanVariants.some((v) => v.inStock)
    : Boolean(input.inStock);
  const safeImage = input.imageUrl ? sanitizeUrl(input.imageUrl, '', 90000) : '';
  const cleanBrand = input.brand ? clampStr(input.brand, 80) : '';
  const cleanNetQty = input.netQuantity ? clampStr(input.netQuantity, 60) : '';
  const cleanLowStock =
    typeof input.lowStockThreshold === 'number' && Number.isFinite(input.lowStockThreshold)
      ? Math.max(0, Math.min(1000, Math.round(input.lowStockThreshold)))
      : 5;
  const isAutoPart = input.shopCategory === 'Automobile & Spare Parts';
  const finalDesc = isAutoPart
    ? clampStr(
        encodeSparePartMetaIntoDescription(input.description || '', {
          vehicleType: input.vehicleType,
          partGroup: input.partGroup,
          compatibleModels: input.compatibleModels,
        }),
        300
      )
    : clampStr(input.description, 300);

  try {
    await setDoc(doc(db, 'products', id), {
      id,
      shopId: input.shopId,
      ownerUid: input.ownerUid,
      name: clampStr(input.name, 120),
      ...(cleanBrand ? { brand: cleanBrand } : {}),
      ...(cleanNetQty ? { netQuantity: cleanNetQty } : {}),
      description: finalDesc,
      unit: cleanUnit,
      price: cleanPrice,
      ...(cleanMrp > 0 ? { mrp: cleanMrp } : {}),
      inStock: cleanInStock,
      lowStockThreshold: cleanLowStock,
      ...(input.shopCategory ? { shopCategory: input.shopCategory } : {}),
      ...(input.subCategory ? { subCategory: clampStr(input.subCategory, 80) } : {}),
      ...(input.childCategory ? { childCategory: clampStr(input.childCategory, 80) } : {}),
      ...(input.color ? { color: clampStr(input.color, 32) } : {}),
      ...(typeof input.requiresRx === 'boolean' ? { requiresRx: input.requiresRx } : {}),
      ...(typeof input.isEggless === 'boolean' ? { isEggless: input.isEggless } : {}),
      ...(typeof input.veg === 'boolean' ? { veg: input.veg } : {}),
      ...(safeImage ? { imageUrl: safeImage } : {}),
      ...(cleanVariants.length > 0 ? { variants: cleanVariants } : {}),
      ...(isAutoPart && input.vehicleType ? { vehicleType: input.vehicleType } : {}),
      ...(isAutoPart && input.partGroup ? { partGroup: clampStr(input.partGroup, 60) } : {}),
      ...(isAutoPart && input.compatibleModels ? { compatibleModels: clampStr(input.compatibleModels, 140) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProductFull(
  productId: string,
  input: {
    name: string;
    brand?: string;
    netQuantity?: string;
    description?: string;
    unit: string;
    price: number;
    mrp?: number;
    inStock: boolean;
    shopCategory?: MainShopCategory;
    subCategory?: string;
    childCategory?: string;
    color?: string;
    requiresRx?: boolean;
    isEggless?: boolean;
    veg?: boolean;
    imageUrl?: string;
    lowStockThreshold?: number;
    variants?: ProductVariant[];
    vehicleType?: SparePartVehicleType;
    partGroup?: string;
    compatibleModels?: string;
  }
): Promise<void> {
  const path = `products/${productId}`;
  const cleanVariants = sanitizeProductVariants(input.variants);
  const primaryVariant =
    cleanVariants.find((v) => v.inStock) || cleanVariants[0] || null;
  const cleanPrice = primaryVariant
    ? primaryVariant.price
    : Math.max(1, safePositiveNumber(input.price, 1, 500000));
  const rawMrp = primaryVariant ? primaryVariant.mrp : input.mrp;
  const cleanMrp =
    typeof rawMrp === 'number' && rawMrp > 0
      ? Math.max(cleanPrice, safePositiveNumber(rawMrp, cleanPrice, 500000))
      : 0;
  const cleanUnit = primaryVariant
    ? clampStr(primaryVariant.label, 40)
    : clampStr(input.unit, 40) || '1 pc';
  const cleanInStock = primaryVariant
    ? cleanVariants.some((v) => v.inStock)
    : Boolean(input.inStock);
  const safeImage = input.imageUrl ? sanitizeUrl(input.imageUrl, '', 90000) : '';
  const isAutoPart = input.shopCategory === 'Automobile & Spare Parts';
  const finalDesc = isAutoPart
    ? clampStr(
        encodeSparePartMetaIntoDescription(input.description || '', {
          vehicleType: input.vehicleType,
          partGroup: input.partGroup,
          compatibleModels: input.compatibleModels,
        }),
        300
      )
    : clampStr(input.description, 300);

  // Strictly keep keys inside firestore.rules products owner update hasOnly(...) list
  const patch: Record<string, unknown> = {
    name: clampStr(input.name, 120),
    description: finalDesc,
    unit: cleanUnit,
    price: cleanPrice,
    mrp: cleanMrp,
    inStock: cleanInStock,
    variants: cleanVariants,
    updatedAt: serverTimestamp(),
  };
  if (typeof input.brand === 'string') patch.brand = clampStr(input.brand, 80);
  if (typeof input.netQuantity === 'string') patch.netQuantity = clampStr(input.netQuantity, 60);
  if (input.shopCategory) patch.shopCategory = input.shopCategory;
  if (typeof input.subCategory === 'string') patch.subCategory = clampStr(input.subCategory, 80);
  if (typeof input.childCategory === 'string') patch.childCategory = clampStr(input.childCategory, 80);
  if (typeof input.color === 'string') patch.color = clampStr(input.color, 32);
  if (typeof input.requiresRx === 'boolean') patch.requiresRx = input.requiresRx;
  if (typeof input.isEggless === 'boolean') patch.isEggless = input.isEggless;
  if (typeof input.veg === 'boolean') patch.veg = input.veg;
  if (typeof input.lowStockThreshold === 'number' && Number.isFinite(input.lowStockThreshold)) {
    patch.lowStockThreshold = Math.max(0, Math.min(1000, Math.round(input.lowStockThreshold)));
  }
  if (safeImage) patch.imageUrl = safeImage;

  try {
    await updateDoc(doc(db, 'products', productId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProductPrice(
  productId: string,
  price: number,
  mrp?: number
): Promise<void> {
  const path = `products/${productId}`;
  const cleanPrice = Math.max(1, safePositiveNumber(price, 1, 500000));
  const patch: Record<string, unknown> = {
    price: cleanPrice,
    updatedAt: serverTimestamp(),
  };
  if (typeof mrp === 'number' && mrp > 0) {
    patch.mrp = Math.max(cleanPrice, safePositiveNumber(mrp, cleanPrice, 500000));
  } else if (mrp === 0) {
    patch.mrp = 0;
  }
  try {
    await updateDoc(doc(db, 'products', productId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminSetProductOfferDisabled(
  productId: string,
  disabled: boolean
): Promise<void> {
  const path = `products/${productId}`;
  try {
    await updateDoc(doc(db, 'products', productId), {
      offerDisabledByAdmin: disabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleProductStock(productId: string, inStock: boolean): Promise<void> {
  const path = `products/${productId}`;
  try {
    await updateDoc(doc(db, 'products', productId), {
      inStock,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeProduct(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Riders & Rider KYC (/riders/{uid}, /riderKyc/{uid})
// ------------------------------------------------------------------
export async function getRiderKyc(uid: string): Promise<RiderKycDoc | null> {
  const path = `riderKyc/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'riderKyc', uid));
    return snap.exists() ? (snap.data() as RiderKycDoc) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeMyRider(
  uid: string,
  onChange: (rider: RiderDoc | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `riders/${uid}`;
  return onSnapshot(
    doc(db, 'riders', uid),
    (snap) => {
      onChange(snap.exists() ? (snap.data() as RiderDoc) : null);
    },
    (error) => {
      logListenerError(error, OperationType.GET, path, onError);
    }
  );
}

export function subscribeApprovedRiders(onChange: (riders: RiderDoc[]) => void): Unsubscribe {
  const q = query(
    collection(db, 'riders'),
    where('approvalStatus', '==', 'APPROVED'),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        snap.docs.map((d) => {
          const data = d.data() as RiderDoc;
          return { ...data, uid: data.uid || d.id };
        })
      );
    },
    (error) => {
      console.warn('Approved riders listener warning:', error);
      onChange([]);
    }
  );
}

export function subscribeAllRiders(
  onChange: (riders: RiderDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'riders'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        snap.docs.map((d) => {
          const data = d.data() as RiderDoc;
          return { ...data, uid: data.uid || d.id };
        })
      );
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'riders', onError);
    }
  );
}

export function subscribeAllRiderKyc(
  onChange: (kycMap: Record<string, RiderKycDoc>) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'riderKyc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, RiderKycDoc> = {};
      snap.docs.forEach((d) => {
        map[d.id] = d.data() as RiderKycDoc;
      });
      onChange(map);
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'riderKyc', onError);
    }
  );
}

export async function submitRiderRegistration(
  uid: string,
  input: {
    fullName: string;
    email?: string;
    phone: string;
    profilePhotoUrl?: string;
    vehicleModel: string;
    vehicleNumber: string;
    licenseNumber: string;
    area: string;
    state?: string;
    district?: string;
    city?: string;
    village?: string;
    idCardUrl?: string;
    aadhaarNumber?: string;
    aadhaarPhotoUrl?: string;
    panNumber?: string;
    panPhotoUrl?: string;
    licensePhotoUrl?: string;
    rcNumber?: string;
    rcPhotoUrl?: string;
    lat?: number;
    lng?: number;
  },
  isResubmit = false
): Promise<void> {
  const path = `riders/${uid}`;
  const batch = writeBatch(db);
  const riderRef = doc(db, 'riders', uid);
  const kycRef = doc(db, 'riderKyc', uid);

  const vehicleDisplay = clampStr(
    `${input.vehicleNumber.trim().toUpperCase()} · ${input.vehicleModel.trim()}`,
    120
  );
  const safeProfile = sanitizeUrl(input.profilePhotoUrl, '', 90000);
  const safeLicenseImg = sanitizeUrl(input.licensePhotoUrl, '', 90000);
  const safeAadhaarImg = sanitizeUrl(input.aadhaarPhotoUrl, '', 90000);
  const safePanImg = sanitizeUrl(input.panPhotoUrl, '', 90000);
  const safeRcImg = sanitizeUrl(input.rcPhotoUrl, '', 90000);
  const safeIdUrl = sanitizeUrl(input.idCardUrl, safeLicenseImg, 90000);

  const kycFields: Record<string, unknown> = {
    fullName: clampStr(input.fullName, 100),
    email: clampStr(input.email, 160),
    phone: clampStr(input.phone, 24),
    vehicleNumber: clampStr(input.vehicleNumber.toUpperCase(), 40),
    licenseNumber: clampStr(input.licenseNumber.toUpperCase(), 60),
    idCardUrl: safeIdUrl,
    profilePhotoUrl: safeProfile,
    aadhaarNumber: clampStr(input.aadhaarNumber, 32),
    aadhaarPhotoUrl: safeAadhaarImg,
    panNumber: clampStr(input.panNumber?.toUpperCase(), 24),
    panPhotoUrl: safePanImg,
    licensePhotoUrl: safeLicenseImg,
    rcNumber: clampStr(input.rcNumber?.toUpperCase(), 40),
    rcPhotoUrl: safeRcImg,
    ...(isResubmit ? { resubmittedAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  };

  const fullLoc = inferFullLocation({
    state: input.state,
    district: input.district,
    city: input.city,
    village: input.village,
    address: input.area,
    lat: input.lat ?? REWARI_DEFAULT_COORDS.lat,
    lng: input.lng ?? REWARI_DEFAULT_COORDS.lng,
  });

  if (isResubmit) {
    // Strictly keep owner resubmit keys within firestore.rules hasOnly(...) list
    batch.update(riderRef, {
      name: clampStr(input.fullName, 100),
      area: clampStr(input.area, 160),
      state: clampStr(fullLoc.state, 80),
      district: clampStr(fullLoc.district, 80),
      city: clampStr(fullLoc.city, 80),
      village: clampStr(fullLoc.village, 100),
      vehicle: vehicleDisplay,
      photoUrl: safeProfile,
      isOnline: false,
      approvalStatus: 'PENDING_KYC',
      updatedAt: serverTimestamp(),
    });
    batch.update(kycRef, kycFields);
  } else {
    const idCode = await allocateIdCode('rider');
    batch.set(riderRef, {
      uid,
      ...(idCode ? { idCode } : {}),
      name: clampStr(input.fullName, 100),
      area: clampStr(input.area, 160),
      state: clampStr(fullLoc.state, 80),
      district: clampStr(fullLoc.district, 80),
      city: clampStr(fullLoc.city, 80),
      village: clampStr(fullLoc.village, 100),
      vehicle: vehicleDisplay,
      photoUrl: safeProfile,
      isOnline: false,
      approvalStatus: 'PENDING_KYC',
      accountStatus: 'active',
      rating: 4.9,
      lat: safeLat(input.lat ?? REWARI_DEFAULT_COORDS.lat),
      lng: safeLng(input.lng ?? REWARI_DEFAULT_COORDS.lng),
      completedOrdersCount: 0,
      disputesCount: 0,
      pocketBalance: 0,
      maxCashLimit: 0,
      availableCashLimit: 0,
      lastDepositWarning: false,
      joinedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(kycRef, {
      uid,
      ...kycFields,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateRiderOnlineStatus(
  uid: string,
  isOnline: boolean,
  options?: { outOfZone?: boolean; lat?: number; lng?: number }
): Promise<void> {
  const path = `riders/${uid}`;
  const patch: Record<string, unknown> = {
    isOnline,
    updatedAt: serverTimestamp(),
  };
  if (typeof options?.outOfZone === 'boolean') {
    patch.outOfZone = options.outOfZone;
  }
  if (typeof options?.lat === 'number' && Number.isFinite(options.lat)) {
    patch.lat = safeLat(options.lat);
  }
  if (typeof options?.lng === 'number' && Number.isFinite(options.lng)) {
    patch.lng = safeLng(options.lng);
  }
  try {
    await updateDoc(doc(db, 'riders', uid), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateRiderZoneStatus(
  uid: string,
  params: { outOfZone: boolean; lat?: number; lng?: number; pauseOnline?: boolean }
): Promise<void> {
  const path = `riders/${uid}`;
  const patch: Record<string, unknown> = {
    outOfZone: params.outOfZone,
    updatedAt: serverTimestamp(),
  };
  if (params.pauseOnline) {
    patch.isOnline = false;
  }
  if (typeof params.lat === 'number' && Number.isFinite(params.lat)) {
    patch.lat = safeLat(params.lat);
  }
  if (typeof params.lng === 'number' && Number.isFinite(params.lng)) {
    patch.lng = safeLng(params.lng);
  }
  try {
    await updateDoc(doc(db, 'riders', uid), patch);
  } catch (error) {
    console.warn('Could not update rider zone status:', error);
  }
}

export async function updateRiderCoords(uid: string, lat: number, lng: number): Promise<void> {
  const path = `riders/${uid}`;
  try {
    await updateDoc(doc(db, 'riders', uid), {
      lat: safeLat(lat),
      lng: safeLng(lng),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Could not update rider coords:', error);
  }
}

export async function setRiderApprovalStatus(
  riderId: string,
  approvalStatus: RiderApprovalStatus
): Promise<void> {
  const path = `riders/${riderId}`;
  try {
    const riderRef = doc(db, 'riders', riderId);
    const patch: Record<string, unknown> = {
      approvalStatus,
      ...(approvalStatus !== 'APPROVED' ? { isOnline: false } : {}),
      ...(approvalStatus === 'APPROVED'
        ? {
            rejectionReason: '',
            flaggedFields: [],
            resubmittedAt: null,
          }
        : {}),
      updatedAt: serverTimestamp(),
    };
    if (approvalStatus === 'APPROVED') {
      const existingSnap = await getDoc(riderRef);
      const existing = existingSnap.exists() ? (existingSnap.data() as Partial<RiderDoc>) : null;
      if (!existing?.joinedAt) {
        patch.joinedAt = existing?.createdAt || existing?.registeredAt || serverTimestamp();
      }
    }
    await updateDoc(riderRef, patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pauseRiderOffline(riderId: string): Promise<void> {
  const path = `riders/${riderId}`;
  try {
    await updateDoc(doc(db, 'riders', riderId), {
      isOnline: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeRiderAndKyc(riderId: string): Promise<void> {
  const path = `riders/${riderId}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'riders', riderId));
  batch.delete(doc(db, 'riderKyc', riderId));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Orders (/orders/{orderId})
// ------------------------------------------------------------------
export function subscribeCustomerOrders(
  customerId: string,
  onChange: (orders: OrderDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'orders'), where('customerId', '==', customerId), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        buildOrderTimestampSort(
          snap.docs.map((d) => {
            const data = d.data() as OrderDoc;
            return { ...data, id: data.id || d.id };
          })
        )
      );
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'orders', onError);
    }
  );
}

export function subscribeShopOrders(
  shopOwnerUid: string,
  onChange: (orders: OrderDoc[]) => void,
  onError?: (err: unknown) => void,
  onPageMeta?: (meta: PageMeta) => void,
  pageLimit = DEFAULT_PAGE_SIZE
): Unsubscribe {
  const q = query(
    collection(db, 'orders'),
    where('shopOwnerUid', '==', shopOwnerUid),
    limit(pageLimit)
  );
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        buildOrderTimestampSort(
          snap.docs.map((d) => {
            const data = d.data() as OrderDoc;
            return { ...data, id: data.id || d.id };
          })
        )
      );
      onPageMeta?.({
        lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
        hasMore: snap.docs.length >= pageLimit,
      });
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'orders', onError);
    }
  );
}

export async function fetchShopOrdersPage(
  shopOwnerUid: string,
  pageSize = DEFAULT_PAGE_SIZE,
  lastDoc?: QueryDocumentSnapshot<DocumentData> | null
): Promise<PaginatedResult<OrderDoc>> {
  const q = lastDoc
    ? query(
        collection(db, 'orders'),
        where('shopOwnerUid', '==', shopOwnerUid),
        startAfter(lastDoc),
        limit(pageSize)
      )
    : query(collection(db, 'orders'), where('shopOwnerUid', '==', shopOwnerUid), limit(pageSize));
  const snap = await getDocs(q);
  return {
    items: buildOrderTimestampSort(
      snap.docs.map((d) => {
        const data = d.data() as OrderDoc;
        return { ...data, id: data.id || d.id };
      })
    ),
    lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
    hasMore: snap.docs.length >= pageSize,
  };
}

export function subscribeAvailableOrdersForRider(
  onChange: (orders: OrderDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'orders'), where('status', '==', 'ACCEPTED'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        buildOrderTimestampSort(
          snap.docs.map((d) => {
            const data = d.data() as OrderDoc;
            return { ...data, id: data.id || d.id };
          })
        )
      );
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'orders', onError);
    }
  );
}

export function subscribeMyRiderOrders(
  riderId: string,
  onChange: (orders: OrderDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'orders'), where('riderId', '==', riderId), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        buildOrderTimestampSort(
          snap.docs.map((d) => {
            const data = d.data() as OrderDoc;
            return { ...data, id: data.id || d.id };
          })
        )
      );
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'orders', onError);
    }
  );
}

export function subscribeActiveOrdersAdmin(
  onChange: (orders: OrderDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  // Single-field `in` query keeps live active orders unrestricted with zero composite index
  const q = query(
    collection(db, 'orders'),
    where('status', 'in', [...ACTIVE_ORDER_STATUSES])
  );
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        buildOrderTimestampSort(
          snap.docs.map((d) => {
            const data = d.data() as OrderDoc;
            return { ...data, id: data.id || d.id };
          })
        )
      );
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'orders', onError);
    }
  );
}

export async function fetchAdminOrdersPage(
  pageSize = DEFAULT_PAGE_SIZE,
  lastDoc?: QueryDocumentSnapshot<DocumentData> | null
): Promise<PaginatedResult<OrderDoc>> {
  const constraints = lastDoc
    ? [startAfter(lastDoc), limit(pageSize)]
    : [limit(pageSize)];
  const snap = await getDocs(query(collection(db, 'orders'), ...constraints));
  return {
    items: buildOrderTimestampSort(
      snap.docs.map((d) => {
        const data = d.data() as OrderDoc;
        return { ...data, id: data.id || d.id };
      })
    ),
    lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
    hasMore: snap.docs.length >= pageSize,
  };
}

export function subscribeAllOrdersAdmin(
  onChange: (orders: OrderDoc[]) => void,
  onError?: (err: unknown) => void,
  onPageMeta?: (meta: PageMeta) => void,
  pageLimit = DEFAULT_PAGE_SIZE
): Unsubscribe {
  const q = query(collection(db, 'orders'), limit(pageLimit));
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        buildOrderTimestampSort(
          snap.docs.map((d) => {
            const data = d.data() as OrderDoc;
            return { ...data, id: data.id || d.id };
          })
        )
      );
      onPageMeta?.({
        lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
        hasMore: snap.docs.length >= pageLimit,
      });
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'orders', onError);
    }
  );
}

const inFlightOrderKeys = new Set<string>();

export async function createPrepaidOrder(input: {
  shop: ShopDoc;
  customerUid: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  customerStreetNumber?: string;
  customerLandmark?: string;
  customerPincode?: string;
  customerLat: number;
  customerLng: number;
  items: OrderItem[];
  shopDiscount?: number;
  couponCode?: string;
  couponDiscount?: number;
  paymentMode: PaymentMode;
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  razorpay_verified?: boolean;
  rateCard: RateCardConfig;
  idempotencyKey?: string;
  parentOrderId?: string;
  batchIndex?: number;
  batchTotal?: number;
  deliveryInstruction?: string;
}): Promise<OrderDoc> {
  const sanitizedKey = (input.idempotencyKey || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 80);
  const id = sanitizedKey ? `ord_${sanitizedKey}` : generateDocId('ord');
  const path = `orders/${id}`;

  if (sanitizedKey && inFlightOrderKeys.has(sanitizedKey)) {
    throw new Error('Your order is already being processed. Please wait a moment.');
  }

  const cleanItems = input.items.slice(0, 30).map((it) => ({
    productId: clampStr(it.productId, 128),
    name: clampStr(it.name, 120),
    unit: clampStr(it.unit, 40),
    price: safePositiveNumber(it.price, 1, 500000),
    quantity: Math.max(1, Math.min(99, Math.round(it.quantity))),
  }));

  const subtotal = cleanItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  if (input.paymentMode === 'COD' && !isCodAllowedForSubtotal(subtotal)) {
    throw new Error('Cash on Delivery is disabled for orders of ₹1,500 or above.');
  }

  const custLat = safeLat(input.customerLat);
  const custLng = safeLng(input.customerLng);
  const distanceKm = calcDistanceKm(
    { lat: input.shop.lat, lng: input.shop.lng },
    { lat: custLat, lng: custLng }
  );

  // Lock full payment split snapshot at checkout so future Admin edits never affect past orders
  const split = calculateOrderSplit({
    itemSubtotal: subtotal,
    shopDiscount: input.shopDiscount ?? 0,
    category: input.shop.category,
    dropDistanceKm: distanceKm,
    pickupDistanceKm: 0,
    rateCard: input.rateCard,
  });

  if (split.minOrderBlocked) {
    throw new Error(
      `Minimum order value of ₹${split.minOrderRequired} is required for deliveries over ${input.rateCard.deliveryTier2MaxKm || 5} km.`
    );
  }

  const initialBreakdown = calculateTripEarnings(
    distanceKm,
    0,
    14,
    input.rateCard,
    0,
    split.rainSurge
  );
  const orderNumber = `DG-${Math.floor(1000 + Math.random() * 9000)}`;
  const nowIso = new Date().toISOString();
  const isCod = input.paymentMode === 'COD';
  const cleanRzpPaymentId = clampStr((input.razorpay_payment_id || '').trim(), 80);
  const cleanRzpOrderId = clampStr((input.razorpay_order_id || '').trim(), 80);
  const initialTimeline: OrderTimelineEvent[] = [
    {
      status: 'PLACED',
      timestamp: nowIso,
      note: isCod
        ? `Placed via Cash on Delivery (COD)`
        : cleanRzpPaymentId
          ? `Placed & paid via Razorpay (${cleanRzpPaymentId})`
          : `Placed & paid via ${input.paymentMode} (Prepaid)`,
    },
  ];

  const cleanCouponCode = clampStr((input.couponCode || '').toUpperCase().replace(/[^A-Z0-9_-]/g, ''), 32);
  const cleanCouponDiscount = Math.max(
    0,
    Math.min(split.itemSubtotal, Math.round(Number(input.couponDiscount) || 0))
  );
  const finalCustomerTotal = Math.max(1, split.customerTotal - cleanCouponDiscount);

  const payload = {
    id,
    ...(sanitizedKey ? { idempotencyKey: sanitizedKey } : {}),
    orderNumber,
    shopId: input.shop.id,
    shopOwnerUid: input.shop.ownerUid,
    shopName: clampStr(input.shop.name, 140),
    shopCategory: input.shop.category,
    shopAddress: clampStr(input.shop.address, 260),
    shopLat: safeLat(input.shop.lat),
    shopLng: safeLng(input.shop.lng),
    customerId: input.customerUid,
    customerName: clampStr(input.customerName, 100),
    customerPhone: clampStr(input.customerPhone, 24),
    deliveryAddress: clampStr(input.deliveryAddress, 300),
    ...(input.customerStreetNumber
      ? { customerStreetNumber: clampStr(input.customerStreetNumber, 120) }
      : {}),
    ...(input.customerLandmark
      ? { customerLandmark: clampStr(input.customerLandmark, 160) }
      : {}),
    ...(input.customerPincode
      ? { customerPincode: normalizePincode(input.customerPincode) }
      : {}),
    customerLat: custLat,
    customerLng: custLng,
    items: cleanItems,
    subtotal: split.itemSubtotal,
    shopDiscount: split.shopDiscount,
    platformCommission: split.platformCommission,
    commissionRatePct: split.commissionRatePct,
    commissionCap: split.commissionCap,
    shopPayableAmount: split.shopPayableAmount,
    deliveryFee: split.customerDeliveryFee,
    riderBaseDeliveryPay: split.riderBaseDeliveryPay,
    pickupBonus: 0,
    rainSurge: split.rainSurge,
    platformFee: split.platformFee,
    handlingFee: split.handlingFee,
    ...(cleanCouponCode && cleanCouponDiscount > 0
      ? { couponCode: cleanCouponCode, couponDiscount: cleanCouponDiscount }
      : {}),
    totalAmount: finalCustomerTotal,
    riderEarning: split.riderEarningAmount,
    riderEarningAmount: split.riderEarningAmount,
    distanceKm,
    pickupDistanceKm: 0,
    paymentMode: input.paymentMode,
    paymentStatus: (isCod ? 'COD_PENDING' : 'PAID') as 'PAID' | 'COD_PENDING',
    ...(cleanRzpPaymentId ? { razorpay_payment_id: cleanRzpPaymentId } : {}),
    ...(cleanRzpOrderId ? { razorpay_order_id: cleanRzpOrderId } : {}),
    // Client cannot self-mark razorpay_verified = true; only server-side verification may confirm it
    ...(cleanRzpPaymentId ? { razorpay_verified: false } : {}),
    status: 'PLACED' as const,
    pickupOtp: generateOtp4(),
    deliveryOtp: generateOtp4(),
    pickupVerified: false,
    deliveryVerified: false,
    riderLat: safeLat(input.shop.lat),
    riderLng: safeLng(input.shop.lng),
    routeProgress: 0,
    isLiveTrackingActive: false,
    ...(input.parentOrderId
      ? { parentOrderId: clampStr(input.parentOrderId.trim(), 100) }
      : {}),
    ...(typeof input.batchIndex === 'number' && input.batchIndex >= 1
      ? { batchIndex: Math.min(10, Math.round(input.batchIndex)) }
      : {}),
    ...(typeof input.batchTotal === 'number' && input.batchTotal >= 1
      ? { batchTotal: Math.min(10, Math.round(input.batchTotal)) }
      : {}),
    ...(input.deliveryInstruction && input.deliveryInstruction.trim()
      ? { deliveryInstruction: clampStr(input.deliveryInstruction.trim(), 120) }
      : {}),
    earningsBreakdown: initialBreakdown,
    timeline: initialTimeline,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (sanitizedKey) inFlightOrderKeys.add(sanitizedKey);
  try {
    const orderRef = doc(db, 'orders', id);
    if (sanitizedKey) {
      const existingOrder = await runTransaction(db, async (tx) => {
        const snap = await tx.get(orderRef);
        if (snap.exists()) {
          return snap.data() as OrderDoc;
        }
        tx.set(orderRef, payload);
        return null;
      });
      if (existingOrder) {
        return existingOrder;
      }
    } else {
      await setDoc(orderRef, payload);
    }
    return {
      ...payload,
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  } finally {
    if (sanitizedKey) inFlightOrderKeys.delete(sanitizedKey);
  }
}

export async function createMultiShopPrepaidOrders(input: {
  groups: {
    shop: ShopDoc;
    items: OrderItem[];
    shopDiscount?: number;
    couponCode?: string;
    couponDiscount?: number;
  }[];
  customerUid: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  customerStreetNumber?: string;
  customerLandmark?: string;
  customerPincode?: string;
  customerLat: number;
  customerLng: number;
  deliveryInstruction?: string;
  paymentMode: PaymentMode;
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  razorpay_verified?: boolean;
  rateCard: RateCardConfig;
  idempotencyKey?: string;
}): Promise<{ parentOrderId: string; orders: OrderDoc[] }> {
  if (input.groups.length === 0) {
    throw new Error('Cart is empty.');
  }
  const cleanKey = (input.idempotencyKey || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
  const parentOrderId =
    input.groups.length > 1
      ? cleanKey
        ? `batch_${cleanKey}`
        : generateDocId('batch')
      : '';

  if (cleanKey && inFlightOrderKeys.has(cleanKey)) {
    throw new Error('Your order is already being processed. Please wait a moment.');
  }

  const custLat = safeLat(input.customerLat);
  const custLng = safeLng(input.customerLng);
  const nowIso = new Date().toISOString();
  const isCod = input.paymentMode === 'COD';
  const cleanRzpPaymentId = clampStr((input.razorpay_payment_id || '').trim(), 80);
  const cleanRzpOrderId = clampStr((input.razorpay_order_id || '').trim(), 80);
  const cleanInstruction = clampStr((input.deliveryInstruction || '').trim(), 120);

  const batchTotal = input.groups.length;
  const builtOrders: OrderDoc[] = [];
  const batch = writeBatch(db);

  input.groups.forEach((grp, idx) => {
    const cleanItems = grp.items.slice(0, 30).map((it) => ({
      productId: clampStr(it.productId, 128),
      ...(it.variantId ? { variantId: clampStr(it.variantId, 80) } : {}),
      name: clampStr(it.name, 120),
      unit: clampStr(it.unit, 40),
      price: safePositiveNumber(it.price, 1, 500000),
      quantity: Math.max(1, Math.min(99, Math.round(it.quantity))),
    }));
    const subtotal = cleanItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    if (isCod && !isCodAllowedForSubtotal(subtotal)) {
      throw new Error(
        `Cash on Delivery is disabled for orders of ₹1,500 or above (${grp.shop.name}).`
      );
    }
    const distanceKm = calcDistanceKm(
      { lat: grp.shop.lat, lng: grp.shop.lng },
      { lat: custLat, lng: custLng }
    );
    const split = calculateOrderSplit({
      itemSubtotal: subtotal,
      shopDiscount: grp.shopDiscount ?? 0,
      category: grp.shop.category,
      dropDistanceKm: distanceKm,
      pickupDistanceKm: 0,
      rateCard: input.rateCard,
    });
    if (split.minOrderBlocked) {
      throw new Error(
        `Minimum order value of ₹${split.minOrderRequired} is required for ${grp.shop.name} (${distanceKm} km away).`
      );
    }
    const subKey = cleanKey ? `${cleanKey}_${idx + 1}` : '';
    const id = subKey ? `ord_${subKey}` : generateDocId('ord');
    const orderNumber = `DG-${Math.floor(1000 + Math.random() * 9000)}`;
    const cleanCouponCode = clampStr(
      (grp.couponCode || '').toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
      32
    );
    const cleanCouponDiscount = Math.max(
      0,
      Math.min(split.itemSubtotal, Math.round(Number(grp.couponDiscount) || 0))
    );
    const finalCustomerTotal = Math.max(1, split.customerTotal - cleanCouponDiscount);
    const initialBreakdown = calculateTripEarnings(
      distanceKm,
      0,
      14,
      input.rateCard,
      0,
      split.rainSurge
    );
    const initialTimeline: OrderTimelineEvent[] = [
      {
        status: 'PLACED',
        timestamp: nowIso,
        note: `${
          batchTotal > 1 ? `Multi-shop order (${idx + 1}/${batchTotal}) · ` : ''
        }${
          isCod
            ? 'Placed via Cash on Delivery (COD)'
            : cleanRzpPaymentId
              ? `Placed & paid via Razorpay (${cleanRzpPaymentId})`
              : `Placed & paid via ${input.paymentMode} (Prepaid)`
        }`,
      },
    ];

    const payload = {
      id,
      ...(subKey ? { idempotencyKey: subKey } : {}),
      ...(parentOrderId ? { parentOrderId, batchIndex: idx + 1, batchTotal } : {}),
      ...(cleanInstruction ? { deliveryInstruction: cleanInstruction } : {}),
      orderNumber,
      shopId: grp.shop.id,
      shopOwnerUid: grp.shop.ownerUid,
      shopName: clampStr(grp.shop.name, 140),
      shopCategory: grp.shop.category,
      shopAddress: clampStr(grp.shop.address, 260),
      shopLat: safeLat(grp.shop.lat),
      shopLng: safeLng(grp.shop.lng),
      customerId: input.customerUid,
      customerName: clampStr(input.customerName, 100),
      customerPhone: clampStr(input.customerPhone, 24),
      deliveryAddress: clampStr(input.deliveryAddress, 300),
      ...(input.customerStreetNumber
        ? { customerStreetNumber: clampStr(input.customerStreetNumber, 120) }
        : {}),
      ...(input.customerLandmark
        ? { customerLandmark: clampStr(input.customerLandmark, 160) }
        : {}),
      ...(input.customerPincode
        ? { customerPincode: normalizePincode(input.customerPincode) }
        : {}),
      customerLat: custLat,
      customerLng: custLng,
      items: cleanItems,
      subtotal: split.itemSubtotal,
      shopDiscount: split.shopDiscount,
      platformCommission: split.platformCommission,
      commissionRatePct: split.commissionRatePct,
      commissionCap: split.commissionCap,
      shopPayableAmount: split.shopPayableAmount,
      deliveryFee: split.customerDeliveryFee,
      riderBaseDeliveryPay: split.riderBaseDeliveryPay,
      pickupBonus: 0,
      rainSurge: split.rainSurge,
      platformFee: split.platformFee,
      handlingFee: split.handlingFee,
      ...(cleanCouponCode && cleanCouponDiscount > 0
        ? { couponCode: cleanCouponCode, couponDiscount: cleanCouponDiscount }
        : {}),
      totalAmount: finalCustomerTotal,
      riderEarning: split.riderEarningAmount,
      riderEarningAmount: split.riderEarningAmount,
      distanceKm,
      pickupDistanceKm: 0,
      paymentMode: input.paymentMode,
      paymentStatus: (isCod ? 'COD_PENDING' : 'PAID') as 'PAID' | 'COD_PENDING',
      ...(cleanRzpPaymentId ? { razorpay_payment_id: cleanRzpPaymentId } : {}),
      ...(cleanRzpOrderId ? { razorpay_order_id: cleanRzpOrderId } : {}),
      ...(cleanRzpPaymentId ? { razorpay_verified: false } : {}),
      status: 'PLACED' as const,
      pickupOtp: generateOtp4(),
      deliveryOtp: generateOtp4(),
      pickupVerified: false,
      deliveryVerified: false,
      riderLat: safeLat(grp.shop.lat),
      riderLng: safeLng(grp.shop.lng),
      routeProgress: 0,
      isLiveTrackingActive: false,
      earningsBreakdown: initialBreakdown,
      timeline: initialTimeline,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    batch.set(doc(db, 'orders', id), payload);
    builtOrders.push({ ...payload, createdAt: null, updatedAt: null });
  });

  if (cleanKey) inFlightOrderKeys.add(cleanKey);
  try {
    await batch.commit();
    return { parentOrderId: parentOrderId || builtOrders[0].id, orders: builtOrders };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${parentOrderId || 'batch'}`);
  } finally {
    if (cleanKey) inFlightOrderKeys.delete(cleanKey);
  }
}

export async function acceptOrderWithPrepTime(
  order: OrderDoc,
  prepTimeMinutes: number,
  onlineRiders: RiderDoc[],
  serviceCities: ServiceCityDoc[] = []
): Promise<{ matchedName?: string; matchedDistanceKm?: number }> {
  const path = `orders/${order.id}`;
  const ranked = onlineRiders
    .filter((r) => {
      if (r.approvalStatus !== 'APPROVED' || !r.isOnline || r.outOfZone === true) {
        return false;
      }
      if (serviceCities.length > 0) {
        const zoneCheck = evaluateRiderZoneStatus({
          rider: r,
          serviceCities,
          lat: r.lat,
          lng: r.lng,
          pincode: r.pincode,
        });
        if (!zoneCheck.inZone && !zoneCheck.needsPincode) {
          return false;
        }
      }
      return true;
    })
    .map((r) => ({
      rider: r,
      dist: calcDistanceKm({ lat: r.lat, lng: r.lng }, { lat: order.shopLat, lng: order.shopLng }),
    }))
    .sort((a, b) => a.dist - b.dist);

  const nearest = ranked[0];
  const note = nearest
    ? `Accepted · Ready in ${prepTimeMinutes} min · Matched nearest rider ${nearest.rider.name} (${nearest.dist} km)`
    : `Accepted · Ready in ${prepTimeMinutes} min · Broadcast to nearby in-zone riders`;

  const nextTimeline = [
    ...order.timeline.slice(-18),
    {
      status: 'ACCEPTED' as const,
      timestamp: new Date().toISOString(),
      note,
    },
  ];

  const updateData: Record<string, unknown> = {
    status: 'ACCEPTED',
    prepTimeMinutes: Math.max(5, Math.min(180, Math.round(prepTimeMinutes))),
    acceptedAt: new Date().toISOString(),
    timeline: nextTimeline,
    updatedAt: serverTimestamp(),
  };

  if (nearest) {
    updateData.matchedRiderId = nearest.rider.uid;
    updateData.matchedRiderName = clampStr(nearest.rider.name, 100);
    updateData.matchedRiderDistanceKm = nearest.dist;
  }

  try {
    await updateDoc(doc(db, 'orders', order.id), updateData);
    return { matchedName: nearest?.rider.name, matchedDistanceKm: nearest?.dist };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rejectShopOrder(order: OrderDoc, reason?: string): Promise<void> {
  const path = `orders/${order.id}`;
  const cleanReason = clampStr(reason || 'Items temporarily unavailable at shop', 200);
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      status: 'REJECTED',
      rejectedReason: cleanReason,
      timeline: [
        ...order.timeline.slice(-18),
        {
          status: 'REJECTED',
          timestamp: new Date().toISOString(),
          note: `Rejected by shop · ${cleanReason}`,
        },
      ],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function assignRiderToOrder(
  order: OrderDoc,
  rider: RiderDoc,
  riderPhone: string,
  rateCard: RateCardConfig = RIDER_PAY_CONFIG,
  serviceCities: ServiceCityDoc[] = []
): Promise<void> {
  const path = `orders/${order.id}`;
  if (rider.outOfZone === true) {
    throw new Error(RIDER_OUT_OF_ZONE_MESSAGE);
  }
  if (serviceCities.length > 0) {
    let zoneCheck = evaluateRiderZoneStatus({
      rider,
      serviceCities,
      lat: rider.lat,
      lng: rider.lng,
      pincode: rider.pincode,
    });
    if (zoneCheck.needsPincode) {
      const geo = await reverseGeocodeWithRegion(rider.lat, rider.lng);
      zoneCheck = evaluateRiderZoneStatus({
        rider,
        serviceCities,
        lat: rider.lat,
        lng: rider.lng,
        pincode: geo.pincode,
      });
    }
    if (!zoneCheck.inZone) {
      throw new Error(RIDER_OUT_OF_ZONE_MESSAGE);
    }
  }
  const pickupDist = calcDistanceKm(
    { lat: rider.lat, lng: rider.lng },
    { lat: order.shopLat, lng: order.shopLng }
  );
  const pickupEval = calculatePickupBonus(pickupDist, rateCard);
  if (!pickupEval.isWithinAssignLimit) {
    throw new Error(
      `Pickup distance (${pickupEval.pickupDistanceKm} km) exceeds max limit (${pickupEval.maxAssignKm} km).`
    );
  }

  // Enforce Trust-Based Rider COD limits before assigning a COD order
  if (order.paymentMode === 'COD') {
    const pocket = computeRiderPocketSnapshot({
      completedOrdersCount: rider.completedOrdersCount,
      disputesCount: rider.disputesCount,
      pocketBalance: rider.pocketBalance,
    });
    if (pocket.tier.prepaidOnly || pocket.availableCashLimit < order.subtotal) {
      throw new Error(
        pocket.tier.prepaidOnly
          ? 'Starter tier (0–19 orders) is Prepaid Only. Complete 20 orders to unlock COD.'
          : `Insufficient COD cash limit (₹${pocket.availableCashLimit}). Deposit cash to accept this order.`
      );
    }
  }

  const baseDeliveryPay =
    typeof order.riderBaseDeliveryPay === 'number'
      ? order.riderBaseDeliveryPay
      : Math.max(0, (order.riderEarningAmount ?? order.riderEarning) - (order.rainSurge ?? 0));
  const rainSurge = Math.max(0, Math.round(order.rainSurge ?? 0));
  const lockedRiderEarning = baseDeliveryPay + pickupEval.pickupBonus + rainSurge;

  try {
    await updateDoc(doc(db, 'orders', order.id), {
      status: 'RIDER_ASSIGNED',
      riderId: rider.uid,
      riderName: clampStr(rider.name, 100),
      riderPhone: clampStr(riderPhone, 24),
      riderVehicle: clampStr(rider.vehicle, 120),
      pickupDistanceKm: pickupEval.pickupDistanceKm,
      pickupBonus: pickupEval.pickupBonus,
      riderEarning: lockedRiderEarning,
      riderEarningAmount: lockedRiderEarning,
      acceptedByRiderAt: new Date().toISOString(),
      riderLat: safeLat(rider.lat),
      riderLng: safeLng(rider.lng),
      timeline: [
        ...order.timeline.slice(-18),
        {
          status: 'RIDER_ASSIGNED',
          timestamp: new Date().toISOString(),
          note:
            pickupEval.pickupBonus > 0
              ? `Assigned to ${rider.name} (Pickup ${pickupEval.pickupDistanceKm} km · +₹${pickupEval.pickupBonus} bonus)`
              : `Assigned to ${rider.name}`,
        },
      ],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function assignRiderToOrderBatch(
  orders: OrderDoc[],
  rider: RiderDoc,
  riderPhone: string,
  rateCard: RateCardConfig = RIDER_PAY_CONFIG,
  serviceCities: ServiceCityDoc[] = []
): Promise<{ assigned: OrderDoc[]; failed: { order: OrderDoc; reason: string }[] }> {
  const assigned: OrderDoc[] = [];
  const failed: { order: OrderDoc; reason: string }[] = [];
  for (const order of orders) {
    try {
      await assignRiderToOrder(order, rider, riderPhone, rateCard, serviceCities);
      assigned.push(order);
    } catch (err) {
      failed.push({
        order,
        reason: err instanceof Error ? err.message : 'Could not assign order.',
      });
    }
  }
  return { assigned, failed };
}

export async function verifyPickupOtp(order: OrderDoc, otp: string): Promise<{ ok: boolean; error?: string }> {
  if (otp.trim() !== order.pickupOtp) {
    return { ok: false, error: 'Incorrect Pickup OTP. Please check with the shopkeeper.' };
  }
  const path = `orders/${order.id}`;
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      status: 'PICKED_UP',
      pickupVerified: true,
      isLiveTrackingActive: true,
      routeProgress: 8,
      riderLat: safeLat(order.shopLat),
      riderLng: safeLng(order.shopLng),
      timeline: [
        ...order.timeline.slice(-18),
        {
          status: 'PICKED_UP',
          timestamp: new Date().toISOString(),
          note: 'Pickup OTP verified · Order handed over to rider',
        },
      ],
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushOrderLiveLocation(
  orderId: string,
  lat: number,
  lng: number,
  routeProgress: number,
  isLiveTrackingActive: boolean
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      riderLat: safeLat(lat),
      riderLng: safeLng(lng),
      routeProgress: Math.max(0, Math.min(100, Math.round(routeProgress))),
      isLiveTrackingActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Live GPS update skipped:', error);
  }
}

export async function verifyDeliveryOtp(
  order: OrderDoc,
  otp: string,
  _rateCard?: RateCardConfig
): Promise<{ ok: boolean; error?: string; completedOrder?: OrderDoc; autoOfflined?: boolean }> {
  if (otp.trim() !== order.deliveryOtp) {
    return { ok: false, error: 'Incorrect Delivery OTP. Ask the customer to check their screen.' };
  }
  const path = `orders/${order.id}`;
  const nowIso = new Date().toISOString();

  // Strictly use the order's locked earning snapshot (never recalculated from live edited rate card)
  const lockedEarning = Math.round(
    typeof order.riderEarningAmount === 'number' ? order.riderEarningAmount : order.riderEarning
  );
  const pocketDelta = computeDropOtpPocketDelta({
    riderEarningAmount: lockedEarning,
    itemSubtotal: order.subtotal,
    paymentMode: order.paymentMode,
  });

  const patch = {
    status: 'DELIVERED' as const,
    deliveryVerified: true,
    routeProgress: 100,
    isLiveTrackingActive: false,
    completedAt: nowIso,
    riderLat: safeLat(order.customerLat),
    riderLng: safeLng(order.customerLng),
    timeline: [
      ...order.timeline.slice(-18),
      {
        status: 'DELIVERED' as const,
        timestamp: nowIso,
        note:
          order.paymentMode === 'COD'
            ? `Drop OTP verified · +₹${lockedEarning} earned, -₹${order.subtotal} COD item bill`
            : `Delivery OTP verified · Earned ₹${lockedEarning}`,
      },
    ],
  };

  try {
    let autoOfflined = false;
    await runTransaction(db, async (tx) => {
      const orderRef = doc(db, 'orders', order.id);
      const riderId = order.riderId;

      if (riderId) {
        const riderRef = doc(db, 'riders', riderId);
        const riderSnap = await tx.get(riderRef);
        if (riderSnap.exists()) {
          const rData = riderSnap.data() as RiderDoc;
          const nextCompleted = (rData.completedOrdersCount ?? 0) + 1;
          const nextPocket = Math.round((rData.pocketBalance ?? 0) + pocketDelta);
          const snap = computeRiderPocketSnapshot({
            completedOrdersCount: nextCompleted,
            disputesCount: rData.disputesCount ?? 0,
            pocketBalance: nextPocket,
          });
          autoOfflined = snap.shouldAutoOffline;

          tx.update(orderRef, {
            ...patch,
            updatedAt: serverTimestamp(),
          });

          tx.update(riderRef, {
            completedOrdersCount: nextCompleted,
            pocketBalance: nextPocket,
            maxCashLimit: snap.maxCashLimit,
            availableCashLimit: snap.availableCashLimit,
            lastPocketOrderId: order.id,
            lastDepositWarning: snap.shouldAutoOffline,
            ...(snap.shouldAutoOffline ? { isOnline: false } : {}),
            updatedAt: serverTimestamp(),
          });
          return;
        }
      }

      tx.update(orderRef, {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    });

    return { ok: true, completedOrder: { ...order, ...patch }, autoOfflined };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelOrderByCustomer(
  order: OrderDoc,
  rateCard: RateCardConfig
): Promise<'cancelled' | 'returning'> {
  const path = `orders/${order.id}`;
  const nowIso = new Date().toISOString();

  if (order.status === 'PICKED_UP') {
    const returnOtp = generateOtp4();
    const cancelPct = Math.max(15, order.routeProgress || 35);
    const forwardCoveredKm = Number(
      Math.max(0.4, (order.distanceKm * cancelPct) / 100).toFixed(1)
    );
    const returnDistKm = forwardCoveredKm;
    const estReturnBreakdown = calculateTripEarnings(
      forwardCoveredKm,
      returnDistKm,
      Math.max(6, Math.round(cancelPct * 0.25)),
      rateCard
    );

    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'RETURNING_TO_SHOP',
        cancelledAt: nowIso,
        returnOtp,
        returnVerified: false,
        cancelPointLat: safeLat(order.riderLat),
        cancelPointLng: safeLng(order.riderLng),
        cancelProgressPct: cancelPct,
        isLiveTrackingActive: true,
        riderEarning: estReturnBreakdown.totalEarning,
        earningsBreakdown: estReturnBreakdown,
        timeline: [
          ...order.timeline.slice(-18),
          {
            status: 'RETURNING_TO_SHOP',
            timestamp: nowIso,
            note: `Cancelled after pickup · Returning to shop (${returnDistKm} km return trip)`,
          },
        ],
        updatedAt: serverTimestamp(),
      });
      return 'returning';
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  try {
    await updateDoc(doc(db, 'orders', order.id), {
      status: 'CANCELLED_BY_CUSTOMER',
      cancelledAt: nowIso,
      isLiveTrackingActive: false,
      timeline: [
        ...order.timeline.slice(-18),
        {
          status: 'CANCELLED_BY_CUSTOMER',
          timestamp: nowIso,
          note: 'Cancelled by customer before pickup',
        },
      ],
      updatedAt: serverTimestamp(),
    });
    return 'cancelled';
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function verifyReturnOtp(
  order: OrderDoc,
  otp: string,
  rateCard: RateCardConfig
): Promise<{ ok: boolean; error?: string; completedOrder?: OrderDoc }> {
  if (!order.returnOtp || otp.trim() !== order.returnOtp) {
    return { ok: false, error: 'Incorrect Return OTP. Ask the shopkeeper for the 4-digit Return OTP.' };
  }
  const path = `orders/${order.id}`;
  const nowIso = new Date().toISOString();
  const forwardCoveredKm =
    order.earningsBreakdown?.extraDistanceKm !== undefined
      ? Math.max(0.4, (order.distanceKm * (order.cancelProgressPct || 40)) / 100)
      : Math.max(0.4, order.distanceKm * 0.5);
  const returnDistKm = Number(forwardCoveredKm.toFixed(1));
  const startMs = order.acceptedByRiderAt ? new Date(order.acceptedByRiderAt).getTime() : Date.now() - 15 * 60_000;
  const elapsedMins = Math.max(5, Math.round((Date.now() - startMs) / 60_000));
  const breakdown = calculateTripEarnings(forwardCoveredKm, returnDistKm, elapsedMins, rateCard);

  const patch = {
    status: 'RETURNED_TO_SHOP' as const,
    returnVerified: true,
    routeProgress: 0,
    isLiveTrackingActive: false,
    completedAt: nowIso,
    riderLat: safeLat(order.shopLat),
    riderLng: safeLng(order.shopLng),
    riderEarning: breakdown.totalEarning,
    earningsBreakdown: breakdown,
    timeline: [
      ...order.timeline.slice(-18),
      {
        status: 'RETURNED_TO_SHOP' as const,
        timestamp: nowIso,
        note: `Return OTP verified · Package returned · Earned ₹${breakdown.totalEarning}`,
      },
    ],
  };

  try {
    await updateDoc(doc(db, 'orders', order.id), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
    return { ok: true, completedOrder: { ...order, ...patch } };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markOrdersShopPayoutPaid(ordersToSettle: OrderDoc[]): Promise<void> {
  if (ordersToSettle.length === 0) return;
  try {
    const batch = writeBatch(db);
    ordersToSettle.slice(0, 400).forEach((ord) => {
      batch.update(doc(db, 'orders', ord.id), {
        shopPayoutSettled: true,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'orders');
  }
}

export async function markOrdersRiderPayoutPaid(ordersToSettle: OrderDoc[]): Promise<void> {
  if (ordersToSettle.length === 0) return;
  try {
    const batch = writeBatch(db);
    ordersToSettle.slice(0, 400).forEach((ord) => {
      batch.update(doc(db, 'orders', ord.id), {
        riderPayoutSettled: true,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'orders');
  }
}

// ------------------------------------------------------------------
// Rider Cash Deposits (/cash_deposits/{depositId})
// ------------------------------------------------------------------
export async function createCashDepositRequest(input: {
  rider: RiderDoc;
  amount: number;
  utr: string;
  upiId?: string;
}): Promise<CashDepositDoc> {
  const cleanUtr = input.utr.replace(/\D/g, '');
  if (!/^\d{12}$/.test(cleanUtr)) {
    throw new Error('Please enter a valid 12-digit UTR number.');
  }
  const cleanAmount = Math.round(Number(input.amount));
  if (!Number.isFinite(cleanAmount) || cleanAmount < 1 || cleanAmount > 100000) {
    throw new Error('Enter a valid deposit amount between ₹1 and ₹1,00,000.');
  }

  const id = generateDocId('dep');
  const path = `cash_deposits/${id}`;
  const payload = {
    id,
    riderId: input.rider.uid,
    riderName: clampStr(input.rider.name, 100),
    amount: cleanAmount,
    utr: cleanUtr,
    upiId: clampStr(input.upiId || DUKANGO_DEPOSIT_UPI_ID, 100),
    status: 'PENDING' as const,
    note: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'cash_deposits', id), payload);
    return { ...payload, createdAt: null, updatedAt: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ------------------------------------------------------------------
// Rider Razorpay Wallet Top-Ups (/rider_wallets/{txId})
// ------------------------------------------------------------------
export async function createRiderWalletTopup(input: {
  rider: RiderDoc;
  amount: number;
  razorpay_payment_id: string;
  razorpay_order_id?: string;
  verified?: boolean;
}): Promise<RiderWalletTopupDoc> {
  const cleanAmount = Math.round(Number(input.amount));
  if (!Number.isFinite(cleanAmount) || cleanAmount < 1 || cleanAmount > 100000) {
    throw new Error('Enter a valid top-up amount between ₹1 and ₹1,00,000.');
  }
  const cleanPaymentId = clampStr((input.razorpay_payment_id || '').trim(), 80);
  if (cleanPaymentId.length < 6) {
    throw new Error('Invalid Razorpay payment ID.');
  }
  const cleanOrderId = clampStr((input.razorpay_order_id || '').trim(), 80);

  // Use sanitized payment ID as doc ID so retries never duplicate the same payment record
  const safeDocKey = cleanPaymentId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const id = `rwt_${safeDocKey}`;
  const path = `rider_wallets/${id}`;
  const payload = {
    id,
    riderId: input.rider.uid,
    riderName: clampStr(input.rider.name, 100),
    amount: cleanAmount,
    razorpay_payment_id: cleanPaymentId,
    ...(cleanOrderId ? { razorpay_order_id: cleanOrderId } : {}),
    verified: Boolean(input.verified),
    // Server Cloud Function verifies signature & credits riders/{uid}.pocketBalance
    status: 'PENDING_VERIFICATION' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const txRef = doc(db, 'rider_wallets', id);
    const existing = await runTransaction(db, async (tx) => {
      const snap = await tx.get(txRef);
      if (snap.exists()) return snap.data() as RiderWalletTopupDoc;
      tx.set(txRef, payload);
      return null;
    });
    if (existing) return existing;
    return { ...payload, createdAt: null, updatedAt: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeMyRiderWalletTopups(
  riderId: string,
  onChange: (topups: RiderWalletTopupDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'rider_wallets'),
    where('riderId', '==', riderId),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const sorted = snap.docs
        .map((d) => {
          const data = d.data() as RiderWalletTopupDoc;
          return { ...data, id: data.id || d.id };
        })
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onChange(sorted);
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'rider_wallets', onError);
    }
  );
}

export function subscribeMyCashDeposits(
  riderId: string,
  onChange: (deposits: CashDepositDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'cash_deposits'),
    where('riderId', '==', riderId),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const sorted = snap.docs
        .map((d) => {
          const data = d.data() as CashDepositDoc;
          return { ...data, id: data.id || d.id };
        })
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onChange(sorted);
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'cash_deposits', onError);
    }
  );
}

export function subscribeAllCashDepositsAdmin(
  onChange: (deposits: CashDepositDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'cash_deposits'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const sorted = snap.docs
        .map((d) => {
          const data = d.data() as CashDepositDoc;
          return { ...data, id: data.id || d.id };
        })
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onChange(sorted);
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'cash_deposits', onError);
    }
  );
}

export async function reviewCashDeposit(
  deposit: CashDepositDoc,
  action: 'APPROVED' | 'REJECTED',
  note?: string
): Promise<void> {
  const path = `cash_deposits/${deposit.id}`;
  try {
    await runTransaction(db, async (tx) => {
      const depRef = doc(db, 'cash_deposits', deposit.id);
      const depSnap = await tx.get(depRef);
      if (!depSnap.exists()) throw new Error('Deposit request not found.');
      const current = depSnap.data() as CashDepositDoc;
      if (current.status !== 'PENDING') {
        throw new Error('Deposit already reviewed.');
      }

      if (action === 'APPROVED') {
        const riderRef = doc(db, 'riders', deposit.riderId);
        const riderSnap = await tx.get(riderRef);
        if (riderSnap.exists()) {
          const rData = riderSnap.data() as RiderDoc;
          const nextPocket = Math.round((rData.pocketBalance ?? 0) + deposit.amount);
          const snap = computeRiderPocketSnapshot({
            completedOrdersCount: rData.completedOrdersCount ?? 0,
            disputesCount: rData.disputesCount ?? 0,
            pocketBalance: nextPocket,
          });
          tx.update(riderRef, {
            pocketBalance: nextPocket,
            maxCashLimit: snap.maxCashLimit,
            availableCashLimit: snap.availableCashLimit,
            lastDepositWarning: snap.shouldAutoOffline,
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.update(depRef, {
        status: action,
        note: clampStr(note || '', 200),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ------------------------------------------------------------------
// Support Tickets (/support_tickets/{ticketId}) + Two-Way Chat
// ------------------------------------------------------------------
export async function createSupportTicket(input: {
  order?: OrderDoc | null;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  role?: SupportUserRole;
  orderNumberOverride?: string;
  category: SupportTicketDoc['category'];
  message: string;
}): Promise<SupportTicketDoc> {
  const id = generateDocId('tkt');
  const path = `support_tickets/${id}`;
  const cleanMsg = clampStr(input.message, 600);
  if (cleanMsg.length < 5) {
    throw new Error('Please describe your issue (at least 5 characters).');
  }
  const cleanName = clampStr(input.customerName, 100) || 'DukanGo User';
  const cleanPhone = clampStr(input.customerPhone || '', 24);
  const role: SupportUserRole = input.role || 'customer';
  const orderId = input.order?.id || 'general';
  const orderNumber = input.order?.orderNumber || clampStr(input.orderNumberOverride || 'GENERAL', 40);

  const payload = {
    id,
    ticketId: id,
    orderId,
    orderNumber,
    userId: input.customerId,
    userName: cleanName,
    phone: cleanPhone,
    role,
    customerId: input.customerId,
    customerName: cleanName,
    customerPhone: cleanPhone,
    shopId: input.order?.shopId || '',
    shopName: clampStr(input.order?.shopName || '', 140),
    category: input.category,
    message: cleanMsg,
    status: 'OPEN' as SupportTicketStatus,
    resolutionNote: '',
    unreadByAdmin: true,
    unreadByUser: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'support_tickets', id), payload);
    // Seed initial user message into two-way chat subcollection
    const msgId = generateDocId('msg');
    await setDoc(doc(db, 'support_tickets', id, 'messages', msgId), {
      id: msgId,
      senderId: input.customerId,
      senderName: cleanName,
      senderRole: role,
      text: cleanMsg,
      createdAt: serverTimestamp(),
    });
    return { ...payload, createdAt: null, updatedAt: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitAccountAppealTicket(input: {
  uid: string;
  name: string;
  phone?: string;
  role: 'shopkeeper' | 'rider';
  partnerIdCode?: string;
  blockStatus: PartnerAccountStatus;
  message: string;
}): Promise<SupportTicketDoc> {
  const id = generateDocId('appeal');
  const path = `support_tickets/${id}`;
  const cleanMsg = clampStr(input.message, 600);
  if (cleanMsg.length < 5) {
    throw new Error('Please describe your appeal (at least 5 characters).');
  }
  const cleanName = clampStr(input.name, 100) || 'DukanGo Partner';
  const cleanPhone = clampStr(input.phone || '', 24);
  const tagLabel = input.blockStatus === 'temp_blocked' ? 'TEMP_BLOCK' : 'PERM_BLOCK';
  const payload = {
    id,
    ticketId: id,
    orderId: 'account_appeal',
    orderNumber: clampStr(`APPEAL-${input.partnerIdCode || tagLabel}`, 40),
    userId: input.uid,
    userName: cleanName,
    phone: cleanPhone,
    role: input.role,
    customerId: input.uid,
    customerName: cleanName,
    customerPhone: cleanPhone,
    shopId: input.role === 'shopkeeper' ? input.uid : '',
    shopName: input.role === 'shopkeeper' ? cleanName : '',
    category: 'Account Block Appeal' as const,
    ticketCategory: 'ACCOUNT_APPEAL',
    blockStatus: input.blockStatus,
    partnerIdCode: clampStr(input.partnerIdCode || input.uid, 60),
    message: `[${input.role.toUpperCase()} · ${tagLabel} · ID: ${input.partnerIdCode || input.uid}] ${cleanMsg}`,
    status: 'OPEN' as SupportTicketStatus,
    resolutionNote: '',
    unreadByAdmin: true,
    unreadByUser: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'support_tickets', id), payload);
    const msgId = generateDocId('msg');
    await setDoc(doc(db, 'support_tickets', id, 'messages', msgId), {
      id: msgId,
      senderId: input.uid,
      senderName: cleanName,
      senderRole: input.role,
      text: payload.message,
      createdAt: serverTimestamp(),
    });
    return { ...payload, createdAt: null, updatedAt: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeMySupportTickets(
  userId: string,
  onChange: (tickets: SupportTicketDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'support_tickets'),
    where('customerId', '==', userId),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const sorted = snap.docs
        .map((d) => {
          const data = d.data() as SupportTicketDoc;
          return { ...data, id: data.id || d.id };
        })
        .sort((a, b) => (b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0));
      onChange(sorted);
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'support_tickets', onError);
    }
  );
}

export function subscribeAllSupportTicketsAdmin(
  onChange: (tickets: SupportTicketDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'support_tickets'), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      const sorted = snap.docs
        .map((d) => {
          const data = d.data() as SupportTicketDoc;
          return { ...data, id: data.id || d.id };
        })
        .sort((a, b) => (b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0));
      onChange(sorted);
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'support_tickets', onError);
    }
  );
}

export async function updateSupportTicketStatus(
  ticketId: string,
  status: SupportTicketStatus,
  resolutionNote?: string
): Promise<void> {
  const path = `support_tickets/${ticketId}`;
  try {
    await updateDoc(doc(db, 'support_tickets', ticketId), {
      status,
      ...(resolutionNote !== undefined ? { resolutionNote: clampStr(resolutionNote, 400) } : {}),
      unreadByAdmin: false,
      unreadByUser: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeSupportTicketMessages(
  ticketId: string,
  onChange: (messages: SupportTicketMessageDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'support_tickets', ticketId, 'messages'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const sorted = snap.docs
        .map((d) => {
          const data = d.data() as SupportTicketMessageDoc;
          return { ...data, id: data.id || d.id };
        })
        .sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0));
      onChange(sorted);
    },
    (error) => {
      logListenerError(error, OperationType.LIST, `support_tickets/${ticketId}/messages`, onError);
    }
  );
}

export async function sendSupportTicketMessage(input: {
  ticketId: string;
  senderId: string;
  senderName: string;
  senderRole: 'admin' | SupportUserRole;
  text: string;
}): Promise<void> {
  const cleanText = clampStr(input.text, 600);
  if (!cleanText) return;
  const msgId = generateDocId('msg');
  const msgPath = `support_tickets/${input.ticketId}/messages/${msgId}`;
  try {
    await setDoc(doc(db, 'support_tickets', input.ticketId, 'messages', msgId), {
      id: msgId,
      senderId: input.senderId,
      senderName: clampStr(input.senderName, 100),
      senderRole: input.senderRole,
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    const isAdminMsg = input.senderRole === 'admin';
    await updateDoc(doc(db, 'support_tickets', input.ticketId), {
      unreadByAdmin: !isAdminMsg,
      unreadByUser: isAdminMsg,
      ...(isAdminMsg ? { resolutionNote: clampStr(cleanText, 400) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, msgPath);
  }
}

export async function markSupportTicketRead(
  ticketId: string,
  by: 'admin' | 'user'
): Promise<void> {
  const path = `support_tickets/${ticketId}`;
  try {
    await updateDoc(doc(db, 'support_tickets', ticketId), {
      ...(by === 'admin' ? { unreadByAdmin: false } : { unreadByUser: false }),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal UI read receipt update
  }
}

// ------------------------------------------------------------------
// Admin All Products Monitor (low-stock / auto-hide out-of-stock)
// ------------------------------------------------------------------
export function subscribeAllProductsAdmin(
  onChange: (products: ProductDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'products'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        snap.docs.map((d) => {
          const data = d.data() as ProductDoc;
          return { ...data, id: data.id || d.id };
        })
      );
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'products', onError);
    }
  );
}

// ------------------------------------------------------------------
// Staff Roles (/staff_roles/{staffId})
// ------------------------------------------------------------------
export function subscribeStaffMembers(
  onChange: (members: StaffMemberDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'staff_roles'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data() as StaffMemberDoc;
        return { ...data, id: data.id || d.id };
      });
      onChange(list);
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'staff_roles', onError);
    }
  );
}

export async function upsertStaffMember(input: {
  id?: string;
  name: string;
  email: string;
  phone?: string;
  role: StaffRoleType;
  active: boolean;
}): Promise<void> {
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Enter a valid staff email address.');
  }
  const id = input.id || generateDocId('stf');
  const path = `staff_roles/${id}`;
  try {
    await setDoc(
      doc(db, 'staff_roles', id),
      {
        id,
        name: clampStr(input.name, 100) || 'Staff Member',
        email: clampStr(cleanEmail, 160),
        phone: clampStr(input.phone || '', 24),
        role: input.role,
        active: Boolean(input.active),
        updatedAt: serverTimestamp(),
        ...(input.id ? {} : { createdAt: serverTimestamp() }),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStaffMember(staffId: string): Promise<void> {
  const path = `staff_roles/${staffId}`;
  try {
    await deleteDoc(doc(db, 'staff_roles', staffId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Abandoned Carts (/abandoned_carts/{customerId})
// ------------------------------------------------------------------
export async function syncCustomerCartSnapshot(input: {
  customerId: string;
  customerName: string;
  phone?: string;
  shopId?: string;
  shopName?: string;
  itemsCount: number;
  cartValue: number;
}): Promise<void> {
  const ref = doc(db, 'abandoned_carts', input.customerId);
  try {
    if (input.itemsCount <= 0 || input.cartValue <= 0) {
      await deleteDoc(ref).catch(() => {});
      return;
    }
    await setDoc(
      ref,
      {
        id: input.customerId,
        customerId: input.customerId,
        customerName: clampStr(input.customerName, 100) || 'Customer',
        phone: clampStr(input.phone || '', 24),
        shopId: clampStr(input.shopId || '', 128),
        shopName: clampStr(input.shopName || '', 140),
        itemsCount: Math.max(0, Math.round(input.itemsCount)),
        cartValue: Math.max(0, Math.round(input.cartValue)),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Non-critical background CRM sync
  }
}

export function subscribeAbandonedCartsAdmin(
  onChange: (carts: AbandonedCartDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'abandoned_carts'), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      const sorted = snap.docs
        .map((d) => {
          const data = d.data() as AbandonedCartDoc;
          return { ...data, id: data.id || d.id };
        })
        .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
      onChange(sorted);
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'abandoned_carts', onError);
    }
  );
}

export async function markAbandonedCartWhatsappSent(cartId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'abandoned_carts', cartId), {
      whatsappTriggeredAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal
  }
}

// ------------------------------------------------------------------
// Order Reviews & Return Requests
// ------------------------------------------------------------------
export function subscribeAllReviewsAdmin(
  onChange: (reviews: OrderReviewDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'order_reviews'), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      const sorted = snap.docs
        .map((d) => {
          const data = d.data() as OrderReviewDoc;
          return { ...data, id: data.id || d.id };
        })
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onChange(sorted);
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'order_reviews', onError);
    }
  );
}

export async function updateReviewStatus(
  reviewId: string,
  status: 'PUBLISHED' | 'HIDDEN'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'order_reviews', reviewId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `order_reviews/${reviewId}`);
  }
}

export function subscribeAllReturnRequestsAdmin(
  onChange: (returns: ReturnRequestDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'return_requests'), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      const sorted = snap.docs
        .map((d) => {
          const data = d.data() as ReturnRequestDoc;
          return { ...data, id: data.id || d.id };
        })
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onChange(sorted);
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'return_requests', onError);
    }
  );
}

export async function updateReturnRequestStatus(
  reqId: string,
  status: 'APPROVED' | 'REJECTED'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'return_requests', reqId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `return_requests/${reqId}`);
  }
}


// ------------------------------------------------------------------
// Coupons (/coupons/{couponId})
// ------------------------------------------------------------------
export function evaluateCouponDiscount(
  coupon: CouponDoc,
  subtotal: number,
  category?: ShopCategory
): { valid: boolean; discount: number; reason?: string } {
  if (!coupon.active) {
    return { valid: false, discount: 0, reason: 'Coupon is currently inactive.' };
  }
  if (coupon.expiresAt) {
    const exp = new Date(coupon.expiresAt);
    if (!Number.isNaN(exp.getTime()) && exp.getTime() < Date.now()) {
      return { valid: false, discount: 0, reason: 'Coupon has expired.' };
    }
  }
  if (coupon.category && coupon.category !== 'All' && category && coupon.category !== category) {
    return {
      valid: false,
      discount: 0,
      reason: `Valid only on ${coupon.category} shops.`,
    };
  }
  if (
    typeof coupon.usageLimit === 'number' &&
    coupon.usageLimit > 0 &&
    (coupon.usedCount ?? 0) >= coupon.usageLimit
  ) {
    return { valid: false, discount: 0, reason: 'Coupon usage limit reached.' };
  }
  if (subtotal < (coupon.minOrder || 0)) {
    return {
      valid: false,
      discount: 0,
      reason: `Minimum order ₹${coupon.minOrder} required for ${coupon.code}.`,
    };
  }
  const raw =
    coupon.discountType === 'PERCENT'
      ? Math.round((subtotal * coupon.discountValue) / 100)
      : Math.round(coupon.discountValue);
  const capped = coupon.maxDiscount > 0 ? Math.min(raw, Math.round(coupon.maxDiscount)) : raw;
  const discount = Math.max(0, Math.min(subtotal, capped));
  return { valid: discount > 0, discount };
}

export function subscribeActiveCoupons(
  onChange: (coupons: CouponDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'coupons'), where('active', '==', true), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        snap.docs.map((d) => {
          const data = d.data() as CouponDoc;
          return { ...data, id: data.id || d.id };
        })
      );
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'coupons', onError);
    }
  );
}

export function subscribeAllCouponsAdmin(
  onChange: (coupons: CouponDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'coupons'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const sorted = snap.docs
        .map((d) => {
          const data = d.data() as CouponDoc;
          return { ...data, id: data.id || d.id };
        })
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onChange(sorted);
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'coupons', onError);
    }
  );
}

export async function upsertCoupon(input: {
  id?: string;
  code: string;
  title: string;
  discountType: CouponDiscountType;
  discountValue: number;
  minOrder: number;
  maxDiscount: number;
  active: boolean;
  category?: ShopCategory | 'All';
  usageLimit?: number;
  expiresAt?: string;
}): Promise<void> {
  const cleanCode = input.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  if (cleanCode.length < 3) {
    throw new Error('Coupon code must be at least 3 letters/numbers.');
  }
  const id = input.id || cleanCode;
  const path = `coupons/${id}`;
  const cleanValue =
    input.discountType === 'PERCENT'
      ? Math.max(1, Math.min(90, Math.round(Number(input.discountValue) || 0)))
      : Math.max(1, Math.min(5000, Math.round(Number(input.discountValue) || 0)));
  const cleanMin = Math.max(0, Math.min(50000, Math.round(Number(input.minOrder) || 0)));
  const cleanMax = Math.max(0, Math.min(5000, Math.round(Number(input.maxDiscount) || 0)));
  const cleanLimit = Math.max(0, Math.min(100000, Math.round(Number(input.usageLimit) || 0)));

  try {
    const existing = await getDoc(doc(db, 'coupons', id));
    const base = {
      id,
      code: cleanCode,
      title: clampStr(input.title, 100) || cleanCode,
      discountType: input.discountType,
      discountValue: cleanValue,
      minOrder: cleanMin,
      maxDiscount: cleanMax,
      active: Boolean(input.active),
      category: input.category || 'All',
      usageLimit: cleanLimit,
      expiresAt: clampStr(input.expiresAt || '', 32),
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(doc(db, 'coupons', id), base);
    } else {
      await setDoc(doc(db, 'coupons', id), {
        ...base,
        usedCount: 0,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleCouponActive(couponId: string, active: boolean): Promise<void> {
  const path = `coupons/${couponId}`;
  try {
    await updateDoc(doc(db, 'coupons', couponId), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCoupon(couponId: string): Promise<void> {
  const path = `coupons/${couponId}`;
  try {
    await deleteDoc(doc(db, 'coupons', couponId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Pan-India Service Cities (/serviceCities/{state_city})
// ------------------------------------------------------------------
export function subscribeServiceCities(
  onChange: (cities: ServiceCityDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'serviceCities'), limit(300));
  return onSnapshot(
    q,
    (snap) => {
      onChange(snap.docs.map((d) => ({ ...(d.data() as ServiceCityDoc), key: d.id })));
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'serviceCities', onError);
    }
  );
}

export async function ensureServiceCityWithBoundary(input: {
  state: string;
  district?: string;
  city: string;
  pincode?: string;
}): Promise<ServiceCityDoc | null> {
  const state = clampStr(normalizeStateName(input.state) || 'Haryana', 80);
  const city = clampStr(normalizeCityName(input.city) || 'Rewari', 80);
  const district = clampStr(normalizeDistrictName(input.district) || city, 80);
  const cleanPin = normalizePincode(input.pincode);
  const key = buildServiceCityKey(state, city);
  const ref = doc(db, 'serviceCities', key);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existing = existingSnap.data() as ServiceCityDoc;
      if (cleanPin) {
        const currentPins = Array.isArray(existing.pincodes)
          ? existing.pincodes.map((p) => normalizePincode(p)).filter(Boolean)
          : [];
        if (!currentPins.includes(cleanPin)) {
          const nextPins = Array.from(new Set([...currentPins, cleanPin])).slice(0, 200);
          await updateDoc(ref, {
            pincodes: nextPins,
            updatedAt: serverTimestamp(),
          });
        }
      }
      return { ...existing, key };
    }

    const fetched = await fetchCityBoundaryFromNominatim({ city, state, district });
    const newDoc = {
      key,
      state,
      district,
      city,
      isActive: false,
      isServiceActive: false,
      pincodes: cleanPin ? [cleanPin] : [],
      boundaryStatus: fetched.boundaryStatus,
      boundaryPoints: fetched.boundaryPoints,
      ...(fetched.bbox ? { bbox: fetched.bbox } : {}),
      totalCustomers: 0,
      approvedShops: 0,
      approvedRiders: 0,
      onlineRiders: 0,
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, newDoc);
    return {
      key,
      state,
      district,
      city,
      isActive: false,
      isServiceActive: false,
      pincodes: cleanPin ? [cleanPin] : [],
      boundaryStatus: fetched.boundaryStatus,
      boundaryPoints: fetched.boundaryPoints,
      ...(fetched.bbox ? { bbox: fetched.bbox } : {}),
      totalCustomers: 0,
      approvedShops: 0,
      approvedRiders: 0,
      onlineRiders: 0,
    };
  } catch {
    return null;
  }
}

export async function adminFetchAndSaveCityBoundary(input: {
  state: string;
  district?: string;
  city: string;
  isServiceActive: boolean;
  pincodes?: string[];
  totalCustomers: number;
  approvedShops: number;
  approvedRiders: number;
  onlineRiders: number;
}): Promise<'AUTO_BOUNDARY' | 'PINCODE_FALLBACK'> {
  const state = clampStr(normalizeStateName(input.state) || 'Haryana', 80);
  const city = clampStr(normalizeCityName(input.city) || 'Rewari', 80);
  const district = clampStr(normalizeDistrictName(input.district) || city, 80);
  const key = buildServiceCityKey(state, city);
  const path = `serviceCities/${key}`;
  const fetched = await fetchCityBoundaryFromNominatim({ city, state, district });
  const cleanPins = Array.from(
    new Set((input.pincodes || []).map((p) => normalizePincode(p)).filter((p) => p.length === 6))
  ).slice(0, 200);
  try {
    await setDoc(
      doc(db, 'serviceCities', key),
      {
        key,
        state,
        district,
        city,
        isActive: Boolean(input.isServiceActive),
        isServiceActive: Boolean(input.isServiceActive),
        pincodes: cleanPins,
        boundaryStatus: fetched.boundaryStatus,
        boundaryPoints: fetched.boundaryPoints,
        ...(fetched.bbox ? { bbox: fetched.bbox } : {}),
        totalCustomers: Math.max(0, Math.round(Number(input.totalCustomers) || 0)),
        approvedShops: Math.max(0, Math.round(Number(input.approvedShops) || 0)),
        approvedRiders: Math.max(0, Math.round(Number(input.approvedRiders) || 0)),
        onlineRiders: Math.max(0, Math.round(Number(input.onlineRiders) || 0)),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return fetched.boundaryStatus;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return 'PINCODE_FALLBACK';
  }
}

export async function upsertServiceCityOverride(input: {
  state: string;
  district?: string;
  city: string;
  isServiceActive: boolean;
  pincodes?: string[];
  totalCustomers: number;
  approvedShops: number;
  approvedRiders: number;
  onlineRiders: number;
}): Promise<void> {
  const state = clampStr(normalizeStateName(input.state) || 'Haryana', 80);
  const city = clampStr(normalizeCityName(input.city) || 'Rewari', 80);
  const district = clampStr(normalizeDistrictName(input.district) || city, 80);
  const key = buildServiceCityKey(state, city);
  const path = `serviceCities/${key}`;
  const activeFlag = Boolean(input.isServiceActive);
  const cleanPins = input.pincodes
    ? Array.from(
        new Set(input.pincodes.map((p) => normalizePincode(p)).filter((p) => p.length === 6))
      ).slice(0, 200)
    : undefined;
  try {
    await setDoc(
      doc(db, 'serviceCities', key),
      {
        key,
        state,
        district,
        city,
        isActive: activeFlag,
        isServiceActive: activeFlag,
        ...(cleanPins ? { pincodes: cleanPins } : {}),
        totalCustomers: Math.max(0, Math.round(Number(input.totalCustomers) || 0)),
        approvedShops: Math.max(0, Math.round(Number(input.approvedShops) || 0)),
        approvedRiders: Math.max(0, Math.round(Number(input.approvedRiders) || 0)),
        onlineRiders: Math.max(0, Math.round(Number(input.onlineRiders) || 0)),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncAllServiceCities(
  cities: Array<{
    state: string;
    district?: string;
    city: string;
    isServiceActive: boolean;
    pincodes?: string[];
    totalCustomers: number;
    approvedShops: number;
    approvedRiders: number;
    onlineRiders: number;
  }>
): Promise<number> {
  const batchSize = 400;
  let synced = 0;
  for (let i = 0; i < cities.length; i += batchSize) {
    const chunk = cities.slice(i, i + batchSize);
    const batch = writeBatch(db);
    for (const item of chunk) {
      const state = clampStr(normalizeStateName(item.state) || 'Haryana', 80);
      const city = clampStr(normalizeCityName(item.city) || 'Rewari', 80);
      const district = clampStr(normalizeDistrictName(item.district) || city, 80);
      const key = buildServiceCityKey(state, city);
      const activeFlag = Boolean(item.isServiceActive);
      const cleanPins = item.pincodes
        ? Array.from(
            new Set(item.pincodes.map((p) => normalizePincode(p)).filter((p) => p.length === 6))
          ).slice(0, 200)
        : undefined;
      batch.set(
        doc(db, 'serviceCities', key),
        {
          key,
          state,
          district,
          city,
          isActive: activeFlag,
          isServiceActive: activeFlag,
          ...(cleanPins && cleanPins.length > 0 ? { pincodes: cleanPins } : {}),
          totalCustomers: Math.max(0, Math.round(Number(item.totalCustomers) || 0)),
          approvedShops: Math.max(0, Math.round(Number(item.approvedShops) || 0)),
          approvedRiders: Math.max(0, Math.round(Number(item.approvedRiders) || 0)),
          onlineRiders: Math.max(0, Math.round(Number(item.onlineRiders) || 0)),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      synced += 1;
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'serviceCities');
    }
  }
  return synced;
}

// ------------------------------------------------------------------
// Permanent Unique ID / Employee Codes (/app_settings/id_counters)
// DG-C-1001 (Customers), DG-S-1001 (Shopkeepers), DG-R-1001 (Riders)
// ------------------------------------------------------------------
const ID_COUNTERS_REF = () => doc(db, 'app_settings', 'id_counters');

function counterFieldForRole(role: EntityRole): 'customerSeq' | 'shopSeq' | 'riderSeq' {
  if (role === 'customer') return 'customerSeq';
  if (role === 'shop') return 'shopSeq';
  return 'riderSeq';
}

function readCounterVal(
  data: Record<string, unknown>,
  primaryKey: 'customerSeq' | 'shopSeq' | 'riderSeq',
  altKey: 'customer' | 'shopkeeper' | 'rider'
): number {
  const primary = data[primaryKey];
  const alt = data[altKey];
  const pNum = typeof primary === 'number' && Number.isFinite(primary) ? Math.floor(primary) : 0;
  const aNum = typeof alt === 'number' && Number.isFinite(alt) ? Math.floor(alt) : 0;
  return Math.max(ID_CODE_START_SEQ, pNum, aNum);
}

export async function allocateIdCode(role: EntityRole): Promise<string | null> {
  const field = counterFieldForRole(role);
  try {
    const nextSeq = await runTransaction(db, async (tx) => {
      const ref = ID_COUNTERS_REF();
      const snap = await tx.get(ref);
      const data = snap.exists() ? (snap.data() as Record<string, unknown>) : {};
      const customerSeq = readCounterVal(data, 'customerSeq', 'customer');
      const shopSeq = readCounterVal(data, 'shopSeq', 'shopkeeper');
      const riderSeq = readCounterVal(data, 'riderSeq', 'rider');

      const nextCounts = { customerSeq, shopSeq, riderSeq };
      nextCounts[field] += 1;

      if (snap.exists()) {
        const hasCanonicalKeys =
          typeof data.customerSeq === 'number' &&
          typeof data.shopSeq === 'number' &&
          typeof data.riderSeq === 'number';
        if (hasCanonicalKeys) {
          tx.update(ref, {
            [field]: nextCounts[field],
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(ref, {
            ...nextCounts,
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        tx.set(ref, {
          ...nextCounts,
          updatedAt: serverTimestamp(),
        });
      }
      return nextCounts[field];
    });
    return formatIdCode(role, nextSeq);
  } catch (err) {
    console.warn('Could not allocate sequential idCode (will backfill from Admin):', err);
    return null;
  }
}

function createdAtMs(docItem: { createdAt?: { seconds?: number } | null }): number {
  const sec = docItem.createdAt?.seconds;
  return typeof sec === 'number' ? sec : Number.MAX_SAFE_INTEGER;
}

export async function backfillMissingIdCodes(input: {
  customers: CustomerProfileDoc[];
  shops: ShopDoc[];
  riders: RiderDoc[];
}): Promise<{ customersAssigned: number; shopsAssigned: number; ridersAssigned: number }> {
  const missingCustomers = input.customers
    .filter((c) => !isValidIdCode(c.idCode))
    .sort((a, b) => createdAtMs(a) - createdAtMs(b));
  const missingShops = input.shops
    .filter((s) => !isValidIdCode(s.idCode))
    .sort((a, b) => createdAtMs(a) - createdAtMs(b));
  const missingRiders = input.riders
    .filter((r) => !isValidIdCode(r.idCode))
    .sort((a, b) => createdAtMs(a) - createdAtMs(b));

  if (missingCustomers.length === 0 && missingShops.length === 0 && missingRiders.length === 0) {
    return { customersAssigned: 0, shopsAssigned: 0, ridersAssigned: 0 };
  }

  let customerSeq = maxSequenceFromDocs(input.customers, 'customer', ID_CODE_START_SEQ);
  let shopSeq = maxSequenceFromDocs(input.shops, 'shop', ID_CODE_START_SEQ);
  let riderSeq = maxSequenceFromDocs(input.riders, 'rider', ID_CODE_START_SEQ);

  try {
    const snap = await getDoc(ID_COUNTERS_REF());
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      customerSeq = Math.max(customerSeq, readCounterVal(data, 'customerSeq', 'customer'));
      shopSeq = Math.max(shopSeq, readCounterVal(data, 'shopSeq', 'shopkeeper'));
      riderSeq = Math.max(riderSeq, readCounterVal(data, 'riderSeq', 'rider'));
    }
  } catch (err) {
    console.warn('Could not read id_counters before backfill, using live max sequence:', err);
  }

  const ops: Array<{ col: 'customers' | 'shops' | 'riders'; id: string; idCode: string }> = [];
  for (const c of missingCustomers) {
    customerSeq += 1;
    ops.push({ col: 'customers', id: c.uid, idCode: formatIdCode('customer', customerSeq) });
  }
  for (const s of missingShops) {
    shopSeq += 1;
    ops.push({ col: 'shops', id: s.id, idCode: formatIdCode('shop', shopSeq) });
  }
  for (const r of missingRiders) {
    riderSeq += 1;
    ops.push({ col: 'riders', id: r.uid, idCode: formatIdCode('rider', riderSeq) });
  }

  const batchSize = 350;
  for (let i = 0; i < ops.length; i += batchSize) {
    const chunk = ops.slice(i, i + batchSize);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.update(doc(db, op.col, op.id), {
        idCode: op.idCode,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'idCode_backfill');
    }
  }

  try {
    await setDoc(ID_COUNTERS_REF(), {
      customerSeq,
      shopSeq,
      riderSeq,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Assigned idCodes but could not persist id_counters:', err);
  }

  return {
    customersAssigned: missingCustomers.length,
    shopsAssigned: missingShops.length,
    ridersAssigned: missingRiders.length,
  };
}

export async function adminAssignSingleIdCode(
  role: EntityRole,
  docId: string,
  existingDocs: { idCode?: string | null }[]
): Promise<string> {
  const field = counterFieldForRole(role);
  const colName = role === 'customer' ? 'customers' : role === 'shop' ? 'shops' : 'riders';
  const maxLocal = maxSequenceFromDocs(existingDocs, role, ID_CODE_START_SEQ);
  return runTransaction(db, async (tx) => {
    const cRef = ID_COUNTERS_REF();
    const targetRef = doc(db, colName, docId);
    const [cSnap, tSnap] = await Promise.all([tx.get(cRef), tx.get(targetRef)]);
    if (tSnap.exists()) {
      const existingCode = tSnap.data()?.idCode;
      if (isValidIdCode(existingCode)) return existingCode;
    }
    const cData = cSnap.exists() ? (cSnap.data() as Record<string, unknown>) : {};
    const customerSeq = readCounterVal(cData, 'customerSeq', 'customer');
    const shopSeq = readCounterVal(cData, 'shopSeq', 'shopkeeper');
    const riderSeq = readCounterVal(cData, 'riderSeq', 'rider');
    const nextCounts = { customerSeq, shopSeq, riderSeq };
    nextCounts[field] = Math.max(nextCounts[field], maxLocal) + 1;
    const code = formatIdCode(role, nextCounts[field]);
    tx.set(cRef, { ...nextCounts, updatedAt: serverTimestamp() });
    tx.update(targetRef, { idCode: code, updatedAt: serverTimestamp() });
    return code;
  });
}

// ------------------------------------------------------------------
// 11. Privacy-First Manual Refund Workflow
// ------------------------------------------------------------------
export async function submitRefundRequest(input: {
  orderId: string;
  orderNumber?: string;
  userId: string;
  userName: string;
  phone: string;
  role: SupportUserRole;
  amount: number;
  reason: string;
  description: string;
}): Promise<string> {
  const requestId = generateDocId('ref');
  const cleanAmount = Math.max(1, Math.min(500000, Number(input.amount) || 0));
  const payload = {
    requestId,
    orderId: clampStr(input.orderId, 128),
    orderNumber: clampStr(input.orderNumber || input.orderId, 40),
    userId: input.userId,
    userName: clampStr(input.userName || 'DukanGo User', 120),
    phone: clampStr(input.phone || '', 30),
    role: input.role,
    amount: Number(cleanAmount.toFixed(2)),
    reason: clampStr(input.reason || 'Order Issue', 120),
    description: clampStr(input.description || '', 800),
    publicStatus: 'pending' as const,
    publicNote: DEFAULT_REFUND_PENDING_MESSAGE,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'refund_requests', requestId), payload);
    return requestId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `refund_requests/${requestId}`);
  }
}

export function subscribeMyRefundRequests(
  userId: string,
  onData: (rows: RefundRequestDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'refund_requests'),
    where('userId', '==', userId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as RefundRequestDoc);
      list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (err) => {
      console.error('subscribeMyRefundRequests error:', err);
      onError?.(err);
    }
  );
}

export function subscribeAllRefundRequestsAdmin(
  onData: (rows: RefundRequestDoc[]) => void
): Unsubscribe {
  const q = query(collection(db, 'refund_requests'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as RefundRequestDoc);
      list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (err) => console.error('subscribeAllRefundRequestsAdmin error:', err)
  );
}

export function subscribeAllRefundInternalLogsAdmin(
  onData: (map: Record<string, RefundInternalLogDoc>) => void
): Unsubscribe {
  const q = query(collection(db, 'refund_internal_logs'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const out: Record<string, RefundInternalLogDoc> = {};
      for (const d of snap.docs) {
        const row = d.data() as RefundInternalLogDoc;
        out[row.requestId || d.id] = row;
      }
      onData(out);
    },
    (err) => console.error('subscribeAllRefundInternalLogsAdmin error:', err)
  );
}

/** Step 1 (Internal only): Marks bank credit received while keeping user-facing publicStatus strictly 'pending'. */
export async function markRefundBankCreditReceived(input: {
  requestId: string;
  gatewaySource: 'razorpay' | 'cashfree';
  gatewayPaymentId: string;
  adminInternalNote: string;
}): Promise<void> {
  try {
    await setDoc(
      doc(db, 'refund_internal_logs', input.requestId),
      {
        requestId: input.requestId,
        gatewaySource: input.gatewaySource,
        gatewayPaymentId: clampStr(input.gatewayPaymentId, 128),
        internalStatus: 'bank_credited_ready_to_pay',
        bankCreditReceived: true,
        manualPayoutMode: null,
        adminInternalNote: clampStr(input.adminInternalNote, 500),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `refund_internal_logs/${input.requestId}`);
  }
}

/** Step 2: ONLY after Admin confirms manual IMPS/NEFT/UPI payout sent does publicStatus become 'completed'. */
export async function markManualRefundSent(input: {
  request: RefundRequestDoc;
  gatewaySource: 'razorpay' | 'cashfree';
  gatewayPaymentId: string;
  mode: ManualPayoutMode;
  refUtr?: string;
  adminInternalNote?: string;
}): Promise<void> {
  const reqId = input.request.requestId;
  // Strict anti-fraud two-step guard: never allow manual payout completion before bank credit is verified.
  const logSnap = await getDoc(doc(db, 'refund_internal_logs', reqId));
  if (!logSnap.exists() || logSnap.data()?.bankCreditReceived !== true) {
    throw new Error(
      'Step 1 required: Mark Bank Credit Received before completing a manual customer refund.'
    );
  }
  const ledgerId = generateDocId('led_ref');
  const batch = writeBatch(db);
  batch.set(
    doc(db, 'refund_internal_logs', reqId),
    {
      requestId: reqId,
      gatewaySource: input.gatewaySource,
      gatewayPaymentId: clampStr(input.gatewayPaymentId, 128),
      internalStatus: 'manual_payout_done',
      bankCreditReceived: true,
      manualPayoutMode: input.mode,
      manualPayoutRefUtr: clampStr(input.refUtr || '', 80),
      adminInternalNote: clampStr(input.adminInternalNote || `Manual ${input.mode} refund sent`, 500),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  batch.update(doc(db, 'refund_requests', reqId), {
    publicStatus: 'completed',
    publicNote: 'Your refund has been processed and completed.',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'finance_ledger', ledgerId), {
    id: ledgerId,
    type: 'MANUAL_REFUND_PAYOUT',
    referenceId: reqId,
    gateway: 'manual_bank',
    grossAmount: -Math.abs(input.request.amount),
    netAmount: -Math.abs(input.request.amount),
    settledInBank: true,
    note: `Manual refund via ${input.mode}${input.refUtr ? ` (${input.refUtr})` : ''}`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `refund_requests/${reqId}`);
  }
}

export async function rejectRefundRequest(input: {
  requestId: string;
  publicReason: string;
  adminInternalNote?: string;
  gatewaySource?: 'razorpay' | 'cashfree';
  gatewayPaymentId?: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'refund_requests', input.requestId), {
    publicStatus: 'rejected',
    publicNote: clampStr(input.publicReason || 'Refund request could not be approved.', 300),
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(db, 'refund_internal_logs', input.requestId),
    {
      requestId: input.requestId,
      gatewaySource: input.gatewaySource || 'razorpay',
      gatewayPaymentId: clampStr(input.gatewayPaymentId || '', 128),
      internalStatus: 'rejected',
      bankCreditReceived: false,
      manualPayoutMode: null,
      adminInternalNote: clampStr(input.adminInternalNote || input.publicReason, 500),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `refund_requests/${input.requestId}`);
  }
}

// ------------------------------------------------------------------
// 12. Shopkeeper Payout Bank Account Details (/shops/{shopId}/payout_details/bank)
// ------------------------------------------------------------------
export async function saveShopPayoutBankDetails(
  shopId: string,
  input: {
    accountHolderName: string;
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    upiId?: string;
  }
): Promise<void> {
  const cleanAcct = input.accountNumber.replace(/\s+/g, '');
  const cleanIfsc = input.ifscCode.trim().toUpperCase();
  if (input.accountHolderName.trim().length < 2) {
    throw new Error('Enter valid Account Holder Name.');
  }
  if (input.bankName.trim().length < 2) {
    throw new Error('Enter valid Bank Name.');
  }
  if (!/^\d{9,18}$/.test(cleanAcct)) {
    throw new Error('Account number must be 9 to 18 digits.');
  }
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
    throw new Error('Enter a valid 11-character IFSC code (e.g. HDFC0001234).');
  }
  try {
    await setDoc(doc(db, 'shops', shopId, 'payout_details', 'bank'), {
      shopId,
      accountHolderName: clampStr(input.accountHolderName.trim(), 120),
      bankName: clampStr(input.bankName.trim(), 120),
      accountNumber: cleanAcct,
      ifscCode: cleanIfsc,
      upiId: clampStr((input.upiId || '').trim(), 100),
      verificationStatus: 'pending_verification' as BankVerificationStatus,
      adminNote: '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `shops/${shopId}/payout_details/bank`);
  }
}

export function subscribeShopPayoutBank(
  shopId: string,
  onData: (bank: ShopPayoutBankDoc | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'shops', shopId, 'payout_details', 'bank'),
    (snap) => {
      onData(snap.exists() ? (snap.data() as ShopPayoutBankDoc) : null);
    },
    (err) => console.error('subscribeShopPayoutBank error:', err)
  );
}

export async function getShopPayoutBank(shopId: string): Promise<ShopPayoutBankDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'shops', shopId, 'payout_details', 'bank'));
    return snap.exists() ? (snap.data() as ShopPayoutBankDoc) : null;
  } catch (err) {
    console.error('getShopPayoutBank error:', err);
    return null;
  }
}

export async function verifyShopPayoutBankAdmin(
  shopId: string,
  status: BankVerificationStatus,
  adminNote = ''
): Promise<void> {
  try {
    await updateDoc(doc(db, 'shops', shopId, 'payout_details', 'bank'), {
      verificationStatus: status,
      adminNote: clampStr(adminNote, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `shops/${shopId}/payout_details/bank`);
  }
}

// ------------------------------------------------------------------
// 13. Shopkeeper Subscription / Platform Fee Payments
// ------------------------------------------------------------------
export async function recordShopSubscriptionPayment(input: {
  shopId: string;
  ownerUid: string;
  shopName: string;
  amount: number;
  provider: 'razorpay' | 'cashfree';
  paymentId: string;
  orderId?: string;
  verified: boolean;
}): Promise<string> {
  const id = generateDocId('sub');
  try {
    await setDoc(doc(db, 'shop_subscriptions', id), {
      id,
      shopId: input.shopId,
      ownerUid: input.ownerUid,
      shopName: clampStr(input.shopName, 120),
      amount: Math.max(1, Number(input.amount) || 0),
      provider: input.provider,
      paymentId: clampStr(input.paymentId, 128),
      orderId: clampStr(input.orderId || '', 128),
      verified: Boolean(input.verified),
      createdAt: serverTimestamp(),
    } as Partial<ShopSubscriptionPaymentDoc>);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `shop_subscriptions/${id}`);
  }
}

export function subscribeShopSubscriptions(
  shopId: string,
  onData: (rows: ShopSubscriptionPaymentDoc[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'shop_subscriptions'),
    where('shopId', '==', shopId),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as ShopSubscriptionPaymentDoc);
      list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (err) => console.error('subscribeShopSubscriptions error:', err)
  );
}

// ------------------------------------------------------------------
// 14. Admin Finance Ledger, Weekly Payouts & Auto Profit-Guard
// ------------------------------------------------------------------
export const DEFAULT_PROFIT_GUARD_CONFIG: Omit<ProfitGuardConfigDoc, 'updatedAt'> = {
  enabled: false,
  mode: 'normal',
  gatewayFeePercent: 2.0,
  gstPercentOnFee: 18.0,
  defaultCommissionPercent: 8,
  defaultPlatformFee: 5,
  defaultRiderPerKmRate: 7,
  lossTriggerMargin: 0,
  recoveryTargetMargin: 500,
  maxCommissionPercent: 15,
  maxPlatformFee: 15,
  minRiderPerKmRate: 5,
  activeCommissionPercent: 8,
  activePlatformFee: 5,
  activeRiderPerKmRate: 7,
  lastEvaluatedNetProfit: 0,
  lastActionNote: 'Normal fixed rates active.',
};

export function subscribeFinanceLedgerAdmin(
  onData: (rows: FinanceLedgerDoc[]) => void
): Unsubscribe {
  const q = query(collection(db, 'finance_ledger'), limit(250));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as FinanceLedgerDoc);
      list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (err) => console.error('subscribeFinanceLedgerAdmin error:', err)
  );
}

export async function recordFinanceLedgerEntry(
  entry: Omit<FinanceLedgerDoc, 'id' | 'createdAt'>
): Promise<void> {
  const id = generateDocId('led');
  try {
    await setDoc(doc(db, 'finance_ledger', id), {
      ...entry,
      id,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `finance_ledger/${id}`);
  }
}

export function subscribeWeeklyPayoutsAdmin(
  onData: (rows: WeeklyPayoutDoc[]) => void
): Unsubscribe {
  const q = query(collection(db, 'weekly_payouts'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as WeeklyPayoutDoc);
      list.sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (err) => console.error('subscribeWeeklyPayoutsAdmin error:', err)
  );
}

export async function upsertWeeklyPayoutAdmin(input: {
  id?: string;
  weekKey: string;
  shopId: string;
  shopName: string;
  totalSales: number;
  commissionDeducted: number;
  refundsDeducted: number;
  netPayableAmount: number;
  amountAutomaticallySent?: number;
  payoutDate?: string | null;
  provider: 'razorpayx' | 'cashfree';
  status: WeeklyPayoutStatus;
  payoutRefUtr?: string;
  failureReason?: string;
}): Promise<string> {
  const id = input.id || `${input.weekKey}_${input.shopId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  const ref = doc(db, 'weekly_payouts', id);
  try {
    const existing = await getDoc(ref);
    const payload: Record<string, unknown> = {
      id,
      weekKey: input.weekKey,
      shopId: input.shopId,
      shopName: clampStr(input.shopName, 120),
      totalSales: Number(input.totalSales.toFixed(2)),
      commissionDeducted: Number(input.commissionDeducted.toFixed(2)),
      refundsDeducted: Number(input.refundsDeducted.toFixed(2)),
      netPayableAmount: Number(input.netPayableAmount.toFixed(2)),
      amountAutomaticallySent: Number((input.amountAutomaticallySent ?? 0).toFixed(2)),
      provider: input.provider,
      status: input.status,
      payoutRefUtr: clampStr(input.payoutRefUtr || '', 80),
      failureReason: clampStr(input.failureReason || '', 300),
      updatedAt: serverTimestamp(),
    };
    if (input.payoutDate !== undefined) {
      payload.payoutDate = input.payoutDate;
    }
    if (!existing.exists()) {
      payload.createdAt = serverTimestamp();
    }
    await setDoc(ref, payload, { merge: true });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `weekly_payouts/${id}`);
  }
}

export interface DispatchWeeklyPayoutResult {
  id: string;
  status: WeeklyPayoutStatus;
  amountAutomaticallySent: number;
  payoutRefUtr: string;
  payoutDate: string | null;
  message: string;
}

/**
 * Triggers an automated weekly shopkeeper payout via RazorpayX (default) or Cashfree.
 * NEVER fabricates a paid UTR — if the backend payout endpoint or RazorpayX account secret
 * is not configured yet, records status as 'scheduled' with amountAutomaticallySent = 0.
 */
export async function dispatchAutomatedWeeklyPayout(input: {
  weekKey: string;
  shopId: string;
  shopName: string;
  totalSales: number;
  commissionDeducted: number;
  refundsDeducted: number;
  netPayableAmount: number;
  provider: 'razorpayx' | 'cashfree';
}): Promise<DispatchWeeklyPayoutResult> {
  const bank = await getShopPayoutBank(input.shopId);
  if (!bank || bank.verificationStatus !== 'verified') {
    throw new Error('Payout locked: verify shop bank details before dispatching.');
  }
  if (input.netPayableAmount <= 0) {
    throw new Error('Net payable amount must be greater than ₹0.');
  }

  const id = `${input.weekKey}_${input.shopId}`.replace(/[^a-zA-Z0-9_-]/g, '_');

  if (!WEEKLY_PAYOUT_ENDPOINT) {
    await upsertWeeklyPayoutAdmin({
      ...input,
      id,
      amountAutomaticallySent: 0,
      payoutDate: null,
      status: 'scheduled',
      payoutRefUtr: '',
      failureReason:
        'Automated payout endpoint (VITE_WEEKLY_PAYOUT_ENDPOINT) not configured yet — queued as scheduled.',
    });
    return {
      id,
      status: 'scheduled',
      amountAutomaticallySent: 0,
      payoutRefUtr: '',
      payoutDate: null,
      message: `Queued as scheduled for ${input.shopName} via ${input.provider}. Configure VITE_WEEKLY_PAYOUT_ENDPOINT to execute live transfers.`,
    };
  }

  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Admin authentication token missing. Please re-login.');
  }

  await upsertWeeklyPayoutAdmin({
    ...input,
    id,
    amountAutomaticallySent: 0,
    status: 'processing',
    payoutRefUtr: '',
    failureReason: '',
  });

  const res = await fetch(WEEKLY_PAYOUT_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      payoutId: id,
      weekKey: input.weekKey,
      shopId: input.shopId,
      shopName: input.shopName,
      totalSales: Number(input.totalSales.toFixed(2)),
      commissionDeducted: Number(input.commissionDeducted.toFixed(2)),
      refundsDeducted: Number(input.refundsDeducted.toFixed(2)),
      netPayableAmount: Number(input.netPayableAmount.toFixed(2)),
      provider: input.provider,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    status?: WeeklyPayoutStatus;
    amountAutomaticallySent?: number;
    payoutRefUtr?: string;
    payoutDate?: string | null;
    error?: string;
    message?: string;
  };

  if (!res.ok) {
    const errMsg = data.error || data.message || `Payout request failed (${res.status}).`;
    const nextStatus: WeeklyPayoutStatus = data.status === 'scheduled' ? 'scheduled' : 'failed';
    await upsertWeeklyPayoutAdmin({
      ...input,
      id,
      amountAutomaticallySent: 0,
      payoutDate: null,
      status: nextStatus,
      payoutRefUtr: '',
      failureReason: errMsg,
    });
    return {
      id,
      status: nextStatus,
      amountAutomaticallySent: 0,
      payoutRefUtr: '',
      payoutDate: null,
      message: errMsg,
    };
  }

  const finalStatus: WeeklyPayoutStatus =
    data.status === 'paid' || data.status === 'processing' || data.status === 'failed'
      ? data.status
      : 'scheduled';
  const sentAmount =
    finalStatus === 'paid'
      ? Number((data.amountAutomaticallySent ?? input.netPayableAmount).toFixed(2))
      : 0;
  const utr = data.payoutRefUtr || '';
  const payoutDate = data.payoutDate || (finalStatus === 'paid' ? new Date().toISOString() : null);

  await upsertWeeklyPayoutAdmin({
    ...input,
    id,
    amountAutomaticallySent: sentAmount,
    payoutDate,
    status: finalStatus,
    payoutRefUtr: utr,
    failureReason: finalStatus === 'failed' ? data.error || 'Payout failed' : '',
  });

  if (finalStatus === 'paid') {
    await recordFinanceLedgerEntry({
      type: 'WEEKLY_SHOP_PAYOUT',
      referenceId: id,
      gateway: input.provider,
      grossAmount: -Math.abs(sentAmount),
      netAmount: -Math.abs(sentAmount),
      settledInBank: true,
      note: `Automated ${input.provider} weekly payout to ${input.shopName} (${input.weekKey})${utr ? ` · UTR: ${utr}` : ''}`,
    });
  }

  return {
    id,
    status: finalStatus,
    amountAutomaticallySent: sentAmount,
    payoutRefUtr: utr,
    payoutDate,
    message:
      data.message ||
      (finalStatus === 'paid'
        ? `Automated ${input.provider} payout sent for ${input.shopName}.`
        : `Payout status updated to ${finalStatus} for ${input.shopName}.`),
  };
}

export function subscribeProfitGuardConfig(
  onData: (cfg: ProfitGuardConfigDoc) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'profit_guard_config', 'active'),
    (snap) => {
      if (snap.exists()) {
        onData({ ...DEFAULT_PROFIT_GUARD_CONFIG, ...(snap.data() as Partial<ProfitGuardConfigDoc>) });
      } else {
        onData({ ...DEFAULT_PROFIT_GUARD_CONFIG });
      }
    },
    (err) => console.error('subscribeProfitGuardConfig error:', err)
  );
}

export async function saveProfitGuardConfig(
  cfg: Omit<ProfitGuardConfigDoc, 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(
      doc(db, 'profit_guard_config', 'active'),
      {
        ...cfg,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'profit_guard_config/active');
  }
}

export function subscribeRateAuditLogs(
  onData: (rows: RateAuditLogDoc[]) => void
): Unsubscribe {
  const q = query(collection(db, 'rate_audit_logs'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as RateAuditLogDoc);
      list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (err) => console.error('subscribeRateAuditLogs error:', err)
  );
}

export async function logRateAuditChange(
  entry: Omit<RateAuditLogDoc, 'id' | 'createdAt'>
): Promise<void> {
  const id = generateDocId('ral');
  try {
    await setDoc(doc(db, 'rate_audit_logs', id), {
      ...entry,
      id,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `rate_audit_logs/${id}`);
  }
}

// ------------------------------------------------------------------
// Real-Time System Error Monitoring (/system_errors/{errorId})
// ------------------------------------------------------------------
export function subscribeSystemErrorsAdmin(
  onData: (errors: SystemErrorDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'system_errors'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const list: SystemErrorDoc[] = snap.docs
        .map((d) => {
          const data = d.data() as Omit<SystemErrorDoc, 'id'>;
          return {
            ...data,
            id: d.id,
          };
        })
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onData(list);
    },
    (err) => {
      console.error('subscribeSystemErrorsAdmin error:', err);
      onError?.(err);
    }
  );
}

export async function resolveSystemErrorAdmin(
  errorId: string,
  resolvedBy: string,
  nextStatus: 'resolved' | 'open' = 'resolved'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'system_errors', errorId), {
      status: nextStatus,
      resolvedAt: nextStatus === 'resolved' ? serverTimestamp() : null,
      resolvedBy: nextStatus === 'resolved' ? clampStr(resolvedBy, 120) : '',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `system_errors/${errorId}`);
  }
}

export async function deleteSystemErrorAdmin(errorId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'system_errors', errorId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `system_errors/${errorId}`);
  }
}

// ------------------------------------------------------------------
// Category-Locked Shared Master Catalog (/masterCatalog/{itemId})
// ------------------------------------------------------------------
function sanitizeCatalogVariantTemplates(
  variants?: ProductVariant[]
): MasterCatalogVariantTemplate[] {
  if (!Array.isArray(variants) || variants.length === 0) return [];
  return variants.slice(0, 15).map((v) => {
    const qty = Number(v.quantity);
    const cleanQty = Number.isFinite(qty) && qty > 0 ? Math.min(100000, qty) : 1;
    const cleanUnit = clampStr(v.unit, 24) || 'piece';
    const cleanLabel = clampStr(v.label, 40) || `${cleanQty} ${cleanUnit}`;
    const tpl: MasterCatalogVariantTemplate = {
      quantity: Number(cleanQty.toFixed(2)),
      unit: cleanUnit,
      label: cleanLabel,
    };
    if (v.color && v.color.trim()) {
      tpl.color = clampStr(v.color, 32);
    }
    return tpl;
  });
}

/**
 * Fetches master catalog templates STRICTLY locked to the approved shopkeeper's shopCategory.
 * Enforced both by this where() clause and by firestore.rules.
 */
export async function fetchMasterCatalogByCategory(
  shopCategory: MainShopCategory
): Promise<MasterCatalogItemDoc[]> {
  // Existing firestore.rules allowlist for masterCatalog currently covers the original 8 categories
  if (shopCategory === 'Automobile & Spare Parts') return [];
  try {
    const q = query(
      collection(db, 'masterCatalog'),
      where('shopCategory', '==', shopCategory),
      limit(300)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MasterCatalogItemDoc, 'id'>) }))
      .filter((item) => item.shopCategory === shopCategory);
  } catch {
    // Non-blocking: return empty list if unapproved shop or offline
    return [];
  }
}

/**
 * Background-safe upsert (create-only when template doesn't exist yet) into /masterCatalog.
 * Strictly strips ALL shop-specific fields (price, mrp, stock, shopId, ownerUid).
 */
export async function upsertMasterCatalogTemplate(input: {
  name: string;
  brand?: string;
  netQuantity?: string;
  category: string;
  subCategory?: string;
  shopCategory: MainShopCategory;
  description?: string;
  imageUrl?: string;
  variants?: ProductVariant[];
}): Promise<void> {
  if (input.shopCategory === 'Automobile & Spare Parts') return;
  const cleanName = clampStr(input.name, 120);
  const cleanCategory = clampStr(input.category, 80);
  if (!cleanName || !cleanCategory || !input.shopCategory) return;

  const cleanBrand = input.brand ? clampStr(input.brand, 80) : '';
  const cleanNetQty = input.netQuantity
    ? clampStr(input.netQuantity, 60)
    : clampStr(input.variants?.[0]?.label, 60);
  const cleanSubCategory = input.subCategory ? clampStr(input.subCategory, 80) : '';
  const cleanDesc = input.description ? clampStr(input.description, 300) : '';
  const safeImage = input.imageUrl ? sanitizeUrl(input.imageUrl, '', 90000) : '';
  const templateVariants = sanitizeCatalogVariantTemplates(input.variants);

  const docId = buildMasterCatalogDocId(
    input.shopCategory,
    cleanName,
    cleanBrand,
    cleanNetQty
  );

  const ref = doc(db, 'masterCatalog', docId);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) return;

    const searchKeywords = buildSearchKeywords({
      name: cleanName,
      brand: cleanBrand,
      category: cleanCategory,
      subCategory: cleanSubCategory,
      shopCategory: input.shopCategory,
      netQuantity: cleanNetQty,
    });

    const payload: Record<string, unknown> = {
      id: docId,
      name: cleanName,
      category: cleanCategory,
      shopCategory: input.shopCategory,
      searchKeywords,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanBrand) payload.brand = cleanBrand;
    if (cleanNetQty) payload.netQuantity = cleanNetQty;
    if (cleanSubCategory) payload.subCategory = cleanSubCategory;
    if (cleanDesc) payload.description = cleanDesc;
    if (safeImage) payload.imageUrl = safeImage;
    if (templateVariants.length > 0) payload.variants = templateVariants;

    await setDoc(ref, payload);
  } catch {
    // Background catalog contribution must never interrupt or fail product saving
  }
}

// ------------------------------------------------------------------
// Packing Countdown -> Pickup-Ready Signal
// ------------------------------------------------------------------
export async function markOrderReadyForPickup(
  order: OrderDoc,
  autoTriggered = false
): Promise<void> {
  if (order.readyForPickup) return;
  const path = `orders/${order.id}`;
  const nowIso = new Date().toISOString();
  const nextTimeline = [
    ...order.timeline.slice(-18),
    {
      status: order.status,
      timestamp: nowIso,
      note: autoTriggered
        ? 'Order almost packed (70% prep time elapsed) — Ready for pickup signal sent to rider'
        : 'Shopkeeper marked order Ready for Pickup',
    },
  ];
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      readyForPickup: true,
      readyForPickupAt: nowIso,
      timeline: nextTimeline,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ------------------------------------------------------------------
// Out-of-Stock Item Substitution Workflow (No Full-Order Cancel)
// ------------------------------------------------------------------
export async function markOrderItemUnavailable(
  order: OrderDoc,
  item: OrderItem
): Promise<void> {
  const path = `orders/${order.id}`;
  const nowIso = new Date().toISOString();
  const existing = Array.isArray(order.itemIssues) ? order.itemIssues : [];
  const alreadyIdx = existing.findIndex(
    (x) =>
      x.productId === item.productId &&
      (x.variantId || '') === (item.variantId || '')
  );
  const entry: OrderItemIssue = {
    productId: item.productId,
    ...(item.variantId ? { variantId: item.variantId } : {}),
    itemName: clampStr(item.name, 120),
    ...(item.unit ? { unit: clampStr(item.unit, 40) } : {}),
    price: Number(item.price) || 0,
    quantity: Number(item.quantity) || 1,
    choice: 'pending',
    markedAt: nowIso,
  };
  const nextIssues =
    alreadyIdx >= 0
      ? existing.map((x, i) => (i === alreadyIdx ? entry : x))
      : [...existing, entry].slice(0, 50);

  const nextTimeline = [
    ...order.timeline.slice(-18),
    {
      status: order.status,
      timestamp: nowIso,
      note: `Item unavailable: ${clampStr(item.name, 80)} — awaiting customer choice`,
    },
  ];
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      itemIssues: nextIssues,
      timeline: nextTimeline,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function respondOrderItemIssue(
  order: OrderDoc,
  productId: string,
  variantId: string | undefined,
  choice: 'send_similar' | 'refund_item'
): Promise<void> {
  const path = `orders/${order.id}`;
  const nowIso = new Date().toISOString();
  const existing = Array.isArray(order.itemIssues) ? order.itemIssues : [];
  let affectedName = '';
  const nextIssues = existing.map((x) => {
    if (x.productId === productId && (x.variantId || '') === (variantId || '')) {
      affectedName = x.itemName;
      return {
        ...x,
        choice,
        resolvedAt: nowIso,
      };
    }
    return x;
  });
  const nextTimeline = [
    ...order.timeline.slice(-18),
    {
      status: order.status,
      timestamp: nowIso,
      note:
        choice === 'send_similar'
          ? `Customer requested similar item for ${affectedName || 'unavailable item'}`
          : `Customer requested refund only for ${affectedName || 'unavailable item'}`,
    },
  ];
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      itemIssues: nextIssues,
      timeline: nextTimeline,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ------------------------------------------------------------------
// Missed Searches & Area Demand Analytics (/missedSearches/{searchId})
// ------------------------------------------------------------------
function buildMissedSearchDocId(queryText: string, area: string): string {
  const cleanArea = area
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28) || 'rewari';
  const cleanQuery = queryText
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'item';
  return `${cleanArea}_${cleanQuery}`.slice(0, 120);
}

/** Lightweight background logger for zero-result customer search queries. */
export async function logMissedSearch(
  rawQuery: string,
  area = 'Rewari'
): Promise<void> {
  const cleanQuery = rawQuery.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 80);
  const cleanArea = (area || 'Rewari').trim().slice(0, 80) || 'Rewari';
  if (cleanQuery.length < 3) return;
  const docId = buildMissedSearchDocId(cleanQuery, cleanArea);
  const ref = doc(db, 'missedSearches', docId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const currentCount = Number(snap.data().count) || 1;
        tx.update(ref, {
          count: currentCount + 1,
          lastSearchedAt: serverTimestamp(),
        });
      } else {
        tx.set(ref, {
          id: docId,
          query: cleanQuery,
          area: cleanArea,
          count: 1,
          lastSearchedAt: serverTimestamp(),
        });
      }
    });
  } catch {
    // Non-blocking analytics log — never disrupt customer search
  }
}

export function subscribeMissedSearchesAdmin(
  onData: (rows: MissedSearchDoc[]) => void
): Unsubscribe {
  const q = query(collection(db, 'missedSearches'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<MissedSearchDoc, 'id'>) }))
        .sort((a, b) => (b.count || 0) - (a.count || 0));
      onData(rows);
    },
    (err) => {
      console.error('subscribeMissedSearchesAdmin error:', err);
      onData([]);
    }
  );
}


