import { Timestamp } from 'firebase/firestore';
import {
  EarningsBreakdown,
  OrderItem,
  OrderStatus,
  OrderTimelineEvent,
  PaymentMode,
  RateCardConfig,
  ShopCategory,
} from './domain';

export type ShopApprovalStatus = 'PENDING_KYC' | 'APPROVED' | 'PAUSED' | 'REJECTED';
export type RiderApprovalStatus = 'PENDING_KYC' | 'APPROVED' | 'BLOCKED' | 'REJECTED';

export interface CustomerProfileDoc {
  uid: string;
  name: string;
  email?: string;
  phone: string;
  photoUrl?: string;
  address: string;
  landmark?: string;
  lat: number;
  lng: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ShopDoc {
  id: string;
  ownerUid: string;
  name: string;
  category: ShopCategory;
  address: string;
  landmark?: string;
  lat: number;
  lng: number;
  image?: string;
  upiId: string;
  etaMinutes?: string;
  rating?: number;
  reviewCount?: number;
  isOpen: boolean;
  approvalStatus: ShopApprovalStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ShopKycDoc {
  ownerUid: string;
  ownerName: string;
  email?: string;
  phone: string;
  shopNumber: string;
  cardType: string;
  cardNumber: string;
  cardImageUrl?: string;
  profilePhotoUrl?: string;
  bannerPhotoUrl?: string;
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
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ProductDoc {
  id: string;
  shopId: string;
  ownerUid: string;
  name: string;
  description?: string;
  price: number;
  unit: string;
  inStock: boolean;
  isPopular?: boolean;
  veg?: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RiderDoc {
  uid: string;
  name: string;
  area: string;
  vehicle: string;
  photoUrl?: string;
  isOnline: boolean;
  approvalStatus: RiderApprovalStatus;
  rating?: number;
  lat: number;
  lng: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RiderKycDoc {
  uid: string;
  fullName: string;
  email?: string;
  phone: string;
  vehicleNumber: string;
  licenseNumber: string;
  idCardUrl?: string;
  profilePhotoUrl?: string;
  aadhaarNumber?: string;
  aadhaarPhotoUrl?: string;
  panNumber?: string;
  panPhotoUrl?: string;
  licensePhotoUrl?: string;
  rcNumber?: string;
  rcPhotoUrl?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface OrderDoc {
  id: string;
  orderNumber: string;
  shopId: string;
  shopOwnerUid: string;
  shopName: string;
  shopCategory: ShopCategory;
  shopAddress: string;
  shopLat: number;
  shopLng: number;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  deliveryAddress: string;
  customerLat: number;
  customerLng: number;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  riderEarning: number;
  distanceKm: number;
  paymentMode: PaymentMode;
  paymentStatus: 'PAID';
  status: OrderStatus;
  prepTimeMinutes?: number;
  pickupOtp: string;
  deliveryOtp: string;
  returnOtp?: string;
  pickupVerified: boolean;
  deliveryVerified: boolean;
  returnVerified?: boolean;
  riderId?: string;
  riderName?: string;
  riderPhone?: string;
  riderVehicle?: string;
  matchedRiderId?: string;
  matchedRiderName?: string;
  matchedRiderDistanceKm?: number;
  riderLat: number;
  riderLng: number;
  cancelPointLat?: number;
  cancelPointLng?: number;
  cancelProgressPct?: number;
  routeProgress: number;
  isLiveTrackingActive: boolean;
  acceptedByRiderAt?: string;
  cancelledAt?: string;
  completedAt?: string;
  rejectedReason?: string;
  earningsBreakdown?: EarningsBreakdown;
  shopPayoutSettled?: boolean;
  riderPayoutSettled?: boolean;
  timeline: OrderTimelineEvent[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RateCardDoc extends RateCardConfig {
  updatedAt?: Timestamp | null;
}

export interface AppReleaseEntry {
  versionName: string;
  versionCode: number;
  apkUrl: string;
  notes: string;
  forceUpdate: boolean;
}

export interface AppReleasesDoc {
  customer: AppReleaseEntry;
  shopkeeper: AppReleaseEntry;
  rider: AppReleaseEntry;
  admin: AppReleaseEntry;
  updatedAt?: Timestamp | null;
}

