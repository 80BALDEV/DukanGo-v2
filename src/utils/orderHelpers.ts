import { OrderDoc, ProductDoc, ShopDoc } from '../types/firebase';
import { getProductVariants } from '../constants/catalogTree';
import { calcDistanceKm } from './format';

export const AUTO_PAUSE_MISSED_THRESHOLD = 3;
export const AUTO_PAUSE_DURATION_MS = 30 * 60_000; // 30 minutes
export const INCOMING_ACCEPT_TIMEOUT_MS = 3 * 60_000; // 3 minutes

export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

export const DELIVERY_INSTRUCTION_CHIPS = [
  'Call on arrival',
  'Ring bell',
  'Leave with guard',
] as const;

export type DeliveryInstructionChip = (typeof DELIVERY_INSTRUCTION_CHIPS)[number];

export function isShopAutoPaused(
  shop?: Pick<ShopDoc, 'pausedUntil'> | null,
  nowMs: number = Date.now()
): boolean {
  if (!shop?.pausedUntil) return false;
  const untilMs = Date.parse(shop.pausedUntil);
  return Number.isFinite(untilMs) && untilMs > nowMs;
}

export function getShopPauseRemainingMin(
  shop?: Pick<ShopDoc, 'pausedUntil'> | null,
  nowMs: number = Date.now()
): number {
  if (!shop?.pausedUntil) return 0;
  const untilMs = Date.parse(shop.pausedUntil);
  if (!Number.isFinite(untilMs) || untilMs <= nowMs) return 0;
  return Math.max(1, Math.ceil((untilMs - nowMs) / 60_000));
}

export function isShopEffectivelyOpen(
  shop?: Pick<ShopDoc, 'isOpen' | 'pausedUntil'> | null,
  nowMs: number = Date.now()
): boolean {
  if (!shop) return false;
  return Boolean(shop.isOpen) && !isShopAutoPaused(shop, nowMs);
}

export function getProductLowStockInfo(product: ProductDoc): {
  isLowStock: boolean;
  minStock: number;
  threshold: number;
} {
  const threshold =
    typeof product.lowStockThreshold === 'number' &&
    Number.isFinite(product.lowStockThreshold) &&
    product.lowStockThreshold >= 0
      ? Math.round(product.lowStockThreshold)
      : DEFAULT_LOW_STOCK_THRESHOLD;

  if (!product.inStock || threshold <= 0) {
    return { isLowStock: false, minStock: 0, threshold };
  }

  const variants = getProductVariants(product);
  const activeStocks = variants
    .filter((v) => v.inStock && typeof v.stock === 'number' && v.stock > 0)
    .map((v) => Math.floor(v.stock));

  if (activeStocks.length === 0) {
    return { isLowStock: false, minStock: 0, threshold };
  }

  const minStock = Math.min(...activeStocks);
  return {
    isLowStock: minStock > 0 && minStock <= threshold,
    minStock,
    threshold,
  };
}

const ROUTE_STOP_WORDS = new Set([
  'near',
  'opp',
  'opposite',
  'behind',
  'beside',
  'next',
  'house',
  'flat',
  'floor',
  'block',
  'ward',
  'pin',
  'india',
  'haryana',
  'rewari',
  'main',
  'the',
  'and',
  'for',
  'with',
  'from',
  'post',
  'dist',
  'district',
  'tehsil',
]);

export function extractRouteTokens(
  address?: string,
  landmark?: string,
  pincode?: string
): string[] {
  const combined = `${address || ''} ${landmark || ''} ${pincode || ''}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ');
  const parts = combined.split(/\s+/);
  const tokens = new Set<string>();
  for (const part of parts) {
    if (part.length < 3) continue;
    if (ROUTE_STOP_WORDS.has(part)) continue;
    if (/^\d{1,3}$/.test(part)) continue;
    tokens.add(part);
  }
  if (pincode && /^\d{6}$/.test(pincode.trim())) {
    tokens.add(pincode.trim());
  }
  return Array.from(tokens);
}

/**
 * Checks whether a candidate order's drop location lies along the same
 * road / colony / society / pincode route as any of the rider's active orders.
 */
export function checkSameRouteMatch(
  activeOrders: OrderDoc[],
  candidate: OrderDoc
): { matched: boolean; label: string; distanceKm: number | null } {
  const deliverableActive = activeOrders.filter(
    (o) =>
      o.status === 'RIDER_ASSIGNED' || o.status === 'PICKED_UP'
  );
  if (deliverableActive.length === 0) {
    return { matched: false, label: '', distanceKm: null };
  }

  const candTokens = new Set(
    extractRouteTokens(
      candidate.deliveryAddress,
      candidate.customerLandmark,
      candidate.customerPincode
    )
  );
  const candPin = (candidate.customerPincode || '').trim();

  let bestDist: number | null = null;
  for (const active of deliverableActive) {
    if (active.id === candidate.id) continue;
    // Same customer or shared parent batch counts as instant match
    if (
      (active.parentOrderId && active.parentOrderId === candidate.parentOrderId) ||
      active.customerId === candidate.customerId
    ) {
      return {
        matched: true,
        label: 'Same Customer',
        distanceKm: 0,
      };
    }

    const dropDist = calcDistanceKm(
      { lat: active.customerLat, lng: active.customerLng },
      { lat: candidate.customerLat, lng: candidate.customerLng }
    );
    if (bestDist === null || dropDist < bestDist) bestDist = dropDist;

    if (dropDist <= 1.2) {
      return {
        matched: true,
        label: `Same Colony (${dropDist} km)`,
        distanceKm: dropDist,
      };
    }

    const activeTokens = extractRouteTokens(
      active.deliveryAddress,
      active.customerLandmark,
      active.customerPincode
    );
    const shared = activeTokens.filter((t) => candTokens.has(t));
    const samePin = Boolean(
      candPin && active.customerPincode && candPin === active.customerPincode.trim()
    );
    if ((samePin && shared.length >= 2) || shared.length >= 2 || dropDist <= 1.8) {
      return {
        matched: true,
        label: samePin ? `Same Route · ${candPin}` : `Same Route (${dropDist} km)`,
        distanceKm: dropDist,
      };
    }
  }

  return { matched: false, label: '', distanceKm: bestDist };
}
