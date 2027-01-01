import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ChevronLeft,
  Clock,
  LifeBuoy,
  MessageSquare,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import {
  createSupportTicket,
  markSupportTicketRead,
  sendSupportTicketMessage,
  subscribeMySupportTickets,
  subscribeSupportTicketMessages,
} from '../../firebase/firestoreService';
import {
  OrderDoc,
  SupportTicketDoc,
  SupportTicketMessageDoc,
  SupportUserRole,
} from '../../types/firebase';
import { formatTime } from '../../utils/format';

interface HelpChatbotPanelProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  userName: string;
  userPhone?: string;
  role: SupportUserRole;
  initialOrder?: OrderDoc | null;
  initialOrderNumber?: string;
}

type BotCategory =
  | 'Payment Issue'
  | 'Order Issue'
  | 'App Not Working'
  | 'Account/KYC'
  | 'Other';

const BOT_CATEGORIES: { id: BotCategory; label: string; hint: string }[] = [
  { id: 'Payment Issue', label: 'Payment Issue', hint: 'UPI / Razorpay / Refund / COD' },
  { id: 'Order Issue', label: 'Order Issue', hint: 'Delay, OTP, missing or wrong item' },
  { id: 'App Not Working', label: 'App Not Working', hint: 'GPS, loading or screen issue' },
  { id: 'Account/KYC', label: 'Account/KYC', hint: 'Approval, documents, bank or ID' },
  { id: 'Other', label: 'Other', hint: 'Anything else' },
];

function getInstantAnswer(category: BotCategory, role: SupportUserRole): string {
  if (category === 'Payment Issue') {
    if (role === 'rider') {
      return 'Razorpay wallet top-ups reflect automatically after verification. For COD cash deposits, submit your UTR under Pocket → Deposit Cash — Admin approves deposits silently within working hours. If money was deducted without credit, raise a ticket with your payment ID.';
    }
    if (role === 'shopkeeper') {
      return 'Shop payouts are settled weekly to your verified bank/UPI account. Customer direct QR bills unlock right after Pickup OTP verification. For any mismatch or delayed settlement, raise a ticket with the order number.';
    }
    return 'Online Razorpay payments are verified instantly. If money was debited and your order was not placed, bank auto-refunds within 3–5 business days. For COD, pay the exact bill shown in-app. Still stuck? Raise a support ticket below.';
  }
  if (category === 'Order Issue') {
    if (role === 'rider') {
      return 'Use the Pickup OTP from the shopkeeper and Drop OTP from the customer to complete orders safely. For cancelled orders after pickup, follow the Return OTP screen to hand the item back to the shop. Need help right now? Raise a ticket linked to this order.';
    }
    if (role === 'shopkeeper') {
      return 'Mark orders ready with accurate prep time so nearby riders get auto-matched quickly. Always verify the 4-digit Pickup OTP before handing over the bag. Raise a ticket below if a rider is delayed or an order has an issue.';
    }
    return 'Track live status under Orders. Share the 4-digit Drop OTP only when the rider hands over your items. If items are missing, wrong, or very late, raise a ticket below with your order number and our team will reply live.';
  }
  if (category === 'App Not Working') {
    return 'Try these quick fixes:\n1. Check mobile data / Wi-Fi connection.\n2. Ensure Location (GPS) permission is Allowed for DukanGo.\n3. Close and reopen the app (or refresh browser).\nIf the issue continues, raise a ticket below with your phone model.';
  }
  if (category === 'Account/KYC') {
    if (role === 'rider') {
      return 'Upload clear photos of Aadhaar, PAN, Driving Licence, and Vehicle RC in KYC. Admin reviews applications from the Approvals Center. If your KYC is pending or rejected, raise a ticket below for fast re-check.';
    }
    if (role === 'shopkeeper') {
      return 'Complete your Shop KYC with a clear storefront banner, owner ID, and FSSAI / Drug License (if applicable). Admin approves stores quickly from the Approvals Center. Raise a ticket if you need to update store location or bank details.';
    }
    return 'Update your name, saved address, or selfie anytime in Profile. Your Unique DukanGo ID (DG-C-XXXX) stays permanently linked to your account. Raise a ticket below if you need help updating your phone or email.';
  }
  return 'Tell us what you need help with! Our instant assistant can guide you on common topics, or raise a support ticket below to chat directly with the DukanGo Admin team.';
}

