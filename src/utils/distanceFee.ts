import {
  CategoryCommissionConfig,
  MasterRateCard,
  ShopCategory,
} from '../types/domain';

/**
 * Fixed Read-Only Platform & Handling Fee constants (NOT editable in Admin).
 */
export const FIXED_PLATFORM_FEE = 10;
export const COD_DISABLED_THRESHOLD = 1500;
export const DUKANGO_DEPOSIT_UPI_ID = 'dukango.rewari@upi';

export const HANDLING_FEE_SLABS: ReadonlyArray<{
  min: number;
  max: number | null;
  fee: number;
  label: string;
}> = [
  { min: 0, max: 499, fee: 0, label: '₹0 – ₹499' },
  { min: 500, max: 999, fee: 10, label: '₹500 – ₹999' },
  { min: 1000, max: 1999, fee: 15, label: '₹1,000 – ₹1,999' },
  { min: 2000, max: 3499, fee: 20, label: '₹2,000 – ₹3,499' },
  { min: 3500, max: 4999, fee: 30, label: '₹3,500 – ₹4,999' },
  { min: 5000, max: null, fee: 40, label: '₹5,000+' },
];

export const DEFAULT_CATEGORY_COMMISSIONS: Record<ShopCategory, CategoryCommissionConfig> = {
  Kirana: { pct: 2.5, cap: 75 },
  Medical: { pct: 3.0, cap: 100 },
  Food: { pct: 4.0, cap: 100 },
  Garments: { pct: 5.0, cap: 200 },
  Handloom: { pct: 5.0, cap: 200 },
  'General Store': { pct: 5.0, cap: 200 },
};

export const DEFAULT_MASTER_RATE_CARD: MasterRateCard = {
  // Customer Delivery Fee slabs (editable in Admin)
  deliveryTier1MaxKm: 3,
  deliveryTier1Fee: 30,
  deliveryTier2MaxKm: 5,
  deliveryTier2Fee: 40,
  deliveryExtraPerKm: 12,
  minOrderAbove5Km: 299,

  // Rider Payout slabs (editable in Admin)
  riderTier1Pay: 25,
  riderTier2Pay: 35,
  riderExtraPerKm: 11,
  returnPerKmRate: 6,

  // Pickup Bonus (editable in Admin)
  pickupBonusFreeKm: 1.0,
  pickupBonusPerKm: 4,
  pickupBonusMax: 8,
  pickupMaxAssignKm: 2.0,

  // Rain / Weather Surge (editable in Admin; 100% goes to rider)
  rainSurgeEnabled: false,
  rainSurgeAmount: 10,

  // Category-wise commissions (editable in Admin)
  commissions: {
    Kirana: { ...DEFAULT_CATEGORY_COMMISSIONS.Kirana },
    Medical: { ...DEFAULT_CATEGORY_COMMISSIONS.Medical },
    Food: { ...DEFAULT_CATEGORY_COMMISSIONS.Food },
    Garments: { ...DEFAULT_CATEGORY_COMMISSIONS.Garments },
    Handloom: { ...DEFAULT_CATEGORY_COMMISSIONS.Handloom },
    'General Store': { ...DEFAULT_CATEGORY_COMMISSIONS['General Store'] },
  },

  // Backward-compatible legacy keys synced with rider payout slab
  BASE_PAY: 25,
  BASE_DISTANCE_KM: 3,
  PER_KM_RATE: 11,
  RETURN_PER_KM_RATE: 6,
};

/**
 * Normalizes a partial Firestore `app_settings/rate_card` document into a valid MasterRateCard.
 */
