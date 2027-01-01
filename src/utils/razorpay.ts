// Client-side Razorpay Standard Checkout helper (Vite + TypeScript + Capacitor 6).
// SECURITY: Only the public Razorpay Key ID is referenced in frontend code.
// Never place, import, reference, or log the Razorpay Key Secret in client builds.

export const RAZORPAY_CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
export const RAZORPAY_KEY_ID = (
  import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_live_UJ9qeTCAVfhuos'
).trim();

const ORDER_ENDPOINT = (import.meta.env.VITE_RAZORPAY_ORDER_ENDPOINT || '').trim();
const VERIFY_ENDPOINT = (import.meta.env.VITE_RAZORPAY_VERIFY_ENDPOINT || '').trim();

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
      verified: boolean;
    }
  | {
      status: 'cancelled';
    }
  | {
      status: 'failed';
      error: string;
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
}): Promise<string | undefined> {
  if (!isSafeHttpsEndpoint(ORDER_ENDPOINT)) return undefined;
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
    if (!res.ok) return undefined;
    const data = (await res.json()) as { orderId?: string; id?: string; order_id?: string };
    const id = data.order_id || data.orderId || data.id;
    return typeof id === 'string' && id.startsWith('order_') ? id : undefined;
  } catch {
    return undefined;
  }
}

async function verifyPaymentOnServer(params: {
  razorpay_payment_id: string;
  razorpay_order_id?: string;
  razorpay_signature?: string;
  authToken?: string;
}): Promise<boolean> {
  if (!isSafeHttpsEndpoint(VERIFY_ENDPOINT)) return false;
  if (!params.razorpay_order_id || !params.razorpay_signature) return false;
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
      }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { verified?: boolean; ok?: boolean };
    return Boolean(data.verified || data.ok);
  } catch {
    return false;
  }
}

export async function openRazorpayCheckout(
  params: OpenRazorpayParams
): Promise<RazorpayCheckoutResult> {
  const amountInr = Number(params.amountInr);
  if (!Number.isFinite(amountInr) || amountInr < 1) {
    return { status: 'failed', error: 'Amount must be at least ₹1.' };
  }
  const amountPaise = Math.round(amountInr * 100);

  let RazorpayCtor: RazorpayConstructor;
  try {
    RazorpayCtor = await ensureRazorpayLoaded();
  } catch (err) {
    return {
      status: 'failed',
      error: err instanceof Error ? err.message : 'Unable to load Razorpay checkout.',
    };
  }

  const serverOrderId = await createServerOrderId({
    amountPaise,
    receipt: params.receipt,
    notes: params.notes,
    authToken: params.authToken,
  });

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
        amount: amountPaise,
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
            authToken: params.authToken,
          }).then((verified) => {
            done({
              status: 'success',
              razorpay_payment_id: paymentId,
              razorpay_order_id: orderId,
              verified,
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
        done({ status: 'failed', error: message });
      });
      instance.open();
    } catch (err) {
      done({
        status: 'failed',
        error: err instanceof Error ? err.message : 'Could not open Razorpay checkout.',
      });
    }
  });
}
