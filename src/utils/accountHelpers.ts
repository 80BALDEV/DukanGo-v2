import { SparePartVehicleType } from '../types/domain';
import { PartnerAccountStatus, RiderDoc, ShopDoc } from '../types/firebase';

export const SUPPORT_EMAIL = 'support.dukango@gmail.com';

export const SHOP_PHOTO_ANGLE_SLOTS = [
  { key: 'front', label: 'Front View / Signboard', required: true },
  { key: 'left', label: 'Left Side / Street Approach', required: true },
  { key: 'right', label: 'Right Side / Landmark View', required: true },
  { key: 'inside', label: 'Inside / Counter View (Optional)', required: false },
] as const;

export const REJECTION_PRESET_REMARKS = [
  'Document is blurry',
  'Fake or invalid Driving Licence',
  'Shop photos unclear or same angle',
  'Address / Details mismatch',
] as const;

export const REJECTION_FLAGGABLE_FIELDS_SHOP = [
  'Front Shop Photo',
  'Street / Side Angle Photos',
  'Owner ID Proof (Aadhaar/PAN)',
  'Shop Licence / GST / FSSAI',
  'Shop Address & Landmark',
  'UPI / Bank Details',
] as const;

export const REJECTION_FLAGGABLE_FIELDS_RIDER = [
  'Driving Licence',
  'Vehicle RC',
  'Aadhaar / PAN Card',
  'Profile Photo',
  'Vehicle Number / Details',
  'Address / Area Details',
] as const;

export const BLOCK_DAY_PRESETS = [7, 14, 30] as const;

export function toMillisSafe(val: unknown): number | null {
  if (!val) return null;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const t = Date.parse(val);
    return Number.isFinite(t) ? t : null;
  }
  if (val instanceof Date) {
    const t = val.getTime();
    return Number.isFinite(t) ? t : null;
  }
  if (typeof val === 'object' && val !== null) {
    const obj = val as { toMillis?: () => number; toDate?: () => Date; seconds?: number };
    if (typeof obj.toMillis === 'function') {
      const ms = obj.toMillis();
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof obj.toDate === 'function') {
      const ms = obj.toDate().getTime();
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) {
      return obj.seconds * 1000;
    }
  }
  return null;
}

export function getEffectiveAccountStatus(
  partner?: Pick<ShopDoc | RiderDoc, 'accountStatus' | 'blockedUntil' | 'approvalStatus'> | null
): PartnerAccountStatus {
  if (!partner) return 'active';
  if (partner.accountStatus === 'perm_blocked') return 'perm_blocked';
  if (partner.accountStatus === 'temp_blocked') {
    const untilMs = toMillisSafe(partner.blockedUntil);
    if (untilMs !== null && Date.now() > untilMs) {
      return 'active';
    }
    return 'temp_blocked';
  }
  // Legacy rider approvalStatus === 'BLOCKED'
  if (partner.approvalStatus === 'BLOCKED') return 'perm_blocked';
  return 'active';
}

export function isPartnerBlocked(
  partner?: Pick<ShopDoc | RiderDoc, 'accountStatus' | 'blockedUntil' | 'approvalStatus'> | null
): boolean {
  return getEffectiveAccountStatus(partner) !== 'active';
}

