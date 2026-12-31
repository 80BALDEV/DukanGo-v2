import React, { useMemo } from 'react';
import { ChevronRight, MapPin, RotateCcw } from 'lucide-react';
import { FullLocation } from '../../utils/location';

export type LocationLevel = 'state' | 'district' | 'city' | 'village';

export interface LocationSelection {
  state: string;
  district: string;
  city: string;
  village: string;
}

export interface DrilldownMetric<T> {
  key: string;
  label: string;
  tone?: 'default' | 'emerald' | 'amber' | 'rose' | 'sky';
  count: (items: T[]) => number;
}

interface LocationDrilldownPanelProps<T> {
  title: string;
  entityLabel: string;
  items: T[];
  getLocation: (item: T) => FullLocation;
  metrics: DrilldownMetric<T>[];
  selection: LocationSelection;
  onChangeSelection: (next: LocationSelection) => void;
  dataSyncing?: boolean;
}

const LEVEL_ORDER: LocationLevel[] = ['state', 'district', 'city', 'village'];
const LEVEL_LABEL: Record<LocationLevel, string> = {
  state: 'State',
  district: 'District',
  city: 'City',
  village: 'Village / Area',
};

const TONE_CLASS: Record<string, string> = {
  default: 'text-slate-900 dark:text-white',
  emerald: 'text-emerald-700 dark:text-emerald-300',
  amber: 'text-amber-700 dark:text-amber-300',
  rose: 'text-rose-700 dark:text-rose-300',
  sky: 'text-sky-700 dark:text-sky-300',
};

function matchesSelection(loc: FullLocation, sel: LocationSelection): boolean {
  if (sel.state && loc.state !== sel.state) return false;
  if (sel.district && loc.district !== sel.district) return false;
  if (sel.city && loc.city !== sel.city) return false;
  if (sel.village && loc.village !== sel.village) return false;
  return true;
}

