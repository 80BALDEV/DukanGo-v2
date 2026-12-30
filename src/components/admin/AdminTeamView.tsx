import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bike, Clock, Phone, Search, Store, Users } from 'lucide-react';
import {
  CustomerProfileDoc,
  OrderDoc,
  RiderDoc,
  RiderKycDoc,
  ShopDoc,
  ShopKycDoc,
} from '../../types/firebase';
import { formatINR, getLastActiveInfo, sanitizeUrl } from '../../utils/format';
import { getAvatarTone, getInitials, ProfileDrawerTarget, TeamRoleTab } from './adminTypes';

interface AdminTeamViewProps {
  riders: RiderDoc[];
  shops: ShopDoc[];
  customers: CustomerProfileDoc[];
  orders: OrderDoc[];
  riderKycMap: Record<string, RiderKycDoc>;
  shopKycMap: Record<string, ShopKycDoc>;
  onTheWayRiderIds: Set<string>;
  roleTab: TeamRoleTab;
  onChangeRoleTab: (role: TeamRoleTab) => void;
  onOpenProfile: (target: ProfileDrawerTarget) => void;
}

type StatusChip = 'ALL' | 'ONLINE' | 'APPROVED' | 'PENDING_KYC' | 'OFFLINE' | 'INACTIVE_7D';

interface DirectoryEntry {
  id: string;
  kind: 'rider' | 'shop' | 'customer';
  name: string;
  subtitle: string;
  statusText: string;
  statusTone: 'emerald' | 'amber' | 'rose' | 'slate';
  avatarUrl: string;
  phone: string;
  stat1Value: string;
  stat1Label: string;
  stat2Value: string;
  stat2Label: string;
  lastActiveLabel: string;
  lastActiveSeverity: 'fresh' | 'warn' | 'stale' | 'unknown';
  isOnline: boolean;
  isApproved: boolean;
  isPending: boolean;
  daysAgo: number | null;
  target: ProfileDrawerTarget;
}

