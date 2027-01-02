export type UserRole = 'customer' | 'shopkeeper' | 'rider' | 'admin';

export type ShopCategory =
  | 'Kirana'
  | 'Garments'
  | 'Handloom'
  | 'General Store'
  | 'Food'
  | 'Medical';

export type MainShopCategory =
  | 'Kirana & Daily Needs'
  | 'Vegetables & Fruits'
  | 'Snacks & Drinks'
  | 'Bakery & Sweets'
  | 'Garments & Handloom'
  | 'Medical & Pharmacy'
  | 'Beauty & Personal Care'
  | 'Household Essentials'
  | 'Automobile & Spare Parts';

export type CategoryUnitProfile = 'kirana' | 'garments' | 'medical' | 'fresh' | 'auto';

export type SparePartVehicleType =
  | '2-Wheeler (Bike/Scooter)'
  | '4-Wheeler (Car - Compact)'
  | 'Universal (Bike & Car)';

export interface ProductVariant {
  id: string;
  quantity: number;
  unit: string;
  label: string;
  mrp: number;
  price: number;
  stock: number;
  inStock: boolean;
  color?: string;
}

export type PaymentMode = 'UPI' | 'QR' | 'RAZORPAY' | 'COD';

export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'RIDER_ASSIGNED'
  | 'PICKED_UP'
  | 'DELIVERED'
  | 'REJECTED'
  | 'CANCELLED_BY_CUSTOMER'
  | 'RETURNING_TO_SHOP'
  | 'RETURNED_TO_SHOP';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface CategoryCommissionConfig {
  pct: number;
  cap: number;
}

export interface MasterRateCard {
  // Customer Delivery Fee slabs (editable in Admin)
  deliveryTier1MaxKm: number;
  deliveryTier1Fee: number;
  deliveryTier2MaxKm: number;
  deliveryTier2Fee: number;
  deliveryExtraPerKm: number;
  minOrderAbove5Km: number;

  // Rider Payout slabs (editable in Admin)
  riderTier1Pay: number;
  riderTier2Pay: number;
  riderExtraPerKm: number;
  returnPerKmRate: number;

  // Pickup Bonus (editable in Admin)
  pickupBonusFreeKm: number;
  pickupBonusPerKm: number;
  pickupBonusMax: number;
  pickupMaxAssignKm: number;

  // Rain / Weather Surge (editable in Admin; 100% to rider)
  rainSurgeEnabled: boolean;
  rainSurgeAmount: number;

  // Category-wise commissions (editable in Admin)
  commissions: Record<ShopCategory, CategoryCommissionConfig>;

  // Backward-compatible legacy keys synced with rider payout slab
  BASE_PAY: number;
  BASE_DISTANCE_KM: number;
  PER_KM_RATE: number;
  RETURN_PER_KM_RATE: number;
}

export type RateCardConfig = MasterRateCard;

export interface OrderSplitSnapshot {
  itemSubtotal: number;
  shopDiscount: number;
  platformCommission: number;
  commissionRatePct: number;
  commissionCap: number;
  shopPayableAmount: number;
  customerDeliveryFee: number;
  riderBaseDeliveryPay: number;
  pickupBonus: number;
  rainSurge: number;
  riderEarningAmount: number;
  platformFee: number;
  handlingFee: number;
  customerTotal: number;
  dropDistanceKm: number;
  pickupDistanceKm: number;
  minOrderBlocked: boolean;
  minOrderRequired: number;
  codAllowed: boolean;
}

export type RiderCashTierId = 'STARTER' | 'SILVER' | 'GOLD' | 'PRO';

export interface RiderCashTier {
  id: RiderCashTierId;
  label: string;
  maxCashLimit: number;
  minOrders: number;
  prepaidOnly: boolean;
}

export interface EarningsBreakdown {
  basePay: number;
  extraDistanceKm: number;
  distancePay: number;
  pickupBonus?: number;
  rainSurge?: number;
  returnDistanceKm: number;
  returnPay: number;
  totalDistanceKm: number;
  totalEarning: number;
  durationMinutes: number;
}

export interface Shop {
  id: string;
  name: string;
  category: ShopCategory;
  address: string;
  landmark: string;
  state?: string;
  city?: string;
  distanceKm: number;
  etaMinutes: string;
  rating: number;
  reviewCount: number;
  image: string;
  isOpen: boolean;
  isPromoted?: boolean;
  isFeatured?: boolean;
  subscriptionActive?: boolean;
  approvalStatus?: 'APPROVED' | 'PAUSED';
  coords: GeoPoint;
  ownerName: string;
  phone: string;
  upiId: string;
}

export interface Product {
  id: string;
  shopId: string;
  name: string;
  description: string;
  price: number;
  unit: string;
  inStock: boolean;
  isPopular?: boolean;
  veg?: boolean;
  mrp?: number;
  offerDisabledByAdmin?: boolean;
  shopCategory?: MainShopCategory;
  subCategory?: string;
  childCategory?: string;
  color?: string;
  requiresRx?: boolean;
  isEggless?: boolean;
  imageUrl?: string;
  variants?: ProductVariant[];
  vehicleType?: SparePartVehicleType;
  partGroup?: string;
  compatibleModels?: string;
}

export type SupportTicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
export type CouponDiscountType = 'FLAT' | 'PERCENT';

export interface CartItem {
  productId: string;
  variantId?: string;
  variantLabel?: string;
  shopId: string;
  name: string;
  unit: string;
  price: number;
  mrp?: number;
  quantity: number;
  vehicleType?: SparePartVehicleType;
  partGroup?: string;
  compatibleModels?: string;
}

export interface OrderItem {
  productId: string;
  variantId?: string;
  name: string;
  unit: string;
  price: number;
  quantity: number;
  vehicleType?: SparePartVehicleType;
  partGroup?: string;
  compatibleModels?: string;
}

export interface OrderTimelineEvent {
  status: OrderStatus;
  timestamp: string;
  note: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  shopId: string;
  shopName: string;
  shopCategory: ShopCategory;
  shopAddress: string;
  shopCoords: GeoPoint;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  customerCoords: GeoPoint;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  riderEarning: number;
  distanceKm: number;
  paymentMode: PaymentMode;
  paymentStatus: 'PAID' | 'COD_PENDING';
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
  riderCoords: GeoPoint;
  cancelPointCoords?: GeoPoint;
  cancelProgressPct?: number;
  routeProgress: number; // 0 (at shop) -> 100 (at customer)
  isLiveTrackingActive: boolean;
  createdAt: string;
  updatedAt: string;
  acceptedByRiderAt?: string;
  cancelledAt?: string;
  completedAt?: string;
  rejectedReason?: string;
  earningsBreakdown?: EarningsBreakdown;
  shopPayoutSettled?: boolean;
  riderPayoutSettled?: boolean;
  couponCode?: string;
  couponDiscount?: number;
  timeline: OrderTimelineEvent[];
}

export interface RiderProfile {
  id: string;
  name: string;
  phone: string;
  vehicle: string;
  area: string;
  state?: string;
  city?: string;
  isOnline: boolean;
  approvalStatus?: 'APPROVED' | 'BLOCKED';
  rating: number;
  coords: GeoPoint;
}

export interface AppState {
  shops: Shop[];
  products: Product[];
  orders: Order[];
  cart: CartItem[];
  rider: RiderProfile;
  nearbyRiders: RiderProfile[];
  rateCard: RateCardConfig;
  customerProfile: {
    name: string;
    phone: string;
    address: string;
    landmark: string;
    coords: GeoPoint;
  };
}
