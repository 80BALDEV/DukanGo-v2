import { Timestamp } from 'firebase/firestore';
import {
  CouponDiscountType,
  EarningsBreakdown,
  MainShopCategory,
  OrderItem,
  OrderStatus,
  OrderTimelineEvent,
  PaymentMode,
  ProductVariant,
  RateCardConfig,
  ShopCategory,
  SupportTicketStatus,
} from './domain';

export type ShopApprovalStatus = 'PENDING_KYC' | 'APPROVED' | 'PAUSED' | 'REJECTED';
export type RiderApprovalStatus = 'PENDING_KYC' | 'APPROVED' | 'BLOCKED' | 'REJECTED';

export interface CustomerProfileDoc {
  uid: string;
  idCode?: string;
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
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ShopDoc {
  id: string;
  idCode?: string;
  ownerUid: string;
  name: string;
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
  image?: string;
  upiId: string;
  etaMinutes?: string;
  rating?: number;
  reviewCount?: number;
  isOpen: boolean;
  isPromoted?: boolean;
  isFeatured?: boolean;
  subscriptionActive?: boolean;
  approvalStatus: ShopApprovalStatus;
  storeSalePercent?: number;
  storeSaleActive?: boolean;
  offersDisabledByAdmin?: boolean;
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
  mrp?: number;
  offerDisabledByAdmin?: boolean;
  unit: string;
  inStock: boolean;
  isPopular?: boolean;
  veg?: boolean;
  shopCategory?: MainShopCategory;
  subCategory?: string;
  childCategory?: string;
  color?: string;
  requiresRx?: boolean;
  isEggless?: boolean;
  imageUrl?: string;
  variants?: ProductVariant[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RiderDoc {
  uid: string;
  idCode?: string;
  name: string;
  area: string;
  pincode?: string;
  state?: string;
  district?: string;
  city?: string;
  village?: string;
  vehicle: string;
  photoUrl?: string;
  isOnline: boolean;
  outOfZone?: boolean;
  approvalStatus: RiderApprovalStatus;
  rating?: number;
  lat: number;
  lng: number;
  completedOrdersCount?: number;
  disputesCount?: number;
  pocketBalance?: number;
  maxCashLimit?: number;
  availableCashLimit?: number;
  lastPocketOrderId?: string;
  lastDepositWarning?: boolean;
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
  customerStreetNumber?: string;
  customerLandmark?: string;
  customerPincode?: string;
  customerLat: number;
  customerLng: number;
  items: OrderItem[];
  subtotal: number;
  shopDiscount?: number;
  platformCommission?: number;
  commissionRatePct?: number;
  commissionCap?: number;
  shopPayableAmount?: number;
  deliveryFee: number;
  riderBaseDeliveryPay?: number;
  pickupBonus?: number;
  rainSurge?: number;
  platformFee?: number;
  handlingFee?: number;
  couponCode?: string;
  couponDiscount?: number;
  totalAmount: number;
  riderEarning: number;
  riderEarningAmount?: number;
  distanceKm: number;
  pickupDistanceKm?: number;
  paymentMode: PaymentMode;
  paymentStatus: 'PAID' | 'COD_PENDING';
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  razorpay_verified?: boolean;
  idempotencyKey?: string;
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

export type CashDepositStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface CashDepositDoc {
  id: string;
  riderId: string;
  riderName: string;
  amount: number;
  utr: string;
  upiId: string;
  status: CashDepositStatus;
  note?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type RiderWalletTopupStatus = 'PENDING_VERIFICATION' | 'CREDITED' | 'FAILED';

export interface RiderWalletTopupDoc {
  id: string;
  riderId: string;
  riderName: string;
  amount: number;
  razorpay_payment_id: string;
  razorpay_order_id?: string;
  verified?: boolean;
  status: RiderWalletTopupStatus;
  createdAt?: Timestamp | null;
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

export type SupportUserRole = 'customer' | 'shopkeeper' | 'rider';

export interface SupportTicketDoc {
  id: string;
  ticketId?: string;
  orderId: string;
  orderNumber: string;
  userId?: string;
  userName?: string;
  phone?: string;
  role?: SupportUserRole;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  shopId?: string;
  shopName?: string;
  category:
    | 'Payment Issue'
    | 'Order Issue'
    | 'App Not Working'
    | 'Account/KYC'
    | 'Late Delivery'
    | 'Missing / Wrong Item'
    | 'Payment / Refund'
    | 'OTP / Handover'
    | 'Other';
  message: string;
  status: SupportTicketStatus;
  resolutionNote?: string;
  unreadByAdmin?: boolean;
  unreadByUser?: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SupportTicketMessageDoc {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'admin' | SupportUserRole;
  text: string;
  createdAt?: Timestamp | null;
}

export type StaffRoleType = 'admin' | 'packing_staff' | 'support_staff';

export interface StaffMemberDoc {
  id: string;
  uid?: string;
  name: string;
  email: string;
  phone?: string;
  role: StaffRoleType;
  active: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AbandonedCartDoc {
  id: string;
  customerId: string;
  customerName: string;
  phone?: string;
  shopId?: string;
  shopName?: string;
  itemsCount: number;
  cartValue: number;
  updatedAt?: Timestamp | null;
  whatsappTriggeredAt?: string;
}

export interface OrderReviewDoc {
  id: string;
  orderId: string;
  orderNumber?: string;
  customerId: string;
  customerName: string;
  shopId?: string;
  shopName?: string;
  rating: number;
  comment: string;
  status: 'PUBLISHED' | 'HIDDEN';
  createdAt?: Timestamp | null;
}

export interface ReturnRequestDoc {
  id: string;
  orderId: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  shopId?: string;
  shopName?: string;
  reason: string;
  amount: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CouponDoc {
  id: string;
  code: string;
  title: string;
  discountType: CouponDiscountType;
  discountValue: number;
  minOrder: number;
  maxDiscount: number;
  active: boolean;
  category?: ShopCategory | 'All';
  usageLimit?: number;
  usedCount?: number;
  expiresAt?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CityBoundaryPoint {
  lat: number;
  lng: number;
}

export interface CityBoundaryBBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export type CityBoundaryStatus = 'AUTO_BOUNDARY' | 'PINCODE_FALLBACK';

export interface ServiceCityDoc {
  key: string;
  state: string;
  district?: string;
  city: string;
  isActive?: boolean;
  isServiceActive: boolean;
  pincodes?: string[];
  boundaryStatus?: CityBoundaryStatus;
  boundaryPoints?: CityBoundaryPoint[];
  bbox?: CityBoundaryBBox;
  totalCustomers: number;
  approvedShops: number;
  approvedRiders: number;
  onlineRiders: number;
  updatedAt?: Timestamp | null;
}

export interface IdCountersDoc {
  customerSeq: number;
  shopSeq: number;
  riderSeq: number;
  updatedAt?: Timestamp | null;
}
