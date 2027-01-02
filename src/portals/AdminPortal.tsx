import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Bell,
  Bike,
  Bug,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  Globe,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  Palette,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Store,
  Sun,
  Tag,
  Ticket,
  TrendingDown,
  TrendingUp,
  UserCircle2,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../firebase/AuthContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { DEFAULT_CATEGORY_COMMISSIONS, DEFAULT_MASTER_RATE_CARD } from '../utils/distanceFee';
import {
  getCommissionCategoryForMain,
  getEffectiveShopMainCategory,
  MAIN_CATEGORIES,
} from '../constants/catalogTree';
import {
  backfillMissingIdCodes,
  DEFAULT_PAGE_SIZE,
  fetchAdminCustomersPage,
  fetchAdminOrdersPage,
  markOrdersRiderPayoutPaid,
  markOrdersShopPayoutPaid,
  reviewCashDeposit,
  setRiderApprovalStatus,
  setShopApprovalStatus,
  subscribeActiveOrdersAdmin,
  subscribeAllCashDepositsAdmin,
  subscribeAllCouponsAdmin,
  subscribeAllCustomers,
  subscribeAllProductsAdmin,
  subscribeAllRefundInternalLogsAdmin,
  subscribeAllRefundRequestsAdmin,
  subscribeAllReturnRequestsAdmin,
  subscribeAllReviewsAdmin,
  subscribeAllRiderKyc,
  subscribeAllRiders,
  subscribeAllShopKyc,
  subscribeAllShops,
  subscribeAllSupportTicketsAdmin,
  subscribeAbandonedCartsAdmin,
  subscribeFinanceLedgerAdmin,
  subscribeProfitGuardConfig,
  subscribeRateAuditLogs,
  subscribeRateCard,
  subscribeServiceCities,
  subscribeStaffMembers,
  subscribeSystemErrorsAdmin,
  subscribeMissedSearchesAdmin,
  resolveSystemErrorAdmin,
  deleteSystemErrorAdmin,
  subscribeWeeklyPayoutsAdmin,
  DEFAULT_PROFIT_GUARD_CONFIG,
} from '../firebase/firestoreService';
import { playErrorAlertChime } from '../services/systemErrorLogger';
import { MainShopCategory, RateCardConfig } from '../types/domain';
import {
  AbandonedCartDoc,
  CashDepositDoc,
  CouponDoc,
  CustomerProfileDoc,
  FinanceLedgerDoc,
  MissedSearchDoc,
  OrderDoc,
  OrderReviewDoc,
  ProductDoc,
  ProfitGuardConfigDoc,
  RateAuditLogDoc,
  RefundInternalLogDoc,
  RefundRequestDoc,
  ReturnRequestDoc,
  RiderDoc,
  RiderKycDoc,
  ServiceCityDoc,
  ShopDoc,
  ShopKycDoc,
  StaffMemberDoc,
  StaffRoleType,
  SupportTicketDoc,
  SystemErrorDoc,
  WeeklyPayoutDoc,
} from '../types/firebase';
import { formatINR, formatTime, sanitizeUrl } from '../utils/format';
import { getDisplayIdCode, isValidIdCode } from '../utils/idCode';
import { Skeleton, TableRowSkeletonList } from '../components/Skeleton';
const AdminApprovalsCenter = React.lazy(() =>
  import('../components/admin/AdminApprovalsCenter').then((m) => ({
    default: m.AdminApprovalsCenter,
  }))
);
import { AdminAuthCard } from '../components/admin/AdminAuthCard';
const AdminCalendarView = React.lazy(() =>
  import('../components/admin/AdminCalendarView').then((m) => ({ default: m.AdminCalendarView }))
);
const AdminCouponsManager = React.lazy(() =>
  import('../components/admin/AdminCouponsManager').then((m) => ({
    default: m.AdminCouponsManager,
  }))
);
const AdminCrmView = React.lazy(() =>
  import('../components/admin/AdminCrmView').then((m) => ({ default: m.AdminCrmView }))
);
const AdminCustomersPage = React.lazy(() =>
  import('../components/admin/AdminCustomersPage').then((m) => ({ default: m.AdminCustomersPage }))
);
import { AdminErrorLogDrawer } from '../components/admin/AdminErrorLogDrawer';
const AdminFinanceView = React.lazy(() =>
  import('../components/admin/AdminFinanceView').then((m) => ({ default: m.AdminFinanceView }))
);
const AdminLocationsView = React.lazy(() =>
  import('../components/admin/AdminLocationsView').then((m) => ({ default: m.AdminLocationsView }))
);
import { AdminNotificationsCard } from '../components/admin/AdminNotificationsCard';
const AdminOrdersKanban = React.lazy(() =>
  import('../components/admin/AdminOrdersKanban').then((m) => ({ default: m.AdminOrdersKanban }))
);
import { AdminProfileDrawer } from '../components/admin/AdminProfileDrawer';
const AdminReportsView = React.lazy(() =>
  import('../components/admin/AdminReportsView').then((m) => ({ default: m.AdminReportsView }))
);
const AdminRidersPage = React.lazy(() =>
  import('../components/admin/AdminRidersPage').then((m) => ({ default: m.AdminRidersPage }))
);
const AdminShopkeepersPage = React.lazy(() =>
  import('../components/admin/AdminShopkeepersPage').then((m) => ({
    default: m.AdminShopkeepersPage,
  }))
);
const AdminSupportView = React.lazy(() =>
  import('../components/admin/AdminSupportView').then((m) => ({ default: m.AdminSupportView }))
);
const AdminTeamView = React.lazy(() =>
  import('../components/admin/AdminTeamView').then((m) => ({ default: m.AdminTeamView }))
);
const AdminThemeStudio = React.lazy(() =>
  import('../components/admin/AdminThemeStudio').then((m) => ({ default: m.AdminThemeStudio }))
);
import {
  AdminThemeConfig,
  buildAdminThemeCssVars,
  clearAdminThemeToObsidian,
  loadAdminThemeConfig,
  loadAdminThemeDefault,
  saveAdminThemeConfig,
  saveAdminThemeDefault,
} from '../components/admin/adminTheme';
const MasterRateCardSettings = React.lazy(() =>
  import('../components/admin/MasterRateCardSettings').then((m) => ({
    default: m.MasterRateCardSettings,
  }))
);
import {
  BreakdownDonutChart,
  MonthlyGoalRingCard,
  OrderTrendGlassBars,
  RevenueAndOrderAreaChart,
  ThroughputAreaChart,
} from '../components/admin/AdminWidgets';
import {
  AdminAccent,
  AdminTab,
  ConfirmActionState,
  getAvatarTone,
  getInitials,
  ORDER_STATUS_LABEL,
  ProfileDrawerTarget,
  SettingsSubTab,
  TeamRoleTab,
  toJsDate,
  WeekStart,
} from '../components/admin/adminTypes';
import { AppReleasesCard } from '../components/admin/AppReleasesCard';
import { DukanGoLogo } from '../components/DukanGoLogo';
import { ImageLightbox } from '../components/media/ImageLightbox';

const ADMIN_SHELL_CACHE_KEY = 'dukango_admin_shell_v1';

interface CachedAdminShell {
  displayName: string;
  email: string;
  photoURL: string;
}

function readCachedAdminShell(): CachedAdminShell | null {
  try {
    const raw = localStorage.getItem(ADMIN_SHELL_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedAdminShell>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : 'DukanGo Admin',
      email: typeof parsed.email === 'string' ? parsed.email : 'Verifying session...',
      photoURL: typeof parsed.photoURL === 'string' ? parsed.photoURL : '',
    };
  } catch {
    return null;
  }
}

const MENU_ITEMS: {
  id: AdminTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'orders', label: 'Live Orders', shortLabel: 'Orders', icon: ClipboardList },
  { id: 'approvals', label: 'Approvals', shortLabel: 'Approve', icon: ShieldCheck },
  { id: 'calendar', label: 'Calendar', shortLabel: 'Calendar', icon: CalendarDays },
  { id: 'analytics', label: 'Analytics', shortLabel: 'Stats', icon: BarChart3 },
  { id: 'locations', label: 'States / Locations', shortLabel: 'Cities', icon: Globe },
];

const DIRECTORY_ITEMS: {
  id: AdminTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'customers', label: 'Customers', shortLabel: 'Customers', icon: Users },
  { id: 'shops', label: 'Shopkeepers / Partners', shortLabel: 'Shops', icon: Store },
  { id: 'riders', label: 'Riders / Delivery Fleet', shortLabel: 'Riders', icon: Bike },
  { id: 'crm', label: 'CRM & Offers', shortLabel: 'CRM', icon: Sparkles },
];

const GENERAL_ITEMS: {
  id: AdminTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'kyc', label: 'KYC Queue', shortLabel: 'KYC', icon: ShieldCheck },
  { id: 'finance', label: 'Finance & Settlements', shortLabel: 'Finance', icon: Wallet },
  { id: 'payouts', label: 'Payouts', shortLabel: 'Pay', icon: Wallet },
  { id: 'support', label: 'Support Tickets', shortLabel: 'Help', icon: LifeBuoy },
  { id: 'reports', label: 'Reports & Staff', shortLabel: 'Reports', icon: FileSpreadsheet },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

const MOBILE_DOCK_ITEMS: {
  id: AdminTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Home', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders', icon: ClipboardList },
  { id: 'approvals', label: 'Approve', icon: ShieldCheck },
  { id: 'shops', label: 'Shops', icon: Store },
  { id: 'riders', label: 'Riders', icon: Bike },
];