export function normalizeMasterRateCard(
  raw?: Partial<MasterRateCard> | null
): MasterRateCard {
  const safeNum = (v: unknown, fallback: number, min = 0, max = 50000): number => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < min) return fallback;
    return Math.min(max, Number(n.toFixed(2)));
  };

  const d = DEFAULT_MASTER_RATE_CARD;
  const c = (raw?.commissions ?? {}) as Partial<Record<ShopCategory, Partial<CategoryCommissionConfig>>>;

  const normalizeComm = (cat: ShopCategory): CategoryCommissionConfig => ({
    pct: safeNum(c[cat]?.pct, d.commissions[cat].pct, 0, 50),
    cap: safeNum(c[cat]?.cap, d.commissions[cat].cap, 0, 5000),
  });

  const riderTier1Pay = safeNum(raw?.riderTier1Pay ?? raw?.BASE_PAY, d.riderTier1Pay, 0, 1000);
  const deliveryTier1MaxKm = safeNum(
    raw?.deliveryTier1MaxKm ?? raw?.BASE_DISTANCE_KM,
    d.deliveryTier1MaxKm,
    0.5,
    25
  );
  const riderExtraPerKm = safeNum(raw?.riderExtraPerKm ?? raw?.PER_KM_RATE, d.riderExtraPerKm, 0, 500);
  const returnPerKmRate = safeNum(
    raw?.returnPerKmRate ?? raw?.RETURN_PER_KM_RATE,
    d.returnPerKmRate,
    0,
    500
  );

  return {
    deliveryTier1MaxKm,
    deliveryTier1Fee: safeNum(raw?.deliveryTier1Fee, d.deliveryTier1Fee, 0, 1000),
    deliveryTier2MaxKm: Math.max(
      deliveryTier1MaxKm,
      safeNum(raw?.deliveryTier2MaxKm, d.deliveryTier2MaxKm, deliveryTier1MaxKm, 50)
    ),
    deliveryTier2Fee: safeNum(raw?.deliveryTier2Fee, d.deliveryTier2Fee, 0, 1000),
    deliveryExtraPerKm: safeNum(raw?.deliveryExtraPerKm, d.deliveryExtraPerKm, 0, 500),
    minOrderAbove5Km: safeNum(raw?.minOrderAbove5Km, d.minOrderAbove5Km, 0, 50000),

    riderTier1Pay,
    riderTier2Pay: safeNum(raw?.riderTier2Pay, d.riderTier2Pay, 0, 1000),
    riderExtraPerKm,
    returnPerKmRate,

    pickupBonusFreeKm: safeNum(raw?.pickupBonusFreeKm, d.pickupBonusFreeKm, 0, 10),
    pickupBonusPerKm: safeNum(raw?.pickupBonusPerKm, d.pickupBonusPerKm, 0, 100),
    pickupBonusMax: safeNum(raw?.pickupBonusMax, d.pickupBonusMax, 0, 200),
    pickupMaxAssignKm: safeNum(raw?.pickupMaxAssignKm, d.pickupMaxAssignKm, 0.5, 25),

    rainSurgeEnabled: Boolean(raw?.rainSurgeEnabled ?? d.rainSurgeEnabled),
    rainSurgeAmount: safeNum(raw?.rainSurgeAmount, d.rainSurgeAmount, 0, 200),

    commissions: {
      Kirana: normalizeComm('Kirana'),
      Medical: normalizeComm('Medical'),
      Food: normalizeComm('Food'),
      Garments: normalizeComm('Garments'),
      Handloom: normalizeComm('Handloom'),
      'General Store': normalizeComm('General Store'),
    },

    BASE_PAY: riderTier1Pay,
    BASE_DISTANCE_KM: deliveryTier1MaxKm,
    PER_KM_RATE: riderExtraPerKm,
    RETURN_PER_KM_RATE: returnPerKmRate,
  };
}

/**
 * Fixed Handling Fee slab calculation on `itemSubtotal` (Read-Only).
 */
export function calculateHandlingFee(itemSubtotal: number): number {
  const safe = Math.max(0, Number(itemSubtotal) || 0);
  for (const slab of HANDLING_FEE_SLABS) {
    if (slab.max === null || safe <= slab.max) return slab.fee;
  }
  return 40;
}

/**
 * Customer Delivery Fee calculation based on live MasterRateCard.
 * Default: 0–3 km = ₹30 | 3–5 km = ₹40 | 5 km+ = ₹40 + ₹12/extra km
 */
