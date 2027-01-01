import {
  MasterRateCard,
  OrderSplitSnapshot,
  RiderCashTier,
  ShopCategory,
} from '../types/domain';
import {
  calculateCustomerDeliveryFee,
  calculateHandlingFee,
  calculatePickupBonus,
  calculateRainSurge,
  calculateRiderBasePayout,
  COD_DISABLED_THRESHOLD,
  DEFAULT_CATEGORY_COMMISSIONS,
  DEFAULT_MASTER_RATE_CARD,
  FIXED_PLATFORM_FEE,
} from './distanceFee';

/**
 * Calculates category-wise platform commission capped at the category maximum.
 */
export function calculatePlatformCommission(
  itemSubtotal: number,
  category: ShopCategory,
  rateCard: MasterRateCard = DEFAULT_MASTER_RATE_CARD
): {
  commissionRatePct: number;
  commissionCap: number;
  platformCommission: number;
} {
  const safeSubtotal = Math.max(0, Number(itemSubtotal) || 0);
  const cfg = rateCard.commissions?.[category] || DEFAULT_CATEGORY_COMMISSIONS[category];
  const pct = Math.max(0, Number(cfg?.pct) || 0);
  const cap = Math.max(0, Number(cfg?.cap) || 0);
  const raw = Number(((safeSubtotal * pct) / 100).toFixed(2));
  const capped = Math.min(cap, Math.round(raw));
  return {
    commissionRatePct: pct,
    commissionCap: cap,
    platformCommission: Math.max(0, capped),
  };
}

/**
 * Returns whether COD is permitted for the given `itemSubtotal`.
 * Strict rule: Disable COD & require Online Payment if `itemSubtotal >= ₹1,500`.
 */
export function isCodAllowedForSubtotal(itemSubtotal: number): boolean {
  return Math.max(0, Number(itemSubtotal) || 0) < COD_DISABLED_THRESHOLD;
}

/**
 * Calculates the complete, immutable Payment Split Snapshot locked onto an Order at checkout.
 * STRICT RULE: Never mix item money with delivery fee.
 * - `shopPayableAmount = itemSubtotal - shopDiscount - platformCommission`
 * - `riderEarningAmount = deliveryFee (rider payout slab) + pickupBonus + rainSurge`
 */
export function calculateOrderSplit(input: {
  itemSubtotal: number;
  shopDiscount?: number;
  category: ShopCategory;
  dropDistanceKm: number;
  pickupDistanceKm?: number;
  rateCard?: MasterRateCard;
}): OrderSplitSnapshot {
  const rateCard = input.rateCard || DEFAULT_MASTER_RATE_CARD;
  const itemSubtotal = Math.max(0, Math.round(Number(input.itemSubtotal) || 0));
  const shopDiscount = Math.max(0, Math.min(itemSubtotal, Math.round(Number(input.shopDiscount) || 0)));

  // Fixed read-only fees
  const platformFee = FIXED_PLATFORM_FEE;
  const handlingFee = calculateHandlingFee(itemSubtotal);

  // Customer delivery fee + distance validation
  const custDelivery = calculateCustomerDeliveryFee(input.dropDistanceKm, rateCard);
  const customerDeliveryFee = custDelivery.deliveryFee;

  // Rider earnings (strictly separated from item money)
  const riderBase = calculateRiderBasePayout(input.dropDistanceKm, rateCard);
  const pickup = calculatePickupBonus(input.pickupDistanceKm ?? 0, rateCard);
  const rainSurge = calculateRainSurge(rateCard);
  const riderEarningAmount = riderBase.baseDeliveryPay + pickup.pickupBonus + rainSurge;

  // Category commission deducted from shop payable ONLY
  const comm = calculatePlatformCommission(itemSubtotal, input.category, rateCard);
  const shopPayableAmount = Math.max(0, itemSubtotal - shopDiscount - comm.platformCommission);

  // Customer total (separate transparent lines)
  const customerTotal =
    Math.max(0, itemSubtotal - shopDiscount) +
    customerDeliveryFee +
    platformFee +
    handlingFee +
    rainSurge;

  return {
    itemSubtotal,
    shopDiscount,
    platformCommission: comm.platformCommission,
    commissionRatePct: comm.commissionRatePct,
    commissionCap: comm.commissionCap,
    shopPayableAmount,
    customerDeliveryFee,
    riderBaseDeliveryPay: riderBase.baseDeliveryPay,
    pickupBonus: pickup.pickupBonus,
    rainSurge,
    riderEarningAmount,
    platformFee,
    handlingFee,
    customerTotal,
    dropDistanceKm: Math.max(0.1, Number(input.dropDistanceKm.toFixed(1))),
    pickupDistanceKm: pickup.pickupDistanceKm,
    minOrderBlocked:
      custDelivery.requiresMinOrder && itemSubtotal < custDelivery.minOrderAmount,
    minOrderRequired: custDelivery.minOrderAmount,
    codAllowed: isCodAllowedForSubtotal(itemSubtotal),
  };
}

