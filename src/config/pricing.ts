import { EarningsBreakdown, RateCardConfig } from '../types/domain';

/**
 * Default editable rate configuration for DukanGo Rewari rider earnings & fees.
 * Admin Panel edits are persisted in shared AppState (state.rateCard).
 */
export const RIDER_PAY_CONFIG: RateCardConfig & {
  DELIVERY_FEE_FREE_THRESHOLD: number;
  STANDARD_DELIVERY_FEE: number;
} = {
  BASE_PAY: 15, // Covers first 2 km
  BASE_DISTANCE_KM: 2,
  PER_KM_RATE: 6, // Per km after 2 km
  RETURN_PER_KM_RATE: 6, // Per km back to shop on post-pickup cancellation
  DELIVERY_FEE_FREE_THRESHOLD: 499,
  STANDARD_DELIVERY_FEE: 25,
};

export const PREP_TIME_OPTIONS = [10, 15, 20, 30] as const;

export function calculateTripEarnings(
  forwardDistanceKm: number,
  returnDistanceKm = 0,
  durationMinutes = 14,
  rateCard: RateCardConfig = RIDER_PAY_CONFIG
): EarningsBreakdown {
  const safeForward = Math.max(0.1, Number(forwardDistanceKm.toFixed(1)));
  const safeReturn = Math.max(0, Number(returnDistanceKm.toFixed(1)));
  const baseDistance = rateCard.BASE_DISTANCE_KM || 2;
  const extraDistanceKm = Number(Math.max(0, safeForward - baseDistance).toFixed(1));
  const basePay = Number(rateCard.BASE_PAY);
  const distancePay = Math.round(extraDistanceKm * Number(rateCard.PER_KM_RATE));
  const returnPay = Math.round(safeReturn * Number(rateCard.RETURN_PER_KM_RATE));
  const totalDistanceKm = Number((safeForward + safeReturn).toFixed(1));
  const totalEarning = basePay + distancePay + returnPay;

  return {
    basePay,
    extraDistanceKm,
    distancePay,
    returnDistanceKm: safeReturn,
    returnPay,
    totalDistanceKm,
    totalEarning,
    durationMinutes: Math.max(1, Math.round(durationMinutes)),
  };
}
