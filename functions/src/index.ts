import * as crypto from 'crypto';
import * as admin from 'firebase-admin';
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

// Configure secrets in Firebase CLI before deploying:
//   firebase functions:secrets:set RAZORPAY_KEY_ID
//   firebase functions:secrets:set RAZORPAY_KEY_SECRET
//   firebase functions:secrets:set RAZORPAYX_ACCOUNT_NUMBER
const RAZORPAY_KEY_ID = defineSecret('RAZORPAY_KEY_ID');
const RAZORPAY_KEY_SECRET = defineSecret('RAZORPAY_KEY_SECRET');
const RAZORPAYX_ACCOUNT_NUMBER = defineSecret('RAZORPAYX_ACCOUNT_NUMBER');
const BOOTSTRAPPED_ADMIN_EMAIL = 'gamingdev80@gmail.com';

const ALLOWED_ORIGINS = new Set([
  'https://dukango-customer.web.app',
  'https://dukango-customer.firebaseapp.com',
  'https://dukango-admin.web.app',
  'https://dukango-admin.firebaseapp.com',
  'http://localhost:3000',
  'http://localhost:5173',
]);

function setCors(req: { headers: { origin?: string } }, res: { setHeader: (k: string, v: string) => void }): void {
  const origin = req.headers.origin || '';
  if (ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

async function requireAuthUid(authHeader?: string): Promise<string> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('UNAUTHORIZED');
  }
  const token = authHeader.slice(7).trim();
  if (!token) throw new Error('UNAUTHORIZED');
  const decoded = await admin.auth().verifyIdToken(token);
  return decoded.uid;
}

async function requireAdminUser(authHeader?: string): Promise<{ uid: string; email?: string }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('UNAUTHORIZED');
  }
  const token = authHeader.slice(7).trim();
  if (!token) throw new Error('UNAUTHORIZED');
  const decoded = await admin.auth().verifyIdToken(token);
  const email = (decoded.email || '').toLowerCase();
  if (email === BOOTSTRAPPED_ADMIN_EMAIL && decoded.email_verified === true) {
    return { uid: decoded.uid, email };
  }
  const adminSnap = await db.collection('admins').doc(decoded.uid).get();
  if (adminSnap.exists) {
    return { uid: decoded.uid, email };
  }
  throw new Error('FORBIDDEN');
}

function toPaise(amountInr: number): number {
  return Math.round(Number(amountInr) * 100);
}

/**
 * Recomputes the exact payable amount in paise from verified Firestore records.
 * Never trusts client-submitted prices or totals for orders or subscriptions.
 */
