import { EarningsBreakdown, RateCardConfig } from '../types/domain';
import {
  calculateRainSurge,
  calculateRiderBasePayout,
  DEFAULT_MASTER_RATE_CARD,
} from '../utils/distanceFee';

/**
 * Active default Master Rate Card configuration synced with Firestore `app_settings/rate_card`.
 */
export const RIDER_PAY_CONFIG: RateCardConfig & {
  DELIVERY_FEE_FREE_THRESHOLD: number;
  STANDARD_DELIVERY_FEE: number;
} = {
  ...DEFAULT_MASTER_RATE_CARD,
  DELIVERY_FEE_FREE_THRESHOLD: 999999,
  STANDARD_DELIVERY_FEE: DEFAULT_MASTER_RATE_CARD.deliveryTier1Fee,
};

export const PREP_TIME_OPTIONS = [10, 15, 20, 30] as const;

export function calculateTripEarnings(
  forwardDistanceKm: number,
  returnDistanceKm = 0,
  durationMinutes = 14,
  rateCard: RateCardConfig = DEFAULT_MASTER_RATE_CARD,
  pickupBonus = 0,
  rainSurge?: number
): EarningsBreakdown {
  const safeForward = Math.max(0.1, Number(forwardDistanceKm.toFixed(1)));
  const safeReturn = Math.max(0, Number(returnDistanceKm.toFixed(1)));
  const riderBase = calculateRiderBasePayout(safeForward, rateCard);
  const safePickupBonus = Math.max(0, Math.round(Number(pickupBonus) || 0));
  const safeRainSurge =
    rainSurge !== undefined ? Math.max(0, Math.round(rainSurge)) : calculateRainSurge(rateCard);
  const returnPay = Math.round(safeReturn * Number(rateCard.returnPerKmRate ?? rateCard.RETURN_PER_KM_RATE ?? 6));
  const totalDistanceKm = Number((safeForward + safeReturn).toFixed(1));
  const totalEarning =
    riderBase.tierPay + riderBase.extraDistancePay + safePickupBonus + safeRainSurge + returnPay;

  return {
    basePay: riderBase.tierPay,
    extraDistanceKm: riderBase.extraDistanceKm,
    distancePay: riderBase.extraDistancePay,
    pickupBonus: safePickupBonus,
    rainSurge: safeRainSurge,
    returnDistanceKm: safeReturn,
    returnPay,
    totalDistanceKm,
    totalEarning,
    durationMinutes: Math.max(1, Math.round(durationMinutes)),
  };
}
