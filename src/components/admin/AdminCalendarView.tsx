import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bike,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  ShieldCheck,
  Store,
  Users,
} from 'lucide-react';
import {
  CustomerProfileDoc,
  OrderDoc,
  RiderDoc,
  ShopDoc,
} from '../../types/firebase';
import { formatINR } from '../../utils/format';
import { dateKey, ProfileDrawerTarget, toJsDate, WeekStart } from './adminTypes';

interface CalendarEvent {
  id: string;
  date: Date;
  dayKey: string;
  title: string;
  subtitle: string;
  tone: 'emerald' | 'amber' | 'sky' | 'rose';
  kind: 'order' | 'rider' | 'shop' | 'customer';
  target?: ProfileDrawerTarget;
}

interface AdminCalendarViewProps {
  orders: OrderDoc[];
  riders: RiderDoc[];
  shops: ShopDoc[];
  customers: CustomerProfileDoc[];
  weekStart: WeekStart;
  onOpenProfile: (target: ProfileDrawerTarget) => void;
  onOpenOrders: () => void;
}

const TONE_CHIP: Record<CalendarEvent['tone'], string> = {
  emerald:
    'bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
  amber:
    'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
  sky: 'bg-sky-50 text-sky-800 border-sky-200/80 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60',
  rose: 'bg-rose-50 text-rose-800 border-rose-200/80 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60',
};

const TONE_DOT: Record<CalendarEvent['tone'], string> = {
  emerald: 'bg-emerald-600 dark:bg-emerald-400',
  amber: 'bg-amber-500 dark:bg-amber-400',
  sky: 'bg-sky-500 dark:bg-sky-400',
  rose: 'bg-rose-500 dark:bg-rose-400',
};

