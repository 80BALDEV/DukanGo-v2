import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Activity, TrendingUp } from 'lucide-react';
import { OrderDoc } from '../../types/firebase';
import { formatINR } from '../../utils/format';

interface LiveActivityChartProps {
  orders: OrderDoc[];
  isDark: boolean;
}

type RangeMode = '7d' | 'today';
type MetricMode = 'revenue' | 'orders';

interface ChartPoint {
  label: string;
  revenue: number;
  orders: number;
}

function buildSmoothSplinePath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

function toTimestampMs(raw: unknown): number {
  if (!raw) return 0;
  if (typeof raw === 'string') {
    const t = Date.parse(raw);
    return Number.isFinite(t) ? t : 0;
  }
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'object' && raw !== null) {
    const maybeTs = raw as { toMillis?: () => number; seconds?: number };
    if (typeof maybeTs.toMillis === 'function') return maybeTs.toMillis();
    if (typeof maybeTs.seconds === 'number') return maybeTs.seconds * 1000;
  }
  return 0;
}

export const LiveActivityChart: React.FC<LiveActivityChartProps> = ({ orders, isDark }) => {
  const [range, setRange] = useState<RangeMode>('7d');
  const [metric, setMetric] = useState<MetricMode>('revenue');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const series = useMemo<ChartPoint[]>(() => {
    const now = new Date();
    const validOrders = orders.filter(
      (o) => o.status !== 'REJECTED' && o.status !== 'CANCELLED_BY_CUSTOMER'
    );

    if (range === 'today') {
      const buckets: ChartPoint[] = [];
      const slotHours = [0, 3, 6, 9, 12, 15, 18, 21];
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      slotHours.forEach((h) => {
        const label =
          h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`;
        buckets.push({ label, revenue: 0, orders: 0 });
      });

      validOrders.forEach((o) => {
        const ms = toTimestampMs(o.createdAt || o.timeline?.[0]?.timestamp);
        if (ms < startOfDay) return;
        const hr = new Date(ms).getHours();
        const idx = Math.min(buckets.length - 1, Math.floor(hr / 3));
        buckets[idx].orders += 1;
        buckets[idx].revenue += o.totalAmount;
      });
      return buckets;
    }

    // 7-day rolling window
    const dayBuckets: (ChartPoint & { key: string })[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const label = d.toLocaleDateString('en-IN', { weekday: 'short' });
      dayBuckets.push({ key, label, revenue: 0, orders: 0 });
    }
    const byKey = new Map(dayBuckets.map((b) => [b.key, b]));

    validOrders.forEach((o) => {
      const ms = toTimestampMs(o.createdAt || o.timeline?.[0]?.timestamp);
      if (!ms) return;
      const d = new Date(ms);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const target = byKey.get(key);
      if (target) {
        target.orders += 1;
        target.revenue += o.totalAmount;
      }
    });

    return dayBuckets.map(({ label, revenue, orders: count }) => ({
      label,
      revenue,
      orders: count,
    }));
  }, [orders, range]);

  const totalRevenue = useMemo(
    () => series.reduce((sum, p) => sum + p.revenue, 0),
    [series]
  );
  const totalOrders = useMemo(
    () => series.reduce((sum, p) => sum + p.orders, 0),
    [series]
  );

  // SVG coordinate system
  const width = 680;
  const height = 240;
  const padLeft = 44;
  const padRight = 22;
  const padTop = 26;
  const padBottom = 34;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const rawMax = Math.max(
    ...series.map((p) => (metric === 'revenue' ? p.revenue : p.orders)),
    metric === 'revenue' ? 100 : 4
  );
  const yMax = Math.ceil((rawMax * 1.18) / (metric === 'revenue' ? 50 : 2)) * (metric === 'revenue' ? 50 : 2);

  const coords = series.map((p, i) => {
    const val = metric === 'revenue' ? p.revenue : p.orders;
    const x = padLeft + (series.length > 1 ? (i / (series.length - 1)) * innerW : innerW / 2);
    const y = padTop + innerH - (val / yMax) * innerH;
    return { x, y, val, point: p };
  });

  const linePath = buildSmoothSplinePath(coords);
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${(padTop + innerH).toFixed(2)} L ${coords[0].x.toFixed(2)} ${(padTop + innerH).toFixed(2)} Z`
      : '';

  const yTicks = [0, 0.33, 0.66, 1].map((frac) => ({
    y: padTop + innerH - frac * innerH,
    label:
      metric === 'revenue'
        ? `₹${Math.round(yMax * frac)}`
        : String(Math.round(yMax * frac)),
  }));

  const activeIdx = hoveredIdx !== null ? hoveredIdx : coords.length - 1;
  const activeCoord = coords[activeIdx];
  const hasAnyData = totalOrders > 0;

  return (
    <section className="dg-admin-glass dg-admin-glass-hover flex h-full flex-col rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-[#94A3B8]">
            <Activity className="h-3.5 w-3.5 text-[#00a8c8] dark:text-[#00e5ff]" />
            <span>Live Order Activity &amp; Revenue</span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="font-mono text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums">
              {metric === 'revenue' ? formatINR(totalRevenue) : `${totalOrders} Orders`}
            </h2>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
              <TrendingUp className="h-3.5 w-3.5" />
              {metric === 'revenue'
                ? `${totalOrders} order${totalOrders !== 1 ? 's' : ''}`
                : `${formatINR(totalRevenue)} revenue`}
              {' · '}
              {range === '7d' ? 'Last 7 days' : 'Today'}
            </span>
          </div>
        </div>

        {/* Interactive segmented controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-white/10 dark:bg-slate-950/40">
            {(
              [
                { id: 'revenue', label: 'Revenue' },
                { id: 'orders', label: 'Orders' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMetric(opt.id)}
                className={`relative rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition whitespace-nowrap cursor-pointer ${
                  metric === opt.id
                    ? 'text-[#04131a]'
                    : 'text-slate-600 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:text-white'
                }`}
              >
                {metric === opt.id && (
                  <motion.span
                    layoutId="chart-metric-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="dg-cyan-pill absolute inset-0 rounded-lg"
                  />
                )}
                <span className="relative z-10">{opt.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center rounded-xl border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-white/10 dark:bg-slate-950/40">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: '7d', label: '7 Days' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition whitespace-nowrap cursor-pointer ${
                  range === opt.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Smooth neon-cyan spline wave SVG */}
      <div className="relative mt-4 min-h-[210px] w-full flex-1">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-full min-h-[205px] w-full overflow-visible"
          role="img"
          aria-label="Live order activity and revenue spline chart"
        >
          <defs>
            <linearGradient id="dgCyanArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isDark ? '#00E5FF' : '#00B8D4'} stopOpacity={isDark ? '0.36' : '0.28'} />
              <stop offset="65%" stopColor={isDark ? '#00D8F6' : '#00A8C8'} stopOpacity={isDark ? '0.08' : '0.06'} />
              <stop offset="100%" stopColor="#00D8F6" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="dgCyanStroke" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#00B8D4" />
              <stop offset="55%" stopColor="#00E5FF" />
              <stop offset="100%" stopColor="#34D399" />
            </linearGradient>
            <filter id="dgNeonGlow" x="-10%" y="-30%" width="120%" height="160%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Horizontal hairline gridlines */}
          {yTicks.map((t, i) => (
            <g key={i}>
              <line
                x1={padLeft}
                y1={t.y}
                x2={width - padRight}
                y2={t.y}
                stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'}
                strokeDasharray="4 6"
              />
              <text
                x={padLeft - 8}
                y={t.y + 4}
                textAnchor="end"
                fontSize="10"
                className="font-mono fill-slate-500 dark:fill-[#94A3B8]"
              >
                {t.label}
              </text>
            </g>
          ))}

          {/* Area fill */}
          {areaPath && (
            <motion.path
              key={`${range}-${metric}-area`}
              d={areaPath}
              fill="url(#dgCyanArea)"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.55 }}
            />
          )}

          {/* Glowing spline stroke */}
          {linePath && (
            <motion.path
              key={`${range}-${metric}-line`}
              d={linePath}
              fill="none"
              stroke="url(#dgCyanStroke)"
              strokeWidth={3}
              strokeLinecap="round"
              filter={isDark ? 'url(#dgNeonGlow)' : undefined}
              initial={{ pathLength: 0, opacity: 0.4 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
            />
          )}

          {/* Active vertical guide */}
          {activeCoord && (
            <line
              x1={activeCoord.x}
              y1={padTop}
              x2={activeCoord.x}
              y2={padTop + innerH}
              stroke={isDark ? 'rgba(0,229,255,0.3)' : 'rgba(0,184,212,0.35)'}
              strokeDasharray="3 4"
            />
          )}

          {/* X-axis labels */}
          {coords.map((c, i) => (
            <text
              key={c.point.label}
              x={c.x}
              y={height - 10}
              textAnchor="middle"
              fontSize="10.5"
              className={`font-medium ${
                i === activeIdx
                  ? 'fill-slate-900 dark:fill-[#00E5FF]'
                  : 'fill-slate-500 dark:fill-[#94A3B8]'
              }`}
            >
              {c.point.label}
            </text>
          ))}

          {/* Interactive hit points */}
          {coords.map((c, i) => {
            const isLatest = i === coords.length - 1;
            const isSelected = i === activeIdx;
            return (
              <g
                key={`pt-${i}`}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx(i)}
                className="cursor-pointer"
              >
                <rect
                  x={c.x - innerW / Math.max(2, coords.length * 2)}
                  y={padTop}
                  width={innerW / Math.max(1, coords.length)}
                  height={innerH + 24}
                  fill="transparent"
                />
                {isLatest && (
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={10}
                    fill="#00E5FF"
                    opacity={0.28}
                    className="animate-route-pulse"
                    style={{ transformOrigin: `${c.x}px ${c.y}px` }}
                  />
                )}
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isSelected ? 5.5 : 3.5}
                  fill={isSelected ? '#00E5FF' : isDark ? '#0b2530' : '#ffffff'}
                  stroke="#00E5FF"
                  strokeWidth={isSelected ? 2.5 : 2}
                />
              </g>
            );
          })}
        </svg>

        {/* Live active point readout */}
        {activeCoord && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 text-xs dark:border-white/10">
            <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-[#94A3B8]">
              <span className="font-bold text-slate-900 dark:text-white">
                {activeCoord.point.label}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-bold text-[#0099b8] dark:text-[#00e5ff] tabular-nums">
                {formatINR(activeCoord.point.revenue)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                {activeCoord.point.orders} order{activeCoord.point.orders !== 1 ? 's' : ''}
              </span>
            </div>
            {!hasAnyData && (
              <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                Wave updates live as prepaid orders arrive
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