export const AdminTeamView: React.FC<AdminTeamViewProps> = ({
  riders,
  shops,
  customers,
  orders,
  riderKycMap,
  shopKycMap,
  onTheWayRiderIds,
  roleTab,
  onChangeRoleTab,
  onOpenProfile,
}) => {
  const [statusChip, setStatusChip] = useState<StatusChip>('ALL');
  const [query, setQuery] = useState('');

  const entries = useMemo<DirectoryEntry[]>(() => {
    const list: DirectoryEntry[] = [];

    riders.forEach((rider) => {
      const kyc = riderKycMap[rider.uid];
      const isOnWay = onTheWayRiderIds.has(rider.uid);
      const riderOrders = orders.filter(
        (o) =>
          o.riderId === rider.uid &&
          (o.status === 'DELIVERED' || o.status === 'RETURNED_TO_SHOP')
      );
      const due = riderOrders
        .filter((o) => !o.riderPayoutSettled)
        .reduce((s, o) => s + o.riderEarning, 0);
      const last = getLastActiveInfo(rider.updatedAt || kyc?.updatedAt || rider.createdAt);

      list.push({
        id: `rider-${rider.uid}`,
        kind: 'rider',
        name: rider.name,
        subtitle: `Rider · ${rider.vehicle}`,
        statusText:
          rider.approvalStatus === 'PENDING_KYC'
            ? 'Pending KYC'
            : isOnWay
              ? 'On Delivery'
              : rider.approvalStatus === 'APPROVED'
                ? rider.isOnline
                  ? 'ID On · Online'
                  : 'Offline'
                : rider.approvalStatus,
        statusTone:
          rider.approvalStatus === 'APPROVED' && rider.isOnline
            ? 'emerald'
            : rider.approvalStatus === 'PENDING_KYC'
              ? 'amber'
              : rider.approvalStatus === 'BLOCKED' || rider.approvalStatus === 'REJECTED'
                ? 'rose'
                : 'slate',
        avatarUrl: sanitizeUrl(kyc?.profilePhotoUrl || rider.photoUrl),
        phone: kyc?.phone || '',
        stat1Value: String(riderOrders.length),
        stat1Label: 'Trips',
        stat2Value: formatINR(due),
        stat2Label: 'Due ₹',
        lastActiveLabel: last.label,
        lastActiveSeverity: last.severity,
        isOnline: rider.approvalStatus === 'APPROVED' && rider.isOnline,
        isApproved: rider.approvalStatus === 'APPROVED',
        isPending: rider.approvalStatus === 'PENDING_KYC',
        daysAgo: last.daysAgo,
        target: { kind: 'rider', data: rider },
      });
    });

    shops.forEach((shop) => {
      const kyc = shopKycMap[shop.id];
      const shopOrders = orders.filter((o) => o.shopId === shop.id && o.status === 'DELIVERED');
      const rev = shopOrders.reduce((s, o) => s + o.subtotal, 0);
      const last = getLastActiveInfo(shop.updatedAt || kyc?.updatedAt || shop.createdAt);

      list.push({
        id: `shop-${shop.id}`,
        kind: 'shop',
        name: shop.name,
        subtitle: `Shop · ${shop.category}`,
        statusText:
          shop.approvalStatus === 'APPROVED'
            ? shop.isOpen
              ? 'Active · Open'
              : 'Closed'
            : shop.approvalStatus === 'PENDING_KYC'
              ? 'Pending KYC'
              : shop.approvalStatus,
        statusTone:
          shop.approvalStatus === 'APPROVED' && shop.isOpen
            ? 'emerald'
            : shop.approvalStatus === 'PENDING_KYC' || shop.approvalStatus === 'PAUSED'
              ? 'amber'
              : shop.approvalStatus === 'REJECTED'
                ? 'rose'
                : 'slate',
        avatarUrl: sanitizeUrl(kyc?.profilePhotoUrl || shop.image),
        phone: kyc?.phone || '',
        stat1Value: String(shopOrders.length),
        stat1Label: 'Orders',
        stat2Value: formatINR(rev),
        stat2Label: 'Revenue',
        lastActiveLabel: last.label,
        lastActiveSeverity: last.severity,
        isOnline: shop.approvalStatus === 'APPROVED' && shop.isOpen,
        isApproved: shop.approvalStatus === 'APPROVED',
        isPending: shop.approvalStatus === 'PENDING_KYC',
        daysAgo: last.daysAgo,
        target: { kind: 'shop', data: shop },
      });
    });

    customers.forEach((cust) => {
      const custOrders = orders.filter((o) => o.customerId === cust.uid);
      const activeCount = custOrders.filter(
        (o) =>
          o.status === 'PLACED' ||
          o.status === 'ACCEPTED' ||
          o.status === 'RIDER_ASSIGNED' ||
          o.status === 'PICKED_UP' ||
          o.status === 'RETURNING_TO_SHOP'
      ).length;
      const spent = custOrders
        .filter((o) => o.status !== 'REJECTED' && o.status !== 'CANCELLED_BY_CUSTOMER')
        .reduce((s, o) => s + o.totalAmount, 0);
      const last = getLastActiveInfo(cust.updatedAt || cust.createdAt);

      list.push({
        id: `customer-${cust.uid}`,
        kind: 'customer',
        name: cust.name || 'Customer',
        subtitle: cust.phone || cust.email || 'Customer',
        statusText:
          activeCount > 0
            ? 'Ordering Now'
            : custOrders.length > 0
              ? 'Active Buyer'
              : 'New User',
        statusTone: activeCount > 0 ? 'emerald' : custOrders.length > 0 ? 'slate' : 'amber',
        avatarUrl: sanitizeUrl(cust.photoUrl),
        phone: cust.phone || '',
        stat1Value: String(custOrders.length),
        stat1Label: 'Orders',
        stat2Value: formatINR(spent),
        stat2Label: 'Spent',
        lastActiveLabel: last.label,
        lastActiveSeverity: last.severity,
        isOnline: activeCount > 0,
        isApproved: custOrders.length > 0,
        isPending: false,
        daysAgo: last.daysAgo,
        target: { kind: 'customer', data: cust },
      });
    });

    return list;
  }, [riders, shops, customers, orders, riderKycMap, shopKycMap, onTheWayRiderIds]);

  const roleFiltered = useMemo(() => {
    if (roleTab === 'ALL') return entries;
    if (roleTab === 'riders') return entries.filter((e) => e.kind === 'rider');
    if (roleTab === 'shops') return entries.filter((e) => e.kind === 'shop');
    return entries.filter((e) => e.kind === 'customer');
  }, [entries, roleTab]);

  const stats = useMemo(() => {
    return {
      total: roleFiltered.length,
      online: roleFiltered.filter((e) => e.isOnline).length,
      approved: roleFiltered.filter((e) => e.isApproved).length,
      pending: roleFiltered.filter((e) => e.isPending).length,
      inactive7d: roleFiltered.filter((e) => e.daysAgo !== null && e.daysAgo >= 7).length,
    };
  }, [roleFiltered]);

  const visibleEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return roleFiltered.filter((e) => {
      if (statusChip === 'ONLINE' && !e.isOnline) return false;
      if (statusChip === 'APPROVED' && !e.isApproved) return false;
      if (statusChip === 'PENDING_KYC' && !e.isPending) return false;
      if (statusChip === 'OFFLINE' && (e.isOnline || e.isPending)) return false;
      if (statusChip === 'INACTIVE_7D' && !(e.daysAgo !== null && e.daysAgo >= 7)) return false;
      if (q && !`${e.name} ${e.subtitle} ${e.phone}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [roleFiltered, statusChip, query]);

  const roleTabs: { id: TeamRoleTab; label: string; count: number; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'ALL', label: 'All', count: entries.length, icon: Users },
    { id: 'riders', label: 'Riders', count: riders.length, icon: Bike },
    { id: 'shops', label: 'Shops', count: shops.length, icon: Store },
    { id: 'customers', label: 'Customers', count: customers.length, icon: Users },
  ];

  const statusChips: { id: StatusChip; label: string; count: number }[] = [
    { id: 'ALL', label: 'All', count: stats.total },
    { id: 'ONLINE', label: roleTab === 'customers' ? 'Ordering Now' : 'Online / Active', count: stats.online },
    { id: 'APPROVED', label: roleTab === 'customers' ? 'Ordered Before' : 'Approved', count: stats.approved },
    {
      id: 'OFFLINE',
      label: roleTab === 'customers' ? 'No Orders' : 'Offline / Closed',
      count: roleFiltered.filter((e) => !e.isOnline && !e.isPending).length,
    },
    { id: 'PENDING_KYC', label: 'Pending KYC', count: stats.pending },
    { id: 'INACTIVE_7D', label: 'Inactive 7d+', count: stats.inactive7d },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Team &amp; Partners
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Click any card&apos;s Profile button to inspect KYC docs, last login, or manage status.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name or phone..."
            className="min-h-[40px] w-full rounded-full border border-slate-200 bg-white pl-9 pr-3.5 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[var(--dg-accent)] focus:outline-none dark:border-white/10 dark:bg-[#131c18] dark:text-white"
          />
        </div>
      </div>

      {/* Role Filter Pills (smooth layoutId glide like video 0:11-0:12) */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-slate-200/80 bg-white p-1 dark:border-white/10 dark:bg-[#131c18]">
          {roleTabs.map((rt) => {
            const active = roleTab === rt.id;
            return (
              <button
                key={rt.id}
                type="button"
                onClick={() => {
                  onChangeRoleTab(rt.id);
                  setStatusChip('ALL');
                }}
                className={`relative inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="dg-team-role-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl dg-admin-accent-bg"
                  />
                )}
                <span className="relative z-10">{rt.label}</span>
                <span
                  className={`relative z-10 text-[11px] tabular-nums ${
                    active ? 'opacity-85' : 'text-slate-400'
                  }`}
                >
                  {rt.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 Live KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setStatusChip('ALL')}
          className={`dg-admin-surface rounded-2xl p-4 text-left transition cursor-pointer ${
            statusChip === 'ALL' ? 'ring-2 ring-[var(--dg-accent)]' : 'hover:border-slate-300 dark:hover:border-white/20'
          }`}
        >
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Total {roleTab === 'ALL' ? 'Accounts' : roleTab[0].toUpperCase() + roleTab.slice(1)}
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {stats.total}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusChip('ONLINE')}
          className={`dg-admin-surface rounded-2xl p-4 text-left transition cursor-pointer ${
            statusChip === 'ONLINE' ? 'ring-2 ring-[var(--dg-accent)]' : 'hover:border-slate-300 dark:hover:border-white/20'
          }`}
        >
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {roleTab === 'customers' ? 'Ordering Now' : 'Online / Active'}
          </p>
          <p className="mt-1.5 text-2xl font-extrabold dg-admin-accent-text tabular-nums">
            {stats.online}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusChip('PENDING_KYC')}
          className={`dg-admin-surface rounded-2xl p-4 text-left transition cursor-pointer ${
            statusChip === 'PENDING_KYC' ? 'ring-2 ring-amber-500' : 'hover:border-slate-300 dark:hover:border-white/20'
          }`}
        >
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Pending KYC</p>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
            {stats.pending}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusChip('INACTIVE_7D')}
          className={`dg-admin-surface rounded-2xl p-4 text-left transition cursor-pointer ${
            statusChip === 'INACTIVE_7D' ? 'ring-2 ring-rose-500' : 'hover:border-slate-300 dark:hover:border-white/20'
          }`}
        >
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Inactive 7d+</p>
          <p className="mt-1.5 text-2xl font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
            {stats.inactive7d}
          </p>
        </button>
      </div>

      {/* Status Filter Sub-Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        {statusChips.map((chip) => {
          if (roleTab === 'customers' && chip.id === 'PENDING_KYC') return null;
          const active = statusChip === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setStatusChip(chip.id)}
              className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 text-[11px] font-bold transition cursor-pointer ${
                active
                  ? 'border-transparent dg-admin-accent-soft'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-[#131c18] dark:text-slate-400'
              }`}
            >
              <span>{chip.label}</span>
              <span className="tabular-nums opacity-75">{chip.count}</span>
            </button>
          );
        })}
      </div>

      {/* Card Grid (matching video 0:11–0:14) */}
      {visibleEntries.length === 0 ? (
        <div className="dg-admin-surface rounded-3xl py-14 text-center px-4">
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            No matching profiles found
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Try switching role or clearing your search filter.
          </p>
        </div>
      ) : (
        <motion.div
          layout
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
        >
          <AnimatePresence mode="popLayout">
            {visibleEntries.map((item) => (
              <motion.article
                key={item.id}
                layout
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                className="dg-admin-surface rounded-3xl p-5 flex flex-col items-center text-center transition hover:border-slate-300 dark:hover:border-white/20"
              >
                {item.avatarUrl ? (
                  <img
                    src={item.avatarUrl}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="h-16 w-16 rounded-full object-cover ring-4 ring-slate-100 dark:ring-white/10"
                  />
                ) : (
                  <div
                    className={`flex h-16 w-16 items-center justify-center rounded-full text-lg font-extrabold ring-4 ring-slate-100 dark:ring-white/10 ${getAvatarTone(item.id)}`}
                  >
                    {getInitials(item.name)}
                  </div>
                )}

                <h3 className="mt-3 text-base font-extrabold text-slate-900 dark:text-white truncate max-w-full">
                  {item.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-full">
                  {item.subtitle}
                </p>

                <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold">
                  <span
                    className={
                      item.statusTone === 'emerald'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : item.statusTone === 'amber'
                          ? 'text-amber-700 dark:text-amber-400'
                          : item.statusTone === 'rose'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-slate-500 dark:text-slate-400'
                    }
                  >
                    {item.statusText}
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                    ·
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 tabular-nums ${
                      item.lastActiveSeverity === 'stale'
                        ? 'text-rose-600 dark:text-rose-400'
                        : item.lastActiveSeverity === 'warn'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Clock className="h-3 w-3" />
                    {item.lastActiveLabel}
                  </span>
                </div>

                <div className="mt-4 grid w-full grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 pt-3.5 dark:divide-white/5 dark:border-white/5">
                  <div>
                    <p className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {item.stat1Value}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {item.stat1Label}
                    </p>
                  </div>
                  <div>
                    <p className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums font-mono">
                      {item.stat2Value}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {item.stat2Label}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex w-full gap-2">
                  {item.phone ? (
                    <a
                      href={`tel:${item.phone}`}
                      className="flex-1 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
                    >
                      <Phone className="h-3.5 w-3.5" /> Call
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenProfile(item.target)}
                      className="flex-1 inline-flex min-h-[38px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 cursor-pointer"
                    >
                      Details
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenProfile(item.target)}
                    className="flex-1 dg-admin-btn-primary inline-flex min-h-[38px] items-center justify-center rounded-xl px-3 text-xs font-bold cursor-pointer"
                  >
                    Profile
                  </button>
                </div>
              </motion.article>
            ))}
          </AnimatePresence>
        </motion.div>
      )}
    </motion.div>
  );
};
