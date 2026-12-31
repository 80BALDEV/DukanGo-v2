import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Globe,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Search,
  Sparkles,
  Store,
  Bike,
  Users,
  CheckCircle2,
  Clock,
  Crown,
} from 'lucide-react';
import {
  CustomerProfileDoc,
  RiderDoc,
  ServiceCityDoc,
  ShopDoc,
} from '../../types/firebase';
import {
  adminUpdateShopPromotion,
  syncAllServiceCities,
  upsertServiceCityOverride,
} from '../../firebase/firestoreService';
import { buildServiceCityKey, evaluateCityAvailability, inferStateCity } from '../../utils/location';

interface AdminLocationsViewProps {
  customers: CustomerProfileDoc[];
  shops: ShopDoc[];
  riders: RiderDoc[];
  serviceCities: ServiceCityDoc[];
  dataSyncing: boolean;
  onToast: (message: string, tone?: 'ok' | 'err') => void;
}

interface CityRowData {
  key: string;
  state: string;
  city: string;
  totalCustomers: number;
  approvedShops: number;
  pendingShops: number;
  approvedRiders: number;
  pendingRiders: number;
  onlineRiders: number;
  isServiceActive: boolean;
  isLive: boolean;
  reasonLabel: string;
  shopsList: ShopDoc[];
}

interface StateGroupData {
  state: string;
  cities: CityRowData[];
  totalCustomers: number;
  approvedShops: number;
  approvedRiders: number;
  liveCities: number;
}

