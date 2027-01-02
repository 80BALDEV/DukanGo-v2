import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BadgeCheck,
  Bike,
  Calendar,
  Check,
  Copy,
  FileText,
  MapPin,
  Phone,
  ShieldCheck,
  Store,
  User,
  X,
} from 'lucide-react';
import { RiderDoc, RiderKycDoc, ShopDoc, ShopKycDoc } from '../types/firebase';
import { sanitizeUrl } from '../utils/format';
import { getDisplayIdCode, isValidIdCode } from '../utils/idCode';
import { inferFullLocation } from '../utils/location';
import QRCode from 'qrcode';
import { DukanGoLogo } from './DukanGoLogo';
import { ShopQrBadge } from './ShopQrBadge';

export type DigitalIdCardTarget =
  | {
      kind: 'rider';
      rider: RiderDoc;
      kyc?: RiderKycDoc | null;
      fallbackPhotoUrl?: string | null;
      isDeliveringActiveOrder: boolean;
    }
  | {
      kind: 'shop';
      shop: ShopDoc;
      kyc?: ShopKycDoc | null;
      fallbackPhotoUrl?: string | null;
    };

interface DigitalIdCardModalProps {
  open: boolean;
  target: DigitalIdCardTarget | null;
  onClose: () => void;
}

function formatValidTodayDate(): string {
  try {
    return new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function formatJoinedDate(raw: unknown): string {
  if (!raw) return 'N/A';
  let date: Date | null = null;
  if (raw instanceof Date) {
    date = raw;
  } else if (typeof raw === 'object' && raw !== null) {
    const obj = raw as { toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof obj.toDate === 'function') {
      try {
        date = obj.toDate();
      } catch {
        date = null;
      }
    } else if (typeof obj.seconds === 'number') {
      date = new Date(obj.seconds * 1000);
    } else if (typeof obj._seconds === 'number') {
      date = new Date(obj._seconds * 1000);
    }
  } else if (typeof raw === 'string' || typeof raw === 'number') {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  }
  if (!date || Number.isNaN(date.getTime())) return 'N/A';
  try {
    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export const DigitalIdCardModal: React.FC<DigitalIdCardModalProps> = ({
  open,
  target,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable inside restricted WebViews
    }
  };

  const todayStr = formatValidTodayDate();

  return createPortal(
    <AnimatePresence>
      {open && target && (
        <div
          key="digital-id-card-modal"
          className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6 overflow-y-auto pt-safe pb-safe"
          role="dialog"
          aria-modal="true"
          aria-label={
            target.kind === 'rider'
              ? 'DukanGo Delivery Partner ID Card'
              : 'DukanGo Verified Merchant ID Card'
          }
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="relative z-10 w-full max-w-[380px] my-auto"
          >
            {/* Top floating close button */}
            <div className="mb-3 flex items-center justify-between px-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-white/90">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Official Digital ID
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close ID Card"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 transition cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {target.kind === 'rider' ? (
              <RiderIdCardBody
                rider={target.rider}
                kyc={target.kyc}
                fallbackPhotoUrl={target.fallbackPhotoUrl}
                isDeliveringActiveOrder={target.isDeliveringActiveOrder}
                copied={copied}
                onCopy={handleCopy}
              />
            ) : (
              <MerchantIdCardBody
                shop={target.shop}
                kyc={target.kyc}
                fallbackPhotoUrl={target.fallbackPhotoUrl}
                todayStr={todayStr}
                copied={copied}
                onCopy={handleCopy}
              />
            )}

            <p className="mt-3 text-center text-[11px] font-medium text-white/65">
              Present this live ID card for verification · DukanGo Hyperlocal
            </p>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

interface RiderIdCardBodyProps {
  rider: RiderDoc;
  kyc?: RiderKycDoc | null;
  fallbackPhotoUrl?: string | null;
  isDeliveringActiveOrder: boolean;
  copied: boolean;
  onCopy: (code: string) => void;
}

const RiderIdCardBody: React.FC<RiderIdCardBodyProps> = ({
  rider,
  kyc,
  fallbackPhotoUrl,
  isDeliveringActiveOrder,
  copied,
  onCopy,
}) => {
  const idCode = getDisplayIdCode(rider.idCode, 'rider');
  const hasRealId = isValidIdCode(rider.idCode);
  const joinedStr = formatJoinedDate(
    rider.joinedAt || rider.createdAt || rider.registeredAt || kyc?.createdAt
  );
  const attendancePayload = JSON.stringify({
    type: 'DUKANGO_PARTNER',
    id: idCode,
    uid: rider.uid,
  });
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(attendancePayload, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0A0A0A',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [attendancePayload]);

  const photo = sanitizeUrl(kyc?.profilePhotoUrl || rider.photoUrl || fallbackPhotoUrl);
  const loc = inferFullLocation({
    state: rider.state,
    district: rider.district,
    city: rider.city,
    village: rider.village,
    address: rider.area,
    lat: rider.lat,
    lng: rider.lng,
  });
  const locationLine = [loc.city, loc.district, loc.state]
    .filter((v, i, arr) => v && arr.indexOf(v) === i)
    .join(', ');

  const isApproved = rider.approvalStatus === 'APPROVED';
  const isPending = rider.approvalStatus === 'PENDING_KYC';
  const statusBadge = isApproved
    ? {
        label: 'Active',
        cls: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
        dot: 'bg-emerald-500',
      }
    : isPending
      ? {
          label: 'Pending KYC',
          cls: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
          dot: 'bg-amber-500',
        }
      : {
          label: rider.approvalStatus,
          cls: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
          dot: 'bg-rose-500',
        };

  return (
    <div className="overflow-hidden rounded-[28px] bg-white text-slate-900 shadow-2xl ring-1 ring-black/10">
      {/* DukanGo top brand header */}
      <div className="relative bg-gradient-to-br from-[#064e3b] via-[#047857] to-[#059669] px-5 pt-5 pb-14 text-white">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-white p-1 shadow-sm">
              <DukanGoLogo size="xs" variant="rider" />
            </div>
            <div>
              <p className="text-lg font-black tracking-tight leading-none">
                Dukan<span className="text-orange-300">Go</span>
              </p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-100">
                Delivery Partner
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-xs">
            <BadgeCheck className="h-3.5 w-3.5 text-emerald-300" />
            Verified
          </span>
        </div>
        <p className="mt-2.5 text-[11px] font-medium text-emerald-50/90">
          Hyperlocal Essentials &amp; Delivery
        </p>
      </div>

      {/* Rounded square profile photo overlapping header */}
      <div className="relative -mt-11 flex flex-col items-center px-5">
        <div className="h-24 w-24 overflow-hidden rounded-[22px] border-4 border-white bg-emerald-50 shadow-lg ring-1 ring-slate-200/80 flex items-center justify-center">
          {photo ? (
            <img
              src={photo}
              alt={rider.name}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <Bike className="h-10 w-10 text-emerald-600" />
          )}
        </div>

        {/* Status badge + Valid date */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold ${statusBadge.cls}`}
          >
            <span className={`h-2 w-2 rounded-full ${statusBadge.dot}`} />
            {statusBadge.label}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
            <Calendar className="h-3 w-3 text-slate-500" />
            Joined on: {joinedStr}
          </span>
        </div>

        {/* Rider Name */}
        <h2 className="mt-3 text-center text-xl font-black tracking-tight text-slate-950">
          {rider.name}
        </h2>

        {/* Unique ID Code Pill */}
        <div className="mt-2 inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
            ID
          </span>
          <span className="font-mono text-sm font-black tracking-wide text-emerald-950">
            {idCode}
          </span>
          {hasRealId && (
            <button
              type="button"
              onClick={() => void onCopy(idCode)}
              aria-label={`Copy ${idCode}`}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-white text-emerald-700 hover:bg-emerald-100 cursor-pointer ring-1 ring-emerald-200"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>

        {/* Attendance-Ready Scannable QR Code */}
        <div className="mt-3 flex flex-col items-center">
          <div className="rounded-2xl border border-slate-200 bg-white p-2 shadow-xs">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Attendance QR for ${idCode}`}
                width={104}
                height={104}
                className="block h-[104px] w-[104px] rounded-md bg-white"
              />
            ) : (
              <div className="h-[104px] w-[104px] rounded-md dg-shimmer" />
            )}
          </div>
          <span className="mt-1 text-[10px] font-semibold tracking-wide text-slate-500">
            Scan for attendance
          </span>
        </div>
      </div>

      {/* Details Grid */}
      <div className="mt-4 px-5 pb-4">
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-slate-50/60 px-3.5 text-xs">
          <div className="flex items-center justify-between gap-3 py-2.5">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500 shrink-0">
              <Phone className="h-3.5 w-3.5" /> Phone
            </span>
            <span className="font-mono font-bold text-slate-900">
              {kyc?.phone || 'Not provided'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 py-2.5">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500 shrink-0">
              <Bike className="h-3.5 w-3.5" /> Vehicle No.
            </span>
            <span className="font-mono font-bold text-slate-900 text-right">
              {kyc?.vehicleNumber || rider.vehicle}
            </span>
          </div>
          <div className="flex items-start justify-between gap-3 py-2.5">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500 shrink-0 pt-0.5">
              <MapPin className="h-3.5 w-3.5" /> Location
            </span>
            <span className="font-semibold text-slate-900 text-right">
              {locationLine || rider.area}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Live Order Banner */}
      <div
        className={`flex items-center justify-center gap-2 px-4 py-3.5 text-center text-xs font-extrabold ${
          isDeliveringActiveOrder
            ? 'bg-emerald-600 text-white'
            : 'bg-slate-900 text-slate-100'
        }`}
      >
        <span
          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
            isDeliveringActiveOrder ? 'bg-lime-300 animate-pulse' : 'bg-slate-400'
          }`}
        />
        <span>
          {isDeliveringActiveOrder
            ? 'Currently delivering an active order'
            : 'Currently not delivering any order'}
        </span>
      </div>
    </div>
  );
};

interface MerchantIdCardBodyProps {
  shop: ShopDoc;
  kyc?: ShopKycDoc | null;
  fallbackPhotoUrl?: string | null;
  todayStr: string;
  copied: boolean;
  onCopy: (code: string) => void;
}

const MerchantIdCardBody: React.FC<MerchantIdCardBodyProps> = ({
  shop,
  kyc,
  fallbackPhotoUrl,
  todayStr,
  copied,
  onCopy,
}) => {
  const idCode = getDisplayIdCode(shop.idCode, 'shop');
  const hasRealId = isValidIdCode(shop.idCode);
  const photo = sanitizeUrl(kyc?.profilePhotoUrl || shop.image || fallbackPhotoUrl);
  const loc = inferFullLocation({
    state: shop.state,
    district: shop.district,
    city: shop.city,
    village: shop.village,
    address: shop.address,
    landmark: shop.landmark,
    lat: shop.lat,
    lng: shop.lng,
  });
  const locationLine = [loc.city, loc.district, loc.state]
    .filter((v, i, arr) => v && arr.indexOf(v) === i)
    .join(', ');

  const isApproved = shop.approvalStatus === 'APPROVED';
  const isPending = shop.approvalStatus === 'PENDING_KYC';
  const statusBadge = isApproved
    ? {
        label: 'Approved & Live',
        cls: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
        dot: 'bg-emerald-500',
      }
    : isPending
      ? {
          label: 'Pending KYC',
          cls: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
          dot: 'bg-amber-500',
        }
      : shop.approvalStatus === 'PAUSED'
        ? {
            label: 'Paused',
            cls: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
            dot: 'bg-amber-500',
          }
        : {
            label: shop.approvalStatus,
            cls: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
            dot: 'bg-rose-500',
          };

  const hasGstCard = Boolean(
    kyc?.cardNumber && kyc?.cardType && /gst/i.test(kyc.cardType)
  );

  return (
    <div className="overflow-hidden rounded-[28px] bg-white text-slate-900 shadow-2xl ring-1 ring-black/10">
      {/* Merchant Brand Header */}
      <div className="relative bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155] px-5 pt-5 pb-14 text-white">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-white p-1 shadow-sm">
              <DukanGoLogo size="xs" variant="shopkeeper" />
            </div>
            <div>
              <p className="text-lg font-black tracking-tight leading-none">
                Dukan<span className="text-[#ff7847]">Go</span>
              </p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.12em] text-orange-200">
                Verified Merchant Partner
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-xs">
            <BadgeCheck className="h-3.5 w-3.5 text-emerald-400" />
            Official
          </span>
        </div>
        <p className="mt-2.5 text-[11px] font-medium text-slate-200/90">
          Authorized Local Storefront &amp; Merchant
        </p>
      </div>

      {/* Rounded square Shop/Owner photo */}
      <div className="relative -mt-11 flex flex-col items-center px-5">
        <div className="h-24 w-24 overflow-hidden rounded-[22px] border-4 border-white bg-slate-100 shadow-lg ring-1 ring-slate-200/80 flex items-center justify-center">
          {photo ? (
            <img
              src={photo}
              alt={shop.name}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <Store className="h-10 w-10 text-slate-600" />
          )}
        </div>

        {/* Status badge + Joined date */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold ${statusBadge.cls}`}
          >
            <span className={`h-2 w-2 rounded-full ${statusBadge.dot}`} />
            {statusBadge.label}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
            <Calendar className="h-3 w-3 text-slate-500" />
            Joined on:{' '}
            {formatJoinedDate(shop.joinedAt || shop.createdAt || shop.registeredAt || kyc?.createdAt)}
          </span>
        </div>

        {/* Shop Name */}
        <h2 className="mt-3 text-center text-xl font-black tracking-tight text-slate-950">
          {shop.name}
        </h2>
        <p className="mt-0.5 text-xs font-semibold text-slate-500">
          {shop.shopCategory || shop.category}
        </p>

        {/* Unique Shop ID Code */}
        <div className="mt-2 inline-flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/90 px-3 py-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700">
            Shop ID
          </span>
          <span className="font-mono text-sm font-black tracking-wide text-slate-950">
            {idCode}
          </span>
          {hasRealId && (
            <button
              type="button"
              onClick={() => void onCopy(idCode)}
              aria-label={`Copy ${idCode}`}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-white text-sky-700 hover:bg-sky-100 cursor-pointer ring-1 ring-sky-200"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>

        {/* Shop Verification QR Code */}
        <div className="mt-3">
          <ShopQrBadge
            shopIdOrCode={idCode}
            ownerUid={shop.ownerUid || shop.id}
          />
        </div>
      </div>

      {/* Merchant Details */}
      <div className="mt-4 px-5 pb-4">
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-slate-50/60 px-3.5 text-xs">
          {kyc?.ownerName && (
            <div className="flex items-center justify-between gap-3 py-2.5">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500 shrink-0">
                <User className="h-3.5 w-3.5" /> Owner
              </span>
              <span className="font-bold text-slate-900 text-right">{kyc.ownerName}</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-3 py-2.5">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500 shrink-0">
              <Store className="h-3.5 w-3.5" /> Category
            </span>
            <span className="font-bold text-slate-900 text-right">
              {shop.shopCategory || shop.category}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 py-2.5">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500 shrink-0">
              <Phone className="h-3.5 w-3.5" /> Phone
            </span>
            <span className="font-mono font-bold text-slate-900">
              {kyc?.phone || 'Not provided'}
            </span>
          </div>
          <div className="flex items-start justify-between gap-3 py-2.5">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500 shrink-0 pt-0.5">
              <MapPin className="h-3.5 w-3.5" /> Location
            </span>
            <span className="font-semibold text-slate-900 text-right">
              {locationLine || shop.address}
            </span>
          </div>
          {kyc?.fssaiNumber && (
            <div className="flex items-center justify-between gap-3 py-2.5">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500 shrink-0">
                <FileText className="h-3.5 w-3.5" /> FSSAI
              </span>
              <span className="font-mono font-bold text-amber-800 text-right">
                {kyc.fssaiNumber}
              </span>
            </div>
          )}
          {hasGstCard && (
            <div className="flex items-center justify-between gap-3 py-2.5">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500 shrink-0">
                <FileText className="h-3.5 w-3.5" /> GST
              </span>
              <span className="font-mono font-bold text-slate-900 text-right">
                {kyc?.cardNumber}
              </span>
            </div>
          )}
          {kyc?.drugLicenseNumber && (
            <div className="flex items-center justify-between gap-3 py-2.5">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500 shrink-0">
                <FileText className="h-3.5 w-3.5" /> Drug Lic.
              </span>
              <span className="font-mono font-bold text-rose-700 text-right">
                {kyc.drugLicenseNumber}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Seal Strip */}
      <div
        className={`flex items-center justify-center gap-2 px-4 py-3.5 text-center text-xs font-extrabold ${
          isApproved
            ? 'bg-emerald-600 text-white'
            : isPending
              ? 'bg-amber-600 text-white'
              : 'bg-slate-900 text-slate-100'
        }`}
      >
        <ShieldCheck className="h-4 w-4 shrink-0" />
        <span>
          {isApproved
            ? shop.isOpen
              ? 'Verified Partner Store · Open for Orders'
              : 'Verified Partner Store · Currently Closed'
            : isPending
              ? 'Merchant KYC Verification In Progress'
              : `Merchant Account Status: ${shop.approvalStatus}`}
        </span>
      </div>
    </div>
  );
};
