import { OrderStatus } from '../../types/domain';
import { CustomerProfileDoc, RiderDoc, ShopDoc } from '../../types/firebase';

export type AdminTab =
  | 'overview'
  | 'orders'
  | 'approvals'
  | 'calendar'
  | 'analytics'
  | 'customers'
  | 'crm'
  | 'shops'
  | 'riders'
  | 'team'
  | 'locations'
  | 'kyc'
  | 'payouts'
  | 'finance'
  | 'support'
  | 'reports'
  | 'settings';

export type TeamRoleTab = 'ALL' | 'riders' | 'shops' | 'customers';

export type AdminAccent = 'ember' | 'forest' | 'ocean' | 'plum';
export type WeekStart = 'sunday' | 'monday';
export type SettingsSubTab = 'appearance' | 'rates' | 'coupons' | 'staff' | 'notifications' | 'releases' | 'profile';

export interface ConfirmActionState {
  title: string;
  message: string;
  confirmLabel: string;
  tone: 'danger' | 'warn';
  onConfirm: () => Promise<void>;
}

export type ProfileDrawerTarget =
  | { kind: 'rider'; data: RiderDoc }
  | { kind: 'shop'; data: ShopDoc }
  | { kind: 'customer'; data: CustomerProfileDoc };

export const ACCENT_PRESETS: {
  id: AdminAccent;
  label: string;
  swatch: string;
  deep: string;
}[] = [
  { id: 'ember', label: 'Coral Gloss', swatch: '#ff5a36', deep: '#c73218' },
  { id: 'forest', label: 'Emerald', swatch: '#146c43', deep: '#0b462c' },
  { id: 'ocean', label: 'Cyan', swatch: '#0ea5e9', deep: '#0369a1' },
  { id: 'plum', label: 'Violet', swatch: '#8b5cf6', deep: '#5b21b6' },
];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: 'Placed & Paid',
  ACCEPTED: 'Shop Accepted',
  RIDER_ASSIGNED: 'Rider Assigned',
  PICKED_UP: 'Picked Up',
  DELIVERED: 'Delivered',
  REJECTED: 'Rejected',
  CANCELLED_BY_CUSTOMER: 'Cancelled',
  RETURNING_TO_SHOP: 'Returning',
  RETURNED_TO_SHOP: 'Returned',
};

export function toJsDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'string') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'object' && value !== null) {
    const maybe = value as { toDate?: () => Date; seconds?: number };
    if (typeof maybe.toDate === 'function') {
      const d = maybe.toDate();
      return Number.isNaN(d.getTime()) ? null : d;
    }
    if (typeof maybe.seconds === 'number') {
      const d = new Date(maybe.seconds * 1000);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  return null;
}

export function getInitials(name: string): string {
  const parts = (name || 'DG')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'DG';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const AVATAR_TONES = [
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
  'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300',
  'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300',
  'bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-300',
  'bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300',
];

export function getAvatarTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % AVATAR_TONES.length;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

export function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
