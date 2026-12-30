import React, { useEffect, useState } from 'react';
import { Bell, Camera, CheckCircle2, MapPin, MessageSquareText } from 'lucide-react';
import { DukanGoLogo } from '../DukanGoLogo';
import { PortalBrandKind } from './PhoneOtpLoginCard';

type PermStatus = 'prompt' | 'granted' | 'denied' | 'unsupported';

interface PermissionGateCardProps {
  portal: PortalBrandKind;
  onComplete: () => void;
}

export const PermissionGateCard: React.FC<PermissionGateCardProps> = ({ portal, onComplete }) => {
  const [notifStatus, setNotifStatus] = useState<PermStatus>('prompt');
  const [geoStatus, setGeoStatus] = useState<PermStatus>('prompt');
  const [camStatus, setCamStatus] = useState<PermStatus>('prompt');
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const p = Notification.permission;
      setNotifStatus(p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'prompt');
    } else {
      setNotifStatus('unsupported');
    }

    if (typeof navigator !== 'undefined' && !navigator.geolocation) {
      setGeoStatus('unsupported');
    }
    if (typeof navigator !== 'undefined' && !navigator.mediaDevices?.getUserMedia) {
      setCamStatus('unsupported');
    }
  }, []);

  const requestNotification = async () => {
    if (!('Notification' in window)) {
      setNotifStatus('unsupported');
      return;
    }
    setBusy('notif');
    try {
      const res = await Notification.requestPermission();
      setNotifStatus(res === 'granted' ? 'granted' : res === 'denied' ? 'denied' : 'prompt');
    } catch {
      setNotifStatus('denied');
    } finally {
      setBusy(null);
    }
  };

  const requestLocation = async () => {
    if (!navigator.geolocation) {
      setGeoStatus('unsupported');
      return;
    }
    setBusy('geo');
    await new Promise<void>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        () => {
          setGeoStatus('granted');
          resolve();
        },
        () => {
          setGeoStatus('denied');
          resolve();
        },
        { enableHighAccuracy: true, timeout: 7000 }
      );
    });
    setBusy(null);
  };

  const requestCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamStatus('unsupported');
      return;
    }
    setBusy('cam');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((t) => t.stop());
      setCamStatus('granted');
    } catch {
      setCamStatus('denied');
    } finally {
      setBusy(null);
    }
  };

  const handleAllowAll = async () => {
    setBusy('all');
    if (notifStatus === 'prompt') await requestNotification();
    if (geoStatus === 'prompt') await requestLocation();
    if (camStatus === 'prompt' && portal !== 'customer') await requestCamera();
    setBusy(null);
    onComplete();
  };

  const renderBadge = (st: PermStatus) => {
    if (st === 'granted') {
      return (
        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 shrink-0">
          <CheckCircle2 className="h-3.5 w-3.5" /> Allowed
        </span>
      );
    }
    if (st === 'denied') {
      return (
        <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 shrink-0">
          Blocked
        </span>
      );
    }
    if (st === 'unsupported') {
      return (
        <span className="rounded-lg bg-neutral-100 px-2.5 py-1 text-[11px] font-semibold text-neutral-500 shrink-0">
          Optional
        </span>
      );
    }
    return (
      <span className="rounded-lg bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-700 shrink-0">
        Tap to Allow
      </span>
    );
  };

  const roleSubtitle =
    portal === 'shopkeeper'
      ? 'Instant order alerts, shop GPS pin & live selfie/license camera access.'
      : portal === 'rider'
        ? 'Live pickup alerts, rider GPS tracking & KYC document/selfie camera.'
        : 'Real-time order updates, accurate Rewari delivery location & OTP verification.';

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-y-auto overflow-x-hidden [-webkit-overflow-scrolling:touch] bg-gradient-to-b from-[#f9f2e8]/70 via-neutral-50 to-white px-3.5 py-6 sm:px-4 sm:py-8 pt-safe pb-safe pl-safe pr-safe">
      <div className="dg-slide-up mx-auto my-auto w-full max-w-md rounded-3xl border border-neutral-200/80 bg-white/95 backdrop-blur-md p-5 sm:p-8 shadow-2xl shadow-neutral-950/5 space-y-5">
        <div className="flex items-center gap-3.5">
          <DukanGoLogo size="md" className="shrink-0" />
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold text-neutral-950 leading-tight">
              App Permissions
            </h1>
            <p className="mt-0.5 text-xs text-neutral-600 leading-snug">{roleSubtitle}</p>
          </div>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            onClick={() => void requestNotification()}
            disabled={busy !== null}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-3.5 text-left hover:border-neutral-950 cursor-pointer"
          >
            <div className="flex items-start gap-3 min-w-0">
              <Bell className="mt-0.5 h-5 w-5 shrink-0 text-orange-600" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-neutral-950">Notifications</p>
                <p className="text-xs text-neutral-600">
                  Instant alerts for orders, approvals &amp; OTP status.
                </p>
              </div>
            </div>
            {renderBadge(notifStatus)}
          </button>

          <button
            type="button"
            onClick={() => void requestLocation()}
            disabled={busy !== null}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-3.5 text-left hover:border-neutral-950 cursor-pointer"
          >
            <div className="flex items-start gap-3 min-w-0">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-neutral-950">Location (GPS)</p>
                <p className="text-xs text-neutral-600">
                  Nearest shops, rider distance &amp; live route tracking.
                </p>
              </div>
            </div>
            {renderBadge(geoStatus)}
          </button>

          <button
            type="button"
            onClick={() => void requestCamera()}
            disabled={busy !== null}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-3.5 text-left hover:border-neutral-950 cursor-pointer"
          >
            <div className="flex items-start gap-3 min-w-0">
              <Camera className="mt-0.5 h-5 w-5 shrink-0 text-neutral-900" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-neutral-950">Camera</p>
                <p className="text-xs text-neutral-600">
                  Capture selfie, shop banner &amp; Aadhaar / PAN / License photos.
                </p>
              </div>
            </div>
            {renderBadge(camStatus)}
          </button>

          <div className="flex items-start justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-3.5">
            <div className="flex items-start gap-3 min-w-0">
              <MessageSquareText className="mt-0.5 h-5 w-5 shrink-0 text-orange-600" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-neutral-950">SMS OTP Auto-Fill</p>
                <p className="text-xs text-neutral-600">
                  Ready to auto-detect your 6-digit login OTP on supported phones (manual entry always available).
                </p>
              </div>
            </div>
            <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 shrink-0">
              Ready
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleAllowAll()}
          disabled={busy !== null}
          className="min-h-[50px] w-full rounded-2xl bg-gradient-to-r from-[#ff7a3d] to-[#ff5a1f] px-5 text-sm font-bold text-white shadow-lg shadow-[#ff5a1f]/25 transition-all hover:brightness-105 active:scale-[0.97] disabled:from-neutral-300 disabled:to-neutral-300 disabled:shadow-none cursor-pointer"
        >
          {busy === 'all' ? 'Requesting Permissions...' : 'Allow & Continue to Mobile OTP'}
        </button>

        <button
          type="button"
          onClick={onComplete}
          className="w-full text-center text-xs font-semibold text-neutral-500 hover:text-neutral-900 cursor-pointer"
        >
          Skip for now
        </button>
      </div>
    </div>
  );
};
