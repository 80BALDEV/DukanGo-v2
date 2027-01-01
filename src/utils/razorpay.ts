// Client-side Razorpay Standard Checkout helper (Vite + TypeScript + Capacitor 6).
// SECURITY: Only the public Razorpay Key ID is referenced in frontend code.
// Never place, import, reference, or log the Razorpay Key Secret in client builds.

import { reportSystemError } from '../services/systemErrorLogger';

export const RAZORPAY_CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
export const RAZORPAY_KEY_ID = (
  import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_live_UJ9qeTCAVfhuos'
).trim();

function cleanEndpointUrl(raw: string | undefined): string {
  const s = (raw || '').trim();
  if (!s) return '';
  const mdIdx = s.indexOf('](');
  if (mdIdx > 0) {
    return s.slice(0, mdIdx).replace(/^\[/, '').trim();
  }
  return s;
}

const ORDER_ENDPOINT = cleanEndpointUrl(import.meta.env.VITE_RAZORPAY_ORDER_ENDPOINT);
const VERIFY_ENDPOINT = cleanEndpointUrl(import.meta.env.VITE_RAZORPAY_VERIFY_ENDPOINT);

export interface RazorpaySuccessResponse {
  razorpay_payment_id: string;
  razorpay_order_id?: string;
  razorpay_signature?: string;
}

export interface RazorpayErrorDetails {
  code?: string;
  description?: string;
  reason?: string;
  source?: string;
  step?: string;
}

export interface RazorpayCheckoutOptions {
  key: string;
  amount: number; // in paise
  currency: 'INR';
  name: string;
  description: string;
  order_id?: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  theme?: {
    color?: string;
  };
  modal?: {
    ondismiss?: () => void;
    escape?: boolean;
    backdropclose?: boolean;
  };
  handler: (response: RazorpaySuccessResponse) => void;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: 'payment.failed', cb: (response: { error?: RazorpayErrorDetails }) => void) => void;
}

type RazorpayConstructor = new (options: RazorpayCheckoutOptions) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

export interface OpenRazorpayParams {
  amountInr: number;
  expectedAmountPaise?: number;
  description: string;
  receipt?: string;
  prefill?: {
    name?: string | null;
    email?: string | null;
    contact?: string | null;
  };
  notes?: Record<string, string>;
  authToken?: string;
}

export type RazorpayCheckoutResult =
  | {
      status: 'success';
      razorpay_payment_id: string;
      razorpay_order_id?: string;
      amountPaise: number;
      verified: boolean;
    }
  | {
      status: 'cancelled';
    }
  | {
      status: 'failed';
      error: string;
      amountMismatch?: boolean;
    };

function normalizeContact(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  if (trimmed.startsWith('+') && digits.length >= 10 && digits.length <= 15) return `+${digits}`;
  return digits.length >= 10 ? digits : undefined;
}

function normalizeEmail(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.endsWith('@dukango.local')) return undefined;
  return trimmed.includes('@') ? trimmed : undefined;
}

function isSafeHttpsEndpoint(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.hostname === 'localhost';
  } catch {
    return false;
  }
}

export function ensureRazorpayLoaded(timeoutMs = 12000): Promise<RazorpayConstructor> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay checkout is only available in browser/app view.'));
  }
  if (window.Razorpay) {
    return Promise.resolve(window.Razorpay);
  }

  return new Promise<RazorpayConstructor>((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      fn();
    };

    const timer = window.setTimeout(() => {
      finish(() =>
        reject(new Error('Payment window took too long to load. Please check your internet connection.'))
      );
    }, timeoutMs);

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_CHECKOUT_SCRIPT_URL}"]`
    );

    const onReady = () => {
      if (window.Razorpay) {
        finish(() => resolve(window.Razorpay!));
      } else {
        finish(() => reject(new Error('Razorpay SDK failed to initialize.')));
      }
    };

    const onError = () => {
      finish(() => reject(new Error('Could not load Razorpay checkout. Please check your network.')));
    };

    if (existing) {
      if (window.Razorpay) {
        onReady();
        return;
      }
      existing.addEventListener('load', onReady, { once: true });
      existing.addEventListener('error', onError, { once: true });
      // Also poll briefly in case the script finished loading before listener attach
      const poll = window.setInterval(() => {
        if (window.Razorpay) {
          window.clearInterval(poll);
          onReady();
        }
      }, 150);
      window.setTimeout(() => window.clearInterval(poll), timeoutMs);
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
    script.async = true;
    script.addEventListener('load', onReady, { once: true });
    script.addEventListener('error', onError, { once: true });
    document.head.appendChild(script);
  });
}

