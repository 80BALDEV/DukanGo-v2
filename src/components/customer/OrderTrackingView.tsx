import React, { useState } from 'react';
import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  LifeBuoy,
  Phone,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Store,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { cancelOrderByCustomer, createSupportTicket } from '../../firebase/firestoreService';
import { OrderStatus, RateCardConfig } from '../../types/domain';
import { CustomerProfileDoc, OrderDoc, ShopDoc, SupportTicketDoc } from '../../types/firebase';
import { formatINR, formatTime } from '../../utils/format';
import { LiveRouteMap } from '../LiveRouteMap';
import { SimulatedQR } from '../SimulatedQR';

const STATUS_STEPS: { status: OrderStatus; label: string; desc: string }[] = [
  { status: 'PLACED', label: 'Placed & Paid', desc: 'Prepaid & sent to shopkeeper' },
  { status: 'ACCEPTED', label: 'Shop Accepted', desc: 'Packing your items' },
  { status: 'RIDER_ASSIGNED', label: 'Rider Assigned', desc: 'Heading to shop' },
  { status: 'PICKED_UP', label: 'Picked Up', desc: 'On the way to you' },
  { status: 'DELIVERED', label: 'Delivered', desc: 'Verified with OTP' },
];

const statusRank = (status: OrderStatus) => {
  const idx = STATUS_STEPS.findIndex((s) => s.status === status);
  return idx === -1 ? -1 : idx;
};

interface OrderTrackingViewProps {
  order: OrderDoc;
  rateCard: RateCardConfig;
  onSelectOrder: (id: string) => void;
  allOrders: OrderDoc[];
  shops?: ShopDoc[];
  profile?: CustomerProfileDoc;
  supportTickets?: SupportTicketDoc[];
}

const SUPPORT_CATEGORIES: SupportTicketDoc['category'][] = [
  'Late Delivery',
  'Missing / Wrong Item',
  'Payment / Refund',
  'OTP / Handover',
  'Other',
];

