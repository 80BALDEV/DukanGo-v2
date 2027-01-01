// Centralized DukanGo Payment & Payout Gateway Service (Razorpay First, Cashfree-Ready)
// SECURITY: Only public client keys may live here. Private secrets (RAZORPAY_KEY_SECRET /
// CASHFREE_CLIENT_SECRET) MUST stay exclusively inside Firebase Cloud Functions secrets.

import { openRazorpayCheckout } from '../utils/razorpay';

export type PaymentProvider = 'razorpay' | 'cashfree';
export type PayoutProvider = 'razorpayx' | 'cashfree';

export type PaymentPurpose = 'customer_order' | 'rider_wallet_topup' | 'shop_subscription';

export const ACTIVE_GATEWAY: PaymentProvider =
  (import.meta.env.VITE_ACTIVE_PAYMENT_GATEWAY || '').toLowerCase() === 'cashfree'
    ? 'cashfree'
    : 'razorpay';

export const ACTIVE_PAYOUT_PROVIDER: PayoutProvider =
  (import.meta.env.VITE_ACTIVE_PAYOUT_PROVIDER || '').toLowerCase() === 'cashfree'
    ? 'cashfree'
    : 'razorpayx';

export const activePayoutProvider: PayoutProvider = ACTIVE_PAYOUT_PROVIDER;

export const PAYOUT_PROVIDER_LABELS: Record<PayoutProvider, string> = {
  razorpayx: 'RazorpayX Automated Payouts',
  cashfree: 'Cashfree Automated Payouts',
};

function cleanUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const mdIdx = trimmed.indexOf('](');
  return (mdIdx >= 0 ? trimmed.slice(0, mdIdx) : trimmed).replace(/[\s)]+$/, '');
}

export const WEEKLY_PAYOUT_ENDPOINT: string = cleanUrl(
  import.meta.env.VITE_WEEKLY_PAYOUT_ENDPOINT
);

export interface LockedPaymentRequest {
  purpose: PaymentPurpose;
  referenceId: string; // orderId / riderUid / shopId
  expectedAmountInr: number; // verified server/Firestore amount (never user-editable!)
  description: string;
  receipt?: string;
  prefill?: {
    name?: string | null;
    email?: string | null;
    contact?: string | null;
  };
  notes?: Record<string, string>;
  authToken?: string;
  providerOverride?: PaymentProvider;
}

export type LockedPaymentResult =
  | {
      status: 'success';
      provider: PaymentProvider;
      paymentId: string;
      orderId?: string;
      amountPaise: number;
      verified: boolean;
      amountMismatch?: boolean;
    }
  | {
      status: 'cancelled';
      provider: PaymentProvider;
    }
  | {
      status: 'failed';
      provider: PaymentProvider;
      error: string;
      amountMismatch?: boolean;
    };

/** Convert verified INR amount strictly to integer paise (rounded to nearest paisa). */
export function toPaise(amountInr: number): number {
  const n = Number(amountInr);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n * 100);
}

/**
 * Initiates a locked online payment through the active provider.
 * Switching from Razorpay to Cashfree later requires only changing VITE_ACTIVE_PAYMENT_GATEWAY
 * and completing the Cashfree adapter below — zero UI changes needed.
 */
export async function initiateLockedPayment(
  req: LockedPaymentRequest
): Promise<LockedPaymentResult> {
  const provider: PaymentProvider = req.providerOverride || ACTIVE_GATEWAY;
  const expectedPaise = toPaise(req.expectedAmountInr);

  if (expectedPaise < 100) {
    return {
      status: 'failed',
      provider,
      error: 'Payable amount must be at least ₹1.00.',
    };
  }

  if (provider === 'cashfree') {
    return {
      status: 'failed',
      provider: 'cashfree',
      error:
        'Cashfree checkout is ready for activation but currently switched off. Set activeGateway to razorpay.',
    };
  }

  const res = await openRazorpayCheckout({
    amountInr: expectedPaise / 100,
    expectedAmountPaise: expectedPaise,
    description: req.description,
    receipt: req.receipt,
    prefill: req.prefill,
    notes: {
      purpose: req.purpose,
      referenceId: req.referenceId,
      expectedPaise: String(expectedPaise),
      ...(req.notes || {}),
    },
    authToken: req.authToken,
  });

  if (res.status === 'cancelled') {
    return { status: 'cancelled', provider: 'razorpay' };
  }

  if (res.status === 'failed') {
    return {
      status: 'failed',
      provider: 'razorpay',
      error: res.error,
      amountMismatch: res.amountMismatch,
    };
  }

  // Strict client-side guard matching server-locked paise amount
  if (typeof res.amountPaise === 'number' && res.amountPaise !== expectedPaise) {
    return {
      status: 'failed',
      provider: 'razorpay',
      error: `Payment amount mismatch detected (expected ₹${(expectedPaise / 100).toFixed(2)}, got ₹${(res.amountPaise / 100).toFixed(2)}). Flagged for review.`,
      amountMismatch: true,
    };
  }

  return {
    status: 'success',
    provider: 'razorpay',
    paymentId: res.razorpay_payment_id,
    orderId: res.razorpay_order_id,
    amountPaise: expectedPaise,
    verified: res.verified,
  };
}
