import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Pause, Play, Square } from 'lucide-react';
import { OrderDoc } from '../../types/firebase';
import { formatINR } from '../../utils/format';
import { dateKey, toJsDate } from './adminTypes';

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/* -------------------------------------------------------------------------- */
/* 1. Order Analytics Rounded Capsule Bar Chart (matching video 0:01–0:04)    */
/* -------------------------------------------------------------------------- */
export const OrderAnalyticsBars: React.FC<{ orders: OrderDoc[] }> = ({ orders }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const buckets = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days: { key: string; label: string; fullDate: string; count: number; revenue: number }[] =
      [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      days.push({
        key: dateKey(d),
        label: DAY_LETTERS[d.getDay()],
        fullDate: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        count: 0,
        revenue: 0,
      });
    }
    const indexByKey = new Map(days.map((d, idx) => [d.key, idx]));
    orders.forEach((o) => {
      const dt = toJsDate(o.createdAt);
      if (!dt) return;
      const idx = indexByKey.get(dateKey(dt));
      if (idx === undefined) return;
      days[idx].count += 1;
      if (o.status !== 'REJECTED' && o.status !== 'CANCELLED_BY_CUSTOMER') {
        days[idx].revenue += o.totalAmount;
      }
    });
    return days;
  }, [orders]);

  const maxCount = Math.max(1, ...buckets.map((b) => b.count));
  const peakIdx = useMemo(() => {
    let best = 0;
    buckets.forEach((b, i) => {
      if (b.count >= buckets[best].count) best = i;
    });
    return best;
  }, [buckets]);

  const totalWeekOrders = buckets.reduce((s, b) => s + b.count, 0);

  return (
    <div className="dg-admin-surface rounded-3xl p-5 flex flex-col justify-between h-full">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
            Order Analytics
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Last 7 days · {totalWeekOrders} total orders
          </p>
        </div>
        {hoveredIdx !== null && (
          <div className="rounded-xl px-2.5 py-1.5 text-right text-[11px] leading-tight bg-slate-900 text-white dark:bg-white dark:text-slate-900 tabular-nums shrink-0">
            <p className="font-bold">
              {buckets[hoveredIdx].fullDate} · {buckets[hoveredIdx].count} orders
            </p>
            <p className="opacity-75 font-mono">{formatINR(buckets[hoveredIdx].revenue)}</p>
          </div>
        )}
      </div>

      <div className="mt-6 grid grid-cols-7 items-end gap-2 sm:gap-3 h-40">
        {buckets.map((b, idx) => {
          const hasData = b.count > 0;
          const heightPct = hasData ? Math.max(24, Math.round((b.count / maxCount) * 100)) : 52;
          const isPeak = hasData && idx === peakIdx;
          const isHovered = hoveredIdx === idx;
          return (
            <button
              key={b.key}
              type="button"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onFocus={() => setHoveredIdx(idx)}
              onBlur={() => setHoveredIdx(null)}
              className="flex flex-col items-center gap-2 h-full justify-end group cursor-pointer focus:outline-none"
              aria-label={`${b.fullDate}: ${b.count} orders`}
            >
              <div className="relative flex w-full max-w-[44px] flex-1 items-end justify-center">
                <motion.div
                  initial={{ height: '14%' }}
                  animate={{ height: `${heightPct}%` }}
                  transition={{ type: 'spring', stiffness: 260, damping: 24, delay: idx * 0.03 }}
                  className={`w-full rounded-full transition-transform duration-150 ${
                    isHovered ? 'scale-[1.06]' : ''
                  } ${
                    hasData
                      ? isPeak
                        ? 'bg-[var(--dg-accent-deep)] shadow-sm'
                        : 'bg-[var(--dg-accent)]'
                      : 'dg-hatch-light border border-slate-200/80 dark:border-white/10'
                  }`}
                />
              </div>
              <span
                className={`text-xs font-semibold tabular-nums transition-colors ${
                  isHovered || isPeak
                    ? 'text-slate-900 dark:text-white'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {b.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Fulfillment Semi-Circular Progress Gauge (matching video 0:01–0:04)     */
/* -------------------------------------------------------------------------- */
export const FulfillmentGauge: React.FC<{
  delivered: number;
  inProgress: number;
  pending: number;
}> = ({ delivered, inProgress, pending }) => {
  const total = Math.max(1, delivered + inProgress + pending);
  const pct = delivered + inProgress + pending === 0 ? 0 : Math.round((delivered / total) * 100);
  const deliveredRatio = delivered / total;
  const activeRatio = inProgress / total;

  // Semi-circle path length = PI * r (r = 76)
  const r = 76;
  const circ = Math.PI * r;
  const delLen = deliveredRatio * circ;
  const actLen = activeRatio * circ;

  return (
    <div className="dg-admin-surface rounded-3xl p-5 flex flex-col justify-between h-full">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
            Order Progress
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Delivery completion rate
          </p>
        </div>
      </div>

      <div className="relative mx-auto mt-2 w-full max-w-[230px]">
        <svg viewBox="0 0 200 120" className="w-full h-auto overflow-visible" aria-hidden="true">
          <defs>
            <pattern
              id="dg-gauge-hatch"
              width="7"
              height="7"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="7"
                stroke="currentColor"
                strokeWidth="3"
                className="text-slate-200 dark:text-white/15"
              />
            </pattern>
          </defs>

          {/* Pending hatched full arc track */}
          <path
            d="M 24 102 A 76 76 0 0 1 176 102"
            fill="none"
            stroke="url(#dg-gauge-hatch)"
            strokeWidth="22"
            strokeLinecap="round"
          />

          {/* In-progress segment */}
          {actLen > 0 && (
            <motion.path
              d="M 24 102 A 76 76 0 0 1 176 102"
              fill="none"
              stroke="var(--dg-accent-mid)"
              strokeOpacity="0.48"
              strokeWidth="22"
              strokeLinecap="round"
              initial={{ strokeDasharray: `0 ${circ}` }}
              animate={{
                strokeDasharray: `${delLen + actLen} ${circ}`,
              }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            />
          )}

          {/* Delivered solid accent segment */}
          {delLen > 0 && (
            <motion.path
              d="M 24 102 A 76 76 0 0 1 176 102"
              fill="none"
              stroke="var(--dg-accent)"
              strokeWidth="22"
              strokeLinecap="round"
              initial={{ strokeDasharray: `0 ${circ}` }}
              animate={{ strokeDasharray: `${delLen} ${circ}` }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            />
          )}
        </svg>

        <div className="pointer-events-none absolute inset-x-0 bottom-1 text-center">
          <p className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums leading-none">
            {pct}%
          </p>
          <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Orders Delivered
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: 'var(--dg-accent)' }}
          />
          Delivered ({delivered})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 rounded-full opacity-50"
            style={{ backgroundColor: 'var(--dg-accent-mid)' }}
          />
          Active ({inProgress})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full dg-hatch-light border border-slate-300 dark:border-white/20" />
          Pending ({pending})
        </span>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Live Shift Time Tracker Dark Card (matching video 0:05–0:06)            */
/* -------------------------------------------------------------------------- */
export const ShiftTimerCard: React.FC = () => {
  const [seconds, setSeconds] = useState<number>(() => {
    try {
      const saved = Number(sessionStorage.getItem('dukango_admin_shift_sec'));
      return Number.isFinite(saved) && saved >= 0 ? saved : 0;
    } catch {
      return 0;
    }
  });
  const [running, setRunning] = useState(true);

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => {
      setSeconds((prev) => {
        const next = prev + 1;
        try {
          sessionStorage.setItem('dukango_admin_shift_sec', String(next));
        } catch {
          // Ignore storage errors
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [running]);

  const hh = String(Math.floor(seconds / 3600)).padStart(2, '0');
  const mm = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');

  const handleReset = () => {
    setRunning(false);
    setSeconds(0);
    try {
      sessionStorage.setItem('dukango_admin_shift_sec', '0');
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div className="dg-admin-timer-card relative overflow-hidden rounded-3xl p-5 flex flex-col justify-between h-full min-h-[210px]">
      {/* Subtle organic topographic wave lines matching video */}
      <svg
        aria-hidden="true"
        viewBox="0 0 320 220"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
      >
        <path
          d="M-20 40 C 60 10, 140 90, 220 45 S 310 20, 340 60"
          fill="none"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1.2"
        />
        <path
          d="M-20 85 C 70 45, 130 135, 225 85 S 315 55, 345 100"
          fill="none"
          stroke="rgba(255,255,255,0.24)"
          strokeWidth="1.2"
        />
        <path
          d="M-20 130 C 80 90, 150 175, 235 125 S 310 95, 345 145"
          fill="none"
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="1.2"
        />
        <path
          d="M-20 175 C 90 135, 150 215, 250 165 S 315 140, 345 185"
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1.2"
        />
      </svg>

      <div className="relative z-10">
        <p className="text-sm font-semibold text-white/90">Shift Tracker</p>
        <p className="text-[11px] text-white/60">
          {running ? 'Live admin session active' : 'Session paused'}
        </p>
      </div>

      <div className="relative z-10 my-4 text-center">
        <p className="font-mono text-3xl sm:text-[34px] font-bold tracking-wider text-white tabular-nums">
          {hh}:{mm}:{ss}
        </p>
      </div>

      <div className="relative z-10 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => setRunning((r) => !r)}
          aria-label={running ? 'Pause shift timer' : 'Resume shift timer'}
          className="keep-light flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg transition hover:scale-105 active:scale-95 cursor-pointer"
        >
          {running ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
        </button>
        <button
          type="button"
          onClick={handleReset}
          aria-label="Reset shift timer"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-500 text-white shadow-lg transition hover:bg-rose-600 hover:scale-105 active:scale-95 cursor-pointer"
        >
          <Square className="h-3.5 w-3.5 fill-current" />
        </button>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. Throughput Dual-Series Area Chart (matching video 0:19–0:22)            */
/* -------------------------------------------------------------------------- */
export const ThroughputAreaChart: React.FC<{ orders: OrderDoc[] }> = ({ orders }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const series = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const totalDays = 28;
    const countMap = new Map<string, number>();
    orders.forEach((o) => {
      const dt = toJsDate(o.createdAt);
      if (!dt) return;
      const k = dateKey(dt);
      countMap.set(k, (countMap.get(k) || 0) + 1);
    });

    const pts: { label: string; current: number; previous: number }[] = [];
    for (let i = 13; i >= 0; i -= 1) {
      const curD = new Date(today);
      curD.setDate(today.getDate() - i);
      const prevD = new Date(today);
      prevD.setDate(today.getDate() - i - 14);
      pts.push({
        label: curD.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        current: countMap.get(dateKey(curD)) || 0,
        previous: countMap.get(dateKey(prevD)) || 0,
      });
    }
    void totalDays;
    return pts;
  }, [orders]);

  const W = 720;
  const H = 220;
  const padX = 30;
  const padTop = 20;
  const padBot = 30;
  const innerW = W - padX * 2;
  const innerH = H - padTop - padBot;

  const maxVal = Math.max(
    4,
    ...series.map((p) => Math.max(p.current, p.previous))
  );

  const getX = (i: number) => padX + (i / Math.max(1, series.length - 1)) * innerW;
  const getY = (v: number) => padTop + innerH - (v / maxVal) * innerH;

  const buildSmooth = (vals: number[]) => {
    if (vals.length === 0) return '';
    return vals.reduce((acc, v, i) => {
      const x = getX(i);
      const y = getY(v);
      if (i === 0) return `M ${x} ${y}`;
      const px = getX(i - 1);
      const py = getY(vals[i - 1]);
      const cx = (px + x) / 2;
      return `${acc} C ${cx} ${py}, ${cx} ${y}, ${x} ${y}`;
    }, '');
  };

  const curLine = buildSmooth(series.map((p) => p.current));
  const prevLine = buildSmooth(series.map((p) => p.previous));
  const curArea = `${curLine} L ${getX(series.length - 1)} ${padTop + innerH} L ${getX(0)} ${padTop + innerH} Z`;

  const gridTicks = [0, Math.round(maxVal / 2), maxVal];
  const activePoint = hoverIdx !== null ? series[hoverIdx] : null;

  return (
    <div className="dg-admin-surface rounded-3xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
            Order Throughput
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Last 14 days compared against the previous 14 days
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-0.5 w-4 rounded-full"
              style={{ backgroundColor: 'var(--dg-accent)' }}
            />
            This period
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="h-0.5 w-4 border-b border-dashed border-slate-400" />
            Previous
          </span>
        </div>
      </div>

      <div className="relative mt-4 w-full overflow-hidden">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
          <defs>
            <linearGradient id="dg-area-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--dg-accent)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--dg-accent)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal hairline grid */}
          {gridTicks.map((t) => (
            <g key={t}>
              <line
                x1={padX}
                x2={W - padX}
                y1={getY(t)}
                y2={getY(t)}
                stroke="currentColor"
                className="text-slate-200 dark:text-white/10"
                strokeDasharray="3 3"
              />
              <text
                x={padX - 8}
                y={getY(t) + 4}
                textAnchor="end"
                className="fill-slate-400 text-[10px] font-mono"
              >
                {t}
              </text>
            </g>
          ))}

          {/* Area fill */}
          <path d={curArea} fill="url(#dg-area-fill)" />

          {/* Previous period dashed curve */}
          <path
            d={prevLine}
            fill="none"
            stroke="currentColor"
            className="text-slate-400/70"
            strokeWidth="1.8"
            strokeDasharray="4 4"
          />

          {/* Current period solid curve */}
          <motion.path
            d={curLine}
            fill="none"
            stroke="var(--dg-accent)"
            strokeWidth="2.6"
            strokeLinecap="round"
            initial={{ pathLength: 0.2, opacity: 0.5 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          />

          {/* X-axis sparse labels */}
          {series.map((p, i) => {
            const show = i === 0 || i === 4 || i === 9 || i === series.length - 1;
            if (!show) return null;
            return (
              <text
                key={p.label}
                x={getX(i)}
                y={H - 8}
                textAnchor="middle"
                className="fill-slate-400 text-[10px] font-medium"
              >
                {p.label}
              </text>
            );
          })}

          {/* Hover vertical guide & active dot */}
          {hoverIdx !== null && (
            <g>
              <line
                x1={getX(hoverIdx)}
                x2={getX(hoverIdx)}
                y1={padTop}
                y2={padTop + innerH}
                stroke="var(--dg-accent)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle
                cx={getX(hoverIdx)}
                cy={getY(series[hoverIdx].current)}
                r="5"
                fill="var(--dg-accent)"
                stroke="#ffffff"
                strokeWidth="2"
              />
              <circle
                cx={getX(hoverIdx)}
                cy={getY(series[hoverIdx].previous)}
                r="3.5"
                fill="#94a3b8"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
            </g>
          )}

          {/* Invisible hit columns */}
          {series.map((p, i) => {
            const colW = innerW / series.length;
            return (
              <rect
                key={`hit-${p.label}`}
                x={getX(i) - colW / 2}
                y={padTop}
                width={colW}
                height={innerH}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            );
          })}
        </svg>

        {hoverIdx !== null && activePoint && (
          <div
            style={{
              left: `${Math.min(78, Math.max(8, (getX(hoverIdx) / W) * 100))}%`,
            }}
            className="pointer-events-none absolute top-2 -translate-x-1/2 rounded-xl px-3 py-2 text-xs text-white shadow-xl"
          >
            <div className="rounded-xl px-3 py-2 dg-admin-hero-card">
              <p className="text-[10px] opacity-80">{activePoint.label}</p>
              <p className="font-bold tabular-nums">{activePoint.current} orders</p>
              <p className="text-[10px] opacity-80 tabular-nums">
                prev: {activePoint.previous}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. Order Status Donut Breakdown (matching video 0:19–0:20 right card)      */
/* -------------------------------------------------------------------------- */
export const BreakdownDonutChart: React.FC<{
  slices: { label: string; value: number; color: string }[];
  centerLabel: string;
  centerValue: string;
}> = ({ slices, centerLabel, centerValue }) => {
  const total = Math.max(1, slices.reduce((s, item) => s + item.value, 0));
  const r = 42;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="dg-admin-surface rounded-3xl p-5 sm:p-6 flex flex-col justify-between h-full">
      <div>
        <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
          Order Breakdown
        </h3>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Status distribution across all orders
        </p>
      </div>

      <div className="relative mx-auto my-4 h-40 w-40">
        <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
          <circle
            cx="56"
            cy="56"
            r={r}
            fill="none"
            stroke="currentColor"
            className="text-slate-100 dark:text-white/10"
            strokeWidth="16"
          />
          {slices.map((s) => {
            if (s.value <= 0) return null;
            const len = (s.value / total) * circ;
            const dashOffset = -offset;
            offset += len;
            return (
              <circle
                key={s.label}
                cx="56"
                cy="56"
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth="16"
                strokeDasharray={`${len} ${circ - len}`}
                strokeDashoffset={dashOffset}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums leading-none">
            {centerValue}
          </span>
          <span className="mt-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
            {centerLabel}
          </span>
        </div>
      </div>

      <div className="space-y-2">
        {slices.map((s) => (
          <div key={s.label} className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
              {s.label}
            </span>
            <span className="font-bold text-slate-900 dark:text-white tabular-nums">
              {s.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 6. Today's Hourly Sales Graph (real Firestore orders)                      */
/* -------------------------------------------------------------------------- */
export const HourlySalesChart: React.FC<{ orders: OrderDoc[] }> = ({ orders }) => {
  const [hoverHour, setHoverHour] = useState<number | null>(null);

  const hours = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const arr = Array.from({ length: 24 }, (_, h) => ({ hour: h, sales: 0, count: 0 }));
    for (const o of orders) {
      if (o.status === 'REJECTED' || o.status === 'CANCELLED_BY_CUSTOMER') continue;
      const dt = toJsDate(o.createdAt);
      if (!dt || dt.getTime() < startOfToday.getTime()) continue;
      const h = dt.getHours();
      arr[h].sales += o.totalAmount || 0;
      arr[h].count += 1;
    }
    return arr;
  }, [orders]);

  const maxSales = Math.max(1, ...hours.map((h) => h.sales));
  const totalToday = hours.reduce((s, h) => s + h.sales, 0);

  return (
    <div className="dg-admin-surface rounded-3xl p-5 flex flex-col justify-between h-full">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
            Hourly Sales (Today)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Live GMV today · {formatINR(totalToday)}
          </p>
        </div>
        {hoverHour !== null && (
          <div className="rounded-xl px-2.5 py-1 text-right text-[11px] dg-admin-hero-card tabular-nums shrink-0">
            <p className="font-bold">{String(hoverHour).padStart(2, '0')}:00</p>
            <p className="font-mono text-[10px]">
              {formatINR(hours[hoverHour].sales)} · {hours[hoverHour].count} ord
            </p>
          </div>
        )}
      </div>

      <div className="mt-5 flex h-36 items-end gap-1">
        {hours.map((h) => {
          const pct = h.sales > 0 ? Math.max(12, Math.round((h.sales / maxSales) * 100)) : 6;
          return (
            <button
              key={h.hour}
              type="button"
              onMouseEnter={() => setHoverHour(h.hour)}
              onMouseLeave={() => setHoverHour(null)}
              aria-label={`${h.hour}:00 sales ${formatINR(h.sales)}`}
              className="group flex h-full flex-1 flex-col items-center justify-end gap-1 cursor-pointer focus:outline-none"
            >
              <div
                style={{ height: `${pct}%` }}
                className={`w-full rounded-t-md transition-all ${
                  h.sales > 0
                    ? hoverHour === h.hour
                      ? 'bg-[var(--dg-accent)] brightness-110'
                      : 'bg-[var(--dg-accent)]/80'
                    : 'bg-slate-200/70 dark:bg-white/10'
                }`}
              />
              {h.hour % 6 === 0 ? (
                <span className="text-[9px] font-mono text-slate-400">{h.hour}h</span>
              ) : (
                <span className="text-[9px] text-transparent">.</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 7. Category-wise Sales Breakdown (real Firestore orders)                   */
/* -------------------------------------------------------------------------- */
export const CategorySalesBreakdown: React.FC<{ orders: OrderDoc[] }> = ({ orders }) => {
  const rows = useMemo(() => {
    const map = new Map<string, { cat: string; sales: number; orders: number }>();
    for (const o of orders) {
      if (o.status === 'REJECTED' || o.status === 'CANCELLED_BY_CUSTOMER') continue;
      const cat = o.shopCategory || 'General Store';
      const cur = map.get(cat) || { cat, sales: 0, orders: 0 };
      cur.sales += o.totalAmount || 0;
      cur.orders += 1;
      map.set(cat, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.sales - a.sales);
  }, [orders]);

  const totalSales = Math.max(1, rows.reduce((s, r) => s + r.sales, 0));

  return (
    <div className="dg-admin-surface rounded-3xl p-5 flex flex-col h-full">
      <div>
        <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
          Category Sales Breakdown
        </h3>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Share of gross sales by store category
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="my-auto py-8 text-center text-xs text-slate-400">
          Category breakdown fills live as orders come in.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {rows.slice(0, 6).map((r) => {
            const pct = Math.round((r.sales / totalSales) * 100);
            return (
              <div key={r.cat} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                    {r.cat}
                  </span>
                  <span className="font-mono font-bold text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                    {formatINR(r.sales)} · {pct}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-[var(--dg-accent)] transition-all duration-300"
                    style={{ width: `${Math.max(4, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