export const AdminPortal: React.FC = () => {
  const { user, authReady, isAdmin, signOutUser } = useAuth();
  const { notify } = useToast();
  const [cachedShell, setCachedShell] = useState<CachedAdminShell | null>(() =>
    readCachedAdminShell()
  );

  const { isDark, toggleTheme } = useTheme();
  const [accent] = useState<AdminAccent>(() => {
    try {
      const saved = localStorage.getItem('dukango_admin_accent');
      if (saved === 'forest' || saved === 'ocean' || saved === 'plum' || saved === 'ember') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'ember';
  });
  const [studioTheme, setStudioTheme] = useState<AdminThemeConfig>(() => loadAdminThemeConfig());
  const [defaultStudioTheme, setDefaultStudioTheme] = useState<AdminThemeConfig>(() =>
    loadAdminThemeDefault()
  );
  const studioRootRef = useRef<HTMLDivElement | null>(null);
  const studioCssVars = useMemo(() => buildAdminThemeCssVars(studioTheme), [studioTheme]);

  const handleApplyStudioTheme = (next: AdminThemeConfig) => {
    setStudioTheme(next);
    saveAdminThemeConfig(next);
    if (next.isLightPreset && isDark) toggleTheme();
    if (!next.isLightPreset && !isDark) toggleTheme();
    notify('Admin theme applied.', 'success');
  };

  const handleSaveStudioDefault = (next: AdminThemeConfig) => {
    setStudioTheme(next);
    setDefaultStudioTheme(next);
    saveAdminThemeDefault(next);
    if (next.isLightPreset && isDark) toggleTheme();
    if (!next.isLightPreset && !isDark) toggleTheme();
    notify('Saved as default Admin Web theme.', 'success');
  };

  const handleResetStudioTheme = () => {
    const clean = clearAdminThemeToObsidian();
    setStudioTheme(clean);
    setDefaultStudioTheme(clean);
    if (!isDark) toggleTheme();
    notify('Reset to Obsidian Glass default.', 'info');
  };

  // Desktop-only (md+ fine pointer) subtle click ripple & 3D KPI card tilt
  useEffect(() => {
    const root = studioRootRef.current;
    if (!root || studioTheme.performanceMode) return;
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const isDesktopFine = window.matchMedia('(min-width: 768px) and (pointer: fine)').matches;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!isDesktopFine || prefersReduced) return;

    const handleClick = (e: MouseEvent) => {
      if (!studioTheme.clickRipple) return;
      const target = e.target as HTMLElement | null;
      if (!target?.closest('button, [role="button"]')) return;
      const ripple = document.createElement('span');
      ripple.className = 'dg-studio-ripple';
      ripple.style.left = `${e.clientX}px`;
      ripple.style.top = `${e.clientY}px`;
      document.body.appendChild(ripple);
      window.setTimeout(() => ripple.remove(), 520);
    };

    let activeTiltEl: HTMLElement | null = null;
    const resetTilt = () => {
      if (activeTiltEl) {
        activeTiltEl.style.transform = '';
        activeTiltEl = null;
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!studioTheme.tilt3d || e.pointerType !== 'mouse') return;
      const el = (e.target as HTMLElement | null)?.closest('.dg-ceo-kpi') as HTMLElement | null;
      if (!el) {
        resetTilt();
        return;
      }
      if (activeTiltEl && activeTiltEl !== el) resetTilt();
      activeTiltEl = el;
      const rect = el.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width - 0.5;
      const py = (e.clientY - rect.top) / rect.height - 0.5;
      el.style.transform = `perspective(760px) translateY(-2px) rotateX(${(-py * 5.5).toFixed(2)}deg) rotateY(${(px * 6.5).toFixed(2)}deg)`;
    };

    root.addEventListener('click', handleClick);
    root.addEventListener('pointermove', handlePointerMove, { passive: true });
    root.addEventListener('pointerleave', resetTilt);
    return () => {
      root.removeEventListener('click', handleClick);
      root.removeEventListener('pointermove', handlePointerMove);
      root.removeEventListener('pointerleave', resetTilt);
      resetTilt();
    };
  }, [studioTheme.clickRipple, studioTheme.tilt3d, studioTheme.performanceMode]);

  const [weekStart, setWeekStart] = useState<WeekStart>(() => {
    try {
      const saved = localStorage.getItem('dukango_admin_week_start');
      if (saved === 'sunday' || saved === 'monday') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'monday';
  });

  const changeWeekStart = (next: WeekStart) => {
    setWeekStart(next);
    try {
      localStorage.setItem('dukango_admin_week_start', next);
    } catch {
      // Ignore storage errors
    }
  };

  const [tab, setTab] = useState<AdminTab>('overview');
  const [teamRoleTab, setTeamRoleTab] = useState<TeamRoleTab>('ALL');
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('appearance');
  const [payoutSubTab, setPayoutSubTab] = useState<'shops' | 'riders' | 'deposits'>('shops');
  const [profileTarget, setProfileTarget] = useState<ProfileDrawerTarget | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 300);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [rolePreview, setRolePreview] = useState<StaffRoleType>('admin');
  const [bellSwaying, setBellSwaying] = useState(false);

  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const prevSignalCountRef = useRef<number | null>(null);

  const [activeLiveOrders, setActiveLiveOrders] = useState<OrderDoc[]>([]);
  const [pagedOrders, setPagedOrders] = useState<OrderDoc[]>([]);
  const [ordersLastDoc, setOrdersLastDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [ordersHasMore, setOrdersHasMore] = useState(false);
  const [loadingMoreOrders, setLoadingMoreOrders] = useState(false);
  const orders = useMemo(() => {
    const map = new Map<string, OrderDoc>();
    // Active live orders always take precedence for real-time updates
    for (const o of activeLiveOrders) map.set(o.id, o);
    for (const o of pagedOrders) {
      if (!map.has(o.id)) map.set(o.id, o);
    }
    return Array.from(map.values()).sort((a, b) => {
      const ta = toJsDate(a.createdAt)?.getTime() || 0;
      const tb = toJsDate(b.createdAt)?.getTime() || 0;
      return tb - ta;
    });
  }, [activeLiveOrders, pagedOrders]);

  const [liveCustomers, setLiveCustomers] = useState<CustomerProfileDoc[]>([]);
  const [extraCustomers, setExtraCustomers] = useState<CustomerProfileDoc[]>([]);
  const [customersLastDoc, setCustomersLastDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [customersHasMore, setCustomersHasMore] = useState(false);
  const [loadingMoreCustomers, setLoadingMoreCustomers] = useState(false);
  const customers = useMemo(() => {
    if (extraCustomers.length === 0) return liveCustomers;
    const map = new Map<string, CustomerProfileDoc>();
    for (const c of liveCustomers) map.set(c.uid, c);
    for (const c of extraCustomers) {
      if (!map.has(c.uid)) map.set(c.uid, c);
    }
    return Array.from(map.values());
  }, [liveCustomers, extraCustomers]);
  const [shops, setShops] = useState<ShopDoc[]>([]);
  const [shopKycMap, setShopKycMap] = useState<Record<string, ShopKycDoc>>({});
  const [riders, setRiders] = useState<RiderDoc[]>([]);
  const [riderKycMap, setRiderKycMap] = useState<Record<string, RiderKycDoc>>({});
  const [products, setProducts] = useState<ProductDoc[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMemberDoc[]>([]);
  const [abandonedCarts, setAbandonedCarts] = useState<AbandonedCartDoc[]>([]);
  const [reviews, setReviews] = useState<OrderReviewDoc[]>([]);
  const [returnRequests, setReturnRequests] = useState<ReturnRequestDoc[]>([]);
  const [lightbox, setLightbox] = useState<{ src: string; title: string } | null>(null);

  const [rateCard, setRateCard] = useState<RateCardConfig>(DEFAULT_MASTER_RATE_CARD);
  const [cashDeposits, setCashDeposits] = useState<CashDepositDoc[]>([]);
  const [refundRequests, setRefundRequests] = useState<RefundRequestDoc[]>([]);
  const [refundInternalLogs, setRefundInternalLogs] = useState<Record<string, RefundInternalLogDoc>>({});
  const [financeLedger, setFinanceLedger] = useState<FinanceLedgerDoc[]>([]);
  const [weeklyPayouts, setWeeklyPayouts] = useState<WeeklyPayoutDoc[]>([]);
  const [profitGuardConfig, setProfitGuardConfig] = useState<ProfitGuardConfigDoc>({
    ...DEFAULT_PROFIT_GUARD_CONFIG,
  });
  const [rateAuditLogs, setRateAuditLogs] = useState<RateAuditLogDoc[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicketDoc[]>([]);
  const [systemErrors, setSystemErrors] = useState<SystemErrorDoc[]>([]);
  const [missedSearches, setMissedSearches] = useState<MissedSearchDoc[]>([]);
  const [errorDrawerOpen, setErrorDrawerOpen] = useState(false);
  const [errorChimeEnabled, setErrorChimeEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('dukango_error_chime_enabled');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const errorChimeRef = useRef(errorChimeEnabled);
  const seenOpenErrorIdsRef = useRef<Set<string> | null>(null);
  const [coupons, setCoupons] = useState<CouponDoc[]>([]);
  const [serviceCities, setServiceCities] = useState<ServiceCityDoc[]>([]);
  const [reviewingDepositId, setReviewingDepositId] = useState<string | null>(null);
  const [kycShopCategoryDrafts, setKycShopCategoryDrafts] = useState<Record<string, MainShopCategory>>({});

  useEffect(() => {
    errorChimeRef.current = errorChimeEnabled;
    try {
      localStorage.setItem('dukango_error_chime_enabled', errorChimeEnabled ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }, [errorChimeEnabled]);

  const [loadedFlags, setLoadedFlags] = useState({
    orders: false,
    shops: false,
    riders: false,
    customers: false,
  });

  // Keyboard shortcuts & outside click handlers
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key.toLowerCase() === 'f' || e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        setSearchOpen(true);
        window.setTimeout(() => searchInputRef.current?.focus(), 40);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const adminUid = user?.uid;

  // Cache lightweight UI shell metadata only (never bypasses real auth or Firestore rules).
  useEffect(() => {
    if (!authReady) return;
    if (user && isAdmin) {
      const next: CachedAdminShell = {
        displayName: user.displayName || 'DukanGo Admin',
        email: user.email || user.phoneNumber || 'Authorized Admin',
        photoURL: user.photoURL || '',
      };
      setCachedShell(next);
      try {
        localStorage.setItem(ADMIN_SHELL_CACHE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
    } else {
      setCachedShell(null);
      try {
        localStorage.removeItem(ADMIN_SHELL_CACHE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  }, [authReady, user, isAdmin]);

  useEffect(() => {
    if (!authReady || !adminUid || !isAdmin) return;
    setLoadedFlags({ orders: false, shops: false, riders: false, customers: false });

    const markLoaded = (key: keyof typeof loadedFlags) =>
      setLoadedFlags((prev) => (prev[key] ? prev : { ...prev, [key]: true }));

    let activeMounted = true;
    setPagedOrders([]);
    setExtraCustomers([]);

    const u1 = subscribeActiveOrdersAdmin(
      (data) => {
        setActiveLiveOrders(data);
        markLoaded('orders');
      },
      () => markLoaded('orders')
    );
    void fetchAdminOrdersPage(DEFAULT_PAGE_SIZE)
      .then((page) => {
        if (!activeMounted) return;
        setPagedOrders(page.items);
        setOrdersLastDoc(page.lastDoc);
        setOrdersHasMore(page.hasMore);
        markLoaded('orders');
      })
      .catch(() => {
        if (activeMounted) markLoaded('orders');
      });
    const u2 = subscribeAllShops(
      (data) => {
        setShops(data);
        markLoaded('shops');
      },
      () => markLoaded('shops')
    );
    const u3 = subscribeAllShopKyc(setShopKycMap);
    const u4 = subscribeAllRiders(
      (data) => {
        setRiders(data);
        markLoaded('riders');
      },
      () => markLoaded('riders')
    );
    const u5 = subscribeAllRiderKyc(setRiderKycMap);
    const u6 = subscribeAllCustomers(
      (data) => {
        setLiveCustomers(data);
        markLoaded('customers');
      },
      () => markLoaded('customers'),
      (meta) => {
        setCustomersLastDoc((prev) => prev || meta.lastDoc);
        if (meta.hasMore) setCustomersHasMore(true);
      },
      DEFAULT_PAGE_SIZE
    );
    const u7 = subscribeRateCard(setRateCard);
    const u8 = subscribeAllCashDepositsAdmin(setCashDeposits);
    const u9 = subscribeAllSupportTicketsAdmin(setSupportTickets);
    const u10 = subscribeAllCouponsAdmin(setCoupons);
    const u11 = subscribeServiceCities(setServiceCities);
    const u12 = subscribeAllProductsAdmin(setProducts);
    const u13 = subscribeStaffMembers(setStaffMembers);
    const u14 = subscribeAbandonedCartsAdmin(setAbandonedCarts);
    const u15 = subscribeAllReviewsAdmin(setReviews);
    const u16 = subscribeAllReturnRequestsAdmin(setReturnRequests);
    const u17 = subscribeAllRefundRequestsAdmin(setRefundRequests);
    const u18 = subscribeAllRefundInternalLogsAdmin(setRefundInternalLogs);
    const u19 = subscribeFinanceLedgerAdmin(setFinanceLedger);
    const u20 = subscribeWeeklyPayoutsAdmin(setWeeklyPayouts);
    const u21 = subscribeProfitGuardConfig(setProfitGuardConfig);
    const u22 = subscribeRateAuditLogs(setRateAuditLogs);
    seenOpenErrorIdsRef.current = null;
    const u23 = subscribeSystemErrorsAdmin((rows) => {
      setSystemErrors(rows);
      const openIds = rows.filter((r) => r.status === 'open').map((r) => r.id);
      if (seenOpenErrorIdsRef.current === null) {
        seenOpenErrorIdsRef.current = new Set(openIds);
        return;
      }
      const prev = seenOpenErrorIdsRef.current;
      const hasNewOpen = openIds.some((id) => !prev.has(id));
      seenOpenErrorIdsRef.current = new Set(openIds);
      if (hasNewOpen && errorChimeRef.current) {
        playErrorAlertChime();
      }
    });
    const u24 = subscribeMissedSearchesAdmin(setMissedSearches);
    return () => {
      activeMounted = false;
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
      u7();
      u8();
      u9();
      u10();
      u11();
      u12();
      u13();
      u14();
      u15();
      u16();
      u17();
      u18();
      u19();
      u20();
      u21();
      u22();
      u23();
      u24();
    };
  }, [authReady, adminUid, isAdmin]);

  const handleLoadMoreOrders = async () => {
    if (loadingMoreOrders || !ordersHasMore || !ordersLastDoc) return;
    setLoadingMoreOrders(true);
    try {
      const page = await fetchAdminOrdersPage(DEFAULT_PAGE_SIZE, ordersLastDoc);
      setPagedOrders((prev) => {
        const seen = new Set(prev.map((o) => o.id));
        const next = [...prev];
        for (const item of page.items) {
          if (!seen.has(item.id)) next.push(item);
        }
        return next;
      });
      setOrdersLastDoc(page.lastDoc);
      setOrdersHasMore(page.hasMore);
    } catch {
      notify('Could not load older orders right now.', 'error');
    } finally {
      setLoadingMoreOrders(false);
    }
  };

  const handleLoadMoreCustomers = async () => {
    if (loadingMoreCustomers || !customersHasMore || !customersLastDoc) return;
    setLoadingMoreCustomers(true);
    try {
      const page = await fetchAdminCustomersPage(DEFAULT_PAGE_SIZE, customersLastDoc);
      setExtraCustomers((prev) => {
        const seen = new Set(prev.map((c) => c.uid));
        const next = [...prev];
        for (const item of page.items) {
          if (!seen.has(item.uid)) next.push(item);
        }
        return next;
      });
      setCustomersLastDoc(page.lastDoc);
      setCustomersHasMore(page.hasMore);
    } catch {
      notify('Could not load more users right now.', 'error');
    } finally {
      setLoadingMoreCustomers(false);
    }
  };

  // Keep open profile drawer live-synced with latest Firestore snapshots
  const liveProfileTarget = useMemo<ProfileDrawerTarget | null>(() => {
    if (!profileTarget) return null;
    if (profileTarget.kind === 'rider') {
      const fresh = riders.find((r) => r.uid === profileTarget.data.uid);
      return fresh ? { kind: 'rider', data: fresh } : null;
    }
    if (profileTarget.kind === 'shop') {
      const fresh = shops.find((s) => s.id === profileTarget.data.id);
      return fresh ? { kind: 'shop', data: fresh } : null;
    }
    const fresh = customers.find((c) => c.uid === profileTarget.data.uid);
    return fresh ? { kind: 'customer', data: fresh } : null;
  }, [profileTarget, riders, shops, customers]);

  const initialLoading =
    !loadedFlags.orders || !loadedFlags.shops || !loadedFlags.riders || !loadedFlags.customers;

  // Guarded one-time automatic backfill of permanent DG-C / DG-S / DG-R codes for legacy records
  const autoBackfillAttemptedRef = useRef(false);
  const [backfillingIds, setBackfillingIds] = useState(false);

  const runIdCodeBackfill = async (silent = false) => {
    if (backfillingIds || !isAdmin) return;
    setBackfillingIds(true);
    try {
      const res = await backfillMissingIdCodes({ customers, shops, riders });
      const total = res.customersAssigned + res.shopsAssigned + res.ridersAssigned;
      if (total > 0) {
        notify(
          `Assigned IDs: ${res.customersAssigned} Customers, ${res.shopsAssigned} Shops, ${res.ridersAssigned} Riders.`,
          'success'
        );
      } else if (!silent) {
        notify('All records already have permanent ID codes.', 'info');
      }
    } catch {
      if (!silent) {
        notify('Could not assign missing IDs yet — check Firestore rules deployment.', 'error');
      }
    } finally {
      setBackfillingIds(false);
    }
  };

  useEffect(() => {
    if (autoBackfillAttemptedRef.current) return;
    if (
      !authReady ||
      !isAdmin ||
      !loadedFlags.customers ||
      !loadedFlags.shops ||
      !loadedFlags.riders
    ) {
      return;
    }
    const missingAny =
      customers.some((c) => !isValidIdCode(c.idCode)) ||
      shops.some((s) => !isValidIdCode(s.idCode)) ||
      riders.some((r) => !isValidIdCode(r.idCode));
    autoBackfillAttemptedRef.current = true;
    if (missingAny) {
      void runIdCodeBackfill(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, isAdmin, loadedFlags.customers, loadedFlags.shops, loadedFlags.riders]);

  const onTheWayOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === 'RIDER_ASSIGNED' ||
          o.status === 'PICKED_UP' ||
          o.status === 'RETURNING_TO_SHOP'
      ),
    [orders]
  );

  const onTheWayRiderIds = useMemo(
    () => new Set(onTheWayOrders.map((o) => o.riderId).filter(Boolean) as string[]),
    [onTheWayOrders]
  );

  const pendingRidersList = useMemo(
    () => riders.filter((r) => r.approvalStatus === 'PENDING_KYC'),
    [riders]
  );

  const pendingShopsList = useMemo(
    () => shops.filter((s) => s.approvalStatus === 'PENDING_KYC'),
    [shops]
  );

  const metrics = useMemo(() => {
    const totalOrders = orders.length;
    const deliveredOrders = orders.filter((o) => o.status === 'DELIVERED').length;
    const inProgressOrders = orders.filter(
      (o) =>
        o.status === 'ACCEPTED' ||
        o.status === 'RIDER_ASSIGNED' ||
        o.status === 'PICKED_UP' ||
        o.status === 'RETURNING_TO_SHOP'
    ).length;
    const placedPending = orders.filter((o) => o.status === 'PLACED').length;
    const cancelledOrReturned = orders.filter(
      (o) =>
        o.status === 'CANCELLED_BY_CUSTOMER' ||
        o.status === 'RETURNED_TO_SHOP' ||
        o.status === 'REJECTED'
    ).length;
    const totalRevenue = orders
      .filter((o) => o.status !== 'REJECTED' && o.status !== 'CANCELLED_BY_CUSTOMER')
      .reduce((sum, o) => sum + o.totalAmount, 0);
    const avgOrder = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
    const completionRate =
      totalOrders > 0 ? Math.round((deliveredOrders / totalOrders) * 100) : 0;

    const approvedShops = shops.filter((s) => s.approvalStatus === 'APPROVED');
    const onlineShops = approvedShops.filter((s) => s.isOpen).length;
    const approvedRiders = riders.filter((r) => r.approvalStatus === 'APPROVED');
    const onlineRiders = approvedRiders.filter((r) => r.isOnline).length;
    const offlineRiders = approvedRiders.filter((r) => !r.isOnline).length;

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayStartMs = todayStart.getTime();
    const thisWeekStartMs = todayStartMs - 6 * 24 * 60 * 60 * 1000;
    const lastWeekStartMs = thisWeekStartMs - 7 * 24 * 60 * 60 * 1000;

    let todayGmv = 0;
    let todayOrdersCount = 0;
    let thisWeekGmv = 0;
    let lastWeekGmv = 0;
    let thisWeekOrders = 0;
    let lastWeekOrders = 0;
    const categorySalesMap = new Map<string, { category: string; sales: number; orders: number }>();
    const unpaidShopIds = new Set<string>();
    const unpaidRiderIds = new Set<string>();

    for (const o of orders) {
      const dt = toJsDate(o.createdAt)?.getTime() || 0;
      const isValidSale = o.status !== 'REJECTED' && o.status !== 'CANCELLED_BY_CUSTOMER';
      if (isValidSale) {
        if (dt >= todayStartMs) {
          todayGmv += o.totalAmount || 0;
          todayOrdersCount += 1;
        }
        if (dt >= thisWeekStartMs) {
          thisWeekGmv += o.totalAmount || 0;
          thisWeekOrders += 1;
        } else if (dt >= lastWeekStartMs && dt < thisWeekStartMs) {
          lastWeekGmv += o.totalAmount || 0;
          lastWeekOrders += 1;
        }
        const cat = o.shopCategory || 'General Store';
        const prevCat = categorySalesMap.get(cat) || { category: cat, sales: 0, orders: 0 };
        prevCat.sales += o.totalAmount || 0;
        prevCat.orders += 1;
        categorySalesMap.set(cat, prevCat);
      }
      if (o.status === 'DELIVERED') {
        if (!o.shopPayoutSettled) unpaidShopIds.add(o.shopId);
        if (o.riderId && !o.riderPayoutSettled) unpaidRiderIds.add(o.riderId);
      }
    }

    const gmvDeltaPct =
      lastWeekGmv > 0
        ? Math.round(((thisWeekGmv - lastWeekGmv) / lastWeekGmv) * 100)
        : thisWeekGmv > 0
          ? 100
          : 0;
    const ordersDeltaPct =
      lastWeekOrders > 0
        ? Math.round(((thisWeekOrders - lastWeekOrders) / lastWeekOrders) * 100)
        : thisWeekOrders > 0
          ? 100
          : 0;
    const topCategories = Array.from(categorySalesMap.values())
      .sort((a, b) => b.sales - a.sales)
      .slice(0, 4);

    const openOrUnreadTickets = supportTickets.filter(
      (t) => t.status === 'OPEN' || t.unreadByAdmin
    ).length;

    return {
      totalOrders,
      deliveredOrders,
      inProgressOrders,
      placedPending,
      activeOrders: inProgressOrders + placedPending,
      cancelledOrReturned,
      totalRevenue,
      todayGmv,
      todayOrdersCount,
      thisWeekGmv,
      thisWeekOrders,
      gmvDeltaPct,
      ordersDeltaPct,
      topCategories,
      avgOrder,
      completionRate,
      totalShops: shops.length,
      approvedShopsCount: approvedShops.length,
      onlineShops,
      pendingShops: pendingShopsList.length,
      totalRiders: riders.length,
      onlineRiders,
      offlineRiders,
      pendingRiders: pendingRidersList.length,
      pendingKyc: pendingShopsList.length + pendingRidersList.length,
      unpaidShopCount: unpaidShopIds.size,
      unpaidRiderCount: unpaidRiderIds.size,
      openTickets: openOrUnreadTickets,
    };
  }, [orders, shops, riders, pendingShopsList, pendingRidersList, supportTickets]);

  const shopPayoutRows = useMemo(() => {
    return shops.map((shop) => {
      const shopOrders = orders.filter((o) => o.shopId === shop.id && o.status === 'DELIVERED');
      const unpaidOrders = shopOrders.filter((o) => !o.shopPayoutSettled);
      const getPayable = (o: OrderDoc) =>
        typeof o.shopPayableAmount === 'number' ? o.shopPayableAmount : o.subtotal;
      const totalSubtotal = shopOrders.reduce((s, o) => s + getPayable(o), 0);
      const dueAmount = unpaidOrders.reduce((s, o) => s + getPayable(o), 0);
      return { shop, orderCount: shopOrders.length, unpaidOrders, totalSubtotal, dueAmount };
    });
  }, [shops, orders]);

  const riderPayoutRows = useMemo(() => {
    return riders.map((rider) => {
      const riderOrders = orders.filter(
        (o) =>
          o.riderId === rider.uid &&
          (o.status === 'DELIVERED' || o.status === 'RETURNED_TO_SHOP')
      );
      const unpaidOrders = riderOrders.filter((o) => !o.riderPayoutSettled);
      const getEarn = (o: OrderDoc) =>
        typeof o.riderEarningAmount === 'number' ? o.riderEarningAmount : o.riderEarning;
      const totalEarned = riderOrders.reduce((s, o) => s + getEarn(o), 0);
      const dueAmount = unpaidOrders.reduce((s, o) => s + getEarn(o), 0);
      return { rider, completedTrips: riderOrders.length, unpaidOrders, totalEarned, dueAmount };
    });
  }, [riders, orders]);

  const searchResults = useMemo(() => {
    const q = debouncedSearchQuery.trim().toLowerCase();
    if (!q) return { orders: [], shops: [], riders: [], customers: [] };
    return {
      orders: orders
        .filter((o) =>
          `${o.orderNumber} ${o.shopName} ${o.customerName} ${o.riderName || ''}`
            .toLowerCase()
            .includes(q)
        )
        .slice(0, 4),
      shops: shops
        .filter((s) =>
          `${s.idCode || ''} ${s.name} ${s.category} ${s.shopCategory || ''} ${s.state || ''} ${s.district || ''} ${s.city || ''} ${s.village || ''} ${s.address}`
            .toLowerCase()
            .includes(q)
        )
        .slice(0, 4),
      riders: riders
        .filter((r) =>
          `${r.idCode || ''} ${r.name} ${r.vehicle} ${r.state || ''} ${r.district || ''} ${r.city || ''} ${r.village || ''} ${r.area}`
            .toLowerCase()
            .includes(q)
        )
        .slice(0, 4),
      customers: customers
        .filter((c) =>
          `${c.idCode || ''} ${c.name} ${c.phone} ${c.email || ''} ${c.state || ''} ${c.district || ''} ${c.city || ''} ${c.village || ''} ${c.address}`
            .toLowerCase()
            .includes(q)
        )
        .slice(0, 4),
    };
  }, [debouncedSearchQuery, orders, shops, riders, customers]);

  const pendingDepositsCount = cashDeposits.filter((d) => d.status === 'PENDING').length;
  const pendingRefundsCount = refundRequests.filter((r) => r.publicStatus === 'pending').length;

  const matchedStaffRole = useMemo<StaffRoleType | null>(() => {
    const email = (user?.email || '').trim().toLowerCase();
    if (!email || email === 'gamingdev80@gmail.com') return null;
    const found = staffMembers.find((s) => s.active && s.email.toLowerCase() === email);
    return found ? found.role : null;
  }, [staffMembers, user?.email]);

  const activeRole: StaffRoleType = matchedStaffRole ?? rolePreview;
  const hideSensitiveFinance = activeRole !== 'admin';

  const showDataSkeleton = !authReady || initialLoading;

  const approvalsBadge = showDataSkeleton
    ? 0
    : metrics.pendingRiders +
      metrics.pendingShops +
      (hideSensitiveFinance
        ? 0
        : pendingDepositsCount + pendingRefundsCount + metrics.unpaidShopCount + metrics.unpaidRiderCount);
  const supportBadge = showDataSkeleton ? 0 : metrics.openTickets;

  // Silent visual bell sway when new Approval or Support Ticket arrives (NO audio alerts).
  useEffect(() => {
    if (showDataSkeleton) return;
    const signalTotal = approvalsBadge + supportBadge;
    if (prevSignalCountRef.current !== null && signalTotal > prevSignalCountRef.current) {
      setBellSwaying(true);
      const timer = window.setTimeout(() => setBellSwaying(false), 2600);
      prevSignalCountRef.current = signalTotal;
      return () => window.clearTimeout(timer);
    }
    prevSignalCountRef.current = signalTotal;
  }, [approvalsBadge, supportBadge, showDataSkeleton]);

  const visibleGeneralItems = useMemo(
    () =>
      hideSensitiveFinance
        ? GENERAL_ITEMS.filter((i) => i.id !== 'payouts' && i.id !== 'finance')
        : GENERAL_ITEMS,
    [hideSensitiveFinance]
  );

  const handleExportCsv = () => {
    const header = ['Order #', 'Shop', 'Customer', 'Rider', 'Status', 'Subtotal (INR)', 'Total (INR)'];
    const rows = orders.map((o) => [
      o.orderNumber,
      o.shopName,
      o.customerName,
      o.riderName || '-',
      o.status,
      String(o.subtotal),
      String(o.totalAmount),
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dukango-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${orders.length} orders to CSV.`, 'success');
  };

  const openProfile = (target: ProfileDrawerTarget) => {
    setProfileTarget(target);
  };

  if (authReady && !user) {
    return (
      <div className={isDark ? 'dark' : ''}>
        <div className="dg-admin-root" data-admin-accent={accent}>
          <AdminAuthCard isDark={isDark} />
        </div>
      </div>
    );
  }

  if (authReady && user && !isAdmin) {
    return (
      <div className={isDark ? 'dark' : ''}>
        <div
          className="dg-admin-root dg-admin-canvas flex h-[100dvh] w-full flex-col items-center justify-center overflow-y-auto px-4 py-10"
          data-admin-accent={accent}
        >
          <div className="dg-admin-surface mx-auto w-full max-w-md rounded-3xl p-7 text-center space-y-4">
            <div className="flex justify-center">
              <DukanGoLogo size="md" variant="admin" />
            </div>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
              <ShieldAlert className="h-7 w-7" />
            </div>
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
              Admin Access Restricted
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Signed in as{' '}
              <strong className="text-slate-900 dark:text-white">
                {user.email || user.phoneNumber || user.uid}
              </strong>
              . This console is restricted to authorized DukanGo administrators.
            </p>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="dg-admin-btn-primary min-h-[46px] w-full rounded-2xl text-sm font-bold cursor-pointer"
            >
              Sign Out &amp; Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isSyncing = !authReady || !isAdmin || initialLoading;

  const alertCount = showDataSkeleton ? 0 : approvalsBadge + supportBadge;
  const adminAvatar = sanitizeUrl(user?.photoURL || cachedShell?.photoURL || '');
  const adminDisplay = user?.displayName || cachedShell?.displayName || 'DukanGo Admin';
  const adminEmail =
    user?.email ||
    user?.phoneNumber ||
    cachedShell?.email ||
    'Verifying session...';

  const adminFirstName =
    adminEmail.toLowerCase() === 'gamingdev80@gmail.com'
      ? 'Baldev'
      : adminDisplay.split(' ')[0] || 'Admin';

  // Suppress unused helper references cleanly when overview uses live activity
  void onTheWayRiderIds;
  void getAvatarTone;

  return (
    <MotionConfig
      reducedMotion={studioTheme.performanceMode || !studioTheme.smoothTransitions ? 'always' : 'user'}
    >
      <div className={isDark ? 'dark' : ''}>
        <div
          ref={studioRootRef}
          data-admin-accent={accent}
          data-studio-preset={studioTheme.presetId}
          data-hover-lift={studioTheme.hoverGlowLift ? 'true' : 'false'}
          data-tilt-3d={studioTheme.tilt3d ? 'true' : 'false'}
          data-click-ripple={studioTheme.clickRipple ? 'true' : 'false'}
          data-perf-mode={studioTheme.performanceMode ? 'true' : 'false'}
          data-smooth-motion={studioTheme.smoothTransitions ? 'true' : 'false'}
          data-light-studio={studioTheme.isLightPreset ? 'true' : 'false'}
          style={studioCssVars}
          className="dg-admin-root dg-admin-canvas relative flex h-[100dvh] w-full overflow-hidden text-slate-900 dark:text-white"
        >
          {/* Ambient Blurred Radial Glow Spheres (Desktop / Tablet md+ ONLY) */}
          <div
            aria-hidden="true"
            className="dg-studio-orb hidden md:block pointer-events-none absolute inset-0 overflow-hidden z-0"
          >
            <div
              className="absolute -top-32 -right-24 h-[520px] w-[520px] rounded-full blur-[130px]"
              style={{
                backgroundColor: 'var(--dg-studio-glow, #06b6d4)',
                opacity: 'var(--dg-studio-glow-opacity, 0.18)',
              }}
            />
            <div
              className="absolute -bottom-36 -left-24 h-[500px] w-[500px] rounded-full blur-[140px]"
              style={{
                backgroundColor: 'var(--dg-studio-glow-2, #0ea5e9)',
                opacity: 'var(--dg-studio-glow-2-opacity, 0.16)',
              }}
            />
            <div
              className="absolute top-1/3 left-1/2 -translate-x-1/2 h-[420px] w-[620px] rounded-full blur-[150px]"
              style={{
                backgroundColor: 'var(--dg-studio-glow, #06b6d4)',
                opacity: 'calc(var(--dg-studio-glow-opacity, 0.18) * 0.48)',
              }}
            />
            <div
              className="absolute bottom-8 right-12 h-[300px] w-[300px] rounded-full bg-amber-500 blur-[120px]"
              style={{
                opacity: 'calc(var(--dg-studio-glow-2-opacity, 0.14) * 0.42)',
              }}
            />
          </div>

          {/* ================================================================ */}
          {/* DESKTOP & TABLET (md+): Single Fixed Frosted Glass Left Sidebar  */}
          {/* ================================================================ */}
          <aside className="hidden md:flex relative z-10 w-60 xl:w-64 shrink-0 flex-col justify-between dg-ceo-sidebar px-3.5 py-5 overflow-y-auto no-scrollbar">
            <div className="space-y-5">
              {/* Brand */}
              <button
                type="button"
                onClick={() => setTab('overview')}
                className="flex items-center gap-2.5 px-2 text-left cursor-pointer"
              >
                <DukanGoLogo size="sm" variant="admin" />
                <div className="min-w-0">
                  <p className="text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-none">
                    Dukan<span className="text-cyan-600 dark:text-cyan-400">Go</span>
                  </p>
                  <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Executive · Rewari
                  </p>
                </div>
              </button>

              {/* Sidebar ⌘K Search Shortcut */}
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(true);
                  window.setTimeout(() => searchInputRef.current?.focus(), 40);
                }}
                className="flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 text-xs text-slate-500 transition hover:border-cyan-400/40 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <Search className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Quick search...</span>
                </span>
                <kbd className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 dark:border-white/10 dark:bg-white/10 dark:text-slate-300 shrink-0">
                  ⌘K
                </kbd>
              </button>

              {/* MENU */}
              <div className="space-y-1">
                <p className="px-3 pb-1 text-[10px] font-semibold tracking-wider text-slate-400 dark:text-slate-500 uppercase">
                  Menu
                </p>
                {MENU_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  const badge =
                    item.id === 'orders' && metrics.activeOrders > 0
                      ? metrics.activeOrders
                      : item.id === 'approvals' && approvalsBadge > 0
                        ? approvalsBadge
                        : 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`relative flex w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium transition cursor-pointer ${
                        active
                          ? 'text-cyan-700 dark:text-cyan-300 font-semibold'
                          : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="dg-sidebar-active-bg"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-xl dg-ceo-nav-active"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${active ? 'text-cyan-600 dark:text-cyan-300' : ''}`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {badge > 0 && (
                        <span className="relative z-10 rounded-full bg-cyan-500/20 border border-cyan-400/30 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-700 dark:text-cyan-200 tabular-nums">
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* DIRECTORY */}
              <div className="space-y-1">
                <p className="px-3 pb-1 text-[10px] font-semibold tracking-wider text-slate-400 dark:text-slate-500 uppercase">
                  Directory
                </p>
                {DIRECTORY_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  const badge =
                    item.id === 'customers'
                      ? customers.length
                      : item.id === 'shops'
                        ? shops.length
                        : item.id === 'riders'
                          ? riders.length
                          : item.id === 'crm'
                            ? abandonedCarts.length + returnRequests.length
                            : 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`relative flex w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium transition cursor-pointer ${
                        active
                          ? 'text-cyan-700 dark:text-cyan-300 font-semibold'
                          : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="dg-sidebar-active-bg"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-xl dg-ceo-nav-active"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${active ? 'text-cyan-600 dark:text-cyan-300' : ''}`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {!showDataSkeleton && (
                        <span className="relative z-10 ml-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums dark:bg-white/[0.08] dark:text-slate-300">
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* GENERAL */}
              <div className="space-y-1">
                <p className="px-3 pb-1 text-[10px] font-semibold tracking-wider text-slate-400 dark:text-slate-500 uppercase">
                  General
                </p>
                {visibleGeneralItems.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  const badge =
                    item.id === 'kyc' && metrics.pendingKyc > 0
                      ? metrics.pendingKyc
                      : item.id === 'support' && supportBadge > 0
                        ? supportBadge
                        : 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`relative flex w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium transition cursor-pointer ${
                        active
                          ? 'text-cyan-700 dark:text-cyan-300 font-semibold'
                          : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="dg-sidebar-active-bg"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-xl dg-ceo-nav-active"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${active ? 'text-cyan-600 dark:text-cyan-300' : ''}`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {badge > 0 && (
                        <span className="relative z-10 rounded-full bg-amber-500/20 border border-amber-400/35 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom Compact Logged-In Admin Profile Card + Logout */}
            <div className="mt-5 space-y-2 border-t border-slate-200/70 pt-4 dark:border-white/10">
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white/70 p-2.5 dark:border-white/10 dark:bg-white/[0.04]">
                {adminAvatar ? (
                  <img
                    src={adminAvatar}
                    alt={adminDisplay}
                    referrerPolicy="no-referrer"
                    className="h-8 w-8 rounded-full object-cover shrink-0 ring-1 ring-cyan-400/40"
                  />
                ) : (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cyan-500/20 border border-cyan-400/35 text-[11px] font-bold text-cyan-700 dark:text-cyan-300">
                    {getInitials(adminDisplay)}
                  </div>
                )}
                <div className="min-w-0 flex-1 leading-tight">
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                    {adminDisplay}
                  </p>
                  <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                    {adminEmail}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-transparent px-3 py-2 text-xs font-semibold text-slate-500 transition hover:border-rose-400/30 hover:bg-rose-500/10 hover:text-rose-500 dark:text-slate-400 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </div>
          </aside>

          {/* ================================================================ */}
          {/* RIGHT CONTENT COLUMN (Header + Scrollable Main)                  */}
          {/* ================================================================ */}
          <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden">
            {/* Top Utility Header */}
            <header className="shrink-0 dg-admin-header-edge border-b border-slate-200/70 px-4 sm:px-6 dark:border-white/[0.08] pt-safe z-30">
              <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 sm:gap-3">
                {/* Mobile ONLY (< md): drawer trigger + brand */}
                <div className="flex md:hidden items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(true)}
                    aria-label="Open navigation menu"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 cursor-pointer"
                  >
                    <Menu className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('overview')}
                    className="flex items-center gap-2 shrink-0 cursor-pointer"
                  >
                    <DukanGoLogo size="sm" variant="admin" />
                    <span className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
                      Dukan<span className="dg-admin-accent-text">Go</span>
                    </span>
                  </button>
                </div>

                {/* Desktop & Tablet (md+): Minimal Greeting Header */}
                <div className="hidden md:block min-w-0">
                  <p className="truncate text-lg font-semibold tracking-tight text-slate-900 dark:text-white leading-tight">
                    Goodmorning, {adminFirstName}
                  </p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    Live overview for DukanGo Rewari operations
                  </p>
                </div>

                {/* Right controls */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(true);
                      window.setTimeout(() => searchInputRef.current?.focus(), 40);
                    }}
                    aria-label="Search"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:border-cyan-400/40 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-300 cursor-pointer"
                  >
                    <Search className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-300 cursor-pointer"
                  >
                    {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                  </button>

                  {/* Role Preview Reset Pill (when admin previews limited staff role) */}
                  {!matchedStaffRole && rolePreview !== 'admin' && (
                    <button
                      type="button"
                      onClick={() => setRolePreview('admin')}
                      className="hidden sm:inline-flex h-8 items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/15 px-3 text-[11px] font-bold text-amber-600 dark:text-amber-300 cursor-pointer"
                    >
                      {rolePreview.replace('_', ' ')} · Exit
                    </button>
                  )}

                  {/* Separate Live Counter Badge: Approvals */}
                  <button
                    type="button"
                    onClick={() => setTab('approvals')}
                    aria-label="Pending Approvals"
                    className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200 cursor-pointer"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-amber-500" />
                    <span className="hidden xl:inline">Approvals</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                        approvalsBadge > 0
                          ? 'bg-amber-500 text-white'
                          : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-400'
                      }`}
                    >
                      {approvalsBadge}
                    </span>
                  </button>

                  {/* Separate Live Counter Badge: Support Tickets */}
                  <button
                    type="button"
                    onClick={() => setTab('support')}
                    aria-label="Support Tickets"
                    className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200 cursor-pointer"
                  >
                    <LifeBuoy className="h-3.5 w-3.5 dg-admin-accent-text" />
                    <span className="hidden xl:inline">Tickets</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                        supportBadge > 0
                          ? 'bg-rose-500 text-white'
                          : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-400'
                      }`}
                    >
                      {supportBadge}
                    </span>
                  </button>

                  {/* System Error Alert Ring Toggle (System Errors ONLY — Approvals Bell remains silent) */}
                  <button
                    type="button"
                    onClick={() => setErrorChimeEnabled((v) => !v)}
                    aria-label={errorChimeEnabled ? 'Mute system error ring' : 'Enable system error ring'}
                    title={errorChimeEnabled ? 'System error ring: ON' : 'System error ring: OFF'}
                    className={`hidden sm:flex h-9 w-9 items-center justify-center rounded-full border transition cursor-pointer ${
                      errorChimeEnabled
                        ? 'border-orange-300/60 bg-orange-50/90 text-[#ff5a36] dark:border-[#ff5a36]/40 dark:bg-[#ff5a36]/15 dark:text-[#ff9c82]'
                        : 'border-slate-200 bg-white text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400'
                    }`}
                  >
                    {errorChimeEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                  </button>

                  {/* System Health / Bug Log Drawer Trigger */}
                  {(() => {
                    const openErrCount = systemErrors.filter((e) => e.status === 'open').length;
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          setErrorDrawerOpen(true);
                          setNotifOpen(false);
                          setProfileOpen(false);
                        }}
                        aria-label="System Error Log"
                        title="System Health & Live Error Log"
                        className={`relative flex h-9 w-9 items-center justify-center rounded-full border transition cursor-pointer ${
                          openErrCount > 0
                            ? 'border-rose-300/80 bg-rose-50 text-rose-600 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-400'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300'
                        }`}
                      >
                        <Bug className="h-4 w-4" />
                        {openErrCount > 0 && (
                          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white tabular-nums">
                            {openErrCount > 9 ? '9+' : openErrCount}
                          </span>
                        )}
                      </button>
                    );
                  })()}

                  {/* Notifications (Silent Visual Bell Sway — NO Audio!) */}
                  <div ref={notifRef} className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen((v) => !v);
                        setProfileOpen(false);
                        setBellSwaying(false);
                      }}
                      aria-label="Notifications"
                      className="relative flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 cursor-pointer"
                    >
                      <Bell
                        className={`h-4 w-4 ${bellSwaying || alertCount > 0 ? 'dg-bell-sway dg-admin-accent-text' : ''}`}
                      />
                      {alertCount > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white tabular-nums">
                          {alertCount > 9 ? '9+' : alertCount}
                        </span>
                      )}
                    </button>

                    <AnimatePresence>
                      {notifOpen && (
                        <motion.div
                          key="admin-notif-dropdown"
                          initial={{ opacity: 0, y: 8, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 6, scale: 0.96 }}
                          transition={{ duration: 0.16 }}
                          className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-white/10 dark:bg-[#131c18] z-50"
                        >
                          <div className="flex items-center justify-between px-2 pb-2 border-b border-slate-100 dark:border-white/5">
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                              Live Alerts
                            </span>
                            <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                              {alertCount} active
                            </span>
                          </div>
                          <div className="mt-2 max-h-64 overflow-y-auto space-y-1.5">
                            {pendingRidersList.map((r) => (
                              <button
                                key={`nr-${r.uid}`}
                                type="button"
                                onClick={() => {
                                  setNotifOpen(false);
                                  openProfile({ kind: 'rider', data: r });
                                }}
                                className="flex w-full items-center gap-2.5 rounded-xl p-2 text-left hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                              >
                                <Bike className="h-4 w-4 text-amber-500 shrink-0" />
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                                    Rider KYC: {r.name}
                                  </p>
                                  <p className="text-[11px] text-slate-500">Tap to review profile</p>
                                </div>
                              </button>
                            ))}
                            {pendingShopsList.map((s) => (
                              <button
                                key={`ns-${s.id}`}
                                type="button"
                                onClick={() => {
                                  setNotifOpen(false);
                                  openProfile({ kind: 'shop', data: s });
                                }}
                                className="flex w-full items-center gap-2.5 rounded-xl p-2 text-left hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                              >
                                <Store className="h-4 w-4 text-amber-500 shrink-0" />
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                                    Shop KYC: {s.name}
                                  </p>
                                  <p className="text-[11px] text-slate-500">Tap to review profile</p>
                                </div>
                              </button>
                            ))}
                            {onTheWayOrders.slice(0, 4).map((o) => (
                              <button
                                key={`no-${o.id}`}
                                type="button"
                                onClick={() => {
                                  setNotifOpen(false);
                                  setTab('orders');
                                }}
                                className="flex w-full items-center gap-2.5 rounded-xl p-2 text-left hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                              >
                                <ClipboardList className="h-4 w-4 dg-admin-accent-text shrink-0" />
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                                    Order #{o.orderNumber}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {ORDER_STATUS_LABEL[o.status]}
                                  </p>
                                </div>
                              </button>
                            ))}
                            {alertCount === 0 && (
                              <p className="py-6 text-center text-xs text-slate-400">
                                All clear — no pending alerts.
                              </p>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Profile Menu */}
                  <div ref={profileRef} className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen((v) => !v);
                        setNotifOpen(false);
                      }}
                      className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-2.5 transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 cursor-pointer"
                    >
                      {adminAvatar ? (
                        <img
                          src={adminAvatar}
                          alt={adminDisplay}
                          referrerPolicy="no-referrer"
                          className="h-7 w-7 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-7 w-7 items-center justify-center rounded-full dg-admin-accent-bg text-xs font-extrabold">
                          {getInitials(adminDisplay)}
                        </div>
                      )}
                      <div className="hidden sm:block text-left leading-tight">
                        <p className="max-w-[120px] truncate text-xs font-bold text-slate-900 dark:text-white">
                          {adminDisplay}
                        </p>
                        <p className="max-w-[120px] truncate text-[10px] text-slate-400">
                          {adminEmail}
                        </p>
                      </div>
                    </button>

                    <AnimatePresence>
                      {profileOpen && (
                        <motion.div
                          key="admin-profile-dropdown"
                          initial={{ opacity: 0, y: 8, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 6, scale: 0.96 }}
                          transition={{ duration: 0.16 }}
                          className="absolute right-0 mt-2 w-56 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl dark:border-white/10 dark:bg-[#131c18] z-50"
                        >
                          <div className="px-3 py-2 border-b border-slate-100 dark:border-white/5">
                            <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                              {adminDisplay}
                            </p>
                            <p className="truncate text-[11px] text-slate-400">{adminEmail}</p>
                          </div>
                          {/* Mobile quick links to views not in 5-icon bottom dock */}
                          <div className="md:hidden py-1 border-b border-slate-100 dark:border-white/5">
                            <button
                              type="button"
                              onClick={() => {
                                setProfileOpen(false);
                                setTab('analytics');
                              }}
                              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-white/5 cursor-pointer"
                            >
                              <BarChart3 className="h-3.5 w-3.5" /> Analytics
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setProfileOpen(false);
                                setTab('kyc');
                              }}
                              className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-white/5 cursor-pointer"
                            >
                              <span className="inline-flex items-center gap-2">
                                <ShieldCheck className="h-3.5 w-3.5" /> KYC Queue
                              </span>
                              {metrics.pendingKyc > 0 && (
                                <span className="rounded-md bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  {metrics.pendingKyc}
                                </span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setProfileOpen(false);
                                setTab('payouts');
                              }}
                              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-white/5 cursor-pointer"
                            >
                              <Wallet className="h-3.5 w-3.5" /> Payouts
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setProfileOpen(false);
                              setSettingsSubTab('appearance');
                              setTab('settings');
                            }}
                            className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-white/5 cursor-pointer"
                          >
                            <Palette className="h-3.5 w-3.5" /> Appearance &amp; Settings
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setProfileOpen(false);
                              void signOutUser();
                            }}
                            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30 cursor-pointer"
                          >
                            <LogOut className="h-3.5 w-3.5" /> Logout
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>
            </header>

            {/* ============================================================== */}
            {/* MAIN SCROLLABLE VIEWPORT                                       */}
            {/* ============================================================== */}
            <main className="dg-scroll-body px-4 sm:px-6 lg:px-8 pt-5 pb-[calc(88px+env(safe-area-inset-bottom))] md:pb-8 lg:pb-10">
              <div className="mx-auto max-w-[1440px]">
                <Suspense
                  fallback={
                    <div className="space-y-4">
                      <Skeleton className="h-10 w-56 rounded-2xl" />
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <Skeleton className="h-28 rounded-2xl" />
                        <Skeleton className="h-28 rounded-2xl" />
                        <Skeleton className="h-28 rounded-2xl" />
                        <Skeleton className="h-28 rounded-2xl" />
                      </div>
                      <Skeleton className="h-72 rounded-3xl" />
                    </div>
                  }
                >
                <AnimatePresence mode="wait">
                  {/* ---------------------- 1. CEO BENTO DASHBOARD ---------------------- */}
                  {tab === 'overview' && (
                    <motion.div
                      key="tab-overview"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                      className="space-y-5"
                    >
                      {/* Title & Quick Actions Row */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
                            Executive Overview
                          </h1>
                          {!hideSensitiveFinance && profitGuardConfig.mode === 'safe_bounds' && (
                            <button
                              type="button"
                              onClick={() => setTab('finance')}
                              className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300 cursor-pointer"
                            >
                              <ShieldAlert className="h-3 w-3" /> Profit-Guard Active
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setTab(metrics.pendingKyc > 0 ? 'kyc' : 'orders')}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/15 px-4 text-xs font-semibold text-cyan-700 dark:text-cyan-200 transition hover:bg-cyan-500/25 shadow-[0_0_16px_rgba(6,182,212,0.18)] cursor-pointer"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            {metrics.pendingKyc > 0
                              ? `Review KYC (${metrics.pendingKyc})`
                              : 'View Live Orders'}
                          </button>
                          <button
                            type="button"
                            disabled={isSyncing}
                            onClick={handleExportCsv}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08] cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Export CSV
                          </button>
                        </div>
                      </div>

                      {/* Bento Row 1: Left 8 cols (4 KPI Cards + Wide Revenue/Order Area Chart) | Right 4 cols (Monthly Goal Ring + Order Trend Bars) */}
                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
                        <div className="lg:col-span-8 space-y-4">
                          {/* 4 Live KPI Glass Cards */}
                          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
                            <button
                              type="button"
                              onClick={() => setTab(hideSensitiveFinance ? 'orders' : 'reports')}
                              className="dg-ceo-kpi group rounded-2xl p-4 text-left cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                  Today&apos;s GMV
                                </span>
                                <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition group-hover:text-cyan-400" />
                              </div>
                              {showDataSkeleton ? (
                                <div className="mt-3 space-y-2">
                                  <Skeleton className="h-8 w-24 rounded-lg" />
                                  <Skeleton className="h-4 w-20 rounded-full" />
                                </div>
                              ) : (
                                <>
                                  <p className="mt-2.5 text-2xl xl:text-[28px] font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums leading-none">
                                    {hideSensitiveFinance ? '••••' : formatINR(metrics.todayGmv)}
                                  </p>
                                  <div className="mt-2.5 flex items-center gap-1.5">
                                    <span
                                      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                                        metrics.gmvDeltaPct >= 0
                                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                      }`}
                                    >
                                      {metrics.gmvDeltaPct >= 0 ? (
                                        <TrendingUp className="h-2.5 w-2.5" />
                                      ) : (
                                        <TrendingDown className="h-2.5 w-2.5" />
                                      )}
                                      {metrics.gmvDeltaPct >= 0 ? '+' : ''}
                                      {metrics.gmvDeltaPct}%
                                    </span>
                                    <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                                      vs last wk
                                    </span>
                                  </div>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => setTab('orders')}
                              className="dg-ceo-kpi group rounded-2xl p-4 text-left cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                  Active Orders
                                </span>
                                <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition group-hover:text-cyan-400" />
                              </div>
                              {showDataSkeleton ? (
                                <div className="mt-3 space-y-2">
                                  <Skeleton className="h-8 w-16 rounded-lg" />
                                  <Skeleton className="h-4 w-24 rounded-full" />
                                </div>
                              ) : (
                                <>
                                  <p className="mt-2.5 text-2xl xl:text-[28px] font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums leading-none">
                                    {metrics.activeOrders}
                                  </p>
                                  <div className="mt-2.5 flex items-center gap-1.5">
                                    <span
                                      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                                        metrics.ordersDeltaPct >= 0
                                          ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                      }`}
                                    >
                                      {metrics.ordersDeltaPct >= 0 ? '+' : ''}
                                      {metrics.ordersDeltaPct}%
                                    </span>
                                    <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                                      {metrics.placedPending} new
                                    </span>
                                  </div>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => setTab('riders')}
                              className="dg-ceo-kpi group rounded-2xl p-4 text-left cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                  Online Riders
                                </span>
                                <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition group-hover:text-cyan-400" />
                              </div>
                              {showDataSkeleton ? (
                                <div className="mt-3 space-y-2">
                                  <Skeleton className="h-8 w-16 rounded-lg" />
                                  <Skeleton className="h-4 w-24 rounded-full" />
                                </div>
                              ) : (
                                <>
                                  <p className="mt-2.5 text-2xl xl:text-[28px] font-semibold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums leading-none">
                                    {metrics.onlineRiders}
                                  </p>
                                  <p className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                    {metrics.totalRiders} total · {metrics.offlineRiders} offline
                                  </p>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => setTab('shops')}
                              className="dg-ceo-kpi group rounded-2xl p-4 text-left cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                  Partner Stores
                                </span>
                                <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition group-hover:text-cyan-400" />
                              </div>
                              {showDataSkeleton ? (
                                <div className="mt-3 space-y-2">
                                  <Skeleton className="h-8 w-16 rounded-lg" />
                                  <Skeleton className="h-4 w-24 rounded-full" />
                                </div>
                              ) : (
                                <>
                                  <p className="mt-2.5 text-2xl xl:text-[28px] font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums leading-none">
                                    {metrics.onlineShops}
                                  </p>
                                  <p className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                    {metrics.approvedShopsCount} approved · {metrics.totalShops} total
                                  </p>
                                </>
                              )}
                            </button>
                          </div>

                          {/* Wide Glossy Dual-Line Revenue & Order Analytics Chart */}
                          {showDataSkeleton ? (
                            <div className="dg-ceo-glass rounded-2xl p-6 min-h-[290px] flex flex-col justify-between gap-4">
                              <Skeleton className="h-5 w-44 rounded-lg" />
                              <Skeleton className="h-48 w-full rounded-xl" />
                            </div>
                          ) : (
                            <RevenueAndOrderAreaChart
                              orders={orders}
                              hideAmounts={hideSensitiveFinance}
                            />
                          )}
                        </div>

                        {/* Right 4 cols: Monthly Goal Ring + 7d Order Trend Glass Bars */}
                        <div className="lg:col-span-4 space-y-4">
                          {showDataSkeleton ? (
                            <>
                              <div className="dg-ceo-glass rounded-2xl p-5 min-h-[260px] flex flex-col items-center justify-center gap-4">
                                <Skeleton className="h-32 w-32 rounded-full" />
                                <Skeleton className="h-4 w-28 rounded-md" />
                              </div>
                              <div className="dg-ceo-glass rounded-2xl p-5 min-h-[190px] flex flex-col justify-between gap-4">
                                <Skeleton className="h-4 w-32 rounded-md" />
                                <Skeleton className="h-24 w-full rounded-xl" />
                              </div>
                            </>
                          ) : (
                            <>
                              <MonthlyGoalRingCard
                                orders={orders}
                                hideAmounts={hideSensitiveFinance}
                              />
                              <OrderTrendGlassBars orders={orders} />
                            </>
                          )}
                        </div>
                      </div>

                      {/* Bento Row 2: Performance | Top Categories | Recent Activity & Alerts */}
                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 items-stretch">
                        {/* Performance */}
                        <div className="dg-ceo-glass rounded-2xl p-5 flex flex-col justify-between">
                          <div className="flex items-center justify-between gap-2 mb-4">
                            <div>
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Performance
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                Live fulfillment efficiency
                              </p>
                            </div>
                            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-cyan-500/15 border border-cyan-400/25 text-cyan-600 dark:text-cyan-300">
                              <Activity className="h-4 w-4" />
                            </span>
                          </div>

                          <div className="space-y-3 divide-y divide-slate-200/70 dark:divide-white/[0.08]">
                            <div className="flex items-center justify-between pt-1">
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                Completion Rate
                              </span>
                              <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                {metrics.completionRate}%
                              </span>
                            </div>
                            <div className="flex items-center justify-between pt-3">
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                Avg Order Value
                              </span>
                              <span className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                                {hideSensitiveFinance ? '••••' : formatINR(metrics.avgOrder)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between pt-3">
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                Total Lifetime GMV
                              </span>
                              <span className="text-sm font-semibold text-cyan-700 dark:text-cyan-300 tabular-nums">
                                {hideSensitiveFinance ? '••••' : formatINR(metrics.totalRevenue)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between pt-3">
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                Delivered / Issues
                              </span>
                              <span className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                                {metrics.deliveredOrders} /{' '}
                                <span className="text-rose-500">{metrics.cancelledOrReturned}</span>
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Top Categories */}
                        <div className="dg-ceo-glass rounded-2xl p-5 flex flex-col">
                          <div className="flex items-center justify-between gap-2 mb-4">
                            <div>
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Top Categories
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                Share of live store sales
                              </p>
                            </div>
                            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500/15 border border-sky-400/25 text-sky-600 dark:text-sky-300">
                              <Tag className="h-4 w-4" />
                            </span>
                          </div>

                          {showDataSkeleton ? (
                            <div className="space-y-3 flex-1">
                              {[0, 1, 2, 3].map((i) => (
                                <Skeleton key={i} className="h-8 w-full rounded-lg" />
                              ))}
                            </div>
                          ) : metrics.topCategories.length === 0 ? (
                            <p className="my-auto py-8 text-center text-xs text-slate-400">
                              Category metrics populate live as orders arrive.
                            </p>
                          ) : (
                            <div className="space-y-3.5 flex-1">
                              {metrics.topCategories.map((cat) => {
                                const sharePct = Math.round(
                                  (cat.sales / Math.max(1, metrics.totalRevenue)) * 100
                                );
                                return (
                                  <div key={cat.category} className="space-y-1.5">
                                    <div className="flex items-center justify-between gap-2 text-xs">
                                      <span className="truncate font-medium text-slate-900 dark:text-white">
                                        {cat.category}
                                      </span>
                                      <span className="shrink-0 font-semibold text-slate-700 dark:text-cyan-300 tabular-nums">
                                        {hideSensitiveFinance ? `${sharePct}%` : formatINR(cat.sales)}
                                      </span>
                                    </div>
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/[0.08]">
                                      <div
                                        className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-300 transition-all duration-300"
                                        style={{ width: `${Math.max(4, sharePct)}%` }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Recent Activity & Alerts */}
                        <div className="dg-ceo-glass rounded-2xl p-5 flex flex-col">
                          <div className="flex items-center justify-between gap-2 mb-4">
                            <div>
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Recent Activity
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                Live orders &amp; KYC queue
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setTab('orders')}
                              className="rounded-full border border-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-600 hover:border-cyan-400/40 hover:text-cyan-500 dark:border-white/10 dark:text-slate-300 cursor-pointer"
                            >
                              View all
                            </button>
                          </div>

                          {showDataSkeleton ? (
                            <div className="space-y-3 flex-1">
                              {[0, 1, 2, 3].map((i) => (
                                <Skeleton key={i} className="h-11 w-full rounded-xl" />
                              ))}
                            </div>
                          ) : pendingRidersList.length === 0 &&
                            pendingShopsList.length === 0 &&
                            orders.length === 0 ? (
                            <p className="my-auto py-8 text-center text-xs text-slate-400">
                              All clear — live activity will appear here.
                            </p>
                          ) : (
                            <div className="space-y-2.5 flex-1">
                              {pendingRidersList.slice(0, 1).map((r) => (
                                <button
                                  key={`act-r-${r.uid}`}
                                  type="button"
                                  onClick={() => openProfile({ kind: 'rider', data: r })}
                                  className="flex w-full items-center gap-3 rounded-xl border border-amber-400/20 bg-amber-500/10 p-2.5 text-left transition hover:bg-amber-500/15 cursor-pointer"
                                >
                                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300">
                                    <Bike className="h-4 w-4" />
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                      Rider KYC: {r.name}
                                    </p>
                                    <p className="truncate text-[10px] text-amber-700 dark:text-amber-300">
                                      Pending verification
                                    </p>
                                  </div>
                                </button>
                              ))}
                              {pendingShopsList.slice(0, 1).map((s) => (
                                <button
                                  key={`act-s-${s.id}`}
                                  type="button"
                                  onClick={() => openProfile({ kind: 'shop', data: s })}
                                  className="flex w-full items-center gap-3 rounded-xl border border-amber-400/20 bg-amber-500/10 p-2.5 text-left transition hover:bg-amber-500/15 cursor-pointer"
                                >
                                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300">
                                    <Store className="h-4 w-4" />
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                      Shop KYC: {s.name}
                                    </p>
                                    <p className="truncate text-[10px] text-amber-700 dark:text-amber-300">
                                      Awaiting approval
                                    </p>
                                  </div>
                                </button>
                              ))}
                              {orders.slice(0, 3).map((o) => (
                                <button
                                  key={`act-o-${o.id}`}
                                  type="button"
                                  onClick={() => setTab('orders')}
                                  className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-slate-100/70 dark:hover:bg-white/[0.05] cursor-pointer"
                                >
                                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cyan-500/15 text-cyan-600 dark:text-cyan-300">
                                    <ClipboardList className="h-4 w-4" />
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                      #{o.orderNumber} · {o.shopName}
                                    </p>
                                    <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                                      {ORDER_STATUS_LABEL[o.status] || o.status} ·{' '}
                                      {formatTime(o.createdAt)}
                                    </p>
                                  </div>
                                  <span className="shrink-0 text-xs font-semibold text-slate-900 dark:text-cyan-300 tabular-nums">
                                    {hideSensitiveFinance ? '••' : formatINR(o.totalAmount)}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Bento Row 3: Missed Searches & Area Demand Widget */}
                      {(() => {
                        const missMap = new Map<
                          string,
                          { shopId: string; shopName: string; rejected: number; oosItems: number }
                        >();
                        for (const o of orders) {
                          const oosCount = Array.isArray(o.itemIssues) ? o.itemIssues.length : 0;
                          if (o.status !== 'REJECTED' && oosCount === 0) continue;
                          const prev = missMap.get(o.shopId) || {
                            shopId: o.shopId,
                            shopName: o.shopName,
                            rejected: 0,
                            oosItems: 0,
                          };
                          if (o.status === 'REJECTED') prev.rejected += 1;
                          prev.oosItems += oosCount;
                          missMap.set(o.shopId, prev);
                        }
                        const shopMissStats = Array.from(missMap.values())
                          .sort((a, b) => b.rejected * 2 + b.oosItems - (a.rejected * 2 + a.oosItems))
                          .slice(0, 5);
                        return (
                          <div className="dg-ceo-glass rounded-2xl p-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-3">
                                <div>
                                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    Missed Searches
                                  </p>
                                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                    Top zero-result customer queries by area
                                  </p>
                                </div>
                                <span className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-cyan-700 dark:text-cyan-300 tabular-nums">
                                  {missedSearches.length} logged
                                </span>
                              </div>
                              {missedSearches.length === 0 ? (
                                <p className="py-5 text-xs text-slate-400">
                                  No missed searches logged yet — zero-result queries appear here live.
                                </p>
                              ) : (
                                <div className="flex flex-wrap gap-2">
                                  {missedSearches.slice(0, 10).map((ms) => (
                                    <span
                                      key={ms.id}
                                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/70 px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-white/[0.04]"
                                    >
                                      <span className="font-semibold text-slate-900 dark:text-white">
                                        {ms.query}
                                      </span>
                                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                        {ms.area}
                                      </span>
                                      <span className="rounded-md bg-orange-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-orange-700 dark:text-orange-300 tabular-nums">
                                        {ms.count}×
                                      </span>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="border-t border-slate-200/70 pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5 dark:border-white/10">
                              <div className="flex items-center justify-between gap-2 mb-3">
                                <div>
                                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    Shops Missing Orders
                                  </p>
                                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                    Frequent rejections &amp; out-of-stock flags
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setTab('shops')}
                                  className="rounded-full border border-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-600 hover:border-cyan-400/40 hover:text-cyan-500 dark:border-white/10 dark:text-slate-300 cursor-pointer"
                                >
                                  Stores
                                </button>
                              </div>
                              {shopMissStats.length === 0 ? (
                                <p className="py-5 text-xs text-slate-400">
                                  No rejected or out-of-stock order flags recorded yet.
                                </p>
                              ) : (
                                <div className="space-y-2">
                                  {shopMissStats.map((st) => (
                                    <div
                                      key={st.shopId}
                                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-white/60 px-3 py-2 text-xs dark:border-white/10 dark:bg-white/[0.03]"
                                    >
                                      <span className="truncate font-semibold text-slate-900 dark:text-white">
                                        {st.shopName}
                                      </span>
                                      <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px] font-bold tabular-nums">
                                        {st.rejected > 0 && (
                                          <span className="rounded-md bg-rose-500/15 px-1.5 py-0.5 text-rose-700 dark:text-rose-300">
                                            {st.rejected} rej
                                          </span>
                                        )}
                                        {st.oosItems > 0 && (
                                          <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-amber-700 dark:text-amber-300">
                                            {st.oosItems} oos
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </motion.div>
                  )}

                  {/* ---------------------- 2. LIVE ORDERS KANBAN ---------------------- */}
                  {tab === 'orders' && (
                    <AdminOrdersKanban
                      key="tab-orders"
                      orders={orders}
                      shops={shops}
                      riders={riders}
                      onOpenProfile={openProfile}
                      hasMoreOrders={ordersHasMore}
                      loadingMoreOrders={loadingMoreOrders}
                      onLoadMoreOrders={() => void handleLoadMoreOrders()}
                    />
                  )}

                  {/* ---------------------- 3. CALENDAR VIEW ---------------------- */}
                  {tab === 'calendar' && (
                    <AdminCalendarView
                      key="tab-calendar"
                      orders={orders}
                      riders={riders}
                      shops={shops}
                      customers={customers}
                      weekStart={weekStart}
                      onOpenProfile={openProfile}
                      onOpenOrders={() => setTab('orders')}
                    />
                  )}

                  {/* ---------------------- 4. ANALYTICS VIEW ---------------------- */}
                  {tab === 'analytics' && (
                    <motion.div
                      key="tab-analytics"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.24 }}
                      className="space-y-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                            Analytics
                          </h1>
                          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                            Order throughput, fulfillment ratio, and revenue breakdown.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleExportCsv}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-white/10 dark:bg-[#131c18] dark:text-white cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" /> Export CSV
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                        <div className="dg-admin-surface rounded-2xl p-4 sm:p-5">
                          <p className="text-xs font-semibold text-slate-500">Total Revenue</p>
                          <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums">
                            {formatINR(metrics.totalRevenue)}
                          </p>
                        </div>
                        <div className="dg-admin-surface rounded-2xl p-4 sm:p-5">
                          <p className="text-xs font-semibold text-slate-500">Orders Delivered</p>
                          <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold dg-admin-accent-text tabular-nums">
                            {metrics.deliveredOrders}
                          </p>
                        </div>
                        <div className="dg-admin-surface rounded-2xl p-4 sm:p-5">
                          <p className="text-xs font-semibold text-slate-500">Completion Rate</p>
                          <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                            {metrics.completionRate}%
                          </p>
                        </div>
                        <div className="dg-admin-surface rounded-2xl p-4 sm:p-5">
                          <p className="text-xs font-semibold text-slate-500">Avg Order Value</p>
                          <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums">
                            {formatINR(metrics.avgOrder)}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                        <div className="lg:col-span-8">
                          <ThroughputAreaChart orders={orders} />
                        </div>
                        <div className="lg:col-span-4">
                          <BreakdownDonutChart
                            centerValue={String(metrics.totalOrders)}
                            centerLabel="Total Orders"
                            slices={[
                              {
                                label: 'Delivered',
                                value: metrics.deliveredOrders,
                                color: 'var(--dg-accent)',
                              },
                              {
                                label: 'In Progress',
                                value: metrics.inProgressOrders,
                                color: '#0ea5e9',
                              },
                              {
                                label: 'Placed',
                                value: metrics.placedPending,
                                color: '#f59e0b',
                              },
                              {
                                label: 'Cancelled / Return',
                                value: metrics.cancelledOrReturned,
                                color: '#ef4444',
                              },
                            ]}
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {/* ---------------------- 2b. UNIFIED APPROVALS CENTER ---------------------- */}
                  {tab === 'approvals' && (
                    <AdminApprovalsCenter
                      key="tab-approvals"
                      riders={riders}
                      shops={shops}
                      orders={orders}
                      cashDeposits={cashDeposits}
                      refundRequests={refundRequests}
                      refundInternalLogs={refundInternalLogs}
                      riderKycMap={riderKycMap}
                      shopKycMap={shopKycMap}
                      hideSensitiveFinance={hideSensitiveFinance}
                      onOpenProfile={openProfile}
                    />
                  )}

                  {/* ---------------------- 2c. FINANCE & SETTLEMENTS ---------------------- */}
                  {tab === 'finance' && !hideSensitiveFinance && (
                    <AdminFinanceView
                      key="tab-finance"
                      orders={orders}
                      shops={shops}
                      refundRequests={refundRequests}
                      financeLedger={financeLedger}
                      weeklyPayouts={weeklyPayouts}
                      profitGuardConfig={profitGuardConfig}
                      rateAuditLogs={rateAuditLogs}
                    />
                  )}

                  {/* ---------------------- 5A. CUSTOMERS DIRECTORY ---------------------- */}
                  {tab === 'customers' && (
                    <AdminCustomersPage
                      key="tab-customers"
                      customers={customers}
                      orders={orders}
                      dataSyncing={showDataSkeleton}
                      backfillingIds={backfillingIds}
                      onBackfillIds={() => void runIdCodeBackfill(false)}
                      onOpenProfile={openProfile}
                      hasMoreCustomers={customersHasMore}
                      loadingMoreCustomers={loadingMoreCustomers}
                      onLoadMoreCustomers={() => void handleLoadMoreCustomers()}
                    />
                  )}

                  {/* ---------------------- 5B. SHOPKEEPERS / PARTNERS ---------------------- */}
                  {tab === 'shops' && (
                    <AdminShopkeepersPage
                      key="tab-shops"
                      shops={shops}
                      orders={orders}
                      products={products}
                      shopKycMap={shopKycMap}
                      dataSyncing={showDataSkeleton}
                      backfillingIds={backfillingIds}
                      onBackfillIds={() => void runIdCodeBackfill(false)}
                      onOpenProfile={openProfile}
                    />
                  )}

                  {/* ---------------------- 5C. RIDERS / DELIVERY FLEET ---------------------- */}
                  {tab === 'riders' && (
                    <AdminRidersPage
                      key="tab-riders"
                      riders={riders}
                      shops={shops}
                      orders={orders}
                      riderKycMap={riderKycMap}
                      onTheWayRiderIds={onTheWayRiderIds}
                      dataSyncing={showDataSkeleton}
                      backfillingIds={backfillingIds}
                      onBackfillIds={() => void runIdCodeBackfill(false)}
                      onOpenProfile={openProfile}
                    />
                  )}

                  {/* ---------------------- 5E. CRM & OFFERS ---------------------- */}
                  {tab === 'crm' && (
                    <AdminCrmView
                      key="tab-crm"
                      customers={customers}
                      orders={orders}
                      abandonedCarts={abandonedCarts}
                      reviews={reviews}
                      returnRequests={returnRequests}
                      coupons={coupons}
                      onOpenCoupons={() => {
                        setSettingsSubTab('coupons');
                        setTab('settings');
                      }}
                    />
                  )}

                  {/* ---------------------- 5D. LEGACY TEAM FALLBACK ---------------------- */}
                  {tab === 'team' && (
                    <AdminTeamView
                      key="tab-team"
                      riders={riders}
                      shops={shops}
                      customers={customers}
                      orders={orders}
                      riderKycMap={riderKycMap}
                      shopKycMap={shopKycMap}
                      onTheWayRiderIds={onTheWayRiderIds}
                      roleTab={teamRoleTab}
                      onChangeRoleTab={setTeamRoleTab}
                      onOpenProfile={openProfile}
                    />
                  )}

                  {/* ---------------------- 6. KYC QUEUE ---------------------- */}
                  {tab === 'kyc' && (
                    <motion.div
                      key="tab-kyc"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.24 }}
                      className="space-y-5"
                    >
                      <div>
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                          KYC Verification Queue
                        </h1>
                        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                          Review submitted Aadhaar, PAN, RC, License, and FSSAI documents.
                        </p>
                      </div>

                      {showDataSkeleton ? (
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                          {[0, 1].map((i) => (
                            <div key={i} className="dg-admin-surface rounded-3xl p-5 space-y-4">
                              <div className="space-y-2">
                                <Skeleton className="h-3 w-24 rounded-md" />
                                <Skeleton className="h-5 w-48 rounded-md" />
                                <Skeleton className="h-3 w-64 rounded-md" />
                              </div>
                              <div className="flex gap-2">
                                <Skeleton className="h-10 flex-1 rounded-xl" />
                                <Skeleton className="h-10 flex-1 rounded-xl" />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : metrics.pendingKyc === 0 ? (
                        <div className="dg-admin-surface rounded-3xl py-16 text-center px-4">
                          <CheckCircle2 className="mx-auto h-10 w-10 dg-admin-accent-text" />
                          <p className="mt-3 text-base font-extrabold text-slate-900 dark:text-white">
                            All KYC submissions are reviewed
                          </p>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            New rider and shop signups appear here automatically.
                          </p>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                          {pendingRidersList.map((rider) => {
                            const kyc = riderKycMap[rider.uid];
                            return (
                              <div
                                key={`kyc-r-${rider.uid}`}
                                className="dg-admin-surface rounded-3xl p-5 space-y-4"
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div>
                                    <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                                      Rider KYC · Pending
                                    </span>
                                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                                      {rider.name}
                                    </h3>
                                    <p className="text-xs text-slate-500">
                                      {rider.vehicle} · {rider.area}
                                      {kyc?.phone ? ` · ${kyc.phone}` : ''}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => openProfile({ kind: 'rider', data: rider })}
                                    className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 cursor-pointer"
                                  >
                                    Profile
                                  </button>
                                </div>
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    disabled={isSyncing}
                                    onClick={() =>
                                      void setRiderApprovalStatus(rider.uid, 'APPROVED')
                                        .then(() => notify(`${rider.name} approved live!`, 'success'))
                                        .catch(() => notify('Approval failed', 'error'))
                                    }
                                    className="flex-1 dg-admin-btn-primary min-h-[40px] rounded-xl text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                  >
                                    Approve Live
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSyncing}
                                    onClick={() =>
                                      setConfirmAction({
                                        title: `Reject ${rider.name}?`,
                                        message: 'Rider ko turant "KYC Rejected" notice milega.',
                                        confirmLabel: 'Reject KYC',
                                        tone: 'warn',
                                        onConfirm: async () => {
                                          await setRiderApprovalStatus(rider.uid, 'REJECTED');
                                          notify(`${rider.name} rejected.`, 'info');
                                        },
                                      })
                                    }
                                    className="flex-1 min-h-[40px] rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 disabled:cursor-not-allowed dark:border-rose-500/35 dark:bg-rose-950/40 dark:text-rose-300 cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              </div>
                            );
                          })}

                          {pendingShopsList.map((shop) => {
                            const kyc = shopKycMap[shop.id];
                            const selectedMainCat =
                              kycShopCategoryDrafts[shop.id] || getEffectiveShopMainCategory(shop);
                            const mappedCommCat = getCommissionCategoryForMain(selectedMainCat);
                            const commCfg =
                              rateCard.commissions?.[mappedCommCat] ||
                              DEFAULT_CATEGORY_COMMISSIONS[mappedCommCat];
                            return (
                              <div
                                key={`kyc-s-${shop.id}`}
                                className="dg-admin-surface rounded-3xl p-5 space-y-4"
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div>
                                    <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                                      Shop KYC · Pending
                                    </span>
                                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                                      {shop.name}
                                    </h3>
                                    <p className="text-xs text-slate-500">
                                      {shop.shopCategory || shop.category} · {shop.address}
                                      {kyc?.phone ? ` · ${kyc.phone}` : ''}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => openProfile({ kind: 'shop', data: shop })}
                                    className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 cursor-pointer"
                                  >
                                    Profile
                                  </button>
                                </div>
                                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-white/5 space-y-2">
                                  <label className="block">
                                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                      Verified Main Category (auto-applies commission)
                                    </span>
                                    <select
                                      value={selectedMainCat}
                                      onChange={(e) =>
                                        setKycShopCategoryDrafts((prev) => ({
                                          ...prev,
                                          [shop.id]: e.target.value as MainShopCategory,
                                        }))
                                      }
                                      className="mt-1 min-h-[38px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
                                    >
                                      {MAIN_CATEGORIES.map((c) => (
                                        <option key={c.id} value={c.id}>
                                          {c.emoji} {c.id}
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                    Commission: {commCfg.pct}% · cap ₹{commCfg.cap} ({mappedCommCat})
                                  </p>
                                </div>
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    disabled={isSyncing}
                                    onClick={() =>
                                      void setShopApprovalStatus(shop.id, 'APPROVED', selectedMainCat)
                                        .then(() =>
                                          notify(
                                            `${shop.name} approved live (${selectedMainCat} · ${commCfg.pct}% comm)!`,
                                            'success'
                                          )
                                        )
                                        .catch(() => notify('Approval failed', 'error'))
                                    }
                                    className="flex-1 dg-admin-btn-primary min-h-[40px] rounded-xl text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                  >
                                    Approve Live
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSyncing}
                                    onClick={() =>
                                      setConfirmAction({
                                        title: `Reject ${shop.name}?`,
                                        message: 'Shopkeeper ko turant "KYC Rejected" notice milega.',
                                        confirmLabel: 'Reject KYC',
                                        tone: 'warn',
                                        onConfirm: async () => {
                                          await setShopApprovalStatus(shop.id, 'REJECTED');
                                          notify(`${shop.name} rejected.`, 'info');
                                        },
                                      })
                                    }
                                    className="flex-1 min-h-[40px] rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 disabled:cursor-not-allowed dark:border-rose-500/35 dark:bg-rose-950/40 dark:text-rose-300 cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </motion.div>
                  )}

                  {/* ---------------------- 7. PAYOUTS ---------------------- */}
                  {tab === 'payouts' && !hideSensitiveFinance && (
                    <motion.div
                      key="tab-payouts"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.24 }}
                      className="space-y-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                            Payouts
                          </h1>
                          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                            Settle completed shop subtotals and rider delivery earnings.
                          </p>
                        </div>

                        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-[#131c18]">
                          <button
                            type="button"
                            onClick={() => setPayoutSubTab('shops')}
                            className={`rounded-lg px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                              payoutSubTab === 'shops'
                                ? 'dg-admin-accent-bg'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            Shops
                          </button>
                          <button
                            type="button"
                            onClick={() => setPayoutSubTab('riders')}
                            className={`rounded-lg px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                              payoutSubTab === 'riders'
                                ? 'dg-admin-accent-bg'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            Riders
                          </button>
                          <button
                            type="button"
                            onClick={() => setPayoutSubTab('deposits')}
                            className={`rounded-lg px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                              payoutSubTab === 'deposits'
                                ? 'dg-admin-accent-bg'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            Cash Deposits{pendingDepositsCount > 0 ? ` (${pendingDepositsCount})` : ''}
                          </button>
                        </div>
                      </div>

                      <div className="dg-admin-surface rounded-3xl overflow-hidden divide-y divide-slate-100 dark:divide-white/5">
                        {showDataSkeleton ? (
                          <div className="p-4 sm:p-5">
                            <TableRowSkeletonList count={4} heightClass="h-14" />
                          </div>
                        ) : payoutSubTab === 'deposits' ? (
                          cashDeposits.length === 0 ? (
                            <p className="p-8 text-center text-xs text-slate-500">
                              No rider cash deposit requests yet.
                            </p>
                          ) : (
                            cashDeposits.map((dep) => {
                              const busy = reviewingDepositId === dep.id;
                              return (
                                <div
                                  key={dep.id}
                                  className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5"
                                >
                                  <div className="min-w-0">
                                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                                      {dep.riderName}
                                    </p>
                                    <p className="font-mono text-xs text-slate-500">
                                      UTR: {dep.utr} · UPI: {dep.upiId}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-2.5">
                                    <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                                      {formatINR(dep.amount)}
                                    </span>
                                    {dep.status === 'PENDING' ? (
                                      <>
                                        <button
                                          type="button"
                                          disabled={busy || isSyncing}
                                          onClick={() => {
                                            setReviewingDepositId(dep.id);
                                            void reviewCashDeposit(dep, 'REJECTED')
                                              .then(() => notify('Deposit rejected.', 'info'))
                                              .catch(() => notify('Failed to reject deposit.', 'error'))
                                              .finally(() => setReviewingDepositId(null));
                                          }}
                                          className="min-h-[38px] rounded-xl border border-rose-200 px-3 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                        >
                                          Reject
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy || isSyncing}
                                          onClick={() => {
                                            setReviewingDepositId(dep.id);
                                            void reviewCashDeposit(dep, 'APPROVED')
                                              .then(() =>
                                                notify(
                                                  `Approved ₹${dep.amount} for ${dep.riderName}!`,
                                                  'success'
                                                )
                                              )
                                              .catch(() => notify('Failed to approve deposit.', 'error'))
                                              .finally(() => setReviewingDepositId(null));
                                          }}
                                          className="dg-admin-btn-primary min-h-[38px] rounded-xl px-3.5 text-xs font-bold disabled:opacity-50 cursor-pointer"
                                        >
                                          Approve
                                        </button>
                                      </>
                                    ) : (
                                      <span
                                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                                          dep.status === 'APPROVED'
                                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                            : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                                        }`}
                                      >
                                        {dep.status}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })
                          )
                        ) : payoutSubTab === 'shops'
                          ? shopPayoutRows.map(({ shop, orderCount, unpaidOrders, dueAmount }) => (
                              <div
                                key={shop.id}
                                className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5"
                              >
                                <button
                                  type="button"
                                  onClick={() => openProfile({ kind: 'shop', data: shop })}
                                  className="text-left cursor-pointer"
                                >
                                  <p className="text-sm font-bold text-slate-900 dark:text-white hover:underline">
                                    {shop.name}
                                  </p>
                                  <p className="text-xs text-slate-500">
                                    {orderCount} delivered · UPI: {shop.upiId || 'Not set'}
                                  </p>
                                </button>
                                <div className="flex items-center gap-3">
                                  <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                                    {formatINR(dueAmount)}
                                  </span>
                                  {dueAmount > 0 ? (
                                    <button
                                      type="button"
                                      disabled={isSyncing}
                                      onClick={() =>
                                        void markOrdersShopPayoutPaid(unpaidOrders)
                                          .then(() =>
                                            notify(`Settled ${shop.name} payout!`, 'success')
                                          )
                                          .catch(() => notify('Settlement failed', 'error'))
                                      }
                                      className="dg-admin-btn-primary rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                    >
                                      Mark Paid
                                    </button>
                                  ) : (
                                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                                      Settled
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))
                          : riderPayoutRows.map(
                              ({ rider, completedTrips, unpaidOrders, dueAmount }) => (
                                <div
                                  key={rider.uid}
                                  className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5"
                                >
                                  <button
                                    type="button"
                                    onClick={() => openProfile({ kind: 'rider', data: rider })}
                                    className="text-left cursor-pointer"
                                  >
                                    <p className="text-sm font-bold text-slate-900 dark:text-white hover:underline">
                                      {rider.name}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                      {completedTrips} trips · {rider.vehicle}
                                    </p>
                                  </button>
                                  <div className="flex items-center gap-3">
                                    <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                                      {formatINR(dueAmount)}
                                    </span>
                                    {dueAmount > 0 ? (
                                      <button
                                        type="button"
                                        disabled={isSyncing}
                                        onClick={() =>
                                          void markOrdersRiderPayoutPaid(unpaidOrders)
                                            .then(() =>
                                              notify(`Settled ${rider.name} payout!`, 'success')
                                            )
                                            .catch(() => notify('Settlement failed', 'error'))
                                        }
                                        className="dg-admin-btn-primary rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                      >
                                        Mark Paid
                                      </button>
                                    ) : (
                                      <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                                        Settled
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )
                            )}
                      </div>
                    </motion.div>
                  )}

                  {/* ---------------------- 7b. SUPPORT ---------------------- */}
                  {tab === 'support' && (
                    <motion.div
                      key="tab-support"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.24 }}
                    >
                      <AdminSupportView
                        tickets={supportTickets}
                        adminUid={user?.uid}
                        adminName={adminDisplay}
                        dataSyncing={showDataSkeleton}
                      />
                    </motion.div>
                  )}

                  {/* ---------------------- 7c. REPORTS, BILL OF SUPPLY & STAFF ROLES ---------------------- */}
                  {tab === 'reports' && (
                    <AdminReportsView
                      key="tab-reports"
                      orders={orders}
                      shops={shops}
                      staffMembers={staffMembers}
                      activeRoleView={activeRole}
                      onChangeRolePreview={setRolePreview}
                      hideSensitiveFinance={hideSensitiveFinance}
                    />
                  )}

                  {tab === 'locations' && (
                    <motion.div
                      key="tab-locations"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.24 }}
                    >
                      <AdminLocationsView
                        customers={customers}
                        shops={shops}
                        riders={riders}
                        serviceCities={serviceCities}
                        dataSyncing={isSyncing}
                        onToast={(msg, tone) => notify(msg, tone === 'err' ? 'error' : 'success')}
                      />
                    </motion.div>
                  )}

                  {/* ---------------------- 8. SETTINGS (matching video 0:23–0:28) ---------------------- */}
                  {tab === 'settings' && (
                    <motion.div
                      key="tab-settings"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.24 }}
                      className="space-y-5"
                    >
                      <div>
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                          Settings
                        </h1>
                        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                          Customize theme accent, calendar week start, delivery rates, and APK updates.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
                        {/* Left Vertical Sub-Nav */}
                        <div className="dg-admin-surface rounded-3xl p-2 lg:col-span-3 flex lg:flex-col gap-1 overflow-x-auto no-scrollbar">
                          {(
                            [
                              { id: 'appearance', label: 'Appearance & Theme Studio', icon: Palette },
                              ...(hideSensitiveFinance
                                ? []
                                : [
                                    {
                                      id: 'rates' as SettingsSubTab,
                                      label: 'Rate Card & Commission',
                                      icon: SlidersHorizontal,
                                    },
                                  ]),
                              { id: 'coupons', label: 'Coupons & Offers', icon: Ticket },
                              { id: 'notifications', label: 'Notifications', icon: Bell },
                              { id: 'releases', label: 'App Releases', icon: Smartphone },
                              { id: 'profile', label: 'Profile', icon: UserCircle2 },
                            ] as {
                              id: SettingsSubTab;
                              label: string;
                              icon: React.ComponentType<{ className?: string }>;
                            }[]
                          ).map((sub) => {
                            const Icon = sub.icon;
                            const active = settingsSubTab === sub.id;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => setSettingsSubTab(sub.id)}
                                className={`flex items-center gap-2.5 whitespace-nowrap rounded-2xl px-3.5 py-2.5 text-xs font-bold transition cursor-pointer ${
                                  active
                                    ? 'dg-admin-accent-soft'
                                    : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-white/5'
                                }`}
                              >
                                <Icon className="h-4 w-4 shrink-0" />
                                {sub.label}
                              </button>
                            );
                          })}
                        </div>

                        {/* Right Panel */}
                        <div className="lg:col-span-9">
                          {settingsSubTab === 'appearance' && (
                            <AdminThemeStudio
                              appliedConfig={studioTheme}
                              defaultConfig={defaultStudioTheme}
                              isDark={isDark}
                              weekStart={weekStart}
                              soundEnabled={errorChimeEnabled}
                              onToggleThemeMode={toggleTheme}
                              onChangeWeekStart={changeWeekStart}
                              onToggleSound={() => setErrorChimeEnabled((v) => !v)}
                              onApplyTheme={handleApplyStudioTheme}
                              onSaveAsDefault={handleSaveStudioDefault}
                              onResetToObsidian={handleResetStudioTheme}
                            />
                          )}

                          {settingsSubTab === 'rates' && !hideSensitiveFinance && (
                            <MasterRateCardSettings rateCard={rateCard} readOnlySyncing={isSyncing} />
                          )}

                          {settingsSubTab === 'coupons' && (
                            <AdminCouponsManager coupons={coupons} shops={shops} />
                          )}

                          {settingsSubTab === 'notifications' && <AdminNotificationsCard />}

                          {settingsSubTab === 'releases' && <AppReleasesCard readOnlySyncing={isSyncing} />}

                          {settingsSubTab === 'profile' && (
                            <div className="dg-admin-surface rounded-3xl p-6 space-y-5">
                              <div className="flex items-center gap-4">
                                {adminAvatar ? (
                                  <img
                                    src={adminAvatar}
                                    alt={adminDisplay}
                                    referrerPolicy="no-referrer"
                                    className="h-16 w-16 rounded-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-16 w-16 items-center justify-center rounded-full dg-admin-accent-bg text-xl font-extrabold">
                                    {getInitials(adminDisplay)}
                                  </div>
                                )}
                                <div>
                                  <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                                    {adminDisplay}
                                  </h2>
                                  <p className="text-xs text-slate-500">{adminEmail}</p>
                                </div>
                              </div>
                              <div className="border-t border-slate-100 pt-4 dark:border-white/5">
                                <button
                                  type="button"
                                  onClick={() => void signOutUser()}
                                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-5 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/35 dark:bg-rose-950/40 dark:text-rose-300 cursor-pointer"
                                >
                                  <LogOut className="h-4 w-4" /> Sign Out
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                </Suspense>
              </div>
            </main>
          </div>

          {/* ================================================================ */}
          {/* MOBILE COLLAPSIBLE DRAWER SIDEBAR (< md)                         */}
          {/* ================================================================ */}
          <AnimatePresence>
            {mobileDrawerOpen && (
              <div className="fixed inset-0 z-50 md:hidden flex">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setMobileDrawerOpen(false)}
                  className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs"
                />
                <motion.aside
                  initial={{ x: '-100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '-100%' }}
                  transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                  className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col justify-between border-r border-slate-200/80 bg-white/95 px-4 py-5 backdrop-blur-2xl dark:border-white/10 dark:bg-[#090b10]/95 overflow-y-auto pt-safe pb-safe"
                >
                  <div className="space-y-5">
                    <div className="flex items-center justify-between px-1">
                      <div className="flex items-center gap-2.5">
                        <DukanGoLogo size="sm" variant="admin" />
                        <p className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
                          Dukan<span className="dg-admin-accent-text">Go</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMobileDrawerOpen(false)}
                        aria-label="Close menu"
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {[
                      { heading: 'Menu', items: MENU_ITEMS },
                      { heading: 'Directory', items: DIRECTORY_ITEMS },
                      { heading: 'General', items: visibleGeneralItems },
                    ].map((group) => (
                      <div key={group.heading} className="space-y-1">
                        <p className="px-3 pb-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                          {group.heading}
                        </p>
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          const active = tab === item.id;
                          const badge =
                            item.id === 'approvals'
                              ? approvalsBadge
                              : item.id === 'support'
                                ? supportBadge
                                : item.id === 'orders'
                                  ? metrics.activeOrders
                                  : 0;
                          return (
                            <button
                              key={`dr-${item.id}`}
                              type="button"
                              onClick={() => {
                                setTab(item.id);
                                setMobileDrawerOpen(false);
                              }}
                              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold transition cursor-pointer ${
                                active
                                  ? 'bg-[var(--dg-accent-soft)] text-slate-900 dark:text-white font-bold'
                                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5'
                              }`}
                            >
                              <span className="flex items-center gap-3">
                                <Icon
                                  className={`h-4 w-4 ${active ? 'dg-admin-accent-text' : ''}`}
                                />
                                {item.label}
                              </span>
                              {badge > 0 && (
                                <span
                                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums ${
                                    item.id === 'support' ? 'bg-rose-500' : 'bg-amber-500'
                                  }`}
                                >
                                  {badge}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      void signOutUser();
                    }}
                    className="mt-6 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" /> Logout
                  </button>
                </motion.aside>
              </div>
            )}
          </AnimatePresence>

          {/* ================================================================ */}
          {/* MOBILE ONLY (< md): Bottom Navigation Dock                       */}
          {/* ================================================================ */}
          <nav className="md:hidden fixed inset-x-3 bottom-[max(10px,env(safe-area-inset-bottom))] z-40">
            <div className="flex items-center justify-around rounded-2xl border border-slate-200/90 bg-white/95 px-1.5 py-1.5 shadow-xl backdrop-blur-xl dark:border-white/10 dark:bg-[#0e121a]/92">
              {MOBILE_DOCK_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                const badge = item.id === 'approvals' ? approvalsBadge : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`relative flex min-w-[54px] flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-bold transition cursor-pointer ${
                      active ? 'dg-admin-accent-text' : 'text-slate-400'
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                    <span>{item.label}</span>
                    {badge > 0 && (
                      <span className="absolute top-0.5 right-2 h-3.5 min-w-[14px] rounded-full bg-amber-500 px-1 text-[9px] font-bold leading-[14px] text-white tabular-nums">
                        {badge > 9 ? '9+' : badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* ================================================================ */}
          {/* SLIDE-OVER PROFILE DETAIL DRAWER (matching video 0:13–0:14)      */}
          {/* ================================================================ */}
          <AdminProfileDrawer
            target={liveProfileTarget}
            orders={orders}
            riderKycMap={riderKycMap}
            shopKycMap={shopKycMap}
            onTheWayRiderIds={onTheWayRiderIds}
            onClose={() => setProfileTarget(null)}
            onOpenLightbox={(src, title) => setLightbox({ src, title })}
            onRequestConfirm={(action) => setConfirmAction(action)}
          />

          {/* ================================================================ */}
          {/* GLOBAL SEARCH MODAL (⌘F / Ctrl+F)                                */}
          {/* ================================================================ */}
          {typeof document !== 'undefined' &&
            createPortal(
              <AnimatePresence>
                {searchOpen && (
                  <div
                    key="admin-search-modal"
                    className="fixed inset-0 z-[130] flex items-start justify-center px-4 pt-20"
                    role="dialog"
                    aria-modal="true"
                  >
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onClick={() => setSearchOpen(false)}
                      className="absolute inset-0 bg-slate-950/35 backdrop-blur-xs"
                    />
                    <motion.div
                      initial={{ opacity: 0, y: -12, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8, scale: 0.97 }}
                      transition={{ duration: 0.16 }}
                      className="relative z-10 w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-white/10 dark:bg-[#131c18]"
                    >
                      <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-white/10">
                        <Search className="h-4 w-4 text-slate-400" />
                        <input
                          ref={searchInputRef}
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search orders, riders, shops, customers..."
                          className="w-full bg-transparent text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => setSearchOpen(false)}
                          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-3 max-h-80 overflow-y-auto space-y-2">
                        {!debouncedSearchQuery.trim() ? (
                          <p className="py-8 text-center text-xs text-slate-400">
                            Type a name, phone number, shop, or order #.
                          </p>
                        ) : (
                          <>
                            {searchResults.riders.map((r) => (
                              <button
                                key={`sr-r-${r.uid}`}
                                type="button"
                                onClick={() => {
                                  setSearchOpen(false);
                                  openProfile({ kind: 'rider', data: r });
                                }}
                                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                              >
                                <Bike className="h-4 w-4 dg-admin-accent-text" />
                                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {r.name}
                                </span>
                                <span className="font-mono text-[10px] font-bold text-amber-600 dark:text-amber-300">
                                  {getDisplayIdCode(r.idCode, 'rider')}
                                </span>
                                <span className="ml-auto text-[11px] text-slate-400">Rider</span>
                              </button>
                            ))}
                            {searchResults.shops.map((s) => (
                              <button
                                key={`sr-s-${s.id}`}
                                type="button"
                                onClick={() => {
                                  setSearchOpen(false);
                                  openProfile({ kind: 'shop', data: s });
                                }}
                                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                              >
                                <Store className="h-4 w-4 dg-admin-accent-text" />
                                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {s.name}
                                </span>
                                <span className="font-mono text-[10px] font-bold text-sky-600 dark:text-sky-300">
                                  {getDisplayIdCode(s.idCode, 'shop')}
                                </span>
                                <span className="ml-auto text-[11px] text-slate-400">Shop</span>
                              </button>
                            ))}
                            {searchResults.customers.map((c) => (
                              <button
                                key={`sr-c-${c.uid}`}
                                type="button"
                                onClick={() => {
                                  setSearchOpen(false);
                                  openProfile({ kind: 'customer', data: c });
                                }}
                                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                              >
                                <Users className="h-4 w-4 dg-admin-accent-text" />
                                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {c.name || c.phone}
                                </span>
                                <span className="font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                                  {getDisplayIdCode(c.idCode, 'customer')}
                                </span>
                                <span className="ml-auto text-[11px] text-slate-400">Customer</span>
                              </button>
                            ))}
                            {searchResults.orders.map((o) => (
                              <button
                                key={`sr-o-${o.id}`}
                                type="button"
                                onClick={() => {
                                  setSearchOpen(false);
                                  setTab('orders');
                                }}
                                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                              >
                                <ClipboardList className="h-4 w-4 dg-admin-accent-text" />
                                <span className="text-xs font-bold text-slate-900 dark:text-white">
                                  #{o.orderNumber} · {o.shopName}
                                </span>
                                <span className="ml-auto font-mono text-[11px] text-slate-400">
                                  {formatINR(o.totalAmount)}
                                </span>
                              </button>
                            ))}
                          </>
                        )}
                      </div>
                    </motion.div>
                  </div>
                )}
              </AnimatePresence>,
              document.body
            )}

          {/* ================================================================ */}
          {/* IN-APP CONFIRMATION MODAL (No window.confirm!)                   */}
          {/* ================================================================ */}
          {typeof document !== 'undefined' &&
            createPortal(
              <AnimatePresence>
                {confirmAction && (
                  <div
                    key="admin-confirm-modal"
                    className="fixed inset-0 z-[140] flex items-center justify-center px-4"
                    role="alertdialog"
                    aria-modal="true"
                  >
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onClick={() => !confirmBusy && setConfirmAction(null)}
                      className="absolute inset-0 bg-slate-950/40 backdrop-blur-xs"
                    />
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ duration: 0.16 }}
                      className="relative z-10 w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-[#131c18] space-y-4"
                    >
                      <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                        {confirmAction.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {confirmAction.message}
                      </p>
                      <div className="flex gap-2.5 pt-1">
                        <button
                          type="button"
                          disabled={confirmBusy}
                          onClick={() => setConfirmAction(null)}
                          className="flex-1 min-h-[42px] rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={confirmBusy}
                          onClick={() => {
                            setConfirmBusy(true);
                            void confirmAction
                              .onConfirm()
                              .then(() => setConfirmAction(null))
                              .catch(() => notify('Action failed. Try again.', 'error'))
                              .finally(() => setConfirmBusy(false));
                          }}
                          className={`flex-1 min-h-[42px] rounded-xl text-xs font-bold text-white cursor-pointer disabled:opacity-50 ${
                            confirmAction.tone === 'danger' ? 'dg-rose-cta' : 'bg-amber-600 hover:bg-amber-700'
                          }`}
                        >
                          {confirmBusy ? 'Working...' : confirmAction.confirmLabel}
                        </button>
                      </div>
                    </motion.div>
                  </div>
                )}
              </AnimatePresence>,
              document.body
            )}

          {lightbox && (
            <ImageLightbox
              src={lightbox.src}
              title={lightbox.title}
              onClose={() => setLightbox(null)}
            />
          )}

          <AdminErrorLogDrawer
            open={errorDrawerOpen}
            onClose={() => setErrorDrawerOpen(false)}
            errors={systemErrors}
            chimeEnabled={errorChimeEnabled}
            onToggleChime={() => setErrorChimeEnabled((v) => !v)}
            onResolve={async (id, nextStatus) => {
              await resolveSystemErrorAdmin(
                id,
                user?.email || user?.displayName || 'Admin',
                nextStatus
              );
              notify(
                nextStatus === 'resolved' ? 'Error marked as resolved' : 'Error reopened',
                'success'
              );
            }}
            onDelete={async (id) => {
              await deleteSystemErrorAdmin(id);
              notify('Error log deleted', 'info');
            }}
          />
        </div>
      </div>
    </MotionConfig>
  );
};