async function createServerOrderId(params: {
  amountPaise: number;
  receipt?: string;
  notes?: Record<string, string>;
  authToken?: string;
}): Promise<{ orderId?: string; lockedAmountPaise?: number }> {
  if (!isSafeHttpsEndpoint(ORDER_ENDPOINT)) return {};
  try {
    const res = await fetch(ORDER_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(params.authToken ? { Authorization: `Bearer ${params.authToken}` } : {}),
      },
      body: JSON.stringify({
        amount: params.amountPaise,
        currency: 'INR',
        receipt: params.receipt,
        notes: params.notes,
      }),
    });
    if (!res.ok) {
      void reportSystemError({
        errorMessage: `Razorpay order endpoint HTTP ${res.status}`,
        stackSummary: `POST ${ORDER_ENDPOINT} amount=${params.amountPaise}`,
        source: 'payment',
      });
      return {};
    }
    const data = (await res.json()) as {
      orderId?: string;
      id?: string;
      order_id?: string;
      amountPaise?: number;
      amount?: number;
    };
    const id = data.order_id || data.orderId || data.id;
    const lockedAmountPaise =
      typeof data.amountPaise === 'number'
        ? data.amountPaise
        : typeof data.amount === 'number'
          ? data.amount
          : undefined;
    return {
      orderId: typeof id === 'string' && id.startsWith('order_') ? id : undefined,
      lockedAmountPaise,
    };
  } catch (err) {
    void reportSystemError({
      errorMessage: `Razorpay order API failed: ${err instanceof Error ? err.message : String(err)}`,
      stackSummary: `POST ${ORDER_ENDPOINT}`,
      source: 'payment',
    });
    return {};
  }
}

