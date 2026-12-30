import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, LifeBuoy, Phone, Store } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { updateSupportTicketStatus } from '../../firebase/firestoreService';
import { SupportTicketStatus } from '../../types/domain';
import { SupportTicketDoc } from '../../types/firebase';
import { formatTime } from '../../utils/format';

interface AdminSupportViewProps {
  tickets: SupportTicketDoc[];
}

const FILTER_OPTIONS: ('ALL' | SupportTicketStatus)[] = ['ALL', 'OPEN', 'IN_PROGRESS', 'RESOLVED'];

export const AdminSupportView: React.FC<AdminSupportViewProps> = ({ tickets }) => {
  const { notify } = useToast();
  const [statusFilter, setStatusFilter] = useState<'ALL' | SupportTicketStatus>('ALL');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const open = tickets.filter((t) => t.status === 'OPEN').length;
    const inProgress = tickets.filter((t) => t.status === 'IN_PROGRESS').length;
    const resolved = tickets.filter((t) => t.status === 'RESOLVED').length;
    return { all: tickets.length, open, inProgress, resolved };
  }, [tickets]);

  const filtered = useMemo(
    () => (statusFilter === 'ALL' ? tickets : tickets.filter((t) => t.status === statusFilter)),
    [tickets, statusFilter]
  );

  const handleUpdate = async (ticket: SupportTicketDoc, status: SupportTicketStatus) => {
    if (busyId) return;
    setBusyId(ticket.id);
    const note = (noteDrafts[ticket.id] ?? ticket.resolutionNote ?? '').trim();
    try {
      await updateSupportTicketStatus(ticket.id, status, note);
      notify(`Ticket ${ticket.orderNumber} marked ${status.replace('_', ' ')}.`, 'success');
    } catch {
      notify('Could not update support ticket.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Support Tickets
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Resolve customer order issues submitted via &quot;Help / Issue with Order&quot;.
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-[#131c18]">
          {FILTER_OPTIONS.map((opt) => {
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
      </div>

      {filtered.length === 0 ? (
        <div className="dg-admin-surface rounded-3xl py-16 text-center px-4">
          <LifeBuoy className="mx-auto h-9 w-9 text-slate-400" />
          <p className="mt-3 text-base font-bold text-slate-900 dark:text-white">
            No {statusFilter === 'ALL' ? '' : statusFilter.toLowerCase().replace('_', ' ') + ' '}
            support tickets
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            When customers report an issue on an order, it appears here live.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((ticket) => {
            const noteVal = noteDrafts[ticket.id] ?? ticket.resolutionNote ?? '';
            const busy = busyId === ticket.id;
            return (
              <article
                key={ticket.id}
                className="dg-admin-surface rounded-3xl p-5 space-y-3.5 flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400">
                        {ticket.orderNumber} ·{' '}
                        {ticket.createdAt?.toDate
                          ? formatTime(ticket.createdAt.toDate().toISOString())
                          : 'Just now'}
                      </p>
                      <h2 className="mt-0.5 text-base font-extrabold text-slate-900 dark:text-white">
                        {ticket.category}
                      </h2>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                        ticket.status === 'RESOLVED'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : ticket.status === 'IN_PROGRESS'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                      }`}
                    >
                      {ticket.status.replace('_', ' ')}
                    </span>
                  </div>

                  <p className="rounded-2xl bg-slate-50 p-3 text-sm text-slate-800 dark:bg-white/5 dark:text-slate-200">
                    {ticket.message}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {ticket.customerName}
                    </span>
                    {ticket.customerPhone && (
                      <a
                        href={`tel:${ticket.customerPhone}`}
                        className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        <Phone className="h-3.5 w-3.5" /> {ticket.customerPhone}
                      </a>
                    )}
                    {ticket.shopName && (
                      <span className="inline-flex items-center gap-1">
                        <Store className="h-3.5 w-3.5" /> {ticket.shopName}
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-2.5 border-t border-slate-100 pt-3 dark:border-white/10">
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={noteVal}
                    onChange={(e) =>
                      setNoteDrafts((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                    }
                    placeholder="Admin resolution note / reply visible to customer..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-white/10 dark:bg-[#0f1714] dark:text-white"
                  />
                  <div className="flex flex-wrap gap-2">
                    {ticket.status !== 'IN_PROGRESS' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleUpdate(ticket, 'IN_PROGRESS')}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60 cursor-pointer dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300"
                      >
                        <Clock className="h-3.5 w-3.5" /> In Progress
                      </button>
                    )}
                    {ticket.status !== 'RESOLVED' ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleUpdate(ticket, 'RESOLVED')}
                        className="dg-admin-btn-primary inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold disabled:opacity-60 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Mark Resolved
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleUpdate(ticket, 'OPEN')}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer dark:border-white/15 dark:text-slate-200"
                      >
                        Reopen
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