export const AdminLocationsView: React.FC<AdminLocationsViewProps> = ({
  customers,
  shops,
  riders,
  serviceCities,
  dataSyncing,
  onToast,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedStates, setExpandedStates] = useState<Record<string, boolean>>({});
  const [expandedCities, setExpandedCities] = useState<Record<string, boolean>>({});
  const [togglingCityKey, setTogglingCityKey] = useState<string | null>(null);
  const [togglingShopId, setTogglingShopId] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);

  const overrideMap = useMemo(() => {
    const map = new Map<string, ServiceCityDoc>();
    for (const sc of serviceCities) {
      map.set(sc.key, sc);
    }
    return map;
  }, [serviceCities]);

  const { stateGroups, allCityRows, totalLiveCities, totalStates } = useMemo(() => {
    const cityMap = new Map<string, CityRowData>();

    const ensureCity = (rawState?: string, rawCity?: string, address?: string, lat?: number, lng?: number) => {
      const region = inferStateCity({ state: rawState, city: rawCity, address, lat, lng });
      const key = buildServiceCityKey(region.state, region.city);
      let row = cityMap.get(key);
      if (!row) {
        const override = overrideMap.get(key);
        row = {
          key,
          state: region.state,
          city: region.city,
          totalCustomers: 0,
          approvedShops: 0,
          pendingShops: 0,
          approvedRiders: 0,
          pendingRiders: 0,
          onlineRiders: 0,
          isServiceActive: override ? override.isServiceActive !== false : true,
          isLive: false,
          reasonLabel: 'Coming Soon',
          shopsList: [],
        };
        cityMap.set(key, row);
      }
      return row;
    };

    for (const c of customers) {
      const row = ensureCity(c.state, c.city, c.address, c.lat, c.lng);
      row.totalCustomers += 1;
    }

    for (const s of shops) {
      const row = ensureCity(s.state, s.city, s.address, s.lat, s.lng);
      row.shopsList.push(s);
      if (s.approvalStatus === 'APPROVED') row.approvedShops += 1;
      else if (s.approvalStatus === 'PENDING_KYC') row.pendingShops += 1;
    }

    for (const r of riders) {
      const row = ensureCity(r.state, r.city, r.area, r.lat, r.lng);
      if (r.approvalStatus === 'APPROVED') {
        row.approvedRiders += 1;
        if (r.isOnline) row.onlineRiders += 1;
      } else if (r.approvalStatus === 'PENDING_KYC') {
        row.pendingRiders += 1;
      }
    }

    // Include any manually overridden serviceCities that may not yet have live docs
    for (const sc of serviceCities) {
      if (!cityMap.has(sc.key)) {
        const hasAny =
          (sc.totalCustomers || 0) > 0 || (sc.approvedShops || 0) > 0 || (sc.approvedRiders || 0) > 0;
        if (!hasAny) continue;
        cityMap.set(sc.key, {
          key: sc.key,
          state: sc.state,
          city: sc.city,
          totalCustomers: 0,
          approvedShops: 0,
          pendingShops: 0,
          approvedRiders: 0,
          pendingRiders: 0,
          onlineRiders: 0,
          isServiceActive: sc.isServiceActive !== false,
          isLive: false,
          reasonLabel: 'Coming Soon',
          shopsList: [],
        });
      }
    }

    const rows: CityRowData[] = [];
    for (const row of cityMap.values()) {
      const avail = evaluateCityAvailability({
        state: row.state,
        city: row.city,
        approvedShops: row.approvedShops,
        approvedRiders: row.approvedRiders,
        adminServiceActive: row.isServiceActive,
      });
      row.isLive = avail.isLive;
      if (avail.reason === 'LIVE') {
        row.reasonLabel = 'LIVE';
      } else if (avail.reason === 'PAUSED_BY_ADMIN') {
        row.reasonLabel = 'Paused by Admin';
      } else if (avail.reason === 'MISSING_BOTH') {
        row.reasonLabel = 'Coming Soon — Waiting for Shop & Rider';
      } else if (avail.reason === 'MISSING_SHOPS') {
        row.reasonLabel = 'Coming Soon — Waiting for Shop';
      } else {
        row.reasonLabel = 'Coming Soon — Waiting for Rider';
      }
      row.shopsList.sort((a, b) => {
        const pa = a.isPromoted || a.isFeatured || a.subscriptionActive ? 1 : 0;
        const pb = b.isPromoted || b.isFeatured || b.subscriptionActive ? 1 : 0;
        if (pb !== pa) return pb - pa;
        return (b.rating || 0) - (a.rating || 0);
      });
      rows.push(row);
    }

    const byState = new Map<string, StateGroupData>();
    for (const row of rows) {
      let sg = byState.get(row.state);
      if (!sg) {
        sg = {
          state: row.state,
          cities: [],
          totalCustomers: 0,
          approvedShops: 0,
          approvedRiders: 0,
          liveCities: 0,
        };
        byState.set(row.state, sg);
      }
      sg.cities.push(row);
      sg.totalCustomers += row.totalCustomers;
      sg.approvedShops += row.approvedShops;
      sg.approvedRiders += row.approvedRiders;
      if (row.isLive) sg.liveCities += 1;
    }

    const groups = Array.from(byState.values())
      .map((sg) => ({
        ...sg,
        cities: sg.cities.sort((a, b) => {
          if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
          return b.totalCustomers + b.approvedShops + b.approvedRiders - (a.totalCustomers + a.approvedShops + a.approvedRiders);
        }),
      }))
      .sort((a, b) => b.liveCities - a.liveCities || b.totalCustomers - a.totalCustomers || a.state.localeCompare(b.state));

    return {
      stateGroups: groups,
      allCityRows: rows,
      totalLiveCities: rows.filter((r) => r.isLive).length,
      totalStates: groups.length,
    };
  }, [customers, shops, riders, serviceCities, overrideMap]);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return stateGroups;
    return stateGroups
      .map((sg) => {
        if (sg.state.toLowerCase().includes(q)) return sg;
        const cities = sg.cities.filter((c) => c.city.toLowerCase().includes(q));
        if (cities.length === 0) return null;
        return { ...sg, cities };
      })
      .filter((g): g is StateGroupData => g !== null);
  }, [stateGroups, searchQuery]);

  const handleToggleCityService = async (row: CityRowData) => {
    setTogglingCityKey(row.key);
    try {
      await upsertServiceCityOverride({
        state: row.state,
        city: row.city,
        isServiceActive: !row.isServiceActive,
        totalCustomers: row.totalCustomers,
        approvedShops: row.approvedShops,
        approvedRiders: row.approvedRiders,
        onlineRiders: row.onlineRiders,
      });
      onToast(
        `${row.city}, ${row.state} ${!row.isServiceActive ? 'resumed' : 'paused'} successfully.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update city status', 'err');
    } finally {
      setTogglingCityKey(null);
    }
  };

  const handleSyncAll = async () => {
    if (allCityRows.length === 0) return;
    setSyncingAll(true);
    try {
      const count = await syncAllServiceCities(
        allCityRows.map((row) => ({
          state: row.state,
          city: row.city,
          isServiceActive: row.isServiceActive,
          totalCustomers: row.totalCustomers,
          approvedShops: row.approvedShops,
          approvedRiders: row.approvedRiders,
          onlineRiders: row.onlineRiders,
        }))
      );
      onToast(`Synced ${count} service cities to Firestore.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to sync service cities', 'err');
    } finally {
      setSyncingAll(false);
    }
  };

  const handleToggleShopPromo = async (
    shop: ShopDoc,
    field: 'isPromoted' | 'isFeatured' | 'subscriptionActive'
  ) => {
    setTogglingShopId(`${shop.id}_${field}`);
    try {
      const nextValue = !shop[field];
      await adminUpdateShopPromotion(shop.id, { [field]: nextValue });
      onToast(`${shop.name}: ${field === 'isPromoted' ? 'Promoted' : field === 'isFeatured' ? 'Featured' : 'Subscription'} ${nextValue ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update shop promotion', 'err');
    } finally {
      setTogglingShopId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Sync Action */}
      <div className="dg-admin-surface rounded-2xl p-4 sm:p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Globe className="h-5 w-5 dg-admin-accent-text shrink-0" />
            <h2 className="text-lg font-extrabold text-neutral-900 dark:text-zinc-100">
              Pan-India States &amp; Locations
            </h2>
          </div>
          <p className="mt-1 text-xs text-neutral-500 dark:text-zinc-400">
            A city goes LIVE automatically when it has at least 1 approved shop and 1 approved rider (unless paused below).
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSyncAll()}
          disabled={syncingAll || dataSyncing || allCityRows.length === 0}
          className="dg-admin-btn-primary inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
          <span>{syncingAll ? 'Syncing...' : 'Sync City Stats'}</span>
        </button>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="dg-admin-surface rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-zinc-400">
            Active States
          </p>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-neutral-900 dark:text-white">
            {dataSyncing ? '—' : totalStates}
          </p>
        </div>
        <div className="dg-admin-surface rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-zinc-400">
            Registered Cities
          </p>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-neutral-900 dark:text-white">
            {dataSyncing ? '—' : allCityRows.length}
          </p>
        </div>
        <div className="dg-admin-surface rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-zinc-400">
            Live Cities
          </p>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
            {dataSyncing ? '—' : totalLiveCities}
          </p>
        </div>
        <div className="dg-admin-surface rounded-2xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-zinc-400">
            Coming Soon
          </p>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-amber-600 dark:text-amber-400">
            {dataSyncing ? '—' : Math.max(0, allCityRows.length - totalLiveCities)}
          </p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search state or city..."
          className="dg-admin-surface min-h-[44px] w-full rounded-xl pl-10 pr-4 text-sm font-medium text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 dark:text-zinc-100 dark:placeholder:text-zinc-500"
        />
      </div>

      {/* Expandable State List */}
      {dataSyncing && stateGroups.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="dg-admin-surface h-20 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : filteredGroups.length === 0 ? (
        <div className="dg-admin-surface rounded-2xl p-8 text-center">
          <p className="text-sm font-bold text-neutral-700 dark:text-zinc-200">
            No matching states or cities found.
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-zinc-400">
            Cities appear here automatically as customers, shops, or riders register.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredGroups.map((group) => {
            const isOpen = expandedStates[group.state] ?? filteredGroups.length === 1;
            return (
              <div key={group.state} className="dg-admin-surface overflow-hidden rounded-2xl">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedStates((prev) => ({ ...prev, [group.state]: !isOpen }))
                  }
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-neutral-50 dark:hover:bg-white/[0.03] cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 text-neutral-400 shrink-0" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-neutral-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-neutral-900 dark:text-white truncate">
                        {group.state}
                      </h3>
                      <p className="text-[11px] font-medium text-neutral-500 dark:text-zinc-400 tabular-nums">
                        {group.cities.length} {group.cities.length === 1 ? 'city' : 'cities'} · {group.liveCities} live
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-bold tabular-nums shrink-0">
                    <span className="inline-flex items-center gap-1 text-neutral-600 dark:text-zinc-300" title="Customers">
                      <Users className="h-3.5 w-3.5 text-sky-500" />
                      {group.totalCustomers}
                    </span>
                    <span className="inline-flex items-center gap-1 text-neutral-600 dark:text-zinc-300" title="Approved Shops">
                      <Store className="h-3.5 w-3.5 text-emerald-500" />
                      {group.approvedShops}
                    </span>
                    <span className="inline-flex items-center gap-1 text-neutral-600 dark:text-zinc-300" title="Approved Riders">
                      <Bike className="h-3.5 w-3.5 text-amber-500" />
                      {group.approvedRiders}
                    </span>
                  </div>
                </button>

                {isOpen && (
                  <div className="divide-y divide-neutral-200/80 border-t border-neutral-200/80 dark:divide-white/10 dark:border-white/10">
                    {group.cities.map((row) => {
                      const showShops = Boolean(expandedCities[row.key]);
                      return (
                        <div key={row.key} className="px-4 py-3.5 space-y-3">
                          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-extrabold text-neutral-900 dark:text-white">
                                  {row.city}
                                </span>
                                {row.isLive ? (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                                    <CheckCircle2 className="h-3 w-3" />
                                    LIVE
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                                    <Clock className="h-3 w-3" />
                                    {row.reasonLabel}
                                  </span>
                                )}
                              </div>

                              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-600 dark:text-zinc-300 tabular-nums">
                                <span>
                                  Customers: <strong className="text-neutral-900 dark:text-white">{row.totalCustomers}</strong>
                                </span>
                                <span>
                                  Shops:{' '}
                                  <strong className="text-emerald-700 dark:text-emerald-400">{row.approvedShops} approved</strong>
                                  {row.pendingShops > 0 ? ` · ${row.pendingShops} pending` : ''}
                                </span>
                                <span>
                                  Riders:{' '}
                                  <strong className="text-sky-700 dark:text-sky-400">{row.approvedRiders} approved</strong>
                                  {` · ${row.onlineRiders} online`}
                                  {row.pendingRiders > 0 ? ` · ${row.pendingRiders} pending` : ''}
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {row.shopsList.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedCities((prev) => ({ ...prev, [row.key]: !prev[row.key] }))
                                  }
                                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-bold text-neutral-700 hover:bg-neutral-50 dark:border-white/15 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <Crown className="h-3.5 w-3.5 text-amber-500" />
                                  <span>{showShops ? 'Hide' : 'Manage'} Shops ({row.shopsList.length})</span>
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={togglingCityKey === row.key || dataSyncing}
                                onClick={() => void handleToggleCityService(row)}
                                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition disabled:opacity-50 cursor-pointer ${
                                  row.isServiceActive
                                    ? 'border border-amber-300/70 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25'
                                    : 'border border-emerald-300/70 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25'
                                }`}
                              >
                                {row.isServiceActive ? (
                                  <>
                                    <PauseCircle className="h-3.5 w-3.5" />
                                    <span>Pause City</span>
                                  </>
                                ) : (
                                  <>
                                    <PlayCircle className="h-3.5 w-3.5" />
                                    <span>Resume City</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          {/* Quick Shop Promotion Toggles */}
                          {showShops && row.shopsList.length > 0 && (
                            <div className="rounded-xl border border-neutral-200/80 bg-neutral-50/80 p-3 dark:border-white/10 dark:bg-black/25 space-y-2">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-zinc-400">
                                Quick Promotion &amp; Featured Ranking
                              </p>
                              <div className="divide-y divide-neutral-200/70 dark:divide-white/10">
                                {row.shopsList.map((shop) => (
                                  <div
                                    key={shop.id}
                                    className="flex flex-col gap-2 py-2.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                                  >
                                    <div className="min-w-0">
                                      <p className="text-xs font-extrabold text-neutral-900 dark:text-white truncate">
                                        {shop.name}
                                      </p>
                                      <p className="text-[11px] text-neutral-500 dark:text-zinc-400">
                                        {shop.category} · {shop.approvalStatus} · Rating {(shop.rating ?? 4.8).toFixed(1)}
                                      </p>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        disabled={togglingShopId === `${shop.id}_isPromoted`}
                                        onClick={() => void handleToggleShopPromo(shop, 'isPromoted')}
                                        className={`inline-flex min-h-[28px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold border transition cursor-pointer ${
                                          shop.isPromoted
                                            ? 'border-amber-400 bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                            : 'border-neutral-200 text-neutral-600 hover:bg-white dark:border-white/15 dark:text-zinc-400 dark:hover:bg-white/5'
                                        }`}
                                      >
                                        <Sparkles className="h-3 w-3" />
                                        Promoted
                                      </button>
                                      <button
                                        type="button"
                                        disabled={togglingShopId === `${shop.id}_isFeatured`}
                                        onClick={() => void handleToggleShopPromo(shop, 'isFeatured')}
                                        className={`inline-flex min-h-[28px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold border transition cursor-pointer ${
                                          shop.isFeatured
                                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                                            : 'border-neutral-200 text-neutral-600 hover:bg-white dark:border-white/15 dark:text-zinc-400 dark:hover:bg-white/5'
                                        }`}
                                      >
                                        Featured
                                      </button>
                                      <button
                                        type="button"
                                        disabled={togglingShopId === `${shop.id}_subscriptionActive`}
                                        onClick={() => void handleToggleShopPromo(shop, 'subscriptionActive')}
                                        className={`inline-flex min-h-[28px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold border transition cursor-pointer ${
                                          shop.subscriptionActive
                                            ? 'border-sky-400 bg-sky-500/20 text-sky-800 dark:text-sky-300'
                                            : 'border-neutral-200 text-neutral-600 hover:bg-white dark:border-white/15 dark:text-zinc-400 dark:hover:bg-white/5'
                                        }`}
                                      >
                                        Subscribed
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