async function verifyPaymentOnServer(params: {
  razorpay_payment_id: string;
  razorpay_order_id?: string;
  razorpay_signature?: string;
  expectedAmountPaise: number;
  authToken?: string;
}): Promise<{ verified: boolean; amountMismatch?: boolean; capturedAmountPaise?: number }> {
  if (!isSafeHttpsEndpoint(VERIFY_ENDPOINT)) return { verified: false };
  if (!params.razorpay_order_id || !params.razorpay_signature) return { verified: false };
  try {
    const res = await fetch(VERIFY_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(params.authToken ? { Authorization: `Bearer ${params.authToken}` } : {}),
      },
      body: JSON.stringify({
        razorpay_payment_id: params.razorpay_payment_id,
        razorpay_order_id: params.razorpay_order_id,
        razorpay_signature: params.razorpay_signature,
        expectedAmountPaise: params.expectedAmountPaise,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      verified?: boolean;
      ok?: boolean;
      amountMismatch?: boolean;
      capturedAmountPaise?: number;
    };
    if (!res.ok) {
      void reportSystemError({
        errorMessage: `Razorpay verify endpoint HTTP ${res.status}`,
        stackSummary: `POST ${VERIFY_ENDPOINT} payment=${params.razorpay_payment_id}`,
        source: 'payment',
      });
      return {
        verified: false,
        amountMismatch: Boolean(data.amountMismatch),
        capturedAmountPaise: data.capturedAmountPaise,
      };
    }
    return {
      verified: Boolean(data.verified || data.ok),
      amountMismatch: Boolean(data.amountMismatch),
      capturedAmountPaise: data.capturedAmountPaise,
    };
  } catch (err) {
    void reportSystemError({
      errorMessage: `Razorpay verify API failed: ${err instanceof Error ? err.message : String(err)}`,
      stackSummary: `POST ${VERIFY_ENDPOINT} payment=${params.razorpay_payment_id}`,
      source: 'payment',
    });
    return { verified: false };
  }
}

export async function openRazorpayCheckout(
  params: OpenRazorpayParams
): Promise<RazorpayCheckoutResult> {
  const amountInr = Number(params.amountInr);
  if (!Number.isFinite(amountInr) || amountInr < 1) {
    return { status: 'failed', error: 'Amount must be at least ₹1.' };
  }
  const amountPaise =
    typeof params.expectedAmountPaise === 'number' && params.expectedAmountPaise >= 100
      ? Math.round(params.expectedAmountPaise)
      : Math.round(amountInr * 100);

  let RazorpayCtor: RazorpayConstructor;
  try {
    RazorpayCtor = await ensureRazorpayLoaded();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load Razorpay checkout.';
    void reportSystemError({
      errorMessage: `Razorpay SDK load failed: ${message}`,
      source: 'payment',
    });
    return {
      status: 'failed',
      error: message,
    };
  }

  const serverOrder = await createServerOrderId({
    amountPaise,
    receipt: params.receipt,
    notes: params.notes,
    authToken: params.authToken,
  });

  if (
    typeof serverOrder.lockedAmountPaise === 'number' &&
    serverOrder.lockedAmountPaise > 0 &&
    serverOrder.lockedAmountPaise !== amountPaise
  ) {
    const mismatchMsg = `Locked amount mismatch detected (client ₹${(amountPaise / 100).toFixed(2)} vs server ₹${(serverOrder.lockedAmountPaise / 100).toFixed(2)}). Please refresh and retry.`;
    void reportSystemError({
      errorMessage: mismatchMsg,
      stackSummary: `order_id=${serverOrder.orderId || 'none'}`,
      source: 'payment',
    });
    return {
      status: 'failed',
      amountMismatch: true,
      error: mismatchMsg,
    };
  }

  const serverOrderId = serverOrder.orderId;
  const lockedPaise = serverOrder.lockedAmountPaise || amountPaise;

  const contact = normalizeContact(params.prefill?.contact);
  const email = normalizeEmail(params.prefill?.email);
  const name = params.prefill?.name?.trim() || undefined;

  return new Promise<RazorpayCheckoutResult>((resolve) => {
    let completed = false;
    const done = (result: RazorpayCheckoutResult) => {
      if (completed) return;
      completed = true;
      resolve(result);
    };

    try {
      const options: RazorpayCheckoutOptions = {
        key: RAZORPAY_KEY_ID,
        amount: lockedPaise,
        currency: 'INR',
        name: 'DukanGo',
        description: params.description.slice(0, 200),
        ...(serverOrderId ? { order_id: serverOrderId } : {}),
        prefill: {
          ...(name ? { name } : {}),
          ...(email ? { email } : {}),
          ...(contact ? { contact } : {}),
        },
        ...(params.notes ? { notes: params.notes } : {}),
        theme: { color: '#ff5a1f' },
        modal: {
          escape: true,
          backdropclose: false,
          ondismiss: () => done({ status: 'cancelled' }),
        },
        handler: (response: RazorpaySuccessResponse) => {
          const paymentId = (response?.razorpay_payment_id || '').trim();
          const orderId = (response?.razorpay_order_id || serverOrderId || '').trim() || undefined;
          const signature = (response?.razorpay_signature || '').trim() || undefined;

          if (!paymentId) {
            done({ status: 'failed', error: 'Razorpay did not return a payment ID.' });
            return;
          }

          void verifyPaymentOnServer({
            razorpay_payment_id: paymentId,
            razorpay_order_id: orderId,
            razorpay_signature: signature,
            expectedAmountPaise: lockedPaise,
            authToken: params.authToken,
          }).then((verifyRes) => {
            if (verifyRes.amountMismatch) {
              done({
                status: 'failed',
                amountMismatch: true,
                error:
                  'Payment amount did not match the locked order amount. Flagged for admin review.',
              });
              return;
            }
            done({
              status: 'success',
              razorpay_payment_id: paymentId,
              razorpay_order_id: orderId,
              amountPaise: verifyRes.capturedAmountPaise || lockedPaise,
              verified: verifyRes.verified,
            });
          });
        },
      };

      const instance = new RazorpayCtor(options);
      instance.on('payment.failed', (resp) => {
        const message =
          resp?.error?.description ||
          resp?.error?.reason ||
          'Payment failed. No amount was confirmed.';
        void reportSystemError({
          errorMessage: `Razorpay payment failed: ${message}`,
          stackSummary: `code=${resp?.error?.code || 'unknown'} step=${resp?.error?.step || 'unknown'} source=${resp?.error?.source || 'unknown'}`,
          source: 'payment',
        });
        done({ status: 'failed', error: message });
      });
      instance.open();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not open Razorpay checkout.';
      void reportSystemError({
        errorMessage: `Razorpay checkout open failed: ${msg}`,
        source: 'payment',
      });
      done({
        status: 'failed',
        error: msg,
      });
    }
  });
}