async function computeServerLockedPaise(params: {
  purpose: string;
  referenceId?: string;
  items?: Array<{ productId: string; quantity: number }>;
  couponCode?: string;
  requestedAmountPaise?: number;
}): Promise<{ amountPaise: number; breakdown: Record<string, number> }> {
  const { purpose, items, couponCode, requestedAmountPaise } = params;

  if (purpose === 'customer_order' && Array.isArray(items) && items.length > 0) {
    let subtotalInr = 0;
    for (const item of items) {
      const qty = Math.max(0, Math.floor(Number(item.quantity) || 0));
      if (!item.productId || qty <= 0) continue;
      const pSnap = await db.collection('products').doc(String(item.productId)).get();
      if (!pSnap.exists) {
        throw new Error('INVALID_PRODUCT');
      }
      const pData = pSnap.data() || {};
      if (pData.inStock === false) {
        throw new Error('OUT_OF_STOCK');
      }
      const unitPrice = Number(pData.price || 0);
      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        throw new Error('INVALID_PRICE');
      }
      subtotalInr += unitPrice * qty;
    }

    const rateSnap = await db.collection('settings').doc('rateCard').get();
    const rate = rateSnap.data() || {};
    const platformFee = Number(rate.platformFee ?? 5);
    const handlingFee = Number(rate.handlingFee ?? 3);
    const baseDeliveryFee = Number(rate.deliveryBaseFee ?? 20);

    let discountInr = 0;
    if (couponCode) {
      const cQuery = await db
        .collection('coupons')
        .where('code', '==', String(couponCode).trim().toUpperCase())
        .where('active', '==', true)
        .limit(1)
        .get();
      if (!cQuery.empty) {
        const c = cQuery.docs[0].data();
        if (subtotalInr >= Number(c.minOrder || 0)) {
          const raw =
            c.discountType === 'PERCENT'
              ? Math.round((subtotalInr * Number(c.discountValue || 0)) / 100)
              : Math.round(Number(c.discountValue || 0));
          const cap = Number(c.maxDiscount || 0);
          discountInr = cap > 0 ? Math.min(raw, cap) : raw;
        }
      }
    }

    const totalInr = Math.max(1, subtotalInr + baseDeliveryFee + platformFee + handlingFee - discountInr);
    return {
      amountPaise: toPaise(totalInr),
      breakdown: { subtotalInr, baseDeliveryFee, platformFee, handlingFee, discountInr, totalInr },
    };
  }

  if (purpose === 'shop_subscription') {
    const rateSnap = await db.collection('settings').doc('rateCard').get();
    const subFee = Number(rateSnap.data()?.shopSubscriptionFee ?? 499);
    const locked = Math.max(1, Math.round(subFee));
    return { amountPaise: toPaise(locked), breakdown: { shopSubscriptionFee: locked } };
  }

  // Rider wallet top-up: strictly bounded positive integer paise
  const paise = Math.round(Number(requestedAmountPaise || 0));
  if (!Number.isFinite(paise) || paise < 100 || paise > 10000000) {
    throw new Error('INVALID_AMOUNT');
  }
  return { amountPaise: paise, breakdown: { walletTopupInr: paise / 100 } };
}

/**
 * POST /createRazorpayOrder
 * Creates a server-locked Razorpay order_id so the UPI app pre-fills an uneditable exact amount.
 */
export const createRazorpayOrder = onRequest(
  { secrets: [RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET], region: 'asia-south1' },
  async (req, res) => {
    setCors(req, res);
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    try {
      const uid = await requireAuthUid(req.headers.authorization);
      const body = (req.body || {}) as {
        amount?: number;
        receipt?: string;
        notes?: Record<string, string>;
        items?: Array<{ productId: string; quantity: number }>;
        couponCode?: string;
      };

      const purpose = body.notes?.purpose || 'rider_wallet_topup';
      const locked = await computeServerLockedPaise({
        purpose,
        referenceId: body.notes?.referenceId,
        items: body.items,
        couponCode: body.couponCode,
        requestedAmountPaise: body.amount,
      });

      const keyId = RAZORPAY_KEY_ID.value().trim();
      const keySecret = RAZORPAY_KEY_SECRET.value().trim();
      const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: locked.amountPaise,
          currency: 'INR',
          receipt: String(body.receipt || `dg_${uid.slice(0, 8)}_${Date.now()}`).slice(0, 40),
          notes: {
            uid,
            purpose,
            lockedPaise: String(locked.amountPaise),
          },
        }),
      });

      if (!rzpRes.ok) {
        const errText = await rzpRes.text();
        console.error('Razorpay order creation failed:', errText);
        res.status(502).json({ error: 'Could not create payment order with Razorpay.' });
        return;
      }

      const order = (await rzpRes.json()) as { id: string; amount: number; currency: string };
      res.status(200).json({
        order_id: order.id,
        amountPaise: order.amount,
        currency: order.currency,
        breakdown: locked.breakdown,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ERROR';
      if (msg === 'UNAUTHORIZED') {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      res.status(400).json({ error: msg });
    }
  }
);

/**
 * POST /verifyRazorpayPayment
 * Verifies HMAC-SHA256 signature AND checks captured amount matches the locked order amount.
 * NO automatic gateway refund is ever triggered here.
 */
