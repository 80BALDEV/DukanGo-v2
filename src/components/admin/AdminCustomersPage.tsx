import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Copy,
  Loader2,
  MapPin,
  Phone,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { CustomerProfileDoc, OrderDoc } from '../../types/firebase';
import { useToast } from '../../context/ToastContext';
import { formatINR, formatJoinedDate, getLastActiveInfo, sanitizeUrl } from '../../utils/format';
import { getDisplayIdCode, isValidIdCode } from '../../utils/idCode';
import { FullLocation, inferFullLocation } from '../../utils/location';
import { Skeleton, TableRowSkeletonList } from '../Skeleton';
import {
  getAvatarTone,
  getInitials,
  ProfileDrawerTarget,
  toJsDate,
} from './adminTypes';
import {
  DrilldownMetric,
  LocationDrilldownPanel,
  LocationSelection,
} from './LocationDrilldownPanel';

interface AdminCustomersPageProps {
  customers: CustomerProfileDoc[];
  orders: OrderDoc[];
  dataSyncing: boolean;
  backfillingIds: boolean;
  onBackfillIds: () => void;
  onOpenProfile: (target: ProfileDrawerTarget) => void;
  hasMoreCustomers?: boolean;
  loadingMoreCustomers?: boolean;
  onLoadMoreCustomers?: () => void;
}

type CustomerStatusFilter = 'ALL' | 'ACTIVE_ORDER' | 'ORDERED' | 'NEW' | 'MISSING_ID';

interface EnrichedCustomer {
  doc: CustomerProfileDoc;
  loc: FullLocation;
  idCode: string;
  hasValidId: boolean;
  orderCount: number;
  activeOrderCount: number;
  totalSpent: number;
  isActiveToday: boolean;
  isNewThisWeek: boolean;
}

const ACTIVE_ORDER_STATUSES = new Set([
  'PLACED',
  'ACCEPTED',
  'RIDER_ASSIGNED',
  'PICKED_UP',
  'RETURNING_TO_SHOP',
]);

