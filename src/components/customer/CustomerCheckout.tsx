import React, { useState } from 'react';
import { CheckCircle2, QrCode, ShoppingCart, Smartphone } from 'lucide-react';
import { RIDER_PAY_CONFIG } from '../../config/pricing';
import { useToast } from '../../context/ToastContext';
import { createPrepaidOrder } from '../../firebase/firestoreService';
import { CartItem, PaymentMode, RateCardConfig } from '../../types/domain';
import { CustomerProfileDoc, OrderDoc, ShopDoc } from '../../types/firebase';
import { formatINR } from '../../utils/format';
import { SimulatedQR } from '../SimulatedQR';

interface CustomerCheckoutProps {
  cart: CartItem[];
  cartShop: ShopDoc | undefined;
  profile: CustomerProfileDoc;
  rateCard: RateCardConfig;
  onUpdateQty: (productId: string, delta: number) => void;
  onClearCart: () => void;
  onOrderPlaced: (order: OrderDoc) => void;
  onBrowseShops: () => void;
}

export const CustomerCheckout: React.FC<CustomerCheckoutProps> = ({
  cart,
  cartShop,
  profile,
  rateCard,
  onUpdateQty,
  onClearCart,
  onOrderPlaced,
  onBrowseShops,
}) => {
  const { notify } = useToast();
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [upiId, setUpiId] = useState('');
  const [isPaymentConfirmed, setIsPaymentConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [customerName, setCustomerName] = useState(profile.name);
  const [customerPhone, setCustomerPhone] = useState(profile.phone);
  const [deliveryAddress, setDeliveryAddress] = useState(profile.address);

  const cartSubtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const deliveryFee =
    cartSubtotal >= RIDER_PAY_CONFIG.DELIVERY_FEE_FREE_THRESHOLD || cartSubtotal === 0
      ? 0
      : RIDER_PAY_CONFIG.STANDARD_DELIVERY_FEE;
  const total = cartSubtotal + deliveryFee;

  if (cart.length === 0 || !cartShop) {
    return (
      <div className="dg-fade-up mx-auto max-w-md py-16 text-center">
        <div className="dg-float mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-50 text-orange-600 shadow-sm">
          <ShoppingCart className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-xl font-bold text-neutral-950">Your cart is empty</h2>
        <p className="mt-1.5 text-sm text-neutral-600">
          Add fresh groceries, garments, handloom, essentials, or food from Rewari shops.
        </p>
        <button
          type="button"
          onClick={onBrowseShops}
          className="mt-6 min-h-[48px] rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] px-6 text-sm font-bold text-white shadow-lg shadow-[#ff5a1f]/25 transition-all hover:brightness-105 active:scale-[0.97] cursor-pointer"
        >
          Browse Nearby Shops
        </button>
      </div>
    );
  }

  const handleModeChange = (mode: PaymentMode) => {
    setPaymentMode(mode);
    setIsPaymentConfirmed(false);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPaymentConfirmed || submitting) return;
    if (!cartShop.isOpen) {
      notify(`${cartShop.name} just closed and cannot accept new orders right now.`, 'error');
      return;
    }
    if (customerPhone.trim().length < 6) {
      notify('Please enter a valid phone number.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const order = await createPrepaidOrder({
        shop: cartShop,
        customerUid: profile.uid,
        customerName: customerName.trim() || profile.name,
        customerPhone: customerPhone.trim(),
        deliveryAddress: deliveryAddress.trim() || profile.address,
        customerLat: profile.lat,
        customerLng: profile.lng,
        items: cart.map((c) => ({
          productId: c.productId,
          name: c.name,
          unit: c.unit,
          price: c.price,
          quantity: c.quantity,
        })),
        paymentMode,
        rateCard,
      });
      onClearCart();
      notify(`Order ${order.orderNumber} placed & paid online!`, 'success');
      onOrderPlaced(order);
    } catch {
      notify('Could not place order. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handlePlaceOrder} className="dg-fade-up grid grid-cols-1 gap-6 pb-10 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-7">
        <div className="rounded-3xl border border-neutral-200 bg-white/95 backdrop-blur-md p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-orange-700">{cartShop.category}</p>
              <h2 className="text-xl font-extrabold text-neutral-950">{cartShop.name}</h2>
              <p className="text-xs text-neutral-500">
                {cartShop.address} · {cartShop.etaMinutes || '20–30 min'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClearCart}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-neutral-500 hover:bg-neutral-100 hover:text-rose-700 cursor-pointer"
            >
              <span>Clear</span>
            </button>
          </div>
          {!cartShop.isOpen && (
            <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800">
              This shop just closed. Please clear cart or choose another open shop.
            </div>
          )}

          <ul className="mt-4 divide-y divide-neutral-100">
            {cart.map((item) => (
              <li key={item.productId} className="flex items-center justify-between gap-2 sm:gap-3 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-neutral-950 truncate">{item.name}</p>
                  <p className="text-xs text-neutral-500 font-mono tabular-nums">
                    {formatINR(item.price)} · {item.unit}
                  </p>
                </div>
                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                  <div className="flex items-center rounded-xl border border-neutral-200 bg-neutral-50">
                    <button
                      type="button"
                      onClick={() => {
                        setIsPaymentConfirmed(false);
                        onUpdateQty(item.productId, -1);
                      }}
                      className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center text-neutral-800 hover:bg-neutral-200 rounded-l-xl font-bold cursor-pointer"
                      aria-label={`Decrease ${item.name}`}
                    >
                      −
                    </button>
                    <span className="w-6 sm:w-7 text-center font-mono text-sm font-bold tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPaymentConfirmed(false);
                        onUpdateQty(item.productId, 1);
                      }}
                      className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center text-neutral-800 hover:bg-neutral-200 rounded-r-xl font-bold cursor-pointer"
                      aria-label={`Increase ${item.name}`}
                    >
                      +
                    </button>
                  </div>
                  <span className="w-14 sm:w-16 text-right font-mono text-xs sm:text-sm font-bold text-neutral-950 tabular-nums">
                    {formatINR(item.price * item.quantity)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
          <h3 className="text-base font-bold text-neutral-950">Delivery Details</h3>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-neutral-600">Full Name</span>
              <input
                type="text"
                required
                maxLength={100}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-neutral-600">Phone Number</span>
              <input
                type="tel"
                required
                minLength={6}
                maxLength={24}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-neutral-600">Rewari Delivery Address</span>
              <textarea
                rows={2}
                required
                minLength={3}
                maxLength={300}
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none"
              />
            </label>
          </div>
        </div>
      </div>

      <div className="space-y-5 lg:col-span-5">
        <div className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-neutral-950">Direct Merchant UPI Payment</h3>
              <p className="mt-0.5 text-xs text-neutral-600">
                Shop bill goes directly to {cartShop.name}&apos;s Merchant UPI QR after Pickup OTP.
              </p>
            </div>
            <span className="text-xs font-bold text-emerald-700 whitespace-nowrap shrink-0">
              Exact Amount Lock
            </span>
          </div>

          <div className="mt-3 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-1">
            <p className="font-bold">Important Payment Rule:</p>
            <p>
              • Saman ka total <strong>{formatINR(cartSubtotal)}</strong> seedha shop ke UPI QR par{' '}
              <strong>Pickup OTP lagne ke baad</strong> pay karna hoga (amount locked — sirf{' '}
              {formatINR(cartSubtotal)}).
            </p>
            <p>
              • <strong>Rider ka delivery charge</strong> alag se aapko hi dena hoga — rider kitne
              km distance se aaya hai yeh <strong>Drop OTP</strong> dene ke baad dikhaya jayega.
            </p>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {(
              [
                { id: 'UPI', label: 'UPI', sub: 'GPay / PhonePe', icon: Smartphone },
                { id: 'QR', label: 'Scan QR', sub: 'Instant UPI QR', icon: QrCode },
              ] as const
            ).map(({ id, label, sub, icon: Icon }) => {
              const selected = paymentMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleModeChange(id)}
                  className={`flex min-h-[60px] flex-col justify-center rounded-2xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-neutral-950 bg-neutral-950 text-white'
                      : 'border-neutral-200 bg-white text-neutral-900 hover:bg-neutral-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        selected ? 'text-orange-400' : 'text-neutral-600'
                      }`}
                    />
                    <span className="text-sm font-bold">{label}</span>
                  </div>
                  <p
                    className={`mt-0.5 text-[11px] ${
                      selected ? 'text-neutral-300' : 'text-neutral-500'
                    }`}
                  >
                    {sub}
                  </p>
                </button>
              );
            })}
          </div>

          {paymentMode === 'UPI' && (
            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="text-xs font-medium text-neutral-600">Your UPI ID</span>
                <input
                  type="text"
                  required
                  value={upiId}
                  onChange={(e) => {
                    setUpiId(e.target.value);
                    setIsPaymentConfirmed(false);
                  }}
                  placeholder="name@okaxis"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 px-3.5 font-mono text-base sm:text-sm focus:border-neutral-950 focus:outline-none"
                />
              </label>
            </div>
          )}

          {paymentMode === 'QR' && (
            <div className="mt-4 flex flex-col items-center rounded-2xl bg-neutral-50 py-5">
              <SimulatedQR
                value={`upi://pay?pa=${encodeURIComponent(cartShop.upiId)}&pn=${encodeURIComponent(cartShop.name)}&am=${cartSubtotal.toFixed(2)}&cu=INR&tn=${encodeURIComponent('DukanGo-' + cartShop.name.slice(0, 12))}`}
                size={168}
                label={cartShop.upiId}
              />
              <p className="mt-3 text-center text-xs text-neutral-600 px-3">
                Direct Merchant QR locked to exact item bill:{' '}
                <strong className="font-mono text-neutral-950">₹{cartSubtotal.toFixed(2)}</strong>
              </p>
            </div>
          )}

          <div className="mt-4 border-t border-neutral-100 pt-4">
            {isPaymentConfirmed ? (
              <div className="dg-pop flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
                  <div>
                    <p className="text-sm font-bold">Paid (Prepaid)</p>
                    <p className="text-xs text-emerald-800">
                      {formatINR(total)} confirmed via {paymentMode}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPaymentConfirmed(false)}
                  className="text-xs font-semibold text-emerald-800 underline cursor-pointer"
                >
                  Change
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (paymentMode === 'UPI') {
                    const trimmed = upiId.trim();
                    if (trimmed.length < 5 || !trimmed.includes('@')) {
                      notify('Please enter a valid UPI ID (e.g. name@okaxis).', 'error');
                      return;
                    }
                  }
                  setIsPaymentConfirmed(true);
                }}
                className="flex min-h-[48px] w-full items-center justify-center rounded-2xl border-2 border-neutral-950 bg-white text-sm font-bold text-neutral-950 transition-all hover:bg-neutral-950 hover:text-white active:scale-[0.97] cursor-pointer"
              >
                {paymentMode === 'UPI'
                  ? `Confirm ${formatINR(total)} Paid via UPI`
                  : `Mark ${formatINR(total)} Paid via QR`}
              </button>
            )}
          </div>
        </div>

        <div className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
          <h3 className="text-base font-bold text-neutral-950">Bill Details</h3>
          <div className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between text-neutral-600">
              <span>Item Total</span>
              <span className="font-mono tabular-nums">{formatINR(cartSubtotal)}</span>
            </div>
            <div className="flex justify-between text-neutral-600">
              <span>Delivery Fee</span>
              <span className="font-mono tabular-nums">
                {deliveryFee === 0 ? 'FREE' : formatINR(deliveryFee)}
              </span>
            </div>
            {deliveryFee > 0 && (
              <p className="text-xs text-emerald-700">
                Add {formatINR(RIDER_PAY_CONFIG.DELIVERY_FEE_FREE_THRESHOLD - cartSubtotal)} more for free delivery
              </p>
            )}
            <div className="flex justify-between border-t border-neutral-200 pt-3 text-lg font-extrabold text-neutral-950">
              <span>Total Paid</span>
              <span className="font-mono tabular-nums">{formatINR(total)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={!isPaymentConfirmed || submitting || !cartShop.isOpen}
            className="mt-5 flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] text-sm font-bold text-white shadow-lg shadow-[#ff5a1f]/25 transition-all hover:brightness-105 active:scale-[0.97] disabled:from-neutral-200 disabled:to-neutral-200 disabled:text-neutral-500 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
          >
            {!cartShop.isOpen
              ? 'Shop Currently Closed'
              : submitting
                ? 'Placing Order...'
                : isPaymentConfirmed
                  ? `Place Prepaid Order · ${formatINR(total)}`
                  : 'Complete Prepaid Payment to Place Order'}
          </button>
          <p className="mt-2.5 text-center text-xs text-neutral-500">
            Instant 4-digit Pickup &amp; Delivery OTPs generated after payment
          </p>
        </div>
      </div>
    </form>
  );
};
