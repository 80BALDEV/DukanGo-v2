import React, { Suspense, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Ban,
  Bike,
  Calendar,
  Check,
  Clock,
  Copy,
  IdCard,
  Mail,
  MapPin,
  PauseCircle,
  Phone,
  ShieldCheck,
  Store,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  pauseRiderOffline,
  removeRiderAndKyc,
  removeShopAndKyc,
  setRiderApprovalStatus,
  setShopApprovalStatus,
} from '../../firebase/firestoreService';
import { OrderDoc, RiderKycDoc, ShopKycDoc } from '../../types/firebase';
import { useToast } from '../../context/ToastContext';
import { formatINR, formatJoinedDate, getLastActiveInfo, sanitizeUrl } from '../../utils/format';
import { EntityRole, getDisplayIdCode, isValidIdCode } from '../../utils/idCode';
import { inferFullLocation } from '../../utils/location';
import {
  ConfirmActionState,
  getAvatarTone,
  getInitials,
  ProfileDrawerTarget,
} from './adminTypes';
import { ShopQrBadge } from '../ShopQrBadge';
import type { DigitalIdCardTarget } from '../DigitalIdCardModal';
const DigitalIdCardModal = React.lazy(() =>
  import('../DigitalIdCardModal').then((m) => ({ default: m.DigitalIdCardModal }))
);

interface AdminProfileDrawerProps {
  target: ProfileDrawerTarget | null;
  orders: OrderDoc[];
  riderKycMap: Record<string, RiderKycDoc>;
  shopKycMap: Record<string, ShopKycDoc>;
  onTheWayRiderIds: Set<string>;
  onClose: () => void;
  onOpenLightbox: (src: string, title: string) => void;
  onRequestConfirm: (action: ConfirmActionState) => void;
}