export const AdminCalendarView: React.FC<AdminCalendarViewProps> = ({
  orders,
  riders,
  shops,
  customers,
  weekStart,
  onOpenProfile,
  onOpenOrders,
}) => {
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const [viewMonth, setViewMonth] = useState<Date>(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selectedKey, setSelectedKey] = useState<string>(() => dateKey(today));

  const events = useMemo<CalendarEvent[]>(() => {
    const list: CalendarEvent[] = [];
    orders.forEach((o) => {
      const dt = toJsDate(o.createdAt);
      if (!dt) return;
      const isCancelled =
        o.status === 'CANCELLED_BY_CUSTOMER' || o.status === 'REJECTED';
      const isDone = o.status === 'DELIVERED';
      list.push({
        id: `ord-${o.id}`,
        date: dt,
        dayKey: dateKey(dt),
        title: `#${o.orderNumber} · ${formatINR(o.totalAmount)}`,
        subtitle: `${o.shopName} → ${o.customerName}`,
        tone: isCancelled ? 'rose' : isDone ? 'emerald' : 'sky',
        kind: 'order',
      });
    });

    riders.forEach((r) => {
      const dt = toJsDate(r.createdAt);
      if (!dt) return;
      list.push({
        id: `rid-${r.uid}`,
        date: dt,
        dayKey: dateKey(dt),
        title: r.name,
        subtitle: r.approvalStatus === 'PENDING_KYC' ? 'Rider KYC pending' : 'Rider joined',
        tone: r.approvalStatus === 'PENDING_KYC' ? 'amber' : 'emerald',
        kind: 'rider',
        target: { kind: 'rider', data: r },
      });
    });

    shops.forEach((s) => {
      const dt = toJsDate(s.createdAt);
      if (!dt) return;
      list.push({
        id: `shp-${s.id}`,
        date: dt,
        dayKey: dateKey(dt),
        title: s.name,
        subtitle: s.approvalStatus === 'PENDING_KYC' ? 'Shop KYC pending' : 'Shop registered',
        tone: s.approvalStatus === 'PENDING_KYC' ? 'amber' : 'emerald',
        kind: 'shop',
        target: { kind: 'shop', data: s },
      });
    });

    customers.forEach((c) => {
      const dt = toJsDate(c.createdAt);
      if (!dt) return;
      list.push({
        id: `cus-${c.uid}`,
        date: dt,
        dayKey: dateKey(dt),
        title: c.name || 'Customer',
        subtitle: 'New customer joined',
        tone: 'sky',
        kind: 'customer',
        target: { kind: 'customer', data: c },
      });
    });

    return list.sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [orders, riders, shops, customers]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    events.forEach((ev) => {
      const bucket = map.get(ev.dayKey);
      if (bucket) bucket.push(ev);
      else map.set(ev.dayKey, [ev]);
    });
    return map;
  }, [events]);

  const weekHeaders =
    weekStart === 'monday'
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const gridDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const jsDay = firstOfMonth.getDay(); // 0=Sun
    const leading = weekStart === 'monday' ? (jsDay + 6) % 7 : jsDay;
    const start = new Date(year, month, 1 - leading);
    const cells: { date: Date; key: string; inMonth: boolean; isToday: boolean }[] = [];
    const todayKey = dateKey(today);
    for (let i = 0; i < 42; i += 1) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = dateKey(d);
      cells.push({
        date: d,
        key,
        inMonth: d.getMonth() === month,
        isToday: key === todayKey,
      });
    }
    return cells;
  }, [viewMonth, weekStart, today]);

  const monthLabel = viewMonth.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  const shiftMonth = (delta: number) => {
    setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const jumpToday = () => {
    setViewMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedKey(dateKey(today));
  };

  const selectedDateObj = useMemo(() => {
    const [y, m, d] = selectedKey.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }, [selectedKey]);

  const selectedEvents = eventsByDay.get(selectedKey) || [];
  const pendingKycEvents = useMemo(
    () => events.filter((e) => e.tone === 'amber').slice(0, 5),
    [events]
  );
  const recentHighlights = pendingKycEvents.length > 0 ? pendingKycEvents : events.slice(0, 5);

  const renderEventIcon = (kind: CalendarEvent['kind']) => {
    if (kind === 'rider') return <Bike className="h-3.5 w-3.5 shrink-0" />;
    if (kind === 'shop') return <Store className="h-3.5 w-3.5 shrink-0" />;
    if (kind === 'customer') return <Users className="h-3.5 w-3.5 shrink-0" />;
    return <ClipboardList className="h-3.5 w-3.5 shrink-0" />;
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Calendar
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Track orders, KYC submissions, and partner onboarding dates.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={jumpToday}
            className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-800 transition hover:bg-slate-50 dark:border-white/10 dark:bg-[#131c18] dark:text-white dark:hover:bg-white/5 cursor-pointer"
          >
            Today
          </button>
          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5 dark:border-white/10 dark:bg-[#131c18]">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Grid: Calendar + Right Agenda Panel */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        <div className="dg-admin-surface rounded-3xl p-4 sm:p-5 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              {monthLabel}
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Delivered / Approved
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sky-500" /> Active / Customer
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500" /> Pending KYC
              </span>
            </div>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 mb-1.5">
            {weekHeaders.map((w) => (
              <div
                key={w}
                className="py-1.5 text-center text-[11px] font-bold text-slate-400 dark:text-slate-500"
              >
                {w}
              </div>
            ))}
          </div>

          {/* 6x7 day grid */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {gridDays.map((cell) => {
              const dayEvents = eventsByDay.get(cell.key) || [];
              const isSelected = cell.key === selectedKey;
              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => setSelectedKey(cell.key)}
                  className={`group flex min-h-[64px] sm:min-h-[88px] flex-col rounded-2xl border p-1.5 sm:p-2 text-left transition cursor-pointer ${
                    isSelected
                      ? 'border-[var(--dg-accent)] bg-[var(--dg-accent-soft)]'
                      : cell.inMonth
                        ? 'border-slate-100 bg-white hover:border-slate-300 dark:border-white/5 dark:bg-white/[0.02] dark:hover:border-white/15'
                        : 'border-transparent bg-slate-50/70 opacity-45 dark:bg-white/[0.01]'
                  }`}
                >
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                      cell.isToday
                        ? 'dg-admin-accent-bg shadow-sm'
                        : isSelected
                          ? 'dg-admin-accent-text'
                          : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {cell.date.getDate()}
                  </span>

                  {/* Desktop event pills */}
                  <div className="mt-1 hidden sm:flex flex-col gap-1 w-full min-w-0">
                    {dayEvents.slice(0, 2).map((ev) => (
                      <span
                        key={ev.id}
                        className={`block w-full truncate rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${TONE_CHIP[ev.tone]}`}
                      >
                        {ev.title}
                      </span>
                    ))}
                    {dayEvents.length > 2 && (
                      <span className="text-[10px] font-bold text-slate-400 tabular-nums px-1">
                        +{dayEvents.length - 2} more
                      </span>
                    )}
                  </div>

                  {/* Mobile compact dots */}
                  {dayEvents.length > 0 && (
                    <div className="mt-auto flex sm:hidden flex-wrap gap-1 pt-1">
                      {dayEvents.slice(0, 4).map((ev) => (
                        <span
                          key={ev.id}
                          className={`h-1.5 w-1.5 rounded-full ${TONE_DOT[ev.tone]}`}
                        />
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Side Day Agenda & Coming Up */}
        <div className="lg:col-span-4 space-y-5">
          <div className="dg-admin-surface rounded-3xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Selected Date
                </p>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {selectedDateObj.toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'long',
                  })}
                </h3>
              </div>
              <span className="rounded-full px-2.5 py-1 text-[11px] font-bold dg-admin-accent-soft tabular-nums">
                {selectedEvents.length} events
              </span>
            </div>

            {selectedEvents.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 py-8 text-center dark:border-white/10">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  No orders or registrations on this day.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                {selectedEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      if (ev.target) onOpenProfile(ev.target);
                      else onOpenOrders();
                    }}
                    className={`flex w-full items-start gap-2.5 rounded-2xl border p-3 text-left transition hover:brightness-95 cursor-pointer ${TONE_CHIP[ev.tone]}`}
                  >
                    <div className="mt-0.5">{renderEventIcon(ev.kind)}</div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold">{ev.title}</p>
                      <p className="mt-0.5 truncate text-[11px] opacity-80">{ev.subtitle}</p>
                      <p className="mt-1 text-[10px] font-mono opacity-70 tabular-nums">
                        {ev.date.toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="dg-admin-surface rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 dg-admin-accent-text" />
                {pendingKycEvents.length > 0 ? 'Pending KYC Alerts' : 'Recent Activity'}
              </h3>
            </div>
            {recentHighlights.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Everything is up to date.
              </p>
            ) : (
              <div className="space-y-2">
                {recentHighlights.map((ev) => (
                  <button
                    key={`hl-${ev.id}`}
                    type="button"
                    onClick={() => {
                      setSelectedKey(ev.dayKey);
                      if (ev.target) onOpenProfile(ev.target);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-slate-100 px-3 py-2 text-left transition hover:bg-slate-50 dark:border-white/5 dark:hover:bg-white/[0.04] cursor-pointer"
                  >
                    <span className={`h-2 w-2 rounded-full shrink-0 ${TONE_DOT[ev.tone]}`} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                        {ev.title}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {ev.subtitle} ·{' '}
                        {ev.date.toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
};