export function calculateCustomerDeliveryFee(
  distanceKm: number,
  rateCard: MasterRateCard = DEFAULT_MASTER_RATE_CARD
): {
  deliveryFee: number;
  extraDistanceKm: number;
  requiresMinOrder: boolean;
  minOrderAmount: number;
} {
  const d = Math.max(0.1, Number(distanceKm.toFixed(1)));
  const t1Max = rateCard.deliveryTier1MaxKm || 3;
  const t2Max = Math.max(t1Max, rateCard.deliveryTier2MaxKm || 5);

  if (d <= t1Max) {
    return {
      deliveryFee: Math.round(rateCard.deliveryTier1Fee),
      extraDistanceKm: 0,
      requiresMinOrder: false,
      minOrderAmount: 0,
    };
  }
  if (d <= t2Max) {
    return {
      deliveryFee: Math.round(rateCard.deliveryTier2Fee),
      extraDistanceKm: 0,
      requiresMinOrder: false,
      minOrderAmount: 0,
    };
  }
  const extraKm = Number(Math.max(0, d - t2Max).toFixed(1));
  const extraFee = Math.round(Math.ceil(extraKm) * rateCard.deliveryExtraPerKm);
  return {
    deliveryFee: Math.round(rateCard.deliveryTier2Fee + extraFee),
    extraDistanceKm: extraKm,
    requiresMinOrder: true,
    minOrderAmount: Math.round(rateCard.minOrderAbove5Km),
  };
}

/**
 * Rider Delivery Base Payout calculation based on live MasterRateCard.
 * Default: 0–3 km = ₹25 | 3–5 km = ₹35 | 5 km+ = ₹35 + ₹11/extra km
 */
export function calculateRiderBasePayout(
  distanceKm: number,
  rateCard: MasterRateCard = DEFAULT_MASTER_RATE_CARD
): {
  baseDeliveryPay: number;
  tierPay: number;
  extraDistanceKm: number;
  extraDistancePay: number;
} {
  const d = Math.max(0.1, Number(distanceKm.toFixed(1)));
  const t1Max = rateCard.deliveryTier1MaxKm || 3;
  const t2Max = Math.max(t1Max, rateCard.deliveryTier2MaxKm || 5);

  if (d <= t1Max) {
    const pay = Math.round(rateCard.riderTier1Pay);
    return { baseDeliveryPay: pay, tierPay: pay, extraDistanceKm: 0, extraDistancePay: 0 };
  }
  if (d <= t2Max) {
    const pay = Math.round(rateCard.riderTier2Pay);
    return { baseDeliveryPay: pay, tierPay: pay, extraDistanceKm: 0, extraDistancePay: 0 };
  }
  const extraKm = Number(Math.max(0, d - t2Max).toFixed(1));
  const extraPay = Math.round(Math.ceil(extraKm) * rateCard.riderExtraPerKm);
  const tierPay = Math.round(rateCard.riderTier2Pay);
  return {
    baseDeliveryPay: tierPay + extraPay,
    tierPay,
    extraDistanceKm: extraKm,
    extraDistancePay: extraPay,
  };
}

/**
 * Pickup Bonus calculation: +₹4/km beyond 1.0 km, capped at ₹8.
 * Assignment is blocked if rider->shop distance exceeds `pickupMaxAssignKm` (2.0 km).
 */
export function calculatePickupBonus(
  pickupDistanceKm: number,
  rateCard: MasterRateCard = DEFAULT_MASTER_RATE_CARD
): {
  pickupDistanceKm: number;
  pickupBonus: number;
  isWithinAssignLimit: boolean;
  maxAssignKm: number;
} {
  const d = Math.max(0, Number(pickupDistanceKm.toFixed(2)));
  const freeKm = rateCard.pickupBonusFreeKm ?? 1.0;
  const maxAssignKm = rateCard.pickupMaxAssignKm ?? 2.0;
  const isWithinAssignLimit = d <= maxAssignKm;

  if (d <= freeKm) {
    return { pickupDistanceKm: d, pickupBonus: 0, isWithinAssignLimit, maxAssignKm };
  }
  const extraKm = Math.max(0, d - freeKm);
  const rawBonus = Math.round(extraKm * rateCard.pickupBonusPerKm);
  const pickupBonus = Math.min(Math.round(rateCard.pickupBonusMax), Math.max(0, rawBonus));
  return { pickupDistanceKm: d, pickupBonus, isWithinAssignLimit, maxAssignKm };
}

/**
 * Returns the active Rain/Weather Surge amount (100% goes to rider).
 */
export function calculateRainSurge(
  rateCard: MasterRateCard = DEFAULT_MASTER_RATE_CARD
): number {
  return rateCard.rainSurgeEnabled ? Math.round(Math.max(0, rateCard.rainSurgeAmount)) : 0;
}