/**
 * Trust-Based Rider Cash Limit Tier calculation.
 * - 0–19 orders = ₹0 (prepaid only)
 * - 20–49 orders = ₹500
 * - 50–99 orders (0 disputes) = ₹1,000 (else ₹500)
 * - 100+ orders = ₹1,500 cap
 */
export function getRiderCashTier(
  completedOrdersCount = 0,
  disputesCount = 0
): RiderCashTier {
  const orders = Math.max(0, Math.floor(Number(completedOrdersCount) || 0));
  const disputes = Math.max(0, Math.floor(Number(disputesCount) || 0));

  if (orders >= 100) {
    return {
      id: 'PRO',
      label: 'Pro Partner (100+)',
      maxCashLimit: 1500,
      minOrders: 100,
      prepaidOnly: false,
    };
  }
  if (orders >= 50 && disputes === 0) {
    return {
      id: 'GOLD',
      label: 'Gold Partner (50–99 · 0 disputes)',
      maxCashLimit: 1000,
      minOrders: 50,
      prepaidOnly: false,
    };
  }
  if (orders >= 20) {
    return {
      id: 'SILVER',
      label:
        orders >= 50 && disputes > 0
          ? 'Silver Partner (dispute cap)'
          : 'Silver Partner (20–49)',
      maxCashLimit: 500,
      minOrders: 20,
      prepaidOnly: false,
    };
  }
  return {
    id: 'STARTER',
    label: 'Starter (0–19 · Prepaid Only)',
    maxCashLimit: 0,
    minOrders: 0,
    prepaidOnly: true,
  };
}

/**
 * Computes available cash limit for a rider:
 * `availableCashLimit = maxCashLimit + pocketBalance`
 */
export function computeRiderPocketSnapshot(params: {
  completedOrdersCount?: number;
  disputesCount?: number;
  pocketBalance?: number;
}): {
  tier: RiderCashTier;
  maxCashLimit: number;
  pocketBalance: number;
  availableCashLimit: number;
  shouldAutoOffline: boolean;
} {
  const tier = getRiderCashTier(params.completedOrdersCount, params.disputesCount);
  const pocketBalance = Math.round(Number(params.pocketBalance) || 0);
  const availableCashLimit = tier.maxCashLimit + pocketBalance;

  // Brand-new prepaid-only riders (0–19 orders, pocketBalance == 0) must stay able to go online
  // for prepaid orders; auto-offline triggers whenever pocket falls negative or COD limit hits <= 0.
  const shouldAutoOffline =
    pocketBalance < 0 || (!tier.prepaidOnly && availableCashLimit <= 0);

  return {
    tier,
    maxCashLimit: tier.maxCashLimit,
    pocketBalance,
    availableCashLimit,
    shouldAutoOffline,
  };
}

/**
 * Calculates the rider pocket delta after Drop OTP.
 * STRICT RULE: Add `riderEarningAmount` to `pocketBalance`. If COD, subtract ONLY `itemSubtotal`.
 */
export function computeDropOtpPocketDelta(params: {
  riderEarningAmount: number;
  itemSubtotal: number;
  paymentMode: 'UPI' | 'QR' | 'RAZORPAY' | 'COD';
}): number {
  const earning = Math.round(Number(params.riderEarningAmount) || 0);
  const codDeduction =
    params.paymentMode === 'COD' ? Math.round(Number(params.itemSubtotal) || 0) : 0;
  return earning - codDeduction;
}
