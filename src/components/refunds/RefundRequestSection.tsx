import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, RotateCcw, XCircle } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import {
  submitRefundRequest,
  subscribeMyRefundRequests,
} from '../../firebase/firestoreService';
import {
  DEFAULT_REFUND_PENDING_MESSAGE,
  OrderDoc,
  RefundRequestDoc,
  SupportUserRole,
} from '../../types/firebase';
import { formatINR } from '../../utils/format';

interface RefundRequestSectionProps {
  userId: string;
  userName: string;
  phone: string;
  role: SupportUserRole;
  order?: OrderDoc;
}

const REFUND_REASONS = [
  'Order Cancelled / Not Delivered',
  'Missing or Wrong Item',
  'Damaged / Quality Issue',
  'Duplicate Payment / Overcharged',
  'Other',
];

export const RefundRequestSection: React.FC<RefundRequestSectionProps> = ({
  userId,
  userName,
  phone,
  role,
  order,
}) => {
  const { notify } = useToast();
  const [requests, setRequests] = useState<RefundRequestDoc[]>([]);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(REFUND_REASONS[0]);
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState(() =>
    order ? String(order.totalAmount) : ''
  );
  const [orderIdInput, setOrderIdInput] = useState(() => order?.orderNumber || order?.id || '');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!userId) return;
    return subscribeMyRefundRequests(userId, setRequests);
  }, [userId]);

  useEffect(() => {
    if (order) {
      setOrderIdInput(order.orderNumber || order.id);
      setAmountInput(String(order.totalAmount));
    }
  }, [order]);

  const visibleRequests = order
    ? requests.filter((r) => r.orderId === order.id)
    : requests;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const cleanOrderId = order?.id || orderIdInput.trim();
    const cleanAmount = Math.max(0, Number(order ? order.totalAmount : amountInput) || 0);
    if (!cleanOrderId) {
      notify('Please enter your Order ID or Number.', 'error');
      return;
    }
    if (cleanAmount < 1) {
      notify('Please enter a valid refund amount.', 'error');
      return;
    }
    if (description.trim().length < 5) {
      notify('Please share a brief reason (at least 5 characters).', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await submitRefundRequest({
        orderId: cleanOrderId,
        orderNumber: order?.orderNumber || cleanOrderId,
        userId,
        userName,
        phone,
        role,
        amount: cleanAmount,
        reason,
        description: description.trim(),
      });
      setDescription('');
      setOpen(false);
      notify(DEFAULT_REFUND_PENDING_MESSAGE, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not submit refund request.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-3xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19] p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <RotateCcw className="h-4 w-4 text-orange-600 dark:text-orange-400" />
          <h3 className="text-sm font-bold text-neutral-950 dark:text-zinc-100">
            Refund Requests
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="min-h-[34px] rounded-xl border border-neutral-200 dark:border-white/15 px-3 text-xs font-bold text-neutral-800 dark:text-zinc-200 hover:bg-neutral-50 dark:hover:bg-white/10 cursor-pointer"
        >
          {open ? 'Close' : 'Request Refund'}
        </button>
      </div>

      {visibleRequests.length > 0 && (
        <div className="space-y-2">
          {visibleRequests.map((req) => (
            <div
              key={req.requestId}
              className="rounded-2xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0f1412] p-3 text-xs space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-neutral-900 dark:text-zinc-100">
                  {req.orderNumber || req.orderId} · {formatINR(req.amount)}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                    req.publicStatus === 'completed'
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                      : req.publicStatus === 'rejected'
                        ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                        : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {req.publicStatus === 'completed' ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : req.publicStatus === 'rejected' ? (
                    <XCircle className="h-3 w-3" />
                  ) : (
                    <Clock className="h-3 w-3" />
                  )}
                  {req.publicStatus}
                </span>
              </div>
              <p className="font-semibold text-neutral-800 dark:text-zinc-200">{req.reason}</p>
              <p className="text-neutral-600 dark:text-zinc-400 leading-relaxed">
                {req.publicNote || DEFAULT_REFUND_PENDING_MESSAGE}
              </p>
            </div>
          ))}
        </div>
      )}

      {open && (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 pt-1">
          {!order && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-neutral-600 dark:text-zinc-400">
                  Order ID / Reference *
                </span>
                <input
                  type="text"
                  required
                  value={orderIdInput}
                  onChange={(e) => setOrderIdInput(e.target.value)}
                  placeholder="DG-1024"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-3 text-sm text-neutral-950 dark:text-zinc-100"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-neutral-600 dark:text-zinc-400">
                  Amount (₹) *
                </span>
                <input
                  type="number"
                  min={1}
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="250"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-3 font-mono text-sm text-neutral-950 dark:text-zinc-100"
                />
              </label>
            </div>
          )}
          <label className="block">
            <span className="text-xs font-medium text-neutral-600 dark:text-zinc-400">
              Refund Reason *
            </span>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-3 text-sm text-neutral-950 dark:text-zinc-100"
            >
              {REFUND_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-neutral-600 dark:text-zinc-400">
              Details *
            </span>
            <textarea
              rows={3}
              required
              minLength={5}
              maxLength={800}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain the issue clearly so our review team can verify it..."
              className="mt-1 w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#0f1412] px-3 py-2 text-sm text-neutral-950 dark:text-zinc-100"
            />
          </label>
          <p className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-700/50 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200">
            {DEFAULT_REFUND_PENDING_MESSAGE}
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[42px] w-full rounded-xl bg-neutral-950 dark:bg-orange-600 text-xs font-bold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Submitting Request...' : 'Submit Refund Request'}
          </button>
        </form>
      )}
    </div>
  );
};