export const AdminProfileDrawer: React.FC<AdminProfileDrawerProps> = ({
  target,
  orders,
  riderKycMap,
  shopKycMap,
  onTheWayRiderIds,
  onClose,
  onOpenLightbox,
  onRequestConfirm,
}) => {
  const { notify } = useToast();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [idCardTarget, setIdCardTarget] = useState<DigitalIdCardTarget | null>(null);

  const renderIdBadge = (rawCode: string | undefined, role: EntityRole) => {
    const display = getDisplayIdCode(rawCode, role);
    const copyable = isValidIdCode(rawCode);
    return (
      <div className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-extrabold text-slate-800 dark:border-white/10 dark:bg-white/5 dark:text-emerald-300">
        <span>{display}</span>
        {copyable && (
          <button
            type="button"
            onClick={() => {
              navigator.clipboard
                ?.writeText(display)
                .then(() => {
                  setCopiedCode(display);
                  notify(`Copied ${display}`, 'success');
                  window.setTimeout(
                    () => setCopiedCode((prev) => (prev === display ? null : prev)),
                    1600
                  );
                })
                .catch(() => notify('Could not copy ID', 'error'));
            }}
            className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-[10px] font-sans font-bold text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 cursor-pointer"
            aria-label={`Copy ${display}`}
          >
            {copiedCode === display ? (
              <>
                <Check className="h-3 w-3 text-emerald-500" /> Copied
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" /> Copy ID
              </>
            )}
          </button>
        )}
      </div>
    );
  };

  useEffect(() => {
    if (!target) {
      setIdCardTarget(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !idCardTarget) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, onClose, idCardTarget]);

  const content = (() => {
    if (!target) return null;

    if (target.kind === 'rider') {
      const rider = target.data;
      const kyc = riderKycMap[rider.uid];
      const isOnWay = onTheWayRiderIds.has(rider.uid);
      const lastActive = getLastActiveInfo(rider.updatedAt || kyc?.updatedAt || rider.createdAt);
      const riderOrders = orders.filter(
        (o) =>
          o.riderId === rider.uid &&
          (o.status === 'DELIVERED' || o.status === 'RETURNED_TO_SHOP')
      );
      const dueAmount = riderOrders
        .filter((o) => !o.riderPayoutSettled)
        .reduce((s, o) => s + o.riderEarning, 0);
      const avatar = sanitizeUrl(kyc?.profilePhotoUrl || rider.photoUrl);
      const phone = kyc?.phone || '';
      const photos = [
        { label: 'Selfie', url: kyc?.profilePhotoUrl || rider.photoUrl },
        { label: 'Aadhaar', url: kyc?.aadhaarPhotoUrl },
        { label: 'PAN Card', url: kyc?.panPhotoUrl },
        { label: 'License', url: kyc?.licensePhotoUrl || kyc?.idCardUrl },
        { label: 'Bike RC', url: kyc?.rcPhotoUrl },
      ].filter((p) => sanitizeUrl(p.url));

      const loc = inferFullLocation({
        state: rider.state,
        district: rider.district,
        city: rider.city,
        village: rider.village,
        address: rider.area,
        lat: rider.lat,
        lng: rider.lng,
      });

      const statusLabel =
        rider.approvalStatus === 'PENDING_KYC'
          ? 'Pending KYC'
          : isOnWay
            ? 'On Delivery'
            : rider.approvalStatus === 'APPROVED'
              ? rider.isOnline
                ? 'ID On · Online'
                : 'Approved · Offline'
              : rider.approvalStatus;

      return (
        <>
          <div className="flex flex-col items-center text-center pt-2 pb-5">
            {avatar ? (
              <button
                type="button"
                onClick={() => onOpenLightbox(avatar, `${rider.name} · Photo`)}
                className="h-24 w-24 overflow-hidden rounded-full ring-4 ring-[var(--dg-accent-soft)] cursor-pointer"
              >
                <img
                  src={avatar}
                  alt={rider.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </button>
            ) : (
              <div
                className={`flex h-24 w-24 items-center justify-center rounded-full text-2xl font-extrabold ring-4 ring-[var(--dg-accent-soft)] ${getAvatarTone(rider.uid)}`}
              >
                {getInitials(rider.name)}
              </div>
            )}
            <h2 className="mt-3.5 text-xl font-extrabold text-slate-900 dark:text-white">
              {rider.name}
            </h2>
            <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Bike className="h-3.5 w-3.5" />
              Delivery Rider · {rider.vehicle}
            </p>
            {renderIdBadge(rider.idCode, 'rider')}
            <span
              className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
                rider.approvalStatus === 'APPROVED' && rider.isOnline
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : rider.approvalStatus === 'PENDING_KYC'
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                    : rider.approvalStatus === 'BLOCKED' || rider.approvalStatus === 'REJECTED'
                      ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                      : 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300'
              }`}
            >
              {statusLabel}
            </span>
            <button
              type="button"
              onClick={() =>
                setIdCardTarget({
                  kind: 'rider',
                  rider,
                  kyc,
                  isDeliveringActiveOrder: isOnWay,
                })
              }
              className="mt-3 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#047857] to-[#059669] px-4 text-xs font-extrabold text-white shadow-sm hover:brightness-105 active:scale-[0.98] transition cursor-pointer"
            >
              <IdCard className="h-4 w-4" /> View ID Card
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 text-center dark:border-white/5 dark:bg-white/[0.03]">
            <div>
              <p className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                {riderOrders.length}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Trips</p>
            </div>
            <div>
              <p className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums font-mono">
                {formatINR(dueAmount)}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Payout Due
              </p>
            </div>
            <div>
              <p className="text-xs font-extrabold text-slate-900 dark:text-white leading-6 tabular-nums truncate">
                {lastActive.label}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Last Login
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-2.5">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
              Account &amp; KYC Details
            </h3>
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100 dark:divide-white/5 dark:border-white/5">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                <span className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <MapPin className="h-3.5 w-3.5" /> Location
                </span>
                <span className="font-semibold text-slate-900 dark:text-white text-right">
                  {loc.village}, {loc.city}
                  <span className="block text-[11px] font-medium text-slate-400">
                    {loc.district} · {loc.state}
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Area / Zone</span>
                <span className="font-semibold text-slate-900 dark:text-white text-right">
                  {rider.area || loc.city}
                </span>
              </div>
              {phone && (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <span className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400">
                    <Phone className="h-3.5 w-3.5" /> Phone
                  </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {phone}
                  </span>
                </div>
              )}
              {kyc?.rcNumber && (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Bike RC</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {kyc.rcNumber}
                  </span>
                </div>
              )}
              {kyc?.licenseNumber && (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">License</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {kyc.licenseNumber}
                  </span>
                </div>
              )}
              {kyc?.aadhaarNumber && (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Aadhaar</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {kyc.aadhaarNumber}
                  </span>
                </div>
              )}
              {kyc?.panNumber && (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">PAN Card</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {kyc.panNumber}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                <span className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <Clock className="h-3.5 w-3.5" /> Last Active
                </span>
                <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                  {lastActive.label}
                  {lastActive.shortDate ? ` · ${lastActive.shortDate}` : ''}
                </span>
              </div>
            </div>
          </div>

          {photos.length > 0 && (
            <div className="mt-5 space-y-2.5">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 dg-admin-accent-text" />
                Verification Documents
              </h3>
              <div className="grid grid-cols-3 gap-2">
                {photos.map((p) => {
                  const safeSrc = sanitizeUrl(p.url);
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => onOpenLightbox(safeSrc, `${rider.name} · ${p.label}`)}
                      className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-left transition hover:border-[var(--dg-accent)] dark:border-white/10 dark:bg-white/5 cursor-pointer"
                    >
                      <img
                        src={safeSrc}
                        alt={p.label}
                        referrerPolicy="no-referrer"
                        className="h-16 w-full object-cover"
                      />
                      <span className="block truncate px-2 py-1 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                        {p.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Actions Footer */}
          <div className="mt-6 space-y-2 border-t border-slate-100 pt-4 dark:border-white/10">
            <div className="grid grid-cols-2 gap-2">
              {phone ? (
                <a
                  href={`tel:${phone}`}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-800 transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-white"
                >
                  <Phone className="h-3.5 w-3.5" /> Call Rider
                </a>
              ) : (
                <span className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-100 text-xs font-semibold text-slate-400 dark:border-white/5">
                  No Phone
                </span>
              )}
              {rider.approvalStatus !== 'APPROVED' ? (
                <button
                  type="button"
                  onClick={() => {
                    setRiderApprovalStatus(rider.uid, 'APPROVED')
                      .then(() => notify(`${rider.name} approved / activated live!`, 'success'))
                      .catch(() => notify('Update failed', 'error'));
                  }}
                  className="dg-admin-btn-primary inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  {rider.approvalStatus === 'BLOCKED' ? 'Unblock' : 'Approve Live'}
                </button>
              ) : rider.isOnline ? (
                <button
                  type="button"
                  onClick={() => {
                    pauseRiderOffline(rider.uid)
                      .then(() => notify(`${rider.name} paused (taken offline).`, 'info'))
                      .catch(() => notify('Update failed', 'error'));
                  }}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-300 cursor-pointer"
                >
                  <PauseCircle className="h-3.5 w-3.5" /> Pause
                </button>
              ) : (
                <span className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-slate-100 px-3 text-xs font-bold text-slate-500 dark:bg-white/5 dark:text-slate-400">
                  Offline
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {rider.approvalStatus !== 'BLOCKED' && rider.approvalStatus !== 'REJECTED' && (
                <button
                  type="button"
                  onClick={() =>
                    onRequestConfirm({
                      title:
                        rider.approvalStatus === 'PENDING_KYC'
                          ? `Reject ${rider.name}?`
                          : `Block ${rider.name}?`,
                      message:
                        rider.approvalStatus === 'PENDING_KYC'
                          ? 'Rider ko turant "KYC Rejected" notice milega.'
                          : 'Rider ke screen par turant "Account Blocked by Admin" ka message dikhega aur ID offline ho jayegi.',
                      confirmLabel:
                        rider.approvalStatus === 'PENDING_KYC' ? 'Reject KYC' : 'Block Rider',
                      tone: 'warn',
                      onConfirm: async () => {
                        await setRiderApprovalStatus(
                          rider.uid,
                          rider.approvalStatus === 'PENDING_KYC' ? 'REJECTED' : 'BLOCKED'
                        );
                        notify(`${rider.name} updated — notice sent live.`, 'info');
                      },
                    })
                  }
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/35 dark:bg-rose-950/40 dark:text-rose-300 cursor-pointer"
                >
                  <Ban className="h-3.5 w-3.5" />
                  {rider.approvalStatus === 'PENDING_KYC' ? 'Reject' : 'Block'}
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onRequestConfirm({
                    title: `Remove ${rider.name}?`,
                    message:
                      'Yeh Rider aur uska KYC permanent delete ho jayega. Rider ke screen par turant "Account Removed by Admin" ka notice aa jayega.',
                    confirmLabel: 'Remove Forever',
                    tone: 'danger',
                    onConfirm: async () => {
                      await removeRiderAndKyc(rider.uid);
                      notify(`${rider.name} removed — notice sent live.`, 'info');
                      onClose();
                    },
                  })
                }
                className="dg-rose-cta inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold text-white cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </button>
            </div>
          </div>
        </>
      );
    }

    if (target.kind === 'shop') {
      const shop = target.data;
      const kyc = shopKycMap[shop.id];
      const lastActive = getLastActiveInfo(shop.updatedAt || kyc?.updatedAt || shop.createdAt);
      const shopOrders = orders.filter((o) => o.shopId === shop.id && o.status === 'DELIVERED');
      const totalRev = shopOrders.reduce((s, o) => s + o.subtotal, 0);
      const avatar = sanitizeUrl(kyc?.profilePhotoUrl || shop.image);
      const phone = kyc?.phone || '';
      const photos = [
        { label: 'Owner Selfie', url: kyc?.profilePhotoUrl },
        { label: 'Banner', url: kyc?.bannerPhotoUrl || shop.image },
        { label: 'Aadhaar', url: kyc?.aadhaarPhotoUrl },
        { label: 'PAN Card', url: kyc?.panPhotoUrl },
        { label: 'License', url: kyc?.shopLicensePhotoUrl || kyc?.cardImageUrl },
        { label: 'Drug Lic.', url: kyc?.drugLicensePhotoUrl },
        { label: 'FSSAI', url: kyc?.fssaiPhotoUrl },
      ].filter((p) => sanitizeUrl(p.url));

      const shopLoc = inferFullLocation({
        state: shop.state,
        district: shop.district,
        city: shop.city,
        village: shop.village,
        address: shop.address,
        landmark: shop.landmark,
        lat: shop.lat,
        lng: shop.lng,
      });

      return (
        <>
          <div className="flex flex-col items-center text-center pt-2 pb-5">
            {avatar ? (
              <button
                type="button"
                onClick={() => onOpenLightbox(avatar, `${shop.name} · Photo`)}
                className="h-24 w-24 overflow-hidden rounded-full ring-4 ring-[var(--dg-accent-soft)] cursor-pointer"
              >
                <img
                  src={avatar}
                  alt={shop.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </button>
            ) : (
              <div
                className={`flex h-24 w-24 items-center justify-center rounded-full text-2xl font-extrabold ring-4 ring-[var(--dg-accent-soft)] ${getAvatarTone(shop.id)}`}
              >
                {getInitials(shop.name)}
              </div>
            )}
            <h2 className="mt-3.5 text-xl font-extrabold text-slate-900 dark:text-white">
              {shop.name}
            </h2>
            <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Store className="h-3.5 w-3.5" />
              {shop.shopCategory || shop.category} · Partner Shop
            </p>
            {renderIdBadge(shop.idCode, 'shop')}
            <span
              className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
                shop.approvalStatus === 'APPROVED' && shop.isOpen
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : shop.approvalStatus === 'PENDING_KYC' || shop.approvalStatus === 'PAUSED'
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                    : shop.approvalStatus === 'REJECTED'
                      ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                      : 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300'
              }`}
            >
              {shop.approvalStatus === 'APPROVED'
                ? shop.isOpen
                  ? 'Approved · Open'
                  : 'Approved · Closed'
                : shop.approvalStatus === 'PENDING_KYC'
                  ? 'Pending KYC'
                  : shop.approvalStatus}
            </span>
            <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
              <Calendar className="h-3 w-3 text-slate-500 dark:text-slate-400" />
              Joined on: {formatJoinedDate(shop.joinedAt || shop.createdAt || shop.registeredAt || kyc?.createdAt)}
            </span>
            <div className="mt-3">
              <ShopQrBadge
                shopIdOrCode={getDisplayIdCode(shop.idCode, 'shop')}
                ownerUid={shop.ownerUid || shop.id}
              />
            </div>
            <button
              type="button"
              onClick={() =>
                setIdCardTarget({
                  kind: 'shop',
                  shop,
                  kyc,
                })
              }
              className="mt-3 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0f172a] to-[#334155] px-4 text-xs font-extrabold text-white shadow-sm hover:brightness-110 active:scale-[0.98] transition cursor-pointer"
            >
              <IdCard className="h-4 w-4 text-orange-300" /> View ID Card
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 text-center dark:border-white/5 dark:bg-white/[0.03]">
            <div>
              <p className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                {shopOrders.length}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Orders</p>
            </div>
            <div>
              <p className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums font-mono">
                {formatINR(totalRev)}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Revenue
              </p>
            </div>
            <div>
              <p className="text-xs font-extrabold text-slate-900 dark:text-white leading-6 tabular-nums truncate">
                {lastActive.label}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Last Login
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-2.5">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
              Shop &amp; KYC Details
            </h3>
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100 dark:divide-white/5 dark:border-white/5">
              {kyc?.ownerName && (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Owner</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {kyc.ownerName}
                  </span>
                </div>
              )}
              {phone && (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <span className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400">
                    <Phone className="h-3.5 w-3.5" /> Phone
                  </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {phone}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Merchant UPI</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white truncate max-w-[180px]">
                  {shop.upiId || 'Not set'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                <span className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <MapPin className="h-3.5 w-3.5" /> Location
                </span>
                <span className="font-semibold text-slate-900 dark:text-white text-right">
                  {shopLoc.village}, {shopLoc.city}
                  <span className="block text-[11px] font-medium text-slate-400">
                    {shopLoc.district} · {shopLoc.state}
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Address</span>
                <span className="font-medium text-slate-900 dark:text-white text-right max-w-[190px]">
                  {shop.address}
                </span>
              </div>
              {kyc?.aadhaarNumber && (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Aadhaar</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {kyc.aadhaarNumber}
                  </span>
                </div>
              )}
              {kyc?.panNumber && (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">PAN</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {kyc.panNumber}
                  </span>
                </div>
              )}
              {kyc?.fssaiNumber && (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">FSSAI</span>
                  <span className="font-mono font-bold text-amber-700 dark:text-amber-300">
                    {kyc.fssaiNumber}
                  </span>
                </div>
              )}
              {kyc?.drugLicenseNumber && (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Drug Lic.</span>
                  <span className="font-mono font-bold text-rose-700 dark:text-rose-300">
                    {kyc.drugLicenseNumber}
                  </span>
                </div>
              )}
            </div>
          </div>

          {photos.length > 0 && (
            <div className="mt-5 space-y-2.5">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 dg-admin-accent-text" />
                Verification Documents
              </h3>
              <div className="grid grid-cols-3 gap-2">
                {photos.map((p) => {
                  const safeSrc = sanitizeUrl(p.url);
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => onOpenLightbox(safeSrc, `${shop.name} · ${p.label}`)}
                      className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-left transition hover:border-[var(--dg-accent)] dark:border-white/10 dark:bg-white/5 cursor-pointer"
                    >
                      <img
                        src={safeSrc}
                        alt={p.label}
                        referrerPolicy="no-referrer"
                        className="h-16 w-full object-cover"
                      />
                      <span className="block truncate px-2 py-1 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                        {p.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-6 space-y-2 border-t border-slate-100 pt-4 dark:border-white/10">
            <div className="grid grid-cols-2 gap-2">
              {phone ? (
                <a
                  href={`tel:${phone}`}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-800 transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-white"
                >
                  <Phone className="h-3.5 w-3.5" /> Call Shop
                </a>
              ) : (
                <span className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-100 text-xs font-semibold text-slate-400 dark:border-white/5">
                  No Phone
                </span>
              )}
              {shop.approvalStatus !== 'APPROVED' ? (
                <button
                  type="button"
                  onClick={() => {
                    setShopApprovalStatus(shop.id, 'APPROVED')
                      .then(() => notify(`${shop.name} approved / activated live!`, 'success'))
                      .catch(() => notify('Update failed', 'error'));
                  }}
                  className="dg-admin-btn-primary inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  {shop.approvalStatus === 'PAUSED' ? 'Resume Live' : 'Approve Live'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setShopApprovalStatus(shop.id, 'PAUSED')
                      .then(() => notify(`${shop.name} paused — shopkeeper notified live.`, 'info'))
                      .catch(() => notify('Update failed', 'error'));
                  }}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-300 cursor-pointer"
                >
                  <PauseCircle className="h-3.5 w-3.5" /> Pause
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {shop.approvalStatus !== 'REJECTED' && (
                <button
                  type="button"
                  onClick={() =>
                    onRequestConfirm({
                      title: `Block / Reject ${shop.name}?`,
                      message:
                        'Shopkeeper ke screen par turant "Shop Blocked / KYC Rejected" ka notice dikhega aur dukaan offline ho jayegi.',
                      confirmLabel: 'Block Shop',
                      tone: 'warn',
                      onConfirm: async () => {
                        await setShopApprovalStatus(shop.id, 'REJECTED');
                        notify(`${shop.name} blocked — notice sent live.`, 'info');
                      },
                    })
                  }
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/35 dark:bg-rose-950/40 dark:text-rose-300 cursor-pointer"
                >
                  <Ban className="h-3.5 w-3.5" />
                  {shop.approvalStatus === 'PENDING_KYC' ? 'Reject' : 'Block'}
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onRequestConfirm({
                    title: `Remove ${shop.name}?`,
                    message:
                      'Yeh shop aur uska KYC permanent delete ho jayega. Shopkeeper ke screen par turant "Account Removed by Admin" ka notice aa jayega.',
                    confirmLabel: 'Remove Forever',
                    tone: 'danger',
                    onConfirm: async () => {
                      await removeShopAndKyc(shop.id);
                      notify(`${shop.name} removed — notice sent live.`, 'info');
                      onClose();
                    },
                  })
                }
                className="dg-rose-cta inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold text-white cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </button>
            </div>
          </div>
        </>
      );
    }

    // Customer profile drawer
    const cust = target.data;
    const custOrders = orders.filter((o) => o.customerId === cust.uid);
    const activeOrders = custOrders.filter(
      (o) =>
        o.status === 'PLACED' ||
        o.status === 'ACCEPTED' ||
        o.status === 'RIDER_ASSIGNED' ||
        o.status === 'PICKED_UP' ||
        o.status === 'RETURNING_TO_SHOP'
    );
    const totalSpent = custOrders
      .filter((o) => o.status !== 'REJECTED' && o.status !== 'CANCELLED_BY_CUSTOMER')
      .reduce((s, o) => s + o.totalAmount, 0);
    const lastActive = getLastActiveInfo(cust.updatedAt || cust.createdAt);
    const avatar = sanitizeUrl(cust.photoUrl);
    const custLoc = inferFullLocation({
      state: cust.state,
      district: cust.district,
      city: cust.city,
      village: cust.village,
      address: cust.address,
      landmark: cust.landmark,
      lat: cust.lat,
      lng: cust.lng,
    });

    return (
      <>
        <div className="flex flex-col items-center text-center pt-2 pb-5">
          {avatar ? (
            <button
              type="button"
              onClick={() => onOpenLightbox(avatar, `${cust.name || 'Customer'} · Photo`)}
              className="h-24 w-24 overflow-hidden rounded-full ring-4 ring-[var(--dg-accent-soft)] cursor-pointer"
            >
              <img
                src={avatar}
                alt={cust.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </button>
          ) : (
            <div
              className={`flex h-24 w-24 items-center justify-center rounded-full text-2xl font-extrabold ring-4 ring-[var(--dg-accent-soft)] ${getAvatarTone(cust.uid)}`}
            >
              {getInitials(cust.name || 'Customer')}
            </div>
          )}
          <h2 className="mt-3.5 text-xl font-extrabold text-slate-900 dark:text-white">
            {cust.name || 'DukanGo Customer'}
          </h2>
          <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <User className="h-3.5 w-3.5" />
            Customer Account
          </p>
          {renderIdBadge(cust.idCode, 'customer')}
          <span
            className={`mt-2.5 inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold ${
              activeOrders.length > 0
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300'
            }`}
          >
            {activeOrders.length > 0
              ? `${activeOrders.length} Active Order`
              : custOrders.length > 0
                ? 'Ordered Before'
                : 'New User'}
          </span>
          <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
            <Calendar className="h-3 w-3 text-slate-500 dark:text-slate-400" />
            Joined on: {formatJoinedDate(cust.joinedAt || cust.createdAt || cust.registeredAt)}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 text-center dark:border-white/5 dark:bg-white/[0.03]">
          <div>
            <p className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
              {custOrders.length}
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Orders</p>
          </div>
          <div>
            <p className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums font-mono">
              {formatINR(totalSpent)}
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Spent</p>
          </div>
          <div>
            <p className="text-xs font-extrabold text-slate-900 dark:text-white leading-6 tabular-nums truncate">
              {lastActive.label}
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Last Active
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-2.5">
          <h3 className="text-xs font-bold text-slate-900 dark:text-white">Contact Info</h3>
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100 dark:divide-white/5 dark:border-white/5">
            {cust.phone && (
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                <span className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <Phone className="h-3.5 w-3.5" /> Phone
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {cust.phone}
                </span>
              </div>
            )}
            {cust.email && (
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                <span className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <Mail className="h-3.5 w-3.5" /> Email
                </span>
                <span className="truncate font-semibold text-slate-900 dark:text-white max-w-[200px]">
                  {cust.email}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
              <span className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400">
                <MapPin className="h-3.5 w-3.5" /> Location
              </span>
              <span className="font-semibold text-slate-900 dark:text-white text-right">
                {custLoc.village}, {custLoc.city}
                <span className="block text-[11px] font-medium text-slate-400">
                  {custLoc.district} · {custLoc.state}
                </span>
              </span>
            </div>
            {cust.address && (
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Address</span>
                <span className="font-medium text-slate-900 dark:text-white text-right max-w-[195px]">
                  {cust.address}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
              <span className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400">
                <Clock className="h-3.5 w-3.5" /> Last Login
              </span>
              <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                {lastActive.label}
                {lastActive.shortDate ? ` · ${lastActive.shortDate}` : ''}
              </span>
            </div>
          </div>
        </div>

        {custOrders.length > 0 && (
          <div className="mt-5 space-y-2">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">Recent Orders</h3>
            <div className="space-y-1.5">
              {custOrders.slice(0, 4).map((o) => (
                <div
                  key={o.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-xs dark:border-white/5"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">
                      #{o.orderNumber} · {o.shopName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{o.status}</p>
                  </div>
                  <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatINR(o.totalAmount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 flex gap-2 border-t border-slate-100 pt-4 dark:border-white/10">
          {cust.phone && (
            <a
              href={`tel:${cust.phone}`}
              className="flex-1 inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-white"
            >
              <Phone className="h-3.5 w-3.5" /> Call Customer
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex-1 dg-admin-btn-primary inline-flex min-h-[42px] items-center justify-center rounded-xl px-3 text-xs font-bold cursor-pointer"
          >
            Done
          </button>
        </div>
      </>
    );
  })();

  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      <AnimatePresence>
        {target && (
          <div
            key="admin-profile-drawer-root"
            className="fixed inset-0 z-[120] flex justify-end"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={onClose}
              className="absolute inset-0 bg-slate-950/35 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="relative z-10 flex h-full w-full max-w-[390px] flex-col bg-white p-5 sm:p-6 shadow-2xl dark:bg-[#131c18] overflow-y-auto pt-safe pb-safe"
            >
              <div className="flex items-center justify-between pb-2">
                <span className="text-xs font-bold text-slate-400 dark:text-slate-500">
                  Profile Details
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close profile drawer"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {content}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
      {Boolean(idCardTarget) && (
        <Suspense fallback={null}>
          <DigitalIdCardModal
            open={Boolean(idCardTarget)}
            target={idCardTarget}
            onClose={() => setIdCardTarget(null)}
          />
        </Suspense>
      )}
    </>,
    document.body
  );
};
