import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Copy,
  ExternalLink,
  MapPin,
  PauseCircle,
  Phone,
  Search,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import { setShopApprovalStatus, toggleProductStock } from '../../firebase/firestoreService';
import {
  formatUnblockDate,
  getEffectiveAccountStatus,
  wasPartnerResubmitted,
} from '../../utils/accountHelpers';
import { OrderDoc, ProductDoc, ShopDoc, ShopKycDoc } from '../../types/firebase';
import { useToast } from '../../context/ToastContext';
import { formatINR, formatJoinedDate, sanitizeUrl } from '../../utils/format';
import { getDisplayIdCode, isValidIdCode } from '../../utils/idCode';
import { extractPincodeFromText, FullLocation, inferFullLocation, normalizePincode } from '../../utils/location';
import { Skeleton, TableRowSkeletonList } from '../Skeleton';
import { getShopPauseRemainingMin, isShopAutoPaused } from '../../utils/orderHelpers';
import { getAvatarTone, getInitials, ProfileDrawerTarget } from './adminTypes';
import {
  DrilldownMetric,
  LocationDrilldownPanel,
  LocationSelection,
} from './LocationDrilldownPanel';

interface AdminShopkeepersPageProps {
  shops: ShopDoc[];
  orders: OrderDoc[];
  products?: ProductDoc[];
  shopKycMap: Record<string, ShopKycDoc>;
  dataSyncing: boolean;
  backfillingIds: boolean;
  onBackfillIds: () => void;
  onOpenProfile: (target: ProfileDrawerTarget) => void;
}

type ShopStatusFilter =
  | 'ALL'
  | 'APPROVED_OPEN'
  | 'APPROVED_CLOSED'
  | 'PENDING_KYC'
  | 'PAUSED'
  | 'REJECTED'
  | 'MISSING_ID';

interface EnrichedShop {
  doc: ShopDoc;
  kyc?: ShopKycDoc;
  loc: FullLocation;
  pincode: string;
  idCode: string;
  hasValidId: boolean;
  orderCount: number;
  todayOrders: number;
  todaySales: number;
  revenue: number;
  settlementStatus: 'Paid' | 'Processing';
  phone: string;
}