export function LocationDrilldownPanel<T>({
  title,
  entityLabel,
  items,
  getLocation,
  metrics,
  selection,
  onChangeSelection,
  dataSyncing = false,
}: LocationDrilldownPanelProps<T>) {
  const activeLevel: LocationLevel = useMemo(() => {
    if (!selection.state) return 'state';
    if (!selection.district) return 'district';
    if (!selection.city) return 'city';
    return 'village';
  }, [selection]);

  const hasFilter = Boolean(
    selection.state || selection.district || selection.city || selection.village
  );

  const { rows, scopedTotal, uniqueCounts } = useMemo(() => {
    const withLoc = items.map((item) => ({ item, loc: getLocation(item) }));
    const states = new Set<string>();
    const districts = new Set<string>();
    const cities = new Set<string>();
    const villages = new Set<string>();

    const scoped: { item: T; loc: FullLocation }[] = [];
    for (const entry of withLoc) {
      if (matchesSelection(entry.loc, selection)) {
        scoped.push(entry);
        states.add(entry.loc.state);
        districts.add(`${entry.loc.state}::${entry.loc.district}`);
        cities.add(`${entry.loc.state}::${entry.loc.district}::${entry.loc.city}`);
        villages.add(
          `${entry.loc.state}::${entry.loc.district}::${entry.loc.city}::${entry.loc.village}`
        );
      }
    }

    // Group strictly within the scoped items for the current active drilldown level
    const groupMap = new Map<string, { name: string; items: T[]; sampleLoc: FullLocation }>();
    const sourceForLevel =
      activeLevel === 'village' && selection.village
        ? withLoc.filter(
            (e) =>
              (!selection.state || e.loc.state === selection.state) &&
              (!selection.district || e.loc.district === selection.district) &&
              (!selection.city || e.loc.city === selection.city)
          )
        : scoped;

    for (const entry of sourceForLevel) {
      const name = entry.loc[activeLevel] || 'Unspecified';
      let bucket = groupMap.get(name);
      if (!bucket) {
        bucket = { name, items: [], sampleLoc: entry.loc };
        groupMap.set(name, bucket);
      }
      bucket.items.push(entry.item);
    }

    const builtRows = Array.from(groupMap.values())
      .map((b) => ({
        name: b.name,
        total: b.items.length,
        counts: metrics.map((m) => m.count(b.items)),
        isSelected: selection[activeLevel] === b.name,
      }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

    return {
      rows: builtRows,
      scopedTotal: scoped.length,
      uniqueCounts: {
        state: states.size,
        district: districts.size,
        city: cities.size,
        village: villages.size,
      },
    };
  }, [items, getLocation, selection, activeLevel, metrics]);

  const handleRowClick = (name: string) => {
    if (activeLevel === 'state') {
      onChangeSelection({ state: name, district: '', city: '', village: '' });
    } else if (activeLevel === 'district') {
      onChangeSelection({ ...selection, district: name, city: '', village: '' });
    } else if (activeLevel === 'city') {
      onChangeSelection({ ...selection, city: name, village: '' });
    } else {
      onChangeSelection({
        ...selection,
        village: selection.village === name ? '' : name,
      });
    }
  };

  const resetFromLevel = (level: LocationLevel | 'all') => {
    if (level === 'all') {
      onChangeSelection({ state: '', district: '', city: '', village: '' });
    } else if (level === 'state') {
      onChangeSelection({ state: selection.state, district: '', city: '', village: '' });
    } else if (level === 'district') {
      onChangeSelection({
        state: selection.state,
        district: selection.district,
        city: '',
        village: '',
      });
    } else if (level === 'city') {
      onChangeSelection({
        state: selection.state,
        district: selection.district,
        city: selection.city,
        village: '',
      });
    }
  };

  const maxTotal = rows.length > 0 ? Math.max(...rows.map((r) => r.total), 1) : 1;

  return (
    <section className="dg-admin-surface rounded-3xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 dg-admin-accent-text" />
            <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
              {title}
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {scopedTotal} {entityLabel} · {uniqueCounts.state} States · {uniqueCounts.district}{' '}
            Districts · {uniqueCounts.city} Cities · {uniqueCounts.village} Villages / Areas
          </p>
        </div>

        {hasFilter && (
          <button
            type="button"
            onClick={() => resetFromLevel('all')}
            className="inline-flex items-center justify-center gap-1.5 self-start sm:self-auto rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Location
          </button>
        )}
      </div>

      {/* Breadcrumb Drill Path */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-100 bg-slate-50/80 px-3 py-2 text-xs dark:border-white/5 dark:bg-white/[0.03]">
        <button
          type="button"
          onClick={() => resetFromLevel('all')}
          className={`rounded-lg px-2 py-1 font-bold transition cursor-pointer ${
            !hasFilter
              ? 'dg-admin-accent-bg'
              : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/10'
          }`}
        >
          All India
        </button>

        {LEVEL_ORDER.map((lvl) => {
          const val = selection[lvl];
          if (!val) return null;
          const isCurrent =
            (lvl === 'state' && !selection.district) ||
            (lvl === 'district' && !selection.city) ||
            (lvl === 'city' && !selection.village) ||
            lvl === 'village';
          return (
            <React.Fragment key={lvl}>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <button
                type="button"
                onClick={() => resetFromLevel(lvl)}
                className={`rounded-lg px-2 py-1 font-bold transition cursor-pointer ${
                  isCurrent
                    ? 'dg-admin-accent-bg'
                    : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-white/10'
                }`}
              >
                <span className="opacity-75 font-semibold mr-1">{LEVEL_LABEL[lvl]}:</span>
                {val}
              </button>
            </React.Fragment>
          );
        })}

        {!selection.village && (
          <>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span className="px-1.5 py-0.5 text-[11px] font-bold dg-admin-accent-text">
              Select {LEVEL_LABEL[activeLevel]}
            </span>
          </>
        )}
      </div>

      {/* Breakdown List */}
      {dataSyncing ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-12 w-full animate-pulse rounded-2xl bg-slate-200/70 dark:bg-white/5"
            />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-7 text-center text-xs font-medium text-slate-500 dark:border-white/10 dark:text-slate-400">
          No {entityLabel.toLowerCase()} found for this location filter.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:border-white/5">
                <th className="py-2 pr-3">{LEVEL_LABEL[activeLevel]}</th>
                {metrics.map((m) => (
                  <th key={m.key} className="px-2 py-2 text-right">
                    {m.label}
                  </th>
                ))}
                <th className="w-8 py-2 pl-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {rows.slice(0, 18).map((row) => {
                const widthPct = Math.max(6, Math.round((row.total / maxTotal) * 100));
                return (
                  <tr
                    key={row.name}
                    onClick={() => handleRowClick(row.name)}
                    className={`group cursor-pointer transition ${
                      row.isSelected
                        ? 'bg-[var(--dg-accent-soft)]'
                        : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <td className="py-2.5 pr-3">
                      <div className="font-bold text-slate-900 dark:text-white">{row.name}</div>
                      <div className="mt-1 h-1.5 w-full max-w-[200px] overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                        <div
                          className="h-full rounded-full dg-admin-accent-bg transition-all"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </td>
                    {metrics.map((m, idx) => (
                      <td
                        key={m.key}
                        className={`px-2 py-2.5 text-right font-extrabold tabular-nums ${
                          TONE_CLASS[m.tone || 'default']
                        }`}
                      >
                        {row.counts[idx]}
                      </td>
                    ))}
                    <td className="py-2.5 pl-2 text-right text-slate-400 group-hover:text-slate-700 dark:group-hover:text-white">
                      <ChevronRight className="ml-auto h-4 w-4" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length > 18 && (
            <p className="mt-2 text-center text-[11px] font-medium text-slate-400">
              Showing top 18 of {rows.length} {LEVEL_LABEL[activeLevel].toLowerCase()} groups — use
              filters below to narrow further.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