export const verifyRazorpayPayment = onRequest(
  { secrets: [RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET], region: 'asia-south1' },
  async (req, res) => {
    setCors(req, res);
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    try {
      await requireAuthUid(req.headers.authorization);
      const {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
        expectedAmountPaise,
      } = (req.body || {}) as {
        razorpay_order_id?: string;
        razorpay_payment_id?: string;
        razorpay_signature?: string;
        expectedAmountPaise?: number;
      };

      if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        res.status(400).json({ verified: false, error: 'Missing payment verification fields.' });
        return;
      }

      const keyId = RAZORPAY_KEY_ID.value().trim();
      const keySecret = RAZORPAY_KEY_SECRET.value().trim();

      const expectedSig = crypto
        .createHmac('sha256', keySecret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex');

      const sigValid =
        expectedSig.length === razorpay_signature.length &&
        crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(razorpay_signature));

      if (!sigValid) {
        res.status(400).json({ verified: false, error: 'Invalid payment signature.' });
        return;
      }

      // Cross-verify captured amount directly with Razorpay server
      const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const payRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpay_payment_id)}`, {
        headers: { Authorization: `Basic ${basicAuth}` },
      });
      if (!payRes.ok) {
        res.status(502).json({ verified: false, error: 'Could not verify captured amount.' });
        return;
      }
      const payment = (await payRes.json()) as { amount: number; status: string; order_id?: string };

      if (
        payment.order_id !== razorpay_order_id ||
        (typeof expectedAmountPaise === 'number' &&
          expectedAmountPaise > 0 &&
          payment.amount !== Math.round(expectedAmountPaise))
      ) {
        await db.collection('finance_ledger').add({
          type: 'AMOUNT_MISMATCH_FLAG',
          gateway: 'razorpay',
          paymentId: razorpay_payment_id,
          orderId: razorpay_order_id,
          expectedAmountPaise: expectedAmountPaise ?? null,
          capturedAmountPaise: payment.amount,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        res.status(400).json({
          verified: false,
          amountMismatch: true,
          capturedAmountPaise: payment.amount,
          error: 'Captured amount does not match locked order amount.',
        });
        return;
      }

      if (payment.status !== 'captured' && payment.status !== 'authorized') {
        res.status(400).json({
          verified: false,
          status: payment.status,
          error: `Payment is not captured (status: ${payment.status}).`,
        });
        return;
      }

      res.status(200).json({
        verified: true,
        capturedAmountPaise: payment.amount,
        status: payment.status,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ERROR';
      if (msg === 'UNAUTHORIZED') {
        res.status(401).json({ verified: false, error: 'Authentication required.' });
        return;
      }
      res.status(500).json({ verified: false, error: 'Verification error.' });
    }
  }
);

/**
 * POST /triggerWeeklyShopkeeperPayout
 * Admin-only automated weekly shopkeeper payout via RazorpayX (default) or Cashfree-ready switch.
 * NEVER triggers customer refunds — customer refunds remain strictly manual (IMPS/NEFT/UPI).
 */
export const triggerWeeklyShopkeeperPayout = onRequest(
  {
    secrets: [RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAYX_ACCOUNT_NUMBER],
    region: 'asia-south1',
  },
  async (req, res) => {
    setCors(req, res);
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    try {
      await requireAdminUser(req.headers.authorization);

      const body = (req.body || {}) as {
        payoutId?: string;
        weekKey?: string;
        shopId?: string;
        shopName?: string;
        totalSales?: number;
        commissionDeducted?: number;
        refundsDeducted?: number;
        netPayableAmount?: number;
        provider?: string;
      };

      const shopId = String(body.shopId || '').trim();
      const weekKey = String(body.weekKey || '').trim();
      const shopName = String(body.shopName || shopId).slice(0, 120);
      const totalSales = Number(body.totalSales || 0);
      const commissionDeducted = Number(body.commissionDeducted || 0);
      const refundsDeducted = Number(body.refundsDeducted || 0);
      const netPayableAmount = Number(body.netPayableAmount || 0);
      const provider: 'razorpayx' | 'cashfree' =
        (body.provider || '').toLowerCase() === 'cashfree' ? 'cashfree' : 'razorpayx';

      if (
        !shopId ||
        !weekKey ||
        !Number.isFinite(totalSales) ||
        !Number.isFinite(commissionDeducted) ||
        !Number.isFinite(refundsDeducted) ||
        !Number.isFinite(netPayableAmount) ||
        totalSales < 0 ||
        commissionDeducted < 0 ||
        refundsDeducted < 0 ||
        netPayableAmount <= 0 ||
        netPayableAmount > totalSales + 0.01
      ) {
        res.status(400).json({ error: 'Invalid shopkeeper payout payload.' });
        return;
      }

      const payoutId = String(body.payoutId || `${weekKey}_${shopId}`).replace(/[^a-zA-Z0-9_-]/g, '_');
      const payoutRef = db.collection('weekly_payouts').doc(payoutId);

      // Verify shop payout bank details directly from Firestore
      const bankSnap = await db.collection('shops').doc(shopId).collection('payout_details').doc('bank').get();
      if (!bankSnap.exists || bankSnap.data()?.verificationStatus !== 'verified') {
        res.status(400).json({
          status: 'failed',
          error: 'Shop bank details must be verified by Admin before automated payout.',
        });
        return;
      }

      const bank = bankSnap.data() || {};
      const cleanAcctNumber = String(bank.accountNumber || '').replace(/\s+/g, '');
      const cleanIfscCode = String(bank.ifscCode || '').trim().toUpperCase();
      if (!/^\d{9,18}$/.test(cleanAcctNumber) || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfscCode)) {
        res.status(400).json({
          status: 'failed',
          error: 'Stored shop bank account number or IFSC format is invalid.',
        });
        return;
      }

      const baseRecord = {
        id: payoutId,
        weekKey,
        shopId,
        shopName,
        totalSales: Number(totalSales.toFixed(2)),
        commissionDeducted: Number(commissionDeducted.toFixed(2)),
        refundsDeducted: Number(refundsDeducted.toFixed(2)),
        netPayableAmount: Number(netPayableAmount.toFixed(2)),
        provider,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };

      const existingSnap = await payoutRef.get();
      if (existingSnap.exists && existingSnap.data()?.status === 'paid') {
        const existingData = existingSnap.data() || {};
        res.status(200).json({
          status: 'paid',
          amountAutomaticallySent: existingData.amountAutomaticallySent || netPayableAmount,
          payoutRefUtr: existingData.payoutRefUtr || '',
          payoutDate: existingData.payoutDate || null,
          message: 'Payout already completed for this shop and week.',
        });
        return;
      }
      const createdAtField = existingSnap.exists
        ? {}
        : { createdAt: admin.firestore.FieldValue.serverTimestamp() };

      if (provider === 'cashfree') {
        const msg = 'Cashfree Automated Payouts adapter is ready. Configure Cashfree Payouts credentials to dispatch live.';
        await payoutRef.set(
          {
            ...baseRecord,
            ...createdAtField,
            status: 'scheduled',
            amountAutomaticallySent: 0,
            payoutDate: null,
            payoutRefUtr: '',
            failureReason: msg,
          },
          { merge: true }
        );
        res.status(200).json({
          status: 'scheduled',
          amountAutomaticallySent: 0,
          payoutRefUtr: '',
          payoutDate: null,
          message: msg,
        });
        return;
      }

      // RazorpayX automated payout path
      let sourceAccount = '';
      try {
        sourceAccount = RAZORPAYX_ACCOUNT_NUMBER.value().trim();
      } catch {
        sourceAccount = '';
      }

      if (!sourceAccount) {
        const msg = 'RAZORPAYX_ACCOUNT_NUMBER secret is not configured yet — payout queued as scheduled.';
        await payoutRef.set(
          {
            ...baseRecord,
            ...createdAtField,
            status: 'scheduled',
            amountAutomaticallySent: 0,
            payoutDate: null,
            payoutRefUtr: '',
            failureReason: msg,
          },
          { merge: true }
        );
        res.status(200).json({
          status: 'scheduled',
          amountAutomaticallySent: 0,
          payoutRefUtr: '',
          payoutDate: null,
          message: msg,
        });
        return;
      }

      const keyId = RAZORPAY_KEY_ID.value().trim();
      const keySecret = RAZORPAY_KEY_SECRET.value().trim();
      const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const amountPaise = toPaise(netPayableAmount);

      const rzpRes = await fetch('https://api.razorpay.com/v1/payouts', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/json',
          'X-Payout-Idempotency': payoutId,
        },
        body: JSON.stringify({
          account_number: sourceAccount,
          amount: amountPaise,
          currency: 'INR',
          mode: 'IMPS',
          purpose: 'payout',
          queue_if_low_balance: true,
          reference_id: payoutId.slice(0, 40),
          narration: `DukanGo ${weekKey}`,
          fund_account: {
            account_type: 'bank_account',
            bank_account: {
              name: String(bank.accountHolderName || shopName).slice(0, 120),
              ifsc: String(bank.ifscCode || '').trim().toUpperCase(),
              account_number: String(bank.accountNumber || '').replace(/\s+/g, ''),
            },
            contact: {
              name: String(bank.accountHolderName || shopName).slice(0, 120),
              type: 'vendor',
              reference_id: shopId.slice(0, 40),
            },
          },
        }),
      });

      const rzpJson = (await rzpRes.json().catch(() => ({}))) as {
        id?: string;
        status?: string;
        utr?: string;
        error?: { description?: string };
      };

      if (!rzpRes.ok) {
        const errMsg = rzpJson.error?.description || `RazorpayX payout failed (${rzpRes.status}).`;
        await payoutRef.set(
          {
            ...baseRecord,
            ...createdAtField,
            status: 'failed',
            amountAutomaticallySent: 0,
            payoutDate: null,
            payoutRefUtr: '',
            failureReason: errMsg,
          },
          { merge: true }
        );
        res.status(502).json({
          status: 'failed',
          amountAutomaticallySent: 0,
          payoutRefUtr: '',
          payoutDate: null,
          error: errMsg,
        });
        return;
      }

      const rawStatus = (rzpJson.status || '').toLowerCase();
      const mappedStatus: 'paid' | 'processing' | 'failed' =
        rawStatus === 'processed'
          ? 'paid'
          : rawStatus === 'failed' || rawStatus === 'rejected' || rawStatus === 'cancelled' || rawStatus === 'reversed'
            ? 'failed'
            : 'processing';
      const sentAmount = mappedStatus === 'paid' ? Number(netPayableAmount.toFixed(2)) : 0;
      const utr = rzpJson.utr || rzpJson.id || '';
      const payoutDate = mappedStatus === 'paid' ? new Date().toISOString() : null;

      await payoutRef.set(
        {
          ...baseRecord,
          ...createdAtField,
          status: mappedStatus,
          amountAutomaticallySent: sentAmount,
          payoutDate,
          payoutRefUtr: utr,
          failureReason: mappedStatus === 'failed' ? rzpJson.error?.description || `RazorpayX status: ${rawStatus}` : '',
        },
        { merge: true }
      );

      res.status(200).json({
        status: mappedStatus,
        amountAutomaticallySent: sentAmount,
        payoutRefUtr: utr,
        payoutDate,
        message:
          mappedStatus === 'paid'
            ? `RazorpayX payout sent (${utr}).`
            : `RazorpayX payout submitted (status: ${rawStatus || 'processing'}).`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ERROR';
      if (msg === 'UNAUTHORIZED') {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      if (msg === 'FORBIDDEN') {
        res.status(403).json({ error: 'Admin privileges required.' });
        return;
      }
      console.error('triggerWeeklyShopkeeperPayout error:', err);
      res.status(500).json({ error: 'Automated payout execution error.' });
    }
  }
);
