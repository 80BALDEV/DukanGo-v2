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
  SparePartVehicleType,
  SupportTicketStatus,
} from './domain';

export type ShopApprovalStatus = 'PENDING_KYC' | 'APPROVED' | 'PAUSED' | 'REJECTED';
export type RiderApprovalStatus = 'PENDING_KYC' | 'APPROVED' | 'BLOCKED' | 'REJECTED';
export type PartnerAccountStatus = 'active' | 'temp_blocked' | 'perm_blocked';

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
  joinedAt?: Timestamp | null;
  registeredAt?: Timestamp | null;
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
  shopPhotos?: string[];
  upiId: string;
  etaMinutes?: string;
  rating?: number;
  reviewCount?: number;
  isOpen: boolean;
  isPromoted?: boolean;
  isFeatured?: boolean;
  subscriptionActive?: boolean;
  approvalStatus: ShopApprovalStatus;
  rejectionReason?: string;
  rejectedAt?: Timestamp | string | null;
  flaggedFields?: string[];
  resubmittedAt?: Timestamp | string | null;
  accountStatus?: PartnerAccountStatus;
  blockedUntil?: Timestamp | string | number | null;
  blockedDays?: number | null;
  blockReason?: string;
  blockedAt?: Timestamp | string | null;
  storeSalePercent?: number;
  storeSaleActive?: boolean;
  offersDisabledByAdmin?: boolean;
  consecutiveMissedOrders?: number;
  pausedUntil?: string | null;
  autoPausedReason?: string;
  joinedAt?: Timestamp | null;
  registeredAt?: Timestamp | null;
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
  shopPhotos?: string[];
  resubmittedAt?: Timestamp | string | null;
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
  brand?: string;
  netQuantity?: string;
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
  lowStockThreshold?: number;
  variants?: ProductVariant[];
  vehicleType?: SparePartVehicleType;
  partGroup?: string;
  compatibleModels?: string;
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
  rejectionReason?: string;
  rejectedAt?: Timestamp | string | null;
  flaggedFields?: string[];
  resubmittedAt?: Timestamp | string | null;
  accountStatus?: PartnerAccountStatus;
  blockedUntil?: Timestamp | string | number | null;
  blockedDays?: number | null;
  blockReason?: string;
  blockedAt?: Timestamp | string | null;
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
  joinedAt?: Timestamp | null;
  registeredAt?: Timestamp | null;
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
  resubmittedAt?: Timestamp | string | null;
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
  acceptedAt?: string;
  readyForPickup?: boolean;
  readyForPickupAt?: string;
  itemIssues?: OrderItemIssue[];
  parentOrderId?: string;
  batchIndex?: number;
  batchTotal?: number;
  deliveryInstruction?: string;
  timeline: OrderTimelineEvent[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type ItemSubstitutionChoice = 'pending' | 'send_similar' | 'refund_item';

export interface OrderItemIssue {
  productId: string;
  variantId?: string;
  itemName: string;
  unit?: string;
  price: number;
  quantity: number;
  choice: ItemSubstitutionChoice;
  markedAt: string;
  resolvedAt?: string;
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
    | 'Account Block Appeal'
    | 'Other';
  ticketCategory?: string;
  blockStatus?: PartnerAccountStatus;
  partnerIdCode?: string;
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

// ------------------------------------------------------------------
// Privacy-First Manual Refund Workflow
// ------------------------------------------------------------------
export type RefundPublicStatus = 'pending' | 'rejected' | 'completed';
export type RefundInternalStatus =
  | 'awaiting_review'
  | 'awaiting_bank_credit'
  | 'bank_credited_ready_to_pay'
  | 'manual_payout_done'
  | 'rejected';
export type ManualPayoutMode = 'IMPS' | 'NEFT' | 'UPI' | 'bank_transfer';

export const DEFAULT_REFUND_PENDING_MESSAGE =
  'Your refund request is pending review. If approved, the amount will be refunded within 5–7 business days as per DukanGo Terms & Conditions.';

/** Public user-facing refund request document (ZERO internal gateway/bank/admin fields). */
export interface RefundRequestDoc {
  requestId: string;
  orderId: string;
  orderNumber?: string;
  userId: string;
  userName: string;
  phone: string;
  role: SupportUserRole;
  amount: number;
  reason: string;
  description: string;
  evidenceUrls?: string[];
  publicStatus: RefundPublicStatus;
  publicNote?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

/** Strictly Admin-only internal refund tracking document (/refund_internal_logs/{requestId}). */
export interface RefundInternalLogDoc {
  requestId: string;
  gatewaySource: 'razorpay' | 'cashfree';
  gatewayPaymentId: string;
  internalStatus: RefundInternalStatus;
  bankCreditReceived: boolean;
  manualPayoutMode: ManualPayoutMode | null;
  manualPayoutRefUtr?: string;
  adminInternalNote: string;
  updatedAt?: Timestamp | null;
}

// ------------------------------------------------------------------
// Shopkeeper Payout Bank Account Details (/shops/{shopId}/payout_details/bank)
// ------------------------------------------------------------------
export type BankVerificationStatus = 'pending_verification' | 'verified' | 'rejected';

export interface ShopPayoutBankDoc {
  shopId: string;
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  upiId?: string;
  verificationStatus: BankVerificationStatus;
  adminNote?: string;
  updatedAt?: Timestamp | null;
}

// ------------------------------------------------------------------
// Shopkeeper Subscription / Platform Fee Payment Record
// ------------------------------------------------------------------
export interface ShopSubscriptionPaymentDoc {
  id: string;
  shopId: string;
  ownerUid: string;
  shopName: string;
  amount: number;
  provider: 'razorpay' | 'cashfree';
  paymentId: string;
  orderId?: string;
  verified: boolean;
  createdAt?: Timestamp | null;
}

// ------------------------------------------------------------------
// Admin Finance Ledger, Weekly Payouts & Auto Profit-Guard
// ------------------------------------------------------------------
export interface FinanceLedgerDoc {
  id: string;
  type:
    | 'ORDER_SETTLEMENT'
    | 'MANUAL_REFUND_PAYOUT'
    | 'WEEKLY_SHOP_PAYOUT'
    | 'SHOP_SUBSCRIPTION'
    | 'AMOUNT_MISMATCH_FLAG';
  referenceId: string;
  gateway?: 'razorpay' | 'cashfree' | 'razorpayx' | 'cod' | 'manual_bank';
  grossAmount: number;
  gatewayFee?: number;
  gstOnFee?: number;
  netAmount: number;
  settledInBank: boolean;
  note?: string;
  createdAt?: Timestamp | null;
}

export type WeeklyPayoutStatus = 'scheduled' | 'processing' | 'paid' | 'failed';

export interface WeeklyPayoutDoc {
  id: string;
  weekKey: string;
  shopId: string;
  shopName: string;
  totalSales: number;
  commissionDeducted: number;
  refundsDeducted: number;
  netPayableAmount: number;
  amountAutomaticallySent: number;
  payoutDate?: Timestamp | string | null;
  provider: 'razorpayx' | 'cashfree';
  status: WeeklyPayoutStatus;
  payoutRefUtr?: string;
  failureReason?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ProfitGuardConfigDoc {
  enabled: boolean;
  mode: 'normal' | 'safe_bounds';
  gatewayFeePercent: number;
  gstPercentOnFee: number;
  defaultCommissionPercent: number;
  defaultPlatformFee: number;
  defaultRiderPerKmRate: number;
  lossTriggerMargin: number;
  recoveryTargetMargin: number;
  maxCommissionPercent: number;
  maxPlatformFee: number;
  minRiderPerKmRate: number;
  activeCommissionPercent: number;
  activePlatformFee: number;
  activeRiderPerKmRate: number;
  lastEvaluatedNetProfit?: number;
  lastActionNote?: string;
  updatedAt?: Timestamp | null;
}

export interface RateAuditLogDoc {
  id: string;
  trigger: 'LOSS_GUARD_STEP_UP' | 'RECOVERY_REVERT' | 'MANUAL_UPDATE';
  previousCommissionPercent: number;
  nextCommissionPercent: number;
  previousPlatformFee: number;
  nextPlatformFee: number;
  previousRiderPerKmRate: number;
  nextRiderPerKmRate: number;
  netProfitAtTrigger: number;
  note: string;
  createdAt?: Timestamp | null;
}

// ------------------------------------------------------------------
// Real-Time System Error Monitoring (/system_errors/{errorId})
// ------------------------------------------------------------------
export type SystemErrorAppName =
  | 'dukango-customer'
  | 'dukango-partner'
  | 'dukango-rider'
  | 'dukango-admin';

export type SystemErrorSource =
  | 'boundary'
  | 'onerror'
  | 'unhandledrejection'
  | 'firestore'
  | 'payment';

export type SystemErrorStatus = 'open' | 'resolved';

export interface SystemErrorDoc {
  id: string;
  appName: SystemErrorAppName;
  errorMessage: string;
  stackSummary: string;
  screenRoute: string;
  deviceInfo: string;
  viewportSize: string;
  userId?: string;
  source?: SystemErrorSource;
  status: SystemErrorStatus;
  createdAt?: Timestamp | null;
  resolvedAt?: Timestamp | null;
  resolvedBy?: string;
}

// ------------------------------------------------------------------
// Category-Locked Shared Master Catalog (/masterCatalog/{itemId})
// Strictly reusable product template fields ONLY — NO price, mrp, stock,
// shopId, ownerUid, or seller-specific data.
// ------------------------------------------------------------------
export interface MasterCatalogVariantTemplate {
  quantity: number;
  unit: string;
  label: string;
  color?: string;
}

export interface MasterCatalogItemDoc {
  id: string;
  name: string;
  brand?: string;
  netQuantity?: string;
  category: string;
  subCategory?: string;
  shopCategory: MainShopCategory;
  description?: string;
  imageUrl?: string;
  variants?: MasterCatalogVariantTemplate[];
  searchKeywords: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

// ------------------------------------------------------------------
// Missed Searches & Area Demand Analytics (/missedSearches/{searchId})
// ------------------------------------------------------------------
export interface MissedSearchDoc {
  id: string;
  query: string;
  area: string;
  count: number;
  lastSearchedAt?: Timestamp | null;
}