type ViewMode = 'chat' | 'ticket_form' | 'tickets' | 'ticket_thread';

interface BotMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
}

export const HelpChatbotPanel: React.FC<HelpChatbotPanelProps> = ({
  open,
  onClose,
  userId,
  userName,
  userPhone,
  role,
  initialOrder,
  initialOrderNumber,
}) => {
  const { notify } = useToast();
  const [view, setView] = useState<ViewMode>('chat');
  const [botMessages, setBotMessages] = useState<BotMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Hi! I am the DukanGo Instant Help Assistant (₹0 instant support). Tap a topic below for an immediate answer, or raise a ticket to chat live with our support team.',
    },
  ]);
  const [selectedCategory, setSelectedCategory] = useState<BotCategory>(
    initialOrder ? 'Order Issue' : 'Payment Issue'
  );
  const [orderRefInput, setOrderRefInput] = useState(
    initialOrder?.orderNumber || initialOrderNumber || ''
  );
  const [ticketMessage, setTicketMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [tickets, setTickets] = useState<SupportTicketDoc[]>([]);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [threadMessages, setThreadMessages] = useState<SupportTicketMessageDoc[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !userId) return;
    if (initialOrder) {
      setSelectedCategory('Order Issue');
      setOrderRefInput(initialOrder.orderNumber);
    } else if (initialOrderNumber) {
      setOrderRefInput(initialOrderNumber);
    }
    const unsub = subscribeMySupportTickets(userId, setTickets);
    return () => unsub();
  }, [open, userId, initialOrder, initialOrderNumber]);

  const activeTicket = useMemo(
    () => tickets.find((t) => t.id === activeTicketId) || null,
    [tickets, activeTicketId]
  );

  const unreadCount = useMemo(
    () => tickets.filter((t) => t.unreadByUser).length,
    [tickets]
  );

  useEffect(() => {
    if (!open || view !== 'ticket_thread' || !activeTicketId) {
      setThreadMessages([]);
      return;
    }
    const unsub = subscribeSupportTicketMessages(activeTicketId, setThreadMessages);
    void markSupportTicketRead(activeTicketId, 'user');
    return () => unsub();
  }, [open, view, activeTicketId]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [botMessages.length, threadMessages.length, view]);

  if (!open) return null;

  const handleBotQuickPick = (cat: BotCategory) => {
    setSelectedCategory(cat);
    const answer = getInstantAnswer(cat, role);
    setBotMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, sender: 'user', text: cat },
      { id: `b_${Date.now() + 1}`, sender: 'bot', text: answer },
    ]);
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || ticketMessage.trim().length < 5) {
      notify('Please describe your issue (at least 5 characters).', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const created = await createSupportTicket({
        order: initialOrder || null,
        customerId: userId,
        customerName: userName || 'DukanGo User',
        customerPhone: userPhone || '',
        role,
        orderNumberOverride: orderRefInput.trim() || 'GENERAL',
        category: selectedCategory,
        message: ticketMessage.trim(),
      });
      setTicketMessage('');
      notify('Support ticket created! Chat live with Admin below.', 'success');
      if (created?.id) {
        setActiveTicketId(created.id);
        setView('ticket_thread');
      } else {
        setView('tickets');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not create ticket.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicketId || !replyText.trim() || sendingReply) return;
    setSendingReply(true);
    const text = replyText.trim();
    setReplyText('');
    try {
      await sendSupportTicketMessage({
        ticketId: activeTicketId,
        senderId: userId,
        senderName: userName || 'User',
        senderRole: role,
        text,
      });
    } catch {
      setReplyText(text);
      notify('Could not send message. Try again.', 'error');
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="DukanGo Help & Support"
    >
      <div className="flex w-full sm:max-w-lg max-h-[92vh] sm:max-h-[680px] flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#0d1117] text-neutral-950 dark:text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-neutral-200 dark:border-white/10 px-4 py-3.5 bg-neutral-50/80 dark:bg-white/[0.03]">
          <div className="flex items-center gap-2.5 min-w-0">
            {view !== 'chat' && (
              <button
                type="button"
                onClick={() => setView(view === 'ticket_thread' ? 'tickets' : 'chat')}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-neutral-200 dark:border-white/10 hover:bg-neutral-100 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Back"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff6a45] to-[#e03e1a] text-white shadow-md">
              <LifeBuoy className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-extrabold">
                {view === 'ticket_thread' && activeTicket
                  ? activeTicket.category
                  : view === 'ticket_form'
                    ? 'Raise Support Ticket'
                    : view === 'tickets'
                      ? 'My Support Tickets'
                      : 'Help & Instant Support'}
              </h2>
              <p className="truncate text-[11px] text-neutral-500 dark:text-zinc-400">
                {view === 'ticket_thread' && activeTicket
                  ? `${activeTicket.orderNumber} · ${activeTicket.status.replace('_', ' ')}`
                  : 'Instant answers & live Admin ticket chat'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-neutral-200 dark:border-white/10 hover:bg-neutral-100 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Close help"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher Tabs (chat / tickets) */}
        {(view === 'chat' || view === 'tickets') && (
          <div className="grid grid-cols-2 gap-1.5 border-b border-neutral-200 dark:border-white/10 p-2 bg-white dark:bg-[#0d1117]">
            <button
              type="button"
              onClick={() => setView('chat')}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                view === 'chat'
                  ? 'bg-neutral-950 dark:bg-[#ff5a36] text-white'
                  : 'text-neutral-600 dark:text-zinc-400 hover:bg-neutral-100 dark:hover:bg-white/5'
              }`}
            >
              <Bot className="h-3.5 w-3.5" /> Instant Help
            </button>
            <button
              type="button"
              onClick={() => setView('tickets')}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                view === 'tickets'
                  ? 'bg-neutral-950 dark:bg-[#ff5a36] text-white'
                  : 'text-neutral-600 dark:text-zinc-400 hover:bg-neutral-100 dark:hover:bg-white/5'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" /> My Tickets ({tickets.length})
              {unreadCount > 0 && (
                <span className="ml-0.5 rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {view === 'chat' && (
            <>
              <div className="space-y-2.5">
                {botMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                        msg.sender === 'user'
                          ? 'bg-neutral-950 dark:bg-[#ff5a36] text-white font-semibold'
                          : 'bg-neutral-100 dark:bg-white/[0.06] border border-neutral-200/70 dark:border-white/10 text-neutral-800 dark:text-zinc-200'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 space-y-2">
                <p className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-zinc-400">
                  <Sparkles className="h-3 w-3 text-[#ff5a36]" /> Quick Help Topics
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {BOT_CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleBotQuickPick(c.id)}
                      className="flex flex-col items-start rounded-2xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.04] px-3.5 py-2.5 text-left transition hover:border-[#ff5a36] hover:bg-orange-50/50 dark:hover:bg-[#ff5a36]/10 cursor-pointer"
                    >
                      <span className="text-xs font-extrabold text-neutral-900 dark:text-white">
                        {c.label}
                      </span>
                      <span className="text-[10px] text-neutral-500 dark:text-zinc-400">
                        {c.hint}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              <div ref={scrollEndRef} />
            </>
          )}

          {view === 'ticket_form' && (
            <form id="dg-support-ticket-form" onSubmit={handleCreateTicket} className="space-y-3.5">
              <label className="block">
                <span className="text-xs font-bold text-neutral-700 dark:text-zinc-300">
                  Category
                </span>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value as BotCategory)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#141923] px-3 text-sm text-neutral-950 dark:text-white focus:border-[#ff5a36] focus:outline-none"
                >
                  {BOT_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-bold text-neutral-700 dark:text-zinc-300">
                  Order Number (Optional)
                </span>
                <input
                  type="text"
                  maxLength={40}
                  value={orderRefInput}
                  onChange={(e) => setOrderRefInput(e.target.value)}
                  placeholder="e.g. DG-4821"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#141923] px-3 font-mono text-sm text-neutral-950 dark:text-white focus:border-[#ff5a36] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold text-neutral-700 dark:text-zinc-300">
                  Describe Your Issue
                </span>
                <textarea
                  rows={4}
                  required
                  minLength={5}
                  maxLength={600}
                  value={ticketMessage}
                  onChange={(e) => setTicketMessage(e.target.value)}
                  placeholder="Share clear details (payment ID, item name, or what happened)..."
                  className="mt-1 w-full rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#141923] px-3 py-2.5 text-sm text-neutral-950 dark:text-white focus:border-[#ff5a36] focus:outline-none"
                />
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[46px] w-full rounded-2xl bg-gradient-to-r from-[#ff6a45] to-[#e03e1a] text-sm font-extrabold text-white shadow-lg disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Submitting Ticket...' : 'Raise Support Ticket'}
              </button>
            </form>
          )}

          {view === 'tickets' && (
            <div className="space-y-2.5">
              {tickets.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-neutral-200 dark:border-white/10 py-12 text-center">
                  <MessageSquare className="mx-auto h-8 w-8 text-neutral-400" />
                  <p className="mt-2 text-sm font-bold">No tickets raised yet</p>
                  <p className="mt-1 text-xs text-neutral-500 dark:text-zinc-400">
                    Need live Admin help? Tap &quot;Raise Support Ticket&quot; below.
                  </p>
                </div>
              ) : (
                tickets.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setActiveTicketId(t.id);
                      setView('ticket_thread');
                    }}
                    className="w-full rounded-2xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.04] p-3.5 text-left transition hover:border-[#ff5a36] cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-[11px] font-bold text-neutral-500 dark:text-zinc-400">
                          {t.orderNumber} ·{' '}
                          {t.createdAt?.toDate
                            ? formatTime(t.createdAt.toDate().toISOString())
                            : 'Just now'}
                        </p>
                        <p className="mt-0.5 truncate text-sm font-extrabold text-neutral-900 dark:text-white">
                          {t.category}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {t.unreadByUser && (
                          <span className="h-2.5 w-2.5 rounded-full bg-rose-500" title="New reply" />
                        )}
                        <span
                          className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                            t.status === 'RESOLVED'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : t.status === 'IN_PROGRESS'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {t.status.replace('_', ' ')}
                        </span>
                      </div>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs text-neutral-600 dark:text-zinc-300">
                      {t.message}
                    </p>
                  </button>
                ))
              )}
            </div>
          )}

          {view === 'ticket_thread' && activeTicket && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/[0.04] p-3 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-neutral-600 dark:text-zinc-400">
                    Ticket #{activeTicket.id.slice(-6).toUpperCase()}
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                    {activeTicket.status === 'RESOLVED' ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <Clock className="h-3.5 w-3.5" />
                    )}
                    {activeTicket.status.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-neutral-700 dark:text-zinc-300">{activeTicket.message}</p>
              </div>

              <div className="space-y-2">
                {threadMessages.length === 0 ? (
                  <p className="py-4 text-center text-xs text-neutral-400">
                    Live chat connected. Admin replies appear here instantly.
                  </p>
                ) : (
                  threadMessages.map((m) => {
                    const isMine = m.senderId === userId || m.senderRole !== 'admin';
                    return (
                      <div
                        key={m.id}
                        className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                            isMine
                              ? 'bg-neutral-950 dark:bg-[#ff5a36] text-white'
                              : 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/30 text-neutral-900 dark:text-emerald-100'
                          }`}
                        >
                          <p className="text-[10px] font-bold opacity-75">
                            {isMine ? 'You' : 'DukanGo Support'}
                          </p>
                          <p className="mt-0.5 whitespace-pre-wrap">{m.text}</p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={scrollEndRef} />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {view === 'chat' || view === 'tickets' ? (
          <div className="border-t border-neutral-200 dark:border-white/10 p-3 bg-neutral-50/80 dark:bg-white/[0.02] pb-safe">
            <button
              type="button"
              onClick={() => setView('ticket_form')}
              className="min-h-[44px] w-full rounded-2xl bg-gradient-to-r from-[#ff6a45] to-[#e03e1a] text-xs font-extrabold text-white shadow-md cursor-pointer"
            >
              Still need help? Raise Support Ticket
            </button>
          </div>
        ) : view === 'ticket_thread' && activeTicket ? (
          <form
            onSubmit={handleSendReply}
            className="flex items-center gap-2 border-t border-neutral-200 dark:border-white/10 p-3 bg-neutral-50/80 dark:bg-white/[0.02] pb-safe"
          >
            <input
              type="text"
              maxLength={600}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Write a reply to DukanGo Support..."
              className="min-h-[42px] flex-1 rounded-xl border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#141923] px-3 text-xs text-neutral-950 dark:text-white focus:border-[#ff5a36] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sendingReply || !replyText.trim()}
              className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-[#ff5a36] text-white disabled:opacity-50 cursor-pointer"
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
};
