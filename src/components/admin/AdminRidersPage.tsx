import React, { Suspense, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bike,
  Check,
  Copy,
  MapPin,
  PauseCircle,
  Phone,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { pauseRiderOffline, setRiderApprovalStatus } from '../../firebase/firestoreService';
import {
  formatUnblockDate,
  getEffectiveAccountStatus,
  wasPartnerResubmitted,
} from '../../utils/accountHelpers';
import { OrderDoc, RiderDoc, RiderKycDoc, ShopDoc } from '../../types/firebase';
import { useToast } from '../../context/ToastContext';
import { formatINR, sanitizeUrl } from '../../utils/format';
import { getDisplayIdCode, isValidIdCode } from '../../utils/idCode';
import { FullLocation, inferFullLocation } from '../../utils/location';
import { Skeleton, TableRowSkeletonList } from '../Skeleton';
import { getAvatarTone, getInitials, ProfileDrawerTarget } from './adminTypes';
const AdminFleetMapCard = React.lazy(() =>
  import('./AdminFleetMapCard').then((m) => ({ default: m.AdminFleetMapCard }))
);
import {
  DrilldownMetric,
  LocationDrilldownPanel,
  LocationSelection,
} from './LocationDrilldownPanel';

interface AdminRidersPageProps {
  riders: RiderDoc[];
  shops?: ShopDoc[];
  orders: OrderDoc[];
  riderKycMap: Record<string, RiderKycDoc>;
  onTheWayRiderIds: Set<string>;
  dataSyncing: boolean;
  backfillingIds: boolean;
  onBackfillIds: () => void;
  onOpenProfile: (target: ProfileDrawerTarget) => void;
}

type RiderStatusFilter =
  | 'ALL'
  | 'ONLINE'
  | 'ON_DELIVERY'
  | 'OFFLINE'
  | 'PENDING_KYC'
  | 'BLOCKED'
  | 'REJECTED'
  | 'MISSING_ID';

interface EnrichedRider {
  doc: RiderDoc;
  kyc?: RiderKycDoc;
  loc: FullLocation;
  idCode: string;
  hasValidId: boolean;
  trips: number;
  isOnDelivery: boolean;
  phone: string;
}

export const AdminRidersPage: React.FC<AdminRidersPageProps> = ({
  riders,
  shops = [],
  orders,
  riderKycMap,
  onTheWayRiderIds,
  dataSyncing,
  backfillingIds,
  onBackfillIds,
  onOpenProfile,
}) => {
  const { notify } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<RiderStatusFilter>('ALL');
  const [locSel, setLocSel] = useState<LocationSelection>({
    state: '',
    district: '',
    city: '',
    village: '',
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const enriched = useMemo<EnrichedRider[]>(() => {
    const tripMap = new Map<string, number>();
    for (const o of orders) {
      if (o.riderId && (o.status === 'DELIVERED' || o.status === 'RETURNED_TO_SHOP')) {
        tripMap.set(o.riderId, (tripMap.get(o.riderId) || 0) + 1);
      }
    }

    return riders.map((r) => {
      const kyc = riderKycMap[r.uid];
      const loc = inferFullLocation({
        state: r.state,
        district: r.district,
        city: r.city,
        village: r.village,
        address: r.area,
        lat: r.lat,
        lng: r.lng,
      });
      return {
        doc: r,
        kyc,
        loc,
        idCode: getDisplayIdCode(r.idCode, 'rider'),
        hasValidId: isValidIdCode(r.idCode),
        trips: tripMap.get(r.uid) || r.completedOrdersCount || 0,
        isOnDelivery: onTheWayRiderIds.has(r.uid),
        phone: kyc?.phone || '',
      };
    });
  }, [riders, orders, riderKycMap, onTheWayRiderIds]);

  const kpis = useMemo(() => {
    let online = 0;
    let onDelivery = 0;
    let offline = 0;
    let pendingKyc = 0;
    let missingIdCount = 0;

    for (const item of enriched) {
      if (!item.hasValidId) missingIdCount += 1;
      if (item.doc.approvalStatus === 'PENDING_KYC') {
        pendingKyc += 1;
      } else if (item.doc.approvalStatus === 'APPROVED') {
        if (item.isOnDelivery) {
          onDelivery += 1;
          online += 1;
        } else if (item.doc.isOnline) {
          online += 1;
        } else {
          offline += 1;
        }
      } else {
        offline += 1;
      }
    }

    return {
      total: enriched.length,
      online,
      onDelivery,
      offline,
      pendingKyc,
      missingIdCount,
    };
  }, [enriched]);

  const drillMetrics = useMemo<DrilldownMetric<EnrichedRider>[]>(
    () => [
      { key: 'total', label: 'Total', count: (arr) => arr.length },
      {
        key: 'online',
        label: 'Online',
        tone: 'emerald',
        count: (arr) =>
          arr.filter((x) => x.doc.approvalStatus === 'APPROVED' && x.doc.isOnline).length,
      },
      {
        key: 'offline',
        label: 'Offline',
        tone: 'sky',
        count: (arr) =>
          arr.filter((x) => x.doc.approvalStatus === 'APPROVED' && !x.doc.isOnline).length,
      },
      {
        key: 'pending',
        label: 'Pending KYC',
        tone: 'amber',
        count: (arr) => arr.filter((x) => x.doc.approvalStatus === 'PENDING_KYC').length,
      },
    ],
    []
  );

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
      const r = item.doc;
      if (locSel.state && item.loc.state !== locSel.state) return false;
      if (locSel.district && item.loc.district !== locSel.district) return false;
      if (locSel.city && item.loc.city !== locSel.city) return false;
      if (locSel.village && item.loc.village !== locSel.village) return false;

      if (statusFilter === 'ONLINE' && !(r.approvalStatus === 'APPROVED' && r.isOnline)) {
        return false;
      }
      if (statusFilter === 'ON_DELIVERY' && !item.isOnDelivery) return false;
      if (statusFilter === 'OFFLINE' && !(r.approvalStatus === 'APPROVED' && !r.isOnline)) {
        return false;
      }
      if (statusFilter === 'PENDING_KYC' && r.approvalStatus !== 'PENDING_KYC') return false;
      if (statusFilter === 'BLOCKED' && r.approvalStatus !== 'BLOCKED') return false;
      if (statusFilter === 'REJECTED' && r.approvalStatus !== 'REJECTED') return false;
      if (statusFilter === 'MISSING_ID' && item.hasValidId) return false;

      if (q) {
        const hay = `${item.idCode} ${r.name} ${item.phone} ${r.vehicle} ${item.kyc?.vehicleNumber || ''} ${item.loc.state} ${item.loc.district} ${item.loc.city} ${item.loc.village} ${r.area}`.toLowerCase();
        const phoneDigits = item.phone.replace(/\D/g, '');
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
      key="tab-riders"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.24 }}
      className="space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--dg-accent-soft)] px-2.5 py-0.5 text-[11px] font-bold dg-admin-accent-text">
            <Bike className="h-3 w-3" /> Delivery Fleet · Separate Registry
          </span>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Riders / Delivery Fleet
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Strictly delivery riders only — online/offline status across every State, District, City &amp; Village.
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

      {/* Dedicated Rider KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="dg-admin-surface rounded-3xl p-4 sm:p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Riders</p>
          {dataSyncing ? (
            <Skeleton className="mt-2 h-8 w-16 rounded-xl" />
          ) : (
            <p className="mt-1.5 text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {kpis.total}
            </p>
          )}
          <p className="mt-1 text-[11px] font-medium text-slate-400">ID Prefix: DG-R-</p>
        </div>

        <div className="dg-admin-surface rounded-3xl p-4 sm:p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Active / Online
          </p>
          {dataSyncing ? (
            <Skeleton className="mt-2 h-8 w-16 rounded-xl" />
          ) : (
            <p className="mt-1.5 text-3xl font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {kpis.online}
            </p>
          )}
          <p className="mt-1 text-[11px] font-medium text-slate-400 tabular-nums">
            {kpis.onDelivery} on active delivery
          </p>
        </div>

        <div className="dg-admin-surface rounded-3xl p-4 sm:p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Offline</p>
          {dataSyncing ? (
            <Skeleton className="mt-2 h-8 w-16 rounded-xl" />
          ) : (
            <p className="mt-1.5 text-3xl font-extrabold text-sky-700 dark:text-sky-300 tabular-nums">
              {kpis.offline}
            </p>
          )}
          <p className="mt-1 text-[11px] font-medium text-slate-400">Currently signed off</p>
        </div>

        <div className="dg-admin-surface rounded-3xl p-4 sm:p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Pending KYC</p>
          {dataSyncing ? (
            <Skeleton className="mt-2 h-8 w-16 rounded-xl" />
          ) : (
            <p className="mt-1.5 text-3xl font-extrabold text-amber-700 dark:text-amber-300 tabular-nums">
              {kpis.pendingKyc}
            </p>
          )}
          <p className="mt-1 text-[11px] font-medium text-slate-400">Awaiting verification</p>
        </div>
      </div>

      {/* Live Leaflet Fleet Tracker Map */}
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-3xl" />}>
        <AdminFleetMapCard riders={riders} shops={shops} onTheWayRiderIds={onTheWayRiderIds} />
      </Suspense>

      {/* 4-Level Location Drilldown (Riders ONLY) */}
      <LocationDrilldownPanel
        title="Rider Fleet Location Drilldown"
        entityLabel="Riders"
        items={enriched}
        getLocation={(item) => item.loc}
        metrics={drillMetrics}
        selection={locSel}
        onChangeSelection={setLocSel}
        dataSyncing={dataSyncing}
      />

      {/* Search & Filters */}
      <section className="dg-admin-surface rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by ID (DG-R-1001), phone number, rider name, vehicle, or village..."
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
              onChange={(e) => setStatusFilter(e.target.value as RiderStatusFilter)}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-[#131c18] dark:text-slate-200"
            >
              <option value="ALL">All Status</option>
              <option value="ONLINE">Active / Online</option>
              <option value="ON_DELIVERY">On Delivery</option>
              <option value="OFFLINE">Approved · Offline</option>
              <option value="PENDING_KYC">Pending KYC</option>
              <option value="BLOCKED">Blocked</option>
              <option value="REJECTED">Rejected</option>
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
            {enriched.length} riders
          </span>
        </div>

        {dataSyncing ? (
          <TableRowSkeletonList count={4} heightClass="h-16" />
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 py-12 text-center text-xs font-medium text-slate-500 dark:border-white/10 dark:text-slate-400">
            No riders match the current search or location filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[840px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:border-white/5">
                  <th className="py-2.5 pr-3">Rider ID</th>
                  <th className="py-2.5 px-3">Rider &amp; Vehicle</th>
                  <th className="py-2.5 px-3">Phone</th>
                  <th className="py-2.5 px-3">Location (Village · City · Dist · State)</th>
                  <th className="py-2.5 px-3 text-right">Trips / Pocket</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {filtered.map((item) => {
                  const r = item.doc;
                  const avatar = sanitizeUrl(item.kyc?.profilePhotoUrl || r.photoUrl);
                  const statusLabel =
                    r.approvalStatus === 'PENDING_KYC'
                      ? 'Pending KYC'
                      : item.isOnDelivery
                        ? 'On Delivery'
                        : r.approvalStatus === 'APPROVED'
                          ? r.isOnline
                            ? 'Online'
                            : 'Offline'
                          : r.approvalStatus;

                  return (
                    <tr
                      key={r.uid}
                      onClick={() => onOpenProfile({ kind: 'rider', data: r })}
                      className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                    >
                      <td className="py-3 pr-3">
                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] font-extrabold text-slate-800 dark:border-white/10 dark:bg-white/5 dark:text-amber-300">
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
                              alt={r.name}
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 shrink-0 rounded-full object-cover"
                            />
                          ) : (
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${getAvatarTone(r.uid)}`}
                            >
                              {getInitials(r.name)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-bold text-slate-900 dark:text-white">
                              {r.name}
                            </p>
                            <p className="truncate text-[11px] text-slate-400">
                              {r.vehicle}
                              {item.kyc?.vehicleNumber ? ` · ${item.kyc.vehicleNumber}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 font-mono font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {item.phone || '-'}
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
                          {item.trips} trips
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          Pocket: {formatINR(r.pocketBalance || 0)}
                        </p>
                        {typeof r.maxCashLimit === 'number' && r.maxCashLimit > 0 && (
                          <p className="font-mono text-[10px] text-amber-500">
                            COD Limit: {formatINR(r.availableCashLimit ?? r.maxCashLimit)} / {formatINR(r.maxCashLimit)}
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              getEffectiveAccountStatus(r) !== 'active'
                                ? 'bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-600/60'
                                : r.approvalStatus === 'APPROVED' && r.isOnline
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : r.approvalStatus === 'PENDING_KYC'
                                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                    : r.approvalStatus === 'BLOCKED' || r.approvalStatus === 'REJECTED'
                                      ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                      : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                            }`}
                          >
                            {getEffectiveAccountStatus(r) === 'temp_blocked'
                              ? `Suspended · ${formatUnblockDate(r.blockedUntil)}`
                              : getEffectiveAccountStatus(r) === 'perm_blocked'
                                ? 'Perm Blocked'
                                : statusLabel}
                          </span>
                          {wasPartnerResubmitted(r, item.kyc) && (
                            <span className="rounded-md bg-sky-500/15 border border-sky-400/40 px-1.5 py-0.5 text-[9px] font-extrabold text-sky-700 dark:text-sky-300">
                              Resubmitted
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {item.phone && (
                            <a
                              href={`tel:${item.phone}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
                              aria-label={`Call ${r.name}`}
                            >
                              <Phone className="h-3.5 w-3.5" />
                            </a>
                          )}
                          {r.approvalStatus !== 'APPROVED' ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setRiderApprovalStatus(r.uid, 'APPROVED')
                                  .then(() => notify(`${r.name} approved live!`, 'success'))
                                  .catch(() => notify('Update failed', 'error'));
                              }}
                              className="dg-admin-btn-primary rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
                            >
                              Approve
                            </button>
                          ) : r.isOnline ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                pauseRiderOffline(r.uid)
                                  .then(() => notify(`${r.name} paused offline.`, 'info'))
                                  .catch(() => notify('Update failed', 'error'));
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300 cursor-pointer"
                              aria-label={`Pause ${r.name}`}
                            >
                              <PauseCircle className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenProfile({ kind: 'rider', data: r });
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
      </section>
    </motion.div>
  );
};
