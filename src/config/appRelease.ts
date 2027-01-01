import { UserRole } from '../types/domain';

export interface PortalAppMeta {
  portal: UserRole;
  appName: string;
  appId: string;
  apkFilename: string;
  shortLabel: string;
}

export const APP_PORTAL_META: Record<UserRole, PortalAppMeta> = {
  customer: {
    portal: 'customer',
    appName: 'DukanGo',
    appId: 'in.dukango.customer',
    apkFilename: 'dukango-customer.apk',
    shortLabel: 'Customer App',
  },
  shopkeeper: {
    portal: 'shopkeeper',
    appName: 'DukanGo Partner',
    appId: 'in.dukango.partner',
    apkFilename: 'dukango-shopkeeper.apk',
    shortLabel: 'Partner App',
  },
  rider: {
    portal: 'rider',
    appName: 'DukanGo Rider',
    appId: 'in.dukango.rider',
    apkFilename: 'dukango-rider.apk',
    shortLabel: 'Rider App',
  },
  admin: {
    portal: 'admin',
    appName: 'DukanGo Admin',
    appId: 'in.dukango.admin',
    apkFilename: 'dukango-admin.apk',
    shortLabel: 'Admin App',
  },
};

export const PORTAL_LIST: UserRole[] = ['customer', 'shopkeeper', 'rider', 'admin'];

export const CURRENT_APP_VERSION: string =
  (import.meta.env.VITE_APP_VERSION || '1.0.0').trim();

export const CURRENT_VERSION_CODE: number = (() => {
  const parsed = Number.parseInt(import.meta.env.VITE_APP_VERSION_CODE || '1', 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
})();

export const IS_PACKAGED_APK: boolean =
  (import.meta.env.VITE_BUILD_TARGET || '').toLowerCase() === 'apk';

const ENV_PORTAL_RAW = (import.meta.env.VITE_APP_PORTAL || '').trim().toLowerCase();

export const HAS_FIXED_PORTAL: boolean =
  ENV_PORTAL_RAW === 'customer' ||
  ENV_PORTAL_RAW === 'shopkeeper' ||
  ENV_PORTAL_RAW === 'rider' ||
  ENV_PORTAL_RAW === 'admin';

export const IS_ADMIN_HOST: boolean =
  typeof window !== 'undefined' &&
  window.location.hostname.toLowerCase().includes('dukango-admin');

export const IS_CUSTOMER_HOST: boolean =
  typeof window !== 'undefined' &&
  window.location.hostname.toLowerCase().includes('dukango-customer');

export function resolveIsolatedPortal(): UserRole {
  if (HAS_FIXED_PORTAL) {
    return ENV_PORTAL_RAW as UserRole;
  }

  if (IS_ADMIN_HOST) return 'admin';
  if (IS_CUSTOMER_HOST) return 'customer';

  const path = window.location.pathname.toLowerCase();
  if (path.startsWith('/customer')) return 'customer';
  if (path.startsWith('/shopkeeper')) return 'shopkeeper';
  if (path.startsWith('/rider')) return 'rider';
  if (path.startsWith('/admin')) return 'admin';
  return 'admin';
}

export function isSafeHttpsUrl(raw: string | undefined | null): boolean {
  const value = String(raw ?? '').trim();
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidRepoSlug(raw: string): boolean {
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(raw.trim());
}
