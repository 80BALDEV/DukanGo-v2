import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  LifeBuoy,
  MessageSquare,
  Phone,
  Send,
  Store,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import {
  markSupportTicketRead,
  sendSupportTicketMessage,
  subscribeSupportTicketMessages,
  updateSupportTicketStatus,
} from '../../firebase/firestoreService';
import { SupportTicketStatus } from '../../types/domain';
import { SupportTicketDoc, SupportTicketMessageDoc, SupportUserRole } from '../../types/firebase';
import { formatTime } from '../../utils/format';
import { ChatListSkeleton, Skeleton } from '../Skeleton';

interface AdminSupportViewProps {
  tickets: SupportTicketDoc[];
  adminUid?: string;
  adminName?: string;
  dataSyncing?: boolean;
}

const STATUS_OPTIONS: ('ALL' | SupportTicketStatus)[] = ['ALL', 'OPEN', 'IN_PROGRESS', 'RESOLVED'];
const ROLE_OPTIONS: ('ALL' | SupportUserRole)[] = ['ALL', 'customer', 'shopkeeper', 'rider'];

export const AdminSupportView: React.FC<AdminSupportViewProps> = ({
  tickets,
  adminUid = 'admin',
  adminName = 'DukanGo Admin',
  dataSyncing = false,
}) => {
  const { notify } = useToast();
  const [statusFilter, setStatusFilter] = useState<'ALL' | SupportTicketStatus>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | SupportUserRole>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportTicketMessageDoc[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [busyStatus, setBusyStatus] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const categories = useMemo(() => {
    const s = new Set<string>();
    tickets.forEach((t) => {
      if (t.category) s.add(t.category);
    });
    return Array.from(s).sort();
  }, [tickets]);

  const counts = useMemo(() => {
    const open = tickets.filter((t) => t.status === 'OPEN').length;
    const unread = tickets.filter((t) => t.unreadByAdmin).length;
    const inProgress = tickets.filter((t) => t.status === 'IN_PROGRESS').length;
    const resolved = tickets.filter((t) => t.status === 'RESOLVED').length;
    return { all: tickets.length, open, unread, inProgress, resolved };
  }, [tickets]);

  const filtered = useMemo(
    () =>
      tickets.filter((t) => {
        if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
        const role = t.role || 'customer';
        if (roleFilter !== 'ALL' && role !== roleFilter) return false;
        if (categoryFilter !== 'ALL' && t.category !== categoryFilter) return false;
        return true;
      }),
    [tickets, statusFilter, roleFilter, categoryFilter]
  );

  const activeTicket = useMemo(
    () => filtered.find((t) => t.id === selectedId) || tickets.find((t) => t.id === selectedId) || filtered[0] || null,
    [filtered, tickets, selectedId]
  );

  useEffect(() => {
    if (!activeTicket?.id) {
      setMessages([]);
      return;
    }
    const unsub = subscribeSupportTicketMessages(activeTicket.id, setMessages);
    if (activeTicket.unreadByAdmin) {
      void markSupportTicketRead(activeTicket.id, 'admin');
    }
    return () => unsub();
  }, [activeTicket?.id, activeTicket?.unreadByAdmin]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeTicket?.id]);

  const handleUpdateStatus = async (status: SupportTicketStatus) => {
    if (!activeTicket || busyStatus) return;
    setBusyStatus(true);
    try {
      await updateSupportTicketStatus(activeTicket.id, status);
      notify(`Ticket marked ${status.replace('_', ' ')}.`, 'success');
    } catch {
      notify('Could not update support ticket.', 'error');
    } finally {
      setBusyStatus(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !replyText.trim() || sending) return;
    setSending(true);
    const text = replyText.trim();
    setReplyText('');
    try {
      await sendSupportTicketMessage({
        ticketId: activeTicket.id,
        senderId: adminUid,
        senderName: adminName,
        senderRole: 'admin',
        text,
      });
    } catch {
      setReplyText(text);
      notify('Could not send reply.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Support &amp; Ticket Desk
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Live two-way chat across Customers, Shopkeepers, and Riders ({counts.unread} unread).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'ALL' | SupportUserRole)}
            className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 dark:border-white/10 dark:bg-[#141923] dark:text-slate-200"
          >
            {ROLE_OPTIONS.map((r) => (
              <option key={r} value={r}>
                {r === 'ALL' ? 'All Roles' : r[0].toUpperCase() + r.slice(1)}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 dark:border-white/10 dark:bg-[#141923] dark:text-slate-200"
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Status filter bar */}
      <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-white/[0.04]">
        {STATUS_OPTIONS.map((opt) => {
          const active = statusFilter === opt;
          const count =
            opt === 'ALL'
              ? counts.all
              : opt === 'OPEN'
                ? counts.open
                : opt === 'IN_PROGRESS'
                  ? counts.inProgress
                  : counts.resolved;
          return (
            <button
              key={opt}
              type="button"
              onClick={() => setStatusFilter(opt)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                active ? 'dg-admin-accent-bg' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {opt === 'ALL' ? 'All' : opt.replace('_', ' ')} ({count})
            </button>
          );
        })}
      </div>

      {dataSyncing && tickets.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <ChatListSkeleton count={5} />
          </div>
          <div className="lg:col-span-7 dg-admin-surface rounded-3xl p-5 space-y-4">
            <Skeleton className="h-6 w-48 rounded-lg" />
            <Skeleton className="h-16 w-3/4 rounded-2xl" />
            <Skeleton className="ml-auto h-14 w-2/3 rounded-2xl" />
            <Skeleton className="h-16 w-3/5 rounded-2xl" />
            <Skeleton className="mt-8 h-12 w-full rounded-2xl" />
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="dg-admin-surface rounded-3xl py-16 text-center px-4">
          <LifeBuoy className="mx-auto h-9 w-9 text-slate-400" />
          <p className="mt-3 text-base font-bold text-slate-900 dark:text-white">
            No matching support tickets
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Tickets raised via the in-app Help Chatbot appear here instantly.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Ticket list */}
          <div className="lg:col-span-5 space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
            {filtered.map((t) => {
              const selected = activeTicket?.id === t.id;
              const role = t.role || 'customer';
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                    selected
                      ? 'border-[var(--dg-accent)] bg-[var(--dg-accent-soft)]'
                      : 'dg-admin-surface hover:border-slate-300 dark:hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {t.unreadByAdmin && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#ff5a36]" />
                        )}
                        <span className="truncate font-bold text-sm text-slate-900 dark:text-white">
                          {t.userName || t.customerName}
                        </span>
                        <span className="rounded-md bg-slate-200/80 dark:bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:text-slate-300">
                          {role}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {t.orderNumber} · {t.category}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        t.status === 'RESOLVED'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : t.status === 'IN_PROGRESS'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {t.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                    {t.message}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Live two-way chat pane */}
          <div className="lg:col-span-7 dg-admin-surface rounded-3xl flex flex-col overflow-hidden min-h-[480px] max-h-[640px]">
            {activeTicket ? (
              <>
                <div className="border-b border-slate-100 dark:border-white/10 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {activeTicket.orderNumber} ·{' '}
                        {activeTicket.createdAt?.toDate
                          ? formatTime(activeTicket.createdAt.toDate().toISOString())
                          : 'Just now'}
                      </p>
                      <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                        {activeTicket.category} — {activeTicket.userName || activeTicket.customerName}
                      </h2>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeTicket.status !== 'IN_PROGRESS' && (
                        <button
                          type="button"
                          disabled={busyStatus}
                          onClick={() => void handleUpdateStatus('IN_PROGRESS')}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/10 px-2.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 cursor-pointer"
                        >
                          <Clock className="h-3 w-3" /> In Progress
                        </button>
                      )}
                      {activeTicket.status !== 'RESOLVED' ? (
                        <button
                          type="button"
                          disabled={busyStatus}
                          onClick={() => void handleUpdateStatus('RESOLVED')}
                          className="dg-admin-btn-primary inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Resolve
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyStatus}
                          onClick={() => void handleUpdateStatus('OPEN')}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-300 dark:border-white/15 px-2.5 text-[11px] font-bold cursor-pointer"
                        >
                          Reopen
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    {(activeTicket.phone || activeTicket.customerPhone) && (
                      <a
                        href={`tel:${activeTicket.phone || activeTicket.customerPhone}`}
                        className="inline-flex items-center gap-1 font-mono font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                      >
                        <Phone className="h-3 w-3" />{' '}
                        {activeTicket.phone || activeTicket.customerPhone}
                      </a>
                    )}
                    {activeTicket.shopName && (
                      <span className="inline-flex items-center gap-1">
                        <Store className="h-3 w-3" /> {activeTicket.shopName}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                  <div className="rounded-2xl bg-slate-100 dark:bg-white/[0.05] p-3 text-xs text-slate-700 dark:text-slate-200">
                    <span className="font-bold block text-[10px] uppercase text-slate-400 mb-0.5">
                      Initial Ticket Message
                    </span>
                    {activeTicket.message}
                  </div>
                  {messages.map((m) => {
                    const isAdmin = m.senderRole === 'admin';
                    return (
                      <div
                        key={m.id}
                        className={`flex ${isAdmin ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                            isAdmin
                              ? 'dg-admin-accent-bg'
                              : 'bg-slate-100 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/10 text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          <p className="text-[10px] font-bold opacity-75">
                            {isAdmin ? 'Admin' : m.senderName}
                          </p>
                          <p className="mt-0.5 whitespace-pre-wrap">{m.text}</p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={endRef} />
                </div>

                <form
                  onSubmit={handleSendReply}
                  className="flex items-center gap-2 border-t border-slate-100 dark:border-white/10 p-3"
                >
                  <input
                    type="text"
                    maxLength={600}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Reply live to user..."
                    className="min-h-[42px] flex-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141923] px-3 text-xs text-slate-900 dark:text-white focus:border-[var(--dg-accent)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || !replyText.trim()}
                    className="dg-admin-btn-primary inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl disabled:opacity-50 cursor-pointer"
                    aria-label="Send reply"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-slate-400">
                <MessageSquare className="h-8 w-8" />
                <p className="mt-2 text-xs font-semibold">Select a ticket to open live chat</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
