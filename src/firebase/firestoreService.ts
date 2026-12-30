import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { calculateTripEarnings, RIDER_PAY_CONFIG } from '../config/pricing';
import { CATEGORY_IMAGES, REWARI_DEFAULT_COORDS } from '../constants/categories';
import {
  OrderItem,
  OrderTimelineEvent,
  PaymentMode,
  RateCardConfig,
  ShopCategory,
} from '../types/domain';
import {
  AppReleaseEntry,
  AppReleasesDoc,
  CustomerProfileDoc,
  OrderDoc,
  ProductDoc,
  RateCardDoc,
  RiderApprovalStatus,
  RiderDoc,
  RiderKycDoc,
  ShopApprovalStatus,
  ShopDoc,
  ShopKycDoc,
} from '../types/firebase';
import {
  calcDistanceKm,
  clampStr,
  generateDocId,
  generateOtp4,
  sanitizeUrl,
} from '../utils/format';
import { db, handleFirestoreError, OperationType } from './config';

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
// Rate Card (/settings/rateCard)
// ------------------------------------------------------------------
export function subscribeRateCard(onChange: (card: RateCardConfig) => void): Unsubscribe {
  const ref = doc(db, 'settings', 'rateCard');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as RateCardDoc;
        onChange({
          BASE_PAY: Number(data.BASE_PAY ?? RIDER_PAY_CONFIG.BASE_PAY),
          BASE_DISTANCE_KM: Number(data.BASE_DISTANCE_KM ?? RIDER_PAY_CONFIG.BASE_DISTANCE_KM),
          PER_KM_RATE: Number(data.PER_KM_RATE ?? RIDER_PAY_CONFIG.PER_KM_RATE),
          RETURN_PER_KM_RATE: Number(data.RETURN_PER_KM_RATE ?? RIDER_PAY_CONFIG.RETURN_PER_KM_RATE),
        });
      } else {
        onChange({
          BASE_PAY: RIDER_PAY_CONFIG.BASE_PAY,
          BASE_DISTANCE_KM: RIDER_PAY_CONFIG.BASE_DISTANCE_KM,
          PER_KM_RATE: RIDER_PAY_CONFIG.PER_KM_RATE,
          RETURN_PER_KM_RATE: RIDER_PAY_CONFIG.RETURN_PER_KM_RATE,
        });
      }
    },
    (error) => {
      console.warn('Rate card listener fallback:', error);
      onChange({
        BASE_PAY: RIDER_PAY_CONFIG.BASE_PAY,
        BASE_DISTANCE_KM: RIDER_PAY_CONFIG.BASE_DISTANCE_KM,
        PER_KM_RATE: RIDER_PAY_CONFIG.PER_KM_RATE,
        RETURN_PER_KM_RATE: RIDER_PAY_CONFIG.RETURN_PER_KM_RATE,
      });
    }
  );
}

export async function updateRateCard(card: RateCardConfig): Promise<void> {
  const path = 'settings/rateCard';
  try {
    await setDoc(doc(db, 'settings', 'rateCard'), {
      BASE_PAY: safePositiveNumber(card.BASE_PAY, RIDER_PAY_CONFIG.BASE_PAY, 1000),
      BASE_DISTANCE_KM: safePositiveNumber(
        card.BASE_DISTANCE_KM,
        RIDER_PAY_CONFIG.BASE_DISTANCE_KM,
        50
      ),
      PER_KM_RATE: safePositiveNumber(card.PER_KM_RATE, RIDER_PAY_CONFIG.PER_KM_RATE, 500),
      RETURN_PER_KM_RATE: safePositiveNumber(
        card.RETURN_PER_KM_RATE,
        RIDER_PAY_CONFIG.RETURN_PER_KM_RATE,
        500
      ),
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
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'customers'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        snap.docs.map((d) => {
          const data = d.data() as CustomerProfileDoc;
          return { ...data, uid: data.uid || d.id };
        })
      );
    },
    (error) => {
      logListenerError(error, OperationType.LIST, 'customers', onError);
    }
  );
}