export function formatUnblockDate(val: unknown): string {
  const ms = toMillisSafe(val);
  if (ms === null) return 'N/A';
  return new Date(ms).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getRemainingBlockDays(val: unknown): number {
  const ms = toMillisSafe(val);
  if (ms === null) return 0;
  const diff = ms - Date.now();
  if (diff <= 0) return 0;
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

export function buildAppealMailtoUrl(opts: {
  partnerId?: string;
  partnerName?: string;
  role: 'shopkeeper' | 'rider';
  blockStatus: PartnerAccountStatus;
  blockReason?: string;
}): string {
  const idLabel = opts.partnerId || 'N/A';
  const subject = `Account Block Appeal - ${idLabel}`;
  const statusText =
    opts.blockStatus === 'temp_blocked' ? 'Temporarily Suspended' : 'Permanently Blocked';
  const bodyLines = [
    'Hello DukanGo Support Team,',
    '',
    `I would like to appeal the block on my ${opts.role} account.`,
    `Partner ID: ${idLabel}`,
    `Name: ${opts.partnerName || 'N/A'}`,
    `Status: ${statusText}`,
    opts.blockReason ? `Recorded Reason: ${opts.blockReason}` : '',
    '',
    'My explanation / additional details:',
    '',
  ].filter((l) => l !== '');
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyLines.join('\n'))}`;
}

export function wasPartnerResubmitted(
  partner?: { resubmittedAt?: unknown; approvalStatus?: string } | null,
  kyc?: { resubmittedAt?: unknown } | null
): boolean {
  if (!partner || partner.approvalStatus !== 'PENDING_KYC') return false;
  return toMillisSafe(kyc?.resubmittedAt) !== null || toMillisSafe(partner.resubmittedAt) !== null;
}

export function getShopPhotoList(
  shop?: Pick<ShopDoc, 'shopPhotos' | 'image'> | null,
  kyc?: { shopPhotos?: string[]; bannerPhotoUrl?: string } | null
): string[] {
  const fromKyc = Array.isArray(kyc?.shopPhotos) ? kyc.shopPhotos.filter(Boolean) : [];
  const fromShop = Array.isArray(shop?.shopPhotos) ? shop.shopPhotos.filter(Boolean) : [];
  const merged = fromKyc.length >= fromShop.length ? fromKyc : fromShop;
  if (merged.length > 0) return merged;
  const fallbacks = [kyc?.bannerPhotoUrl, shop?.image].filter(
    (u): u is string => typeof u === 'string' && u.trim().length > 0
  );
  return Array.from(new Set(fallbacks));
}

/**
 * Simple deterministic string fingerprint for detecting duplicate uploaded photos (data URLs or URLs).
 */
export function fingerprintPhotoData(dataUrl: string): string {
  const clean = (dataUrl || '').trim();
  if (!clean) return '';
  let h1 = 0x811c9dc5;
  const step = Math.max(1, Math.floor(clean.length / 256));
  for (let i = 0; i < clean.length; i += step) {
    h1 ^= clean.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `${clean.length}:${(h1 >>> 0).toString(16)}`;
}

// ------------------------------------------------------------------
// Spare-part metadata encoding/decoding (safe with existing Firestore rules)
// Allows editing vehicleType / partGroup / compatibleModels on existing
// products even though `products` owner `update` rules use `hasOnly(...)`.
// ------------------------------------------------------------------
const SPARE_TAG_REGEX = /\s*\[DG_PART:([^\]]+)\]\s*$/;

export interface ParsedSparePartMeta {
  vehicleType?: SparePartVehicleType;
  partGroup?: string;
  compatibleModels?: string;
}

export function encodeSparePartMetaIntoDescription(
  description: string,
  meta: ParsedSparePartMeta
): string {
  const stripped = (description || '').replace(SPARE_TAG_REGEX, '').trim();
  const vt = meta.vehicleType?.trim() || '';
  const pg = meta.partGroup?.trim() || '';
  const cm = meta.compatibleModels?.trim() || '';
  if (!vt && !pg && !cm) return stripped;
  const encoded = `${vt}||${pg}||${cm}`.slice(0, 180);
  return `${stripped}${stripped ? '\n' : ''}[DG_PART:${encoded}]`;
}

export function parseSparePartMeta(product?: {
  vehicleType?: SparePartVehicleType;
  partGroup?: string;
  compatibleModels?: string;
  description?: string;
}): ParsedSparePartMeta {
  if (!product) return {};
  const fromFields: ParsedSparePartMeta = {
    vehicleType: product.vehicleType,
    partGroup: product.partGroup,
    compatibleModels: product.compatibleModels,
  };
  const match = (product.description || '').match(SPARE_TAG_REGEX);
  if (!match) return fromFields;
  const parts = match[1].split('||');
  const validVehicleTypes: SparePartVehicleType[] = [
    '2-Wheeler (Bike/Scooter)',
    '4-Wheeler (Car - Compact)',
    'Universal (Bike & Car)',
  ];
  const parsedVt = validVehicleTypes.includes(parts[0] as SparePartVehicleType)
    ? (parts[0] as SparePartVehicleType)
    : undefined;
  return {
    vehicleType: fromFields.vehicleType || parsedVt,
    partGroup: fromFields.partGroup || parts[1]?.trim() || undefined,
    compatibleModels: fromFields.compatibleModels || parts[2]?.trim() || undefined,
  };
}

export function stripSparePartTagFromDescription(description?: string): string {
  return (description || '').replace(SPARE_TAG_REGEX, '').trim();
}