export const AdminShopkeepersPage: React.FC<AdminShopkeepersPageProps> = ({
  shops,
  orders,
  products = [],
  shopKycMap,
  dataSyncing,
  backfillingIds,
  onBackfillIds,
  onOpenProfile,
}) => {
  const { notify } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ShopStatusFilter>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [pincodeFilter, setPincodeFilter] = useState<string>('');
  const [locSel, setLocSel] = useState<LocationSelection>({
    state: '',
    district: '',
    city: '',
    village: '',
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const enriched = useMemo<EnrichedShop[]>(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();
    const revMap = new Map<
      string,
      { count: number; rev: number; todayOrd: number; todayRev: number; hasUnpaid: boolean }
    >();
    for (const o of orders) {
      if (o.status === 'REJECTED' || o.status === 'CANCELLED_BY_CUSTOMER') continue;
      let cur = revMap.get(o.shopId);
      if (!cur) {
        cur = { count: 0, rev: 0, todayOrd: 0, todayRev: 0, hasUnpaid: false };
        revMap.set(o.shopId, cur);
      }
      const createdMs = o.createdAt?.toMillis ? o.createdAt.toMillis() : 0;
      if (createdMs >= todayMs) {
        cur.todayOrd += 1;
        cur.todayRev += o.totalAmount || 0;
      }
      if (o.status === 'DELIVERED') {
        cur.count += 1;
        cur.rev += o.subtotal || 0;
        if (!o.shopPayoutSettled) cur.hasUnpaid = true;
      }
    }

    return shops.map((s) => {
      const kyc = shopKycMap[s.id];
      const loc = inferFullLocation({
        state: s.state,
        district: s.district,
        city: s.city,
        village: s.village,
        address: s.address,
        landmark: s.landmark,
        lat: s.lat,
        lng: s.lng,
      });
      const stats = revMap.get(s.id);
      const pincode = normalizePincode(s.pincode) || extractPincodeFromText(s.address);
      return {
        doc: s,
        kyc,
        loc,
        pincode,
        idCode: getDisplayIdCode(s.idCode, 'shop'),
        hasValidId: isValidIdCode(s.idCode),
        orderCount: stats?.count || 0,
        todayOrders: stats?.todayOrd || 0,
        todaySales: stats?.todayRev || 0,
        revenue: stats?.rev || 0,
        settlementStatus: stats?.hasUnpaid ? 'Processing' : 'Paid',
        phone: kyc?.phone || '',
      };
    });
  }, [shops, orders, shopKycMap]);

  const outOfStockProducts = useMemo(
    () => products.filter((p) => p.inStock === false),
    [products]
  );

  const kpis = useMemo(() => {
    let approvedLive = 0;
    let approvedOpen = 0;
    let pendingKyc = 0;
    let closedOrOffline = 0;
    let missingIdCount = 0;

    for (const item of enriched) {
      if (!item.hasValidId) missingIdCount += 1;
      if (item.doc.approvalStatus === 'APPROVED') {
        approvedLive += 1;
        if (item.doc.isOpen) approvedOpen += 1;
        else closedOrOffline += 1;
      } else if (item.doc.approvalStatus === 'PENDING_KYC') {
        pendingKyc += 1;
      } else {
        closedOrOffline += 1;
      }
    }

    return {
      total: enriched.length,
      approvedLive,
      approvedOpen,
      pendingKyc,
      closedOrOffline,
      missingIdCount,
    };
  }, [enriched]);

  const drillMetrics = useMemo<DrilldownMetric<EnrichedShop>[]>(
    () => [
      { key: 'total', label: 'Total', count: (arr) => arr.length },
      {
        key: 'open',
        label: 'Live Open',
        tone: 'emerald',
        count: (arr) =>
          arr.filter((x) => x.doc.approvalStatus === 'APPROVED' && x.doc.isOpen).length,
      },
      {
        key: 'pending',
        label: 'Pending KYC',
        tone: 'amber',
        count: (arr) => arr.filter((x) => x.doc.approvalStatus === 'PENDING_KYC').length,
      },
      {
        key: 'offline',
        label: 'Closed / Off',
        tone: 'rose',
        count: (arr) =>
          arr.filter(
            (x) =>
              (x.doc.approvalStatus === 'APPROVED' && !x.doc.isOpen) ||
              x.doc.approvalStatus === 'PAUSED' ||
              x.doc.approvalStatus === 'REJECTED'
          ).length,
      },
    ],
    []
  );

  // Category distribution for the currently selected location (shops only!)
  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of enriched) {
      if (locSel.state && item.loc.state !== locSel.state) continue;
      if (locSel.district && item.loc.district !== locSel.district) continue;
      if (locSel.city && item.loc.city !== locSel.city) continue;
      if (locSel.village && item.loc.village !== locSel.village) continue;
      const cat = item.doc.shopCategory || item.doc.category || 'General Store';
      map.set(cat, (map.get(cat) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [enriched, locSel]);

  const options = useMemo(() => {
    const stateSet = new Set<string>();
    const districtSet = new Set<string>();
    const citySet = new Set<string>();
    const villageSet = new Set<string>();
    const pincodeSet = new Set<string>();
    const categorySet = new Set<string>();

    for (const item of enriched) {
      stateSet.add(item.loc.state);
      categorySet.add(item.doc.category);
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
        if (item.pincode) pincodeSet.add(item.pincode);
      }
    }

    return {
      states: Array.from(stateSet).sort(),
      districts: Array.from(districtSet).sort(),
      cities: Array.from(citySet).sort(),
      villages: Array.from(villageSet).sort(),
      pincodes: Array.from(pincodeSet).sort(),
      categories: Array.from(categorySet).sort(),
    };
  }, [enriched, locSel]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const digitsOnly = q.replace(/\D/g, '');
    return enriched.filter((item) => {
      const s = item.doc;
      if (locSel.state && item.loc.state !== locSel.state) return false;
      if (locSel.district && item.loc.district !== locSel.district) return false;
      if (locSel.city && item.loc.city !== locSel.city) return false;
      if (locSel.village && item.loc.village !== locSel.village) return false;
      if (pincodeFilter && item.pincode !== pincodeFilter) return false;
      if (categoryFilter !== 'ALL' && s.category !== categoryFilter) return false;

      if (statusFilter === 'APPROVED_OPEN' && !(s.approvalStatus === 'APPROVED' && s.isOpen)) {
        return false;
      }
      if (statusFilter === 'APPROVED_CLOSED' && !(s.approvalStatus === 'APPROVED' && !s.isOpen)) {
        return false;
      }
      if (statusFilter === 'PENDING_KYC' && s.approvalStatus !== 'PENDING_KYC') return false;
      if (statusFilter === 'PAUSED' && s.approvalStatus !== 'PAUSED') return false;
      if (statusFilter === 'REJECTED' && s.approvalStatus !== 'REJECTED') return false;
      if (statusFilter === 'MISSING_ID' && item.hasValidId) return false;

      if (q) {
        const hay = `${item.idCode} ${s.name} ${item.kyc?.ownerName || ''} ${item.phone} ${s.category} ${s.shopCategory || ''} ${s.upiId || ''} ${item.loc.state} ${item.loc.district} ${item.loc.city} ${item.loc.village} ${item.pincode} ${s.streetNumber || ''} ${s.address}`.toLowerCase();
        const phoneDigits = item.phone.replace(/\D/g, '');
        if (!hay.includes(q) && !(digitsOnly.length >= 3 && phoneDigits.includes(digitsOnly))) {
          return false;
        }
      }
      return true;
    });
  }, [enriched, locSel, pincodeFilter, statusFilter, categoryFilter, searchQuery]);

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
      categoryFilter !== 'ALL' ||
      pincodeFilter ||
      locSel.state ||
      locSel.district ||
      locSel.city ||
      locSel.village
  );

  return (
    <motion.div
      key="tab-shops"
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
            <Store className="h-3 w-3" /> Shopkeepers &amp; Partners · Separate Registry
          </span>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Shopkeepers / Partners
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Strictly partner stores only — category distribution and KYC status by location.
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

      {/* Dedicated Shop KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="dg-admin-surface rounded-3xl p-4 sm:p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Shops</p>
          {dataSyncing ? (
            <Skeleton className="mt-2 h-8 w-16 rounded-xl" />
          ) : (
            <p className="mt-1.5 text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {kpis.total}
            </p>
          )}
          <p className="mt-1 text-[11px] font-medium text-slate-400">ID Prefix: DG-S-</p>
        </div>

        <div className="dg-admin-surface rounded-3xl p-4 sm:p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Approved / Live</p>
          {dataSyncing ? (
            <Skeleton className="mt-2 h-8 w-16 rounded-xl" />
          ) : (
            <p className="mt-1.5 text-3xl font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {kpis.approvedLive}
            </p>
          )}
          <p className="mt-1 text-[11px] font-medium text-slate-400 tabular-nums">
            {kpis.approvedOpen} open right now
          </p>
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
          <p className="mt-1 text-[11px] font-medium text-slate-400">Awaiting review</p>
        </div>

        <div className="dg-admin-surface rounded-3xl p-4 sm:p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Closed / Offline
          </p>
          {dataSyncing ? (
            <Skeleton className="mt-2 h-8 w-16 rounded-xl" />
          ) : (
            <p className="mt-1.5 text-3xl font-extrabold text-rose-700 dark:text-rose-300 tabular-nums">
              {kpis.closedOrOffline}
            </p>
          )}
          <p className="mt-1 text-[11px] font-medium text-slate-400">Closed, paused, or rejected</p>
        </div>
      </div>

      {/* 4-Level Location Drilldown (Shops ONLY) */}
      <LocationDrilldownPanel
        title="Shop Location Drilldown"
        entityLabel="Shops"
        items={enriched}
        getLocation={(item) => item.loc}
        metrics={drillMetrics}
        selection={locSel}
        onChangeSelection={setLocSel}
        dataSyncing={dataSyncing}
      />

      {/* Category Distribution for Selected Location */}
      {!dataSyncing && categoryBreakdown.length > 0 && (
        <section className="dg-admin-surface rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Category Distribution{' '}
              <span className="text-xs font-semibold text-slate-400">
                (
                {locSel.village ||
                  locSel.city ||
                  locSel.district ||
                  locSel.state ||
                  'All India'}
                )
              </span>
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {categoryBreakdown.map(([cat, count]) => (
              <span
                key={cat}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
              >
                <span>{cat}</span>
                <span className="rounded-md bg-[var(--dg-accent-soft)] px-1.5 py-0.5 text-[10px] font-extrabold dg-admin-accent-text tabular-nums">
                  {count}
                </span>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Silent Low-Stock / Out-of-Stock Inventory Alert Panel */}
      {outOfStockProducts.length > 0 && (
        <section className="rounded-3xl border border-rose-500/30 bg-rose-500/[0.06] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-rose-700 dark:text-rose-300">
                Out-of-Stock Items (Auto-Hidden from Customers) · {outOfStockProducts.length}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Silent indicator — tap Restock to make items live again immediately.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {outOfStockProducts.slice(0, 9).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-orange-500/25 bg-white/80 dark:bg-white/[0.04] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-bold text-slate-900 dark:text-white">{p.name}</p>
                  <p className="text-[10px] font-semibold text-orange-600 dark:text-orange-300">
                    Hidden · {formatINR(p.price)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void toggleProductStock(p.id, true)
                      .then(() => notify(`${p.name} marked In Stock!`, 'success'))
                      .catch(() => notify('Could not update stock.', 'error'))
                  }
                  className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  Restock
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search & Filters */}
      <section className="dg-admin-surface rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by ID (DG-S-1001), shop name, owner, phone, UPI, or village..."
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
              onChange={(e) => {
                setLocSel({ state: e.target.value, district: '', city: '', village: '' });
                setPincodeFilter('');
              }}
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
              onChange={(e) => {
                setLocSel({ ...locSel, district: e.target.value, city: '', village: '' });
                setPincodeFilter('');
              }}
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
              onChange={(e) => {
                setLocSel({ ...locSel, city: e.target.value, village: '' });
                setPincodeFilter('');
              }}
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
              value={pincodeFilter}
              onChange={(e) => setPincodeFilter(e.target.value)}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-2.5 font-mono text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-[#131c18] dark:text-slate-200"
            >
              <option value="">All Pincodes</option>
              {options.pincodes.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-[#131c18] dark:text-slate-200"
            >
              <option value="ALL">All Categories</option>
              {options.categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ShopStatusFilter)}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-[#131c18] dark:text-slate-200"
            >
              <option value="ALL">All Status</option>
              <option value="APPROVED_OPEN">Approved · Open</option>
              <option value="APPROVED_CLOSED">Approved · Closed</option>
              <option value="PENDING_KYC">Pending KYC</option>
              <option value="PAUSED">Paused</option>
              <option value="REJECTED">Rejected / Blocked</option>
              <option value="MISSING_ID">Missing ID Code</option>
            </select>

            {hasAnyFilter && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                  setCategoryFilter('ALL');
                  setPincodeFilter('');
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
            {enriched.length} shops
          </span>
        </div>

        {dataSyncing ? (
          <TableRowSkeletonList count={4} heightClass="h-16" />
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 py-12 text-center text-xs font-medium text-slate-500 dark:border-white/10 dark:text-slate-400">
            No shops match the current search or location filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:border-white/5">
                  <th className="py-2.5 pr-3">Shop ID</th>
                  <th className="py-2.5 px-3">Shop &amp; Owner</th>
                  <th className="py-2.5 px-3">Phone</th>
                  <th className="py-2.5 px-3">Location (City · Dist · State · PIN)</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3 text-right">Orders / Rev</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {filtered.map((item) => {
                  const s = item.doc;
                  const avatar = sanitizeUrl(item.kyc?.profilePhotoUrl || s.image);
                  const autoPaused = isShopAutoPaused(s);
                  const pauseMin = getShopPauseRemainingMin(s);
                  const statusLabel = autoPaused
                    ? `Auto-Paused · ${pauseMin}m`
                    : s.approvalStatus === 'APPROVED'
                      ? s.isOpen
                        ? 'Live · Open'
                        : 'Approved · Closed'
                      : s.approvalStatus === 'PENDING_KYC'
                        ? 'Pending KYC'
                        : s.approvalStatus;

                  return (
                    <tr
                      key={s.id}
                      onClick={() => onOpenProfile({ kind: 'shop', data: s })}
                      className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                    >
                      <td className="py-3 pr-3">
                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] font-extrabold text-slate-800 dark:border-white/10 dark:bg-white/5 dark:text-sky-300">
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
                              alt={s.name}
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 shrink-0 rounded-full object-cover"
                            />
                          ) : (
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${getAvatarTone(s.id)}`}
                            >
                              {getInitials(s.name)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-bold text-slate-900 dark:text-white">
                              {s.name}
                            </p>
                            <p className="truncate text-[11px] text-slate-400">
                              {item.kyc?.ownerName || 'Owner profile pending'}
                            </p>
                            <p className="truncate text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                              Joined on: {formatJoinedDate(s.joinedAt || s.createdAt || s.registeredAt || item.kyc?.createdAt)}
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
                            {item.loc.city}, {item.loc.district}
                          </span>
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <span className="text-[11px] text-slate-400">{item.loc.state}</span>
                          {item.pincode && (
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 dark:bg-white/10 dark:text-slate-200">
                              {item.pincode}
                            </span>
                          )}
                          {s.streetNumber && (
                            <span className="truncate max-w-[140px] rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                              {s.streetNumber}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {s.shopCategory || s.category}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-right tabular-nums">
                        <p className="font-extrabold text-slate-900 dark:text-white">
                          {item.orderCount} ({item.todayOrders} today)
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {formatINR(item.revenue)} · {formatINR(item.todaySales)} today
                        </p>
                        <span
                          className={`mt-1 inline-block rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                            item.settlementStatus === 'Paid'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {item.settlementStatus}
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              getEffectiveAccountStatus(s) !== 'active'
                                ? 'bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-600/60'
                                : autoPaused
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-600/60'
                                  : s.approvalStatus === 'APPROVED' && s.isOpen
                                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : s.approvalStatus === 'PENDING_KYC' || s.approvalStatus === 'PAUSED'
                                      ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                      : s.approvalStatus === 'REJECTED'
                                        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                        : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                            }`}
                          >
                            {getEffectiveAccountStatus(s) === 'temp_blocked'
                              ? `Suspended · ${formatUnblockDate(s.blockedUntil)}`
                              : getEffectiveAccountStatus(s) === 'perm_blocked'
                                ? 'Perm Blocked'
                                : statusLabel}
                          </span>
                          {wasPartnerResubmitted(s, item.kyc) && (
                            <span className="rounded-md bg-sky-500/15 border border-sky-400/40 px-1.5 py-0.5 text-[9px] font-extrabold text-sky-700 dark:text-sky-300">
                              Resubmitted
                            </span>
                          )}
                          {(s.consecutiveMissedOrders || 0) > 0 && (
                            <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                              {s.consecutiveMissedOrders} missed order{(s.consecutiveMissedOrders || 0) > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {Number.isFinite(s.lat) && Number.isFinite(s.lng) && (s.lat !== 0 || s.lng !== 0) && (
                            <a
                              href={`https://www.google.com/maps?q=${s.lat},${s.lng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              title={`View on Map (${s.lat.toFixed(5)}, ${s.lng.toFixed(5)})`}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300"
                            >
                              <ExternalLink className="h-3 w-3" />
                              <span className="hidden xl:inline">View on Map</span>
                            </a>
                          )}
                          {item.phone && (
                            <a
                              href={`tel:${item.phone}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
                              aria-label={`Call ${s.name}`}
                            >
                              <Phone className="h-3.5 w-3.5" />
                            </a>
                          )}
                          {s.approvalStatus !== 'APPROVED' ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setShopApprovalStatus(s.id, 'APPROVED')
                                  .then(() => notify(`${s.name} approved live!`, 'success'))
                                  .catch(() => notify('Update failed', 'error'));
                              }}
                              className="dg-admin-btn-primary rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
                            >
                              Approve
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setShopApprovalStatus(s.id, 'PAUSED')
                                  .then(() => notify(`${s.name} paused.`, 'info'))
                                  .catch(() => notify('Update failed', 'error'));
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300 cursor-pointer"
                              aria-label={`Pause ${s.name}`}
                            >
                              <PauseCircle className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenProfile({ kind: 'shop', data: s });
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
