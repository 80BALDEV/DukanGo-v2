import React from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Clock, RotateCcw, Route } from 'lucide-react';
import { RateCardConfig } from '../../types/domain';
import { OrderDoc } from '../../types/firebase';
import { formatINR } from '../../utils/format';

interface TripSummaryModalProps {
  order: OrderDoc;
  rateCard: RateCardConfig;
  onReadyForNext: () => void;
}

export const TripSummaryModal: React.FC<TripSummaryModalProps> = ({
  order,
  rateCard,
  onReadyForNext,
}) => {
  if (typeof document === 'undefined') return null;

  const isReturn = order.status === 'RETURNED_TO_SHOP';
  const b = order.earningsBreakdown || {
    basePay: rateCard.BASE_PAY,
    extraDistanceKm: Math.max(0, Number((order.distanceKm - rateCard.BASE_DISTANCE_KM).toFixed(1))),
    distancePay: Math.round(
      Math.max(0, order.distanceKm - rateCard.BASE_DISTANCE_KM) * rateCard.PER_KM_RATE
    ),
    returnDistanceKm: 0,
    returnPay: 0,
    totalDistanceKm: order.distanceKm,
    totalEarning: order.riderEarning,
    durationMinutes: 14,
  };

  const headlineEarning = order.riderEarningAmount ?? b.totalEarning;
  const pickupBonus = b.pickupBonus ?? order.pickupBonus ?? 0;
  const rainSurge = b.rainSurge ?? order.rainSurge ?? 0;
  const deliveryBase = order.riderBaseDeliveryPay ?? (b.basePay + b.distancePay);
  const useMasterSplit =
    order.riderBaseDeliveryPay !== undefined || pickupBonus > 0 || rainSurge > 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/65 p-3 sm:p-4 pt-safe pb-safe pl-safe pr-safe backdrop-blur-sm touch-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trip-summary-title"
    >
      <div className="dg-slide-up w-full max-w-md max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] overflow-y-auto rounded-3xl bg-white dark:bg-[#161b19] dark:border dark:border-white/10 shadow-2xl touch-auto">
        <div className={`p-5 sm:p-6 text-white ${isReturn ? 'bg-rose-700' : 'bg-neutral-950 dark:bg-[#0a0d0c]'}`}>
          <div className="flex items-center gap-2">
            {isReturn ? (
              <RotateCcw className="h-5 w-5 text-rose-200" />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            )}
            <span className="text-xs font-bold tracking-wide">
              {isReturn ? 'Return Trip Completed' : 'Delivery Completed'}
            </span>
          </div>
          <h2 id="trip-summary-title" className="mt-2 font-mono text-4xl font-extrabold tabular-nums">
            {formatINR(headlineEarning)}
          </h2>
          <p className="mt-1 text-sm text-white/80">
            {order.orderNumber} · {order.shopName}
          </p>
        </div>

        <div className="grid grid-cols-2 divide-x divide-neutral-200 dark:divide-white/10 border-b border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0f1412]">
          <div className="p-4 text-center">
            <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-neutral-500 dark:text-zinc-400">
              <Route className="h-3.5 w-3.5" />
              <span>Total Distance</span>
            </div>
            <p className="mt-1 font-mono text-xl font-extrabold text-neutral-950 dark:text-zinc-100 tabular-nums">
              {b.totalDistanceKm} km
            </p>
          </div>
          <div className="p-4 text-center">
            <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-neutral-500 dark:text-zinc-400">
              <Clock className="h-3.5 w-3.5" />
              <span>Total Time Taken</span>
            </div>
            <p className="mt-1 font-mono text-xl font-extrabold text-neutral-950 dark:text-zinc-100 tabular-nums">
              {b.durationMinutes} min
            </p>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-3">
          <h3 className="text-sm font-bold text-neutral-950 dark:text-zinc-100">Earning Breakdown</h3>
          <div className="space-y-2.5 text-sm">
            {useMasterSplit ? (
              <div className="flex items-center justify-between text-neutral-700 dark:text-zinc-300">
                <span>Delivery Payout ({order.distanceKm} km)</span>
                <span className="font-mono font-semibold text-neutral-950 dark:text-zinc-100 tabular-nums">
                  {formatINR(deliveryBase)}
                </span>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-neutral-700 dark:text-zinc-300">
                  <span>Base Pay (first {rateCard.BASE_DISTANCE_KM} km)</span>
                  <span className="font-mono font-semibold text-neutral-950 dark:text-zinc-100 tabular-nums">
                    {formatINR(b.basePay)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-neutral-700 dark:text-zinc-300">
                  <span>
                    Distance Pay ({b.extraDistanceKm} km × ₹{rateCard.PER_KM_RATE})
                  </span>
                  <span className="font-mono font-semibold text-neutral-950 dark:text-zinc-100 tabular-nums">
                    {formatINR(b.distancePay)}
                  </span>
                </div>
              </>
            )}
            {pickupBonus > 0 && (
              <div className="flex items-center justify-between text-orange-800 dark:text-orange-300">
                <span>Pickup Bonus</span>
                <span className="font-mono font-semibold tabular-nums">
                  +{formatINR(pickupBonus)}
                </span>
              </div>
            )}
            {rainSurge > 0 && (
              <div className="flex items-center justify-between text-sky-800 dark:text-sky-300">
                <span>Rain / Weather Surge</span>
                <span className="font-mono font-semibold tabular-nums">
                  +{formatINR(rainSurge)}
                </span>
              </div>
            )}
            {isReturn && b.returnPay > 0 && (
              <div className="flex items-center justify-between text-rose-800 dark:text-rose-300">
                <span>
                  Return Pay ({b.returnDistanceKm} km × ₹{rateCard.RETURN_PER_KM_RATE})
                </span>
                <span className="font-mono font-bold tabular-nums">
                  +{formatINR(b.returnPay)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between border-t border-neutral-200 dark:border-white/10 pt-3 text-base font-extrabold text-neutral-950 dark:text-zinc-100">
              <span>Total Earning</span>
              <span className="font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatINR(headlineEarning)}
              </span>
            </div>
            {order.paymentMode === 'COD' && !isReturn && (
              <p className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700/60 px-3 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
                COD Order: +{formatINR(headlineEarning)} credited, -{formatINR(order.subtotal)} item bill deducted from Pocket.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onReadyForNext}
            className="mt-5 flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] text-sm font-bold text-white shadow-md shadow-orange-500/25 hover:brightness-105 active:scale-[0.97] transition cursor-pointer"
          >
            Ready for Next Order
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