export const AdminCustomersPage: React.FC<AdminCustomersPageProps> = ({
  customers,
  orders,
  dataSyncing,
  backfillingIds,
  onBackfillIds,
  onOpenProfile,
  hasMoreCustomers = false,
  loadingMoreCustomers = false,
  onLoadMoreCustomers,
}) => {
  const { notify } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<CustomerStatusFilter>('ALL');
  const [locSel, setLocSel] = useState<LocationSelection>({
    state: '',
    district: '',
    city: '',
    village: '',
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const enriched = useMemo<EnrichedCustomer[]>(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;

    const orderStats = new Map<
      string,
      { total: number; active: number; spent: number; orderedToday: boolean }
    >();
    for (const o of orders) {
      let s = orderStats.get(o.customerId);
      if (!s) {
        s = { total: 0, active: 0, spent: 0, orderedToday: false };
        orderStats.set(o.customerId, s);
      }
      s.total += 1;
      if (ACTIVE_ORDER_STATUSES.has(o.status)) s.active += 1;
      if (o.status !== 'REJECTED' && o.status !== 'CANCELLED_BY_CUSTOMER') {
        s.spent += o.totalAmount || 0;
      }
      const oDate = toJsDate(o.createdAt);
      if (oDate && oDate.getTime() >= startOfToday) s.orderedToday = true;
    }

    return customers.map((c) => {
      const loc = inferFullLocation({
        state: c.state,
        district: c.district,
        city: c.city,
        village: c.village,
        address: c.address,
        landmark: c.landmark,
        lat: c.lat,
        lng: c.lng,
      });
      const stats = orderStats.get(c.uid);
      const updated = toJsDate(c.updatedAt || c.createdAt);
      const created = toJsDate(c.createdAt);
      const isActiveToday =
        Boolean(stats?.orderedToday) ||
        Boolean(updated && updated.getTime() >= startOfToday);
      const isNewThisWeek = Boolean(created && created.getTime() >= sevenDaysAgo);
      const hasValidId = isValidIdCode(c.idCode);

      return {
        doc: c,
        loc,
        idCode: getDisplayIdCode(c.idCode, 'customer'),
        hasValidId,
        orderCount: stats?.total || 0,
        activeOrderCount: stats?.active || 0,
        totalSpent: stats?.spent || 0,
        isActiveToday,
        isNewThisWeek,
      };
    });
  }, [customers, orders]);

  const kpis = useMemo(() => {
    const states = new Set<string>();
    const districts = new Set<string>();
    const cities = new Set<string>();
    const villages = new Set<string>();
    let activeToday = 0;
    let newThisWeek = 0;
    let missingIdCount = 0;

    for (const item of enriched) {
      if (item.isActiveToday) activeToday += 1;
      if (item.isNewThisWeek) newThisWeek += 1;
      if (!item.hasValidId) missingIdCount += 1;
      states.add(item.loc.state);
      districts.add(`${item.loc.state}::${item.loc.district}`);
      cities.add(`${item.loc.state}::${item.loc.district}::${item.loc.city}`);
      villages.add(
        `${item.loc.state}::${item.loc.district}::${item.loc.city}::${item.loc.village}`
      );
    }

    return {
      total: enriched.length,
      activeToday,
      newThisWeek,
      statesCount: states.size,
      districtsCount: districts.size,
      citiesCount: cities.size,
      villagesCount: villages.size,
      missingIdCount,
    };
  }, [enriched]);

  const drillMetrics = useMemo<DrilldownMetric<EnrichedCustomer>[]>(
    () => [
      { key: 'total', label: 'Total', count: (arr) => arr.length },
      {
        key: 'active',
        label: 'Active Today',
        tone: 'emerald',
        count: (arr) => arr.filter((x) => x.isActiveToday).length,
      },
      {
        key: 'ordered',
        label: 'Ordered',
        tone: 'sky',
        count: (arr) => arr.filter((x) => x.orderCount > 0).length,
      },
      {
        key: 'new',
        label: 'New 7d',
        tone: 'amber',
        count: (arr) => arr.filter((x) => x.isNewThisWeek).length,
      },
    ],
    []
  );

  // Dropdown options cascade properly across State -> District -> City -> Village
  const options = useMemo(() => {
    const stateSet = new Set<string>();
    const districtSet = new Set<string>();
    const citySet = new Set<string>();
    const villageSet = new Set<string>();

    for (const item of enriched) {
      stateSet.add(item.loc.state);
      if (!locSel.state || item.loc.state === locSel.state) {
        districtSet.add(item.loc.district);
      }
      if (
        (!locSel.state || item.loc.state === locSel.state) &&
        (!locSel.district || item.loc.district === locSel.district)
      ) {
        citySet.add(item.loc.city);
      }
      if (
        (!locSel.state || item.loc.state === locSel.state) &&
        (!locSel.district || item.loc.district === locSel.district) &&
        (!locSel.city || item.loc.city === locSel.city)
      ) {
        villageSet.add(item.loc.village);
      }
    }

    return {
      states: Array.from(stateSet).sort(),
      districts: Array.from(districtSet).sort(),
      cities: Array.from(citySet).sort(),
      villages: Array.from(villageSet).sort(),
    };
  }, [enriched, locSel]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const digitsOnly = q.replace(/\D/g, '');
    return enriched.filter((item) => {
      if (locSel.state && item.loc.state !== locSel.state) return false;
      if (locSel.district && item.loc.district !== locSel.district) return false;
      if (locSel.city && item.loc.city !== locSel.city) return false;
      if (locSel.village && item.loc.village !== locSel.village) return false;

      if (statusFilter === 'ACTIVE_ORDER' && item.activeOrderCount === 0) return false;
      if (statusFilter === 'ORDERED' && item.orderCount === 0) return false;
      if (statusFilter === 'NEW' && !item.isNewThisWeek) return false;
      if (statusFilter === 'MISSING_ID' && item.hasValidId) return false;

      if (q) {
        const hay = `${item.idCode} ${item.doc.name} ${item.doc.phone} ${item.doc.email || ''} ${item.loc.state} ${item.loc.district} ${item.loc.city} ${item.loc.village} ${item.doc.address}`.toLowerCase();
        const phoneDigits = (item.doc.phone || '').replace(/\D/g, '');
        if (!hay.includes(q) && !(digitsOnly.length >= 3 && phoneDigits.includes(digitsOnly))) {
          return false;
        }
      }
      return true;
    });
  }, [enriched, locSel, statusFilter, searchQuery]);

  const copyIdCode = async (e: React.MouseEvent, code: string) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(code);
      notify(`Copied ${code}`, 'success');
      window.setTimeout(() => setCopiedId((prev) => (prev === code ? null : prev)), 1600);
    } catch {
      notify('Could not copy ID', 'error');
    }
  };

  const hasAnyFilter = Boolean(
    searchQuery.trim() ||
      statusFilter !== 'ALL' ||
      locSel.state ||
      locSel.district ||
      locSel.city ||
      locSel.village
  );

  return (
    <motion.div
      key="tab-customers"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.24 }}
      className="space-y-5"
    >
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--dg-accent-soft)] px-2.5 py-0.5 text-[11px] font-bold dg-admin-accent-text">
            <Users className="h-3 w-3" /> Customers Directory · Separate Registry
          </span>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Customers
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Strictly registered customer accounts only — zero shopkeepers or riders mixed in.
          </p>
        </div>

        <button
          type="button"
          disabled={backfillingIds}
          onClick={onBackfillIds}
          className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold disabled:opacity-60 cursor-pointer ${
            kpis.missingIdCount > 0
              ? 'dg-admin-btn-primary'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          {backfillingIds
            ? 'Assigning IDs...'
            : kpis.missingIdCount > 0
              ? `Assign Missing IDs (${kpis.missingIdCount})`
              : 'Assign Missing IDs'}
        </button>
      </div>

      {/* Dedicated Customer KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="dg-admin-surface rounded-3xl p-4 sm:p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Customers</p>
          {dataSyncing ? (
            <Skeleton className="mt-2 h-8 w-16 rounded-xl" />
          ) : (
            <p className="mt-1.5 text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {kpis.total}
            </p>
          )}
          <p className="mt-1 text-[11px] font-medium text-slate-400">ID Prefix: DG-C-</p>
        </div>

        <div className="dg-admin-surface rounded-3xl p-4 sm:p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Active Today</p>
          {dataSyncing ? (
            <Skeleton className="mt-2 h-8 w-16 rounded-xl" />
          ) : (
            <p className="mt-1.5 text-3xl font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {kpis.activeToday}
            </p>
          )}
          <p className="mt-1 text-[11px] font-medium text-slate-400">Ordered or active today</p>
        </div>

        <div className="dg-admin-surface rounded-3xl p-4 sm:p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">New This Week</p>
          {dataSyncing ? (
            <Skeleton className="mt-2 h-8 w-16 rounded-xl" />
          ) : (
            <p className="mt-1.5 text-3xl font-extrabold text-sky-700 dark:text-sky-300 tabular-nums">
              {kpis.newThisWeek}
            </p>
          )}
          <p className="mt-1 text-[11px] font-medium text-slate-400">Registered last 7 days</p>
        </div>

        <div className="dg-admin-surface rounded-3xl p-4 sm:p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Locations Covered
          </p>
          {dataSyncing ? (
            <Skeleton className="mt-2 h-8 w-20 rounded-xl" />
          ) : (
            <p className="mt-1.5 text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {kpis.citiesCount}
            </p>
          )}
          <p className="mt-1 text-[11px] font-medium text-slate-400 tabular-nums">
            {kpis.statesCount} States · {kpis.districtsCount} Dist. · {kpis.villagesCount} Areas
          </p>
        </div>
      </div>

      {/* 4-Level Location Drilldown (Customers ONLY) */}
      <LocationDrilldownPanel
        title="Customer Location Drilldown"
        entityLabel="Customers"
        items={enriched}
        getLocation={(item) => item.loc}
        metrics={drillMetrics}
        selection={locSel}
        onChangeSelection={setLocSel}
        dataSyncing={dataSyncing}
      />

      {/* Universal Search & Filters */}
      <section className="dg-admin-surface rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by ID (DG-C-1001), phone number, name, email, or village..."
              className="min-h-[42px] w-full rounded-2xl border border-slate-200 bg-slate-50/70 pl-10 pr-9 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[var(--dg-accent)] focus:bg-white focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap">
            <select
              value={locSel.state}
              onChange={(e) =>
                setLocSel({ state: e.target.value, district: '', city: '', village: '' })
              }
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-[#131c18] dark:text-slate-200"
            >
              <option value="">All States</option>
              {options.states.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={locSel.district}
              onChange={(e) =>
                setLocSel({ ...locSel, district: e.target.value, city: '', village: '' })
              }
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-[#131c18] dark:text-slate-200"
            >
              <option value="">All Districts</option>
              {options.districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              value={locSel.city}
              onChange={(e) => setLocSel({ ...locSel, city: e.target.value, village: '' })}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-[#131c18] dark:text-slate-200"
            >
              <option value="">All Cities</option>
              {options.cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={locSel.village}
              onChange={(e) => setLocSel({ ...locSel, village: e.target.value })}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-[#131c18] dark:text-slate-200"
            >
              <option value="">All Villages / Areas</option>
              {options.villages.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as CustomerStatusFilter)}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-[#131c18] dark:text-slate-200"
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE_ORDER">Active Order</option>
              <option value="ORDERED">Ordered Before</option>
              <option value="NEW">New (7d)</option>
              <option value="MISSING_ID">Missing ID Code</option>
            </select>

            {hasAnyFilter && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                  setLocSel({ state: '', district: '', city: '', village: '' });
                }}
                className="min-h-[40px] rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="font-semibold tabular-nums">
            Showing <strong className="text-slate-900 dark:text-white">{filtered.length}</strong> of{' '}
            {enriched.length} customers
          </span>
        </div>

        {dataSyncing ? (
          <TableRowSkeletonList count={4} heightClass="h-16" />
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 py-12 text-center text-xs font-medium text-slate-500 dark:border-white/10 dark:text-slate-400">
            No customers match the current search or location filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:border-white/5">
                  <th className="py-2.5 pr-3">Customer ID</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Phone</th>
                  <th className="py-2.5 px-3">Location (Village · City · Dist · State)</th>
                  <th className="py-2.5 px-3 text-right">Orders / Spent</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {filtered.map((item) => {
                  const c = item.doc;
                  const avatar = sanitizeUrl(c.photoUrl);
                  const lastActive = getLastActiveInfo(c.updatedAt || c.createdAt);
                  const statusLabel =
                    item.activeOrderCount > 0
                      ? `${item.activeOrderCount} Active`
                      : item.orderCount > 0
                        ? 'Ordered'
                        : item.isNewThisWeek
                          ? 'New'
                          : 'Registered';

                  return (
                    <tr
                      key={c.uid}
                      onClick={() => onOpenProfile({ kind: 'customer', data: c })}
                      className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                    >
                      <td className="py-3 pr-3">
                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] font-extrabold text-slate-800 dark:border-white/10 dark:bg-white/5 dark:text-emerald-300">
                          <span>{item.idCode}</span>
                          {item.hasValidId && (
                            <button
                              type="button"
                              onClick={(e) => void copyIdCode(e, item.idCode)}
                              aria-label={`Copy ${item.idCode}`}
                              className="text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            >
                              {copiedId === item.idCode ? (
                                <Check className="h-3 w-3 text-emerald-500" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          {avatar ? (
                            <img
                              src={avatar}
                              alt={c.name}
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 shrink-0 rounded-full object-cover"
                            />
                          ) : (
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${getAvatarTone(c.uid)}`}
                            >
                              {getInitials(c.name || 'Customer')}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-bold text-slate-900 dark:text-white">
                              {c.name || 'DukanGo Customer'}
                            </p>
                            <p className="truncate text-[11px] text-slate-400">
                              {lastActive.label}
                            </p>
                            <p className="truncate text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                              Joined on: {formatJoinedDate(c.joinedAt || c.createdAt || c.registeredAt)}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 font-mono font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {c.phone || '-'}
                      </td>

                      <td className="py-3 px-3">
                        <p className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200">
                          <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                          <span>
                            {item.loc.village}, {item.loc.city}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {item.loc.district} · {item.loc.state}
                        </p>
                      </td>

                      <td className="py-3 px-3 text-right tabular-nums">
                        <p className="font-extrabold text-slate-900 dark:text-white">
                          {item.orderCount} orders
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {formatINR(item.totalSpent)}
                        </p>
                      </td>

                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            item.activeOrderCount > 0
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : item.orderCount > 0
                                ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </td>

                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {c.phone && (
                            <a
                              href={`tel:${c.phone}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
                              aria-label={`Call ${c.name}`}
                            >
                              <Phone className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenProfile({ kind: 'customer', data: c });
                            }}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/10 cursor-pointer"
                          >
                            View
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {onLoadMoreCustomers && hasMoreCustomers && (
          <div className="flex justify-center pt-4">
            <button
              type="button"
              onClick={onLoadMoreCustomers}
              disabled={loadingMoreCustomers}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-5 text-xs font-bold text-slate-800 dark:text-slate-100 transition hover:border-cyan-400/50 disabled:opacity-60 cursor-pointer"
            >
              {loadingMoreCustomers && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{loadingMoreCustomers ? 'Loading users...' : 'Load More Users'}</span>
            </button>
          </div>
        )}
      </section>
    </motion.div>
  );
};