export const OrderTrackingView: React.FC<OrderTrackingViewProps> = ({
  order,
  rateCard,
  onSelectOrder,
  allOrders,
  shops = [],
  profile,
  supportTickets = [],
}) => {
  const { notify } = useToast();
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportCategory, setSupportCategory] = useState<SupportTicketDoc['category']>('Late Delivery');
  const [supportMessage, setSupportMessage] = useState('');
  const [submittingSupport, setSubmittingSupport] = useState(false);

  const orderTickets = supportTickets.filter((t) => t.orderId === order.id);

  const matchedShop = shops.find((s) => s.id === order.shopId);
  const shopUpiId = matchedShop?.upiId || '';
  const exactShopAmount = Number(order.subtotal || 0).toFixed(2);
  const shopUpiUri = shopUpiId
    ? `upi://pay?pa=${encodeURIComponent(shopUpiId)}&pn=${encodeURIComponent(order.shopName)}&am=${exactShopAmount}&cu=INR&tn=${encodeURIComponent(order.orderNumber)}`
    : '';
  const riderDistanceKm = order.earningsBreakdown?.totalDistanceKm ?? order.distanceKm;

  const currentRank = statusRank(order.status);
  const isRejected = order.status === 'REJECTED';
  const isCancelled = order.status === 'CANCELLED_BY_CUSTOMER';
  const isReturning = order.status === 'RETURNING_TO_SHOP';
  const isReturned = order.status === 'RETURNED_TO_SHOP';
  const isClosed =
    isRejected || isCancelled || isReturning || isReturned || order.status === 'DELIVERED';
  const canCustomerCancel = !isClosed;

  const handleConfirmCancel = async () => {
    setCancelling(true);
    try {
      const outcome = await cancelOrderByCustomer(order, rateCard);
      setConfirmingCancel(false);
      if (outcome === 'returning') {
        notify('Order cancelled after pickup — rider alerted to return to shop.', 'info');
      } else {
        notify('Order cancelled.', 'info');
      }
    } catch {
      notify('Could not cancel order right now.', 'error');
    } finally {
      setCancelling(false);
    }
  };

  const handleSubmitSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingSupport || supportMessage.trim().length < 5) {
      notify('Please describe your issue (at least 5 characters).', 'error');
      return;
    }
    setSubmittingSupport(true);
    try {
      await createSupportTicket({
        order,
        customerId: profile?.uid || order.customerId,
        customerName: profile?.name || order.customerName,
        customerPhone: profile?.phone || order.customerPhone,
        category: supportCategory,
        message: supportMessage.trim(),
      });
      setSupportMessage('');
      setSupportOpen(false);
      notify('Support ticket submitted! Admin team will respond shortly.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not submit ticket.', 'error');
    } finally {
      setSubmittingSupport(false);
    }
  };

  return (
    <div className="dg-fade-up space-y-6 pb-8">
      {allOrders.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {allOrders.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => {
                setConfirmingCancel(false);
                onSelectOrder(o.id);
              }}
              className={`min-h-[40px] rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                o.id === order.id
                  ? 'bg-neutral-950 text-white'
                  : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              {o.orderNumber} · {o.shopName.split(' ')[0]}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <div>
            <p className="font-mono text-xs font-semibold text-neutral-500">
              {order.orderNumber} · {formatTime(order.createdAt || order.timeline[0]?.timestamp)}
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-neutral-950">
              {isRejected
                ? 'Order Rejected by Shop'
                : isCancelled
                  ? 'Order Cancelled'
                  : isReturning
                    ? 'Cancelled — Rider Returning to Shop'
                    : isReturned
                      ? 'Order Returned to Shop'
                      : order.status === 'DELIVERED'
                        ? 'Delivered Successfully'
                        : order.status === 'PICKED_UP'
                          ? 'Out for Delivery'
                          : order.status === 'RIDER_ASSIGNED'
                            ? 'Rider Heading to Shop'
                            : order.status === 'ACCEPTED'
                              ? `Preparing · Ready in ${order.prepTimeMinutes || 15} min`
                              : 'Waiting for Shop Acceptance'}
            </h2>
            <p className="mt-1 text-sm text-neutral-600">
              {order.shopName} · {order.items.reduce((s, i) => s + i.quantity, 0)} items ·{' '}
              <span className="font-semibold text-neutral-900 tabular-nums">
                {formatINR(order.totalAmount)}
              </span>{' '}
              ·{' '}
              <span className="font-semibold text-emerald-700">
                Paid (Prepaid) via {order.paymentMode}
              </span>
            </p>
          </div>

          {!isClosed && (
            <div className="dg-slide-up rounded-3xl bg-neutral-950 p-5 text-white shadow-xl shadow-neutral-950/15 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-orange-400">
                    <KeyRound className="h-4 w-4" />
                    <span className="text-xs font-semibold tracking-wide">Delivery OTP (Drop OTP)</span>
                  </div>
                  <p className="text-sm text-neutral-300">
                    Share this 4-digit code with the rider when your order arrives. Rider distance &amp; fare will unlock instantly after Drop OTP.
                  </p>
                </div>
                <div
                  className="flex items-center justify-center gap-1.5 sm:gap-2 rounded-2xl bg-white/10 px-3 sm:px-5 py-3 backdrop-blur-md"
                  aria-label={`Delivery OTP is ${order.deliveryOtp}`}
                >
                  {order.deliveryOtp.split('').map((digit, idx) => (
                    <span
                      key={idx}
                      className="dg-pop inline-flex h-11 w-10 sm:h-12 sm:w-11 items-center justify-center rounded-xl bg-white font-mono text-xl sm:text-2xl font-bold text-neutral-950 shadow-sm tabular-nums"
                    >
                      {digit}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Pre-Pickup Payment Rules Notice (PLACED / ACCEPTED / RIDER_ASSIGNED) */}
          {(order.status === 'PLACED' ||
            order.status === 'ACCEPTED' ||
            order.status === 'RIDER_ASSIGNED') && (
            <div className="rounded-3xl border border-amber-300 bg-amber-50 p-5 text-amber-950 space-y-2">
              <div className="flex items-center gap-2">
                <QrCode className="h-5 w-5 shrink-0 text-amber-700" />
                <p className="text-sm font-extrabold">Payment Notice (Pickup OTP &amp; Drop OTP)</p>
              </div>
              <p className="text-xs leading-relaxed text-amber-900">
                1. <strong>Shop Bill ({formatINR(order.subtotal)})</strong> aapko{' '}
                <strong>Pickup OTP lagne ke baad</strong> yahi app par exact-amount Merchant UPI QR
                se seedha <strong>{order.shopName}</strong> ko pay karna hoga (amount locked rahega —
                sirf {formatINR(order.subtotal)}).
              </p>
              <p className="text-xs leading-relaxed text-amber-900">
                2. <strong>Rider ka delivery charge</strong> alag se aapko hi dena hoga. Rider kitne
                km distance se aaya hai aur kitna fare bana, yeh <strong>Drop OTP</strong> dene ke
                baad screen par show hoga.
              </p>
            </div>
          )}

          {/* Exact-Amount Shop Merchant UPI QR — UNLOCKS INSTANTLY AFTER PICKUP OTP (PICKED_UP) */}
          {order.status === 'PICKED_UP' && (
            <div className="dg-slide-up rounded-3xl border-2 border-emerald-400 bg-emerald-50 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    Pickup OTP Verified — Pay Shop Bill Now
                  </p>
                  <h3 className="text-lg font-extrabold text-neutral-950">
                    Direct Merchant QR · Locked {formatINR(order.subtotal)}
                  </h3>
                  <p className="text-xs text-emerald-900">
                    Amount seedha <strong>{order.shopName}</strong> ke UPI account par jayega. QR
                    sirf exact <strong>₹{exactShopAmount}</strong> accept karega.
                  </p>
                </div>
                <span className="rounded-xl bg-emerald-700 px-3 py-1 font-mono text-sm font-extrabold text-white tabular-nums">
                  {formatINR(order.subtotal)}
                </span>
              </div>

              {shopUpiUri ? (
                <div className="flex flex-col items-center gap-3 pt-1">
                  <SimulatedQR value={shopUpiUri} size={184} label={shopUpiId} />
                  <a
                    href={shopUpiUri}
                    className="inline-flex min-h-[46px] w-full max-w-xs items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 text-sm font-bold text-white shadow-lg shadow-emerald-700/20 hover:bg-emerald-800 transition"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Open UPI App · Pay {formatINR(order.subtotal)}
                  </a>
                </div>
              ) : (
                <p className="rounded-xl bg-white p-3 text-center text-xs font-semibold text-neutral-600">
                  Loading shop merchant UPI QR...
                </p>
              )}

              <p className="rounded-xl border border-amber-300/70 bg-amber-50 px-3.5 py-2.5 text-[11px] font-semibold text-amber-900">
                Note: Yeh QR sirf saman ka bill ({formatINR(order.subtotal)}) hai. Rider ka distance
                delivery charge Drop OTP verify hone ke baad alag se show hoga.
              </p>
            </div>
          )}

          {/* Post-Drop OTP Rider Distance & Fare Breakdown (DELIVERED) */}
          {order.status === 'DELIVERED' && (
            <div className="dg-slide-up rounded-3xl border-2 border-neutral-950 bg-neutral-950 p-5 sm:p-6 text-white shadow-xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-orange-400">
                  <Bike className="h-5 w-5" />
                  <span className="text-xs font-extrabold tracking-wide">
                    Drop OTP Verified · Rider Distance &amp; Charge
                  </span>
                </div>
                <span className="rounded-xl bg-white/15 px-3 py-1 font-mono text-xs font-bold text-white tabular-nums">
                  {riderDistanceKm} km
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-white/10 p-4 text-xs">
                <div>
                  <p className="text-neutral-300">Rider Distance</p>
                  <p className="mt-0.5 font-mono text-lg font-extrabold text-white tabular-nums">
                    {riderDistanceKm} km
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-neutral-300">Rider Charge Payable</p>
                  <p className="mt-0.5 font-mono text-lg font-extrabold text-orange-400 tabular-nums">
                    {formatINR(order.riderEarning)}
                  </p>
                </div>
              </div>
              {order.earningsBreakdown && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-300 font-mono tabular-nums">
                  <span>Base: {formatINR(order.earningsBreakdown.basePay)}</span>
                  <span>
                    Extra ({order.earningsBreakdown.extraDistanceKm} km):{' '}
                    {formatINR(order.earningsBreakdown.distancePay)}
                  </span>
                  <span>Shop Bill: {formatINR(order.subtotal)}</span>
                </div>
              )}
              <p className="text-[11px] text-neutral-300">
                Shop bill ({formatINR(order.subtotal)}) seedha {order.shopName} ko diya jata hai.
                Rider distance charge ({formatINR(order.riderEarning)}) alag se {order.riderName || 'Rider'} ka fare hai.
              </p>
            </div>
          )}

          {isRejected && (
            <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-900">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
              <div>
                <p className="text-sm font-bold">This order could not be accepted</p>
                <p className="mt-0.5 text-sm text-rose-800">
                  {order.rejectedReason || 'Items were unavailable at the shop.'}
                </p>
              </div>
            </div>
          )}

          {isCancelled && (
            <div className="flex items-start gap-3 rounded-2xl border border-neutral-300 bg-neutral-100 p-4 text-neutral-900">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-neutral-700" />
              <div>
                <p className="text-sm font-bold">Order cancelled by customer</p>
                <p className="mt-0.5 text-sm text-neutral-600">
                  Cancelled before pickup. Your prepaid amount will be refunded to your{' '}
                  {order.paymentMode} source.
                </p>
              </div>
            </div>
          )}

          {isReturning && (
            <div className="flex items-start gap-3 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-rose-950">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
              <div className="space-y-1">
                <p className="text-sm font-bold">Rider is returning your order to the shop</p>
                <p className="text-xs text-rose-800">
                  Because the order was already picked up, our rider has been alerted to return it
                  to {order.shopName} using a 4-digit Return OTP.
                </p>
              </div>
            </div>
          )}

          {isReturned && (
            <div className="flex items-start gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-neutral-900">
              <RotateCcw className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <div>
                <p className="text-sm font-bold">Package returned to {order.shopName}</p>
                <p className="text-xs text-neutral-600">
                  Shopkeeper verified the Return OTP and received the cancelled order.
                </p>
              </div>
            </div>
          )}

          {!isRejected && !isCancelled && <LiveRouteMap order={order} />}

          {order.riderName && (
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-neutral-200 bg-white p-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-700">
                  <Bike className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-neutral-950 truncate">{order.riderName}</p>
                  <p className="text-xs text-neutral-600 truncate">{order.riderVehicle}</p>
                </div>
              </div>
              {order.riderPhone && (
                <a
                  href={`tel:${order.riderPhone}`}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-neutral-200 px-3.5 text-xs font-semibold text-neutral-900 hover:bg-neutral-50 shrink-0"
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>Call</span>
                </a>
              )}
            </div>
          )}
        </div>

        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
            <h3 className="text-base font-bold text-neutral-950">Order Status</h3>
            <ol className="mt-5 space-y-5">
              {STATUS_STEPS.map((step, idx) => {
                const isDone =
                  !isRejected && !isCancelled && !isReturning && !isReturned && currentRank >= idx;
                const isCurrent =
                  !isRejected && !isCancelled && !isReturning && !isReturned && currentRank === idx;
                const evt = order.timeline.find((t) => t.status === step.status);

                return (
                  <li key={step.status} className="relative flex items-start gap-3.5">
                    {idx < STATUS_STEPS.length - 1 && (
                      <span
                        aria-hidden="true"
                        className={`absolute top-7 left-[13px] h-[calc(100%+4px)] w-0.5 ${
                          isDone && currentRank > idx ? 'bg-neutral-950' : 'bg-neutral-200'
                        }`}
                      />
                    )}
                    <div
                      className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                        isDone
                          ? isCurrent && order.status !== 'DELIVERED'
                            ? 'dg-pulse-ring dg-pulse-orange bg-gradient-to-br from-[#ff7a3d] to-[#ff5a1f] text-white'
                            : 'bg-neutral-950 text-white'
                          : 'bg-neutral-100 text-neutral-400'
                      }`}
                    >
                      {idx === 0 && <Clock className="h-3.5 w-3.5" />}
                      {idx === 1 && <Store className="h-3.5 w-3.5" />}
                      {idx === 2 && <UserCheck className="h-3.5 w-3.5" />}
                      {idx === 3 && <ShieldCheck className="h-3.5 w-3.5" />}
                      {idx === 4 && <CheckCircle2 className="h-3.5 w-3.5" />}
                    </div>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <p
                          className={`text-sm font-bold ${
                            isDone ? 'text-neutral-950' : 'text-neutral-400'
                          }`}
                        >
                          {step.label}
                        </p>
                        {evt && (
                          <span className="font-mono text-[11px] text-neutral-500 tabular-nums shrink-0">
                            {formatTime(evt.timestamp)}
                          </span>
                        )}
                      </div>
                      <p className={`text-xs ${isDone ? 'text-neutral-600' : 'text-neutral-400'}`}>
                        {evt?.note || step.desc}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>

            {canCustomerCancel && (
              <div className="mt-5 border-t border-neutral-100 pt-4">
                {!confirmingCancel ? (
                  <button
                    type="button"
                    onClick={() => setConfirmingCancel(true)}
                    className="min-h-[42px] w-full rounded-xl border border-rose-200 bg-white text-xs font-bold text-rose-700 transition-all hover:bg-rose-50 active:scale-[0.97] cursor-pointer"
                  >
                    Cancel Order
                  </button>
                ) : (
                  <div className="dg-slide-up rounded-2xl border border-rose-200 bg-white/95 backdrop-blur-md p-3.5 shadow-xl space-y-2.5">
                    <p className="text-xs font-semibold text-rose-900">
                      {order.status === 'PICKED_UP'
                        ? 'Rider has already picked up your order! Cancelling now will trigger a return trip back to the shop with a Return OTP.'
                        : 'Are you sure you want to cancel this prepaid order?'}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmingCancel(false)}
                        className="min-h-[38px] rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-neutral-800 transition-all hover:border-neutral-950 active:scale-[0.97] cursor-pointer"
                      >
                        Keep Order
                      </button>
                      <button
                        type="button"
                        disabled={cancelling}
                        onClick={() => void handleConfirmCancel()}
                        className="min-h-[38px] rounded-xl bg-rose-700 text-xs font-bold text-white transition-all hover:bg-rose-800 active:scale-[0.97] disabled:bg-rose-300 cursor-pointer"
                      >
                        {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
            <h3 className="text-base font-bold text-neutral-950">Order Summary</h3>
            <ul className="mt-3 divide-y divide-neutral-100">
              {order.items.map((item) => (
                <li
                  key={item.productId}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <span className="text-neutral-800">
                    <span className="font-mono font-semibold text-neutral-950">
                      {item.quantity}×
                    </span>{' '}
                    {item.name}
                    <span className="text-neutral-500"> ({item.unit})</span>
                  </span>
                  <span className="font-mono font-medium text-neutral-900 tabular-nums shrink-0">
                    {formatINR(item.price * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-3 space-y-1.5 border-t border-neutral-200 pt-3 text-sm">
              <div className="flex justify-between text-neutral-700">
                <span>Item Subtotal</span>
                <span className="font-mono font-semibold tabular-nums">{formatINR(order.subtotal)}</span>
              </div>
              {Boolean(order.shopDiscount) && (order.shopDiscount || 0) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Shop Discount</span>
                  <span className="font-mono tabular-nums">−{formatINR(order.shopDiscount || 0)}</span>
                </div>
              )}
              {Boolean(order.couponDiscount) && (order.couponDiscount || 0) > 0 && (
                <div className="flex justify-between font-semibold text-emerald-700">
                  <span>Coupon {order.couponCode ? `(${order.couponCode})` : ''}</span>
                  <span className="font-mono tabular-nums">−{formatINR(order.couponDiscount || 0)}</span>
                </div>
              )}
              <div className="flex justify-between text-neutral-600">
                <span>Delivery Fee ({order.distanceKm} km)</span>
                <span className="font-mono tabular-nums">
                  {order.deliveryFee === 0 ? 'FREE' : formatINR(order.deliveryFee)}
                </span>
              </div>
              {typeof order.platformFee === 'number' && (
                <div className="flex justify-between text-neutral-600">
                  <span>Platform Fee</span>
                  <span className="font-mono tabular-nums">{formatINR(order.platformFee)}</span>
                </div>
              )}
              {typeof order.handlingFee === 'number' && (
                <div className="flex justify-between text-neutral-600">
                  <span>Handling Fee</span>
                  <span className="font-mono tabular-nums">{formatINR(order.handlingFee)}</span>
                </div>
              )}
              {Boolean(order.rainSurge) && (order.rainSurge || 0) > 0 && (
                <div className="flex justify-between text-sky-700 font-semibold">
                  <span>Rain Surge</span>
                  <span className="font-mono tabular-nums">{formatINR(order.rainSurge || 0)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-neutral-100 pt-2 text-base font-bold text-neutral-950">
                <span>
                  {order.paymentMode === 'COD' ? 'Total Payable (COD)' : 'Total Paid'}
                </span>
                <span className="font-mono tabular-nums">{formatINR(order.totalAmount)}</span>
              </div>
            </div>
          </div>

          {/* Help / Issue with Order Support Card */}
          <div className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <LifeBuoy className="h-4 w-4 text-orange-600" />
                <h3 className="text-sm font-bold text-neutral-950">Help / Issue with Order</h3>
              </div>
              <button
                type="button"
                onClick={() => setSupportOpen((v) => !v)}
                className="min-h-[34px] rounded-xl border border-neutral-200 px-3 text-xs font-bold text-neutral-800 hover:bg-neutral-50 cursor-pointer"
              >
                {supportOpen ? 'Close' : 'Report Issue'}
              </button>
            </div>

            {orderTickets.length > 0 && (
              <div className="space-y-2">
                {orderTickets.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-2xl border border-neutral-200 bg-neutral-50 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-neutral-900">{t.category}</span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          t.status === 'RESOLVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : t.status === 'IN_PROGRESS'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-orange-100 text-orange-800'
                        }`}
                      >
                        {t.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-neutral-600">{t.message}</p>
                    {t.resolutionNote && (
                      <p className="font-semibold text-emerald-800">
                        Admin reply: {t.resolutionNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {supportOpen && (
              <form onSubmit={handleSubmitSupport} className="space-y-3 pt-1">
                <label className="block">
                  <span className="text-xs font-medium text-neutral-600">Issue Type</span>
                  <select
                    value={supportCategory}
                    onChange={(e) =>
                      setSupportCategory(e.target.value as SupportTicketDoc['category'])
                    }
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm focus:border-neutral-950 focus:outline-none"
                  >
                    {SUPPORT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-neutral-600">Describe the issue</span>
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    maxLength={600}
                    value={supportMessage}
                    onChange={(e) => setSupportMessage(e.target.value)}
                    placeholder="Share details so DukanGo support can help fast..."
                    className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-950 focus:outline-none"
                  />
                </label>
                <button
                  type="submit"
                  disabled={submittingSupport}
                  className="min-h-[44px] w-full rounded-xl bg-neutral-950 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-60 cursor-pointer"
                >
                  {submittingSupport ? 'Submitting...' : 'Submit Support Ticket'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
