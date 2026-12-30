export type UserRole = 'customer' | 'shopkeeper' | 'rider' | 'admin';

export type ShopCategory =
  | 'Kirana'
  | 'Garments'
  | 'Handloom'
  | 'General Store'
  | 'Food'
  | 'Medical';

export type PaymentMode = 'UPI' | 'QR';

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

export interface RateCardConfig {
  BASE_PAY: number;
  BASE_DISTANCE_KM: number;
  PER_KM_RATE: number;
  RETURN_PER_KM_RATE: number;
}

export interface EarningsBreakdown {
  basePay: number;
  extraDistanceKm: number;
  distancePay: number;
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
  distanceKm: number;
  etaMinutes: string;
  rating: number;
  reviewCount: number;
  image: string;
  isOpen: boolean;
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
}

export interface CartItem {
  productId: string;
  shopId: string;
  name: string;
  unit: string;
  price: number;
  quantity: number;
}

export interface OrderItem {
  productId: string;
  name: string;
  unit: string;
  price: number;
  quantity: number;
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
  timeline: OrderTimelineEvent[];
}

export interface RiderProfile {
  id: string;
  name: string;
  phone: string;
  vehicle: string;
  area: string;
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