export async function saveCustomerProfile(
  uid: string,
  input: {
    name: string;
    email?: string;
    phone: string;
    photoUrl?: string;
    address: string;
    landmark?: string;
    lat: number;
    lng: number;
  },
  isNew: boolean
): Promise<void> {
  const path = `customers/${uid}`;
  const payload = {
    uid,
    name: clampStr(input.name, 100) || 'Customer',
    email: clampStr(input.email, 160),
    phone: clampStr(input.phone, 24),
    photoUrl: sanitizeUrl(input.photoUrl, '', 100000),
    address: clampStr(input.address, 300),
    landmark: clampStr(input.landmark, 160),
    lat: safeLat(input.lat),
    lng: safeLng(input.lng),
    updatedAt: serverTimestamp(),
  };
  try {
    if (isNew) {
      await setDoc(doc(db, 'customers', uid), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'customers', uid), {
        name: payload.name,
        email: payload.email,
        phone: payload.phone,
        photoUrl: payload.photoUrl,
        address: payload.address,
        landmark: payload.landmark,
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
    address: string;
    landmark?: string;
    lat: number;
    lng: number;
    upiId: string;
    image?: string;
    bannerPhotoUrl?: string;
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

  const safeBanner = sanitizeUrl(input.bannerPhotoUrl || input.image, CATEGORY_IMAGES[input.category], 100000);
  const safeProfile = sanitizeUrl(input.profilePhotoUrl, '', 90000);
  const safeCardImg = sanitizeUrl(input.cardImageUrl, '', 90000);
  const safeAadhaarImg = sanitizeUrl(input.aadhaarPhotoUrl, '', 90000);
  const safePanImg = sanitizeUrl(input.panPhotoUrl, '', 90000);
  const safeShopLicImg = sanitizeUrl(input.shopLicensePhotoUrl, '', 90000);
  const safeDrugLicImg = sanitizeUrl(input.drugLicensePhotoUrl, '', 90000);
  const safeFssaiImg = sanitizeUrl(input.fssaiPhotoUrl, '', 90000);

  const kycFields = {
    ownerName: clampStr(input.ownerName, 100),
    email: clampStr(input.email, 160),
    phone: clampStr(input.phone, 24),
    shopNumber: clampStr(input.shopNumber, 40),
    cardType: clampStr(input.cardType, 60),
    cardNumber: clampStr(input.cardNumber, 60),
    cardImageUrl: safeCardImg || safeShopLicImg,
    profilePhotoUrl: safeProfile,
    bannerPhotoUrl: safeBanner,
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
    updatedAt: serverTimestamp(),
  };

  if (isResubmit) {
    batch.update(shopRef, {
      name: clampStr(input.shopName, 120),
      category: input.category,
      address: clampStr(input.address, 260),
      landmark: clampStr(input.landmark, 160),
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
    batch.set(shopRef, {
      id: uid,
      ownerUid: uid,
      name: clampStr(input.shopName, 120),
      category: input.category,
      address: clampStr(input.address, 260),
      landmark: clampStr(input.landmark, 160),
      lat: safeLat(input.lat),
      lng: safeLng(input.lng),
      image: safeBanner,
      upiId: clampStr(input.upiId, 100),
      etaMinutes: '20–30 min',
      rating: 4.8,
      reviewCount: 0,
      isOpen: true,
      approvalStatus: 'PENDING_KYC',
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
}

export async function updateShopOpenToggle(shopId: string, isOpen: boolean): Promise<void> {
  const path = `shops/${shopId}`;
  try {
    await updateDoc(doc(db, 'shops', shopId), {
      isOpen,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setShopApprovalStatus(
  shopId: string,
  approvalStatus: ShopApprovalStatus
): Promise<void> {
  const path = `shops/${shopId}`;
  try {
    await updateDoc(doc(db, 'shops', shopId), {
      approvalStatus,
      ...(approvalStatus !== 'APPROVED' ? { isOpen: false } : {}),
      updatedAt: serverTimestamp(),
    });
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

export function subscribeShopProducts(
  shopId: string,
  onChange: (products: ProductDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'products'), where('shopId', '==', shopId), limit(100));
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

export async function addProduct(input: {
  shopId: string;
  ownerUid: string;
  name: string;
  description?: string;
  unit: string;
  price: number;
  inStock: boolean;
}): Promise<void> {
  const id = generateDocId('prod');
  const path = `products/${id}`;
  try {
    await setDoc(doc(db, 'products', id), {
      id,
      shopId: input.shopId,
      ownerUid: input.ownerUid,
      name: clampStr(input.name, 120),
      description: clampStr(input.description, 300),
      unit: clampStr(input.unit, 40) || '1 pc',
      price: Math.max(1, safePositiveNumber(input.price, 1, 500000)),
      inStock: Boolean(input.inStock),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProductPrice(productId: string, price: number): Promise<void> {
  const path = `products/${productId}`;
  try {
    await updateDoc(doc(db, 'products', productId), {
      price: Math.max(1, safePositiveNumber(price, 1, 500000)),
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

  const kycFields = {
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
    updatedAt: serverTimestamp(),
  };

  if (isResubmit) {
    batch.update(riderRef, {
      name: clampStr(input.fullName, 100),
      area: clampStr(input.area, 160),
      vehicle: vehicleDisplay,
      photoUrl: safeProfile,
      isOnline: false,
      approvalStatus: 'PENDING_KYC',
      updatedAt: serverTimestamp(),
    });
    batch.update(kycRef, kycFields);
  } else {
    batch.set(riderRef, {
      uid,
      name: clampStr(input.fullName, 100),
      area: clampStr(input.area, 160),
      vehicle: vehicleDisplay,
      photoUrl: safeProfile,
      isOnline: false,
      approvalStatus: 'PENDING_KYC',
      rating: 4.9,
      lat: safeLat(input.lat ?? REWARI_DEFAULT_COORDS.lat),
      lng: safeLng(input.lng ?? REWARI_DEFAULT_COORDS.lng),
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

export async function updateRiderOnlineStatus(uid: string, isOnline: boolean): Promise<void> {
  const path = `riders/${uid}`;
  try {
    await updateDoc(doc(db, 'riders', uid), {
      isOnline,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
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
    await updateDoc(doc(db, 'riders', riderId), {
      approvalStatus,
      ...(approvalStatus !== 'APPROVED' ? { isOnline: false } : {}),
      updatedAt: serverTimestamp(),
    });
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
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'orders'),
    where('shopOwnerUid', '==', shopOwnerUid),
    limit(60)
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

export function subscribeAllOrdersAdmin(
  onChange: (orders: OrderDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'orders'), limit(120));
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

export async function createPrepaidOrder(input: {
  shop: ShopDoc;
  customerUid: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  customerLat: number;
  customerLng: number;
  items: OrderItem[];
  paymentMode: PaymentMode;
  rateCard: RateCardConfig;
}): Promise<OrderDoc> {
  const id = generateDocId('ord');
  const path = `orders/${id}`;
  const cleanItems = input.items.slice(0, 30).map((it) => ({
    productId: clampStr(it.productId, 128),
    name: clampStr(it.name, 120),
    unit: clampStr(it.unit, 40),
    price: safePositiveNumber(it.price, 1, 500000),
    quantity: Math.max(1, Math.min(99, Math.round(it.quantity))),
  }));

  const subtotal = cleanItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const deliveryFee =
    subtotal >= RIDER_PAY_CONFIG.DELIVERY_FEE_FREE_THRESHOLD
      ? 0
      : RIDER_PAY_CONFIG.STANDARD_DELIVERY_FEE;
  const totalAmount = subtotal + deliveryFee;

  const custLat = safeLat(input.customerLat);
  const custLng = safeLng(input.customerLng);
  const distanceKm = calcDistanceKm(
    { lat: input.shop.lat, lng: input.shop.lng },
    { lat: custLat, lng: custLng }
  );
  const estEarn = calculateTripEarnings(distanceKm, 0, 14, input.rateCard).totalEarning;
  const orderNumber = `DG-${Math.floor(1000 + Math.random() * 9000)}`;
  const nowIso = new Date().toISOString();
  const initialTimeline: OrderTimelineEvent[] = [
    {
      status: 'PLACED',
      timestamp: nowIso,
      note: `Placed & paid via ${input.paymentMode} (Prepaid)`,
    },
  ];

  const payload = {
    id,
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
    customerLat: custLat,
    customerLng: custLng,
    items: cleanItems,
    subtotal,
    deliveryFee,
    totalAmount,
    riderEarning: estEarn,
    distanceKm,
    paymentMode: input.paymentMode,
    paymentStatus: 'PAID' as const,
    status: 'PLACED' as const,
    pickupOtp: generateOtp4(),
    deliveryOtp: generateOtp4(),
    pickupVerified: false,
    deliveryVerified: false,
    riderLat: safeLat(input.shop.lat),
    riderLng: safeLng(input.shop.lng),
    routeProgress: 0,
    isLiveTrackingActive: false,
    timeline: initialTimeline,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'orders', id), payload);
    return {
      ...payload,
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function acceptOrderWithPrepTime(
  order: OrderDoc,
  prepTimeMinutes: number,
  onlineRiders: RiderDoc[]
): Promise<{ matchedName?: string; matchedDistanceKm?: number }> {
  const path = `orders/${order.id}`;
  const ranked = onlineRiders
    .filter((r) => r.approvalStatus === 'APPROVED' && r.isOnline)
    .map((r) => ({
      rider: r,
      dist: calcDistanceKm({ lat: r.lat, lng: r.lng }, { lat: order.shopLat, lng: order.shopLng }),
    }))
    .sort((a, b) => a.dist - b.dist);

  const nearest = ranked[0];
  const note = nearest
    ? `Accepted · Ready in ${prepTimeMinutes} min · Matched nearest rider ${nearest.rider.name} (${nearest.dist} km)`
    : `Accepted · Ready in ${prepTimeMinutes} min · Broadcast to nearby riders`;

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
  riderPhone: string
): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      status: 'RIDER_ASSIGNED',
      riderId: rider.uid,
      riderName: clampStr(rider.name, 100),
      riderPhone: clampStr(riderPhone, 24),
      riderVehicle: clampStr(rider.vehicle, 120),
      acceptedByRiderAt: new Date().toISOString(),
      riderLat: safeLat(rider.lat),
      riderLng: safeLng(rider.lng),
      timeline: [
        ...order.timeline.slice(-18),
        {
          status: 'RIDER_ASSIGNED',
          timestamp: new Date().toISOString(),
          note: `Assigned to ${rider.name}`,
        },
      ],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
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
  rateCard: RateCardConfig
): Promise<{ ok: boolean; error?: string; completedOrder?: OrderDoc }> {
  if (otp.trim() !== order.deliveryOtp) {
    return { ok: false, error: 'Incorrect Delivery OTP. Ask the customer to check their screen.' };
  }
  const path = `orders/${order.id}`;
  const nowIso = new Date().toISOString();
  const startMs = order.acceptedByRiderAt ? new Date(order.acceptedByRiderAt).getTime() : Date.now() - 12 * 60_000;
  const elapsedMins = Math.max(4, Math.round((Date.now() - startMs) / 60_000));
  const breakdown = calculateTripEarnings(order.distanceKm, 0, elapsedMins, rateCard);

  const patch = {
    status: 'DELIVERED' as const,
    deliveryVerified: true,
    routeProgress: 100,
    isLiveTrackingActive: false,
    completedAt: nowIso,
    riderLat: safeLat(order.customerLat),
    riderLng: safeLng(order.customerLng),
    riderEarning: breakdown.totalEarning,
    earningsBreakdown: breakdown,
    timeline: [
      ...order.timeline.slice(-18),
      {
        status: 'DELIVERED' as const,
        timestamp: nowIso,
        note: `Delivery OTP verified · Earned ₹${breakdown.totalEarning}`,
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
