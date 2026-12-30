import React, { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { Bell, BellOff, Sparkles, X } from 'lucide-react';
import {
  FunnyMessageItem,
  getIstSnapshot,
  NOTIFY_SLOT_SCHEDULE,
  NotifyPortal,
  personalizeFunnyMessage,
  pickDailyFunnyMessage,
} from '../config/funnyNotifications';
import { useAuth } from '../firebase/AuthContext';
import { db } from '../firebase/config';
import { UserRole } from '../types/domain';
import { sendLocalNotification } from '../utils/format';
import {
  getNativeRemindersBridge,
  hasNativeNotificationPermission,
  requestNativeNotificationPermission,
  sendNativeTestNotification,
  syncNativeDailyReminders,
} from '../utils/nativeReminders';

interface DailyFunnyBannerProps {
  portal: UserRole;
}

const MUTE_KEY_PREFIX = 'dukango_daily_notify_muted_';
const SEEN_KEY_PREFIX = 'dukango_daily_notify_seen_';
const PERM_ASKED_KEY_PREFIX = 'dukango_native_perm_asked_';

function isNotifyPortal(role: UserRole): role is NotifyPortal {
  return role === 'customer' || role === 'shopkeeper' || role === 'rider';
}

function getIsMuted(portal: NotifyPortal): boolean {
  try {
    return localStorage.getItem(`${MUTE_KEY_PREFIX}${portal}`) === '1';
  } catch {
    return false;
  }
}

function getSeenKey(portal: NotifyPortal, dateKey: string, slot: string): string {
  return `${SEEN_KEY_PREFIX}${portal}_${dateKey}_${slot}`;
}

function hasSeenSlot(portal: NotifyPortal, dateKey: string, slot: string): boolean {
  try {
    return localStorage.getItem(getSeenKey(portal, dateKey, slot)) === '1';
  } catch {
    return true;
  }
}

function markSlotSeen(portal: NotifyPortal, dateKey: string, slot: string): void {
  try {
    localStorage.setItem(getSeenKey(portal, dateKey, slot), '1');
  } catch {
    // Ignore storage quota errors
  }
}

async function fetchProfileDisplayName(
  portal: NotifyPortal,
  uid: string,
  fallbackDisplayName: string | null | undefined
): Promise<string> {
  try {
    if (portal === 'customer') {
      const snap = await getDoc(doc(db, 'customers', uid));
      const data = snap.exists() ? (snap.data() as { name?: string }) : null;
      if (data?.name?.trim()) return data.name.trim();
    } else if (portal === 'shopkeeper') {
      const kycSnap = await getDoc(doc(db, 'shopKyc', uid));
      const kycData = kycSnap.exists() ? (kycSnap.data() as { ownerName?: string }) : null;
      if (kycData?.ownerName?.trim()) return kycData.ownerName.trim();
      const shopSnap = await getDoc(doc(db, 'shops', uid));
      const shopData = shopSnap.exists() ? (shopSnap.data() as { name?: string }) : null;
      if (shopData?.name?.trim()) return shopData.name.trim();
    } else if (portal === 'rider') {
      const snap = await getDoc(doc(db, 'riders', uid));
      const data = snap.exists() ? (snap.data() as { name?: string }) : null;
      if (data?.name?.trim()) return data.name.trim();
    }
  } catch {
    // Fall back safely to Firebase Auth display name if offline or unavailable
  }
  return (fallbackDisplayName || '').trim();
}

export const DailyFunnyBanner: React.FC<DailyFunnyBannerProps> = ({ portal }) => {
  const { user, authReady } = useAuth();
  const [activeMsg, setActiveMsg] = useState<FunnyMessageItem | null>(null);
  const [muted, setMuted] = useState(false);
  const [hasNativeBridge] = useState(() => getNativeRemindersBridge() !== null);
  const [nativeGranted, setNativeGranted] = useState<boolean>(() => {
    const res = hasNativeNotificationPermission();
    return res === null ? false : res;
  });
  const [notifPermission, setNotifPermission] = useState<NotificationPermission>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission;
    }
    return 'denied';
  });

  // Listen for Android POST_NOTIFICATIONS runtime permission callback
  useEffect(() => {
    const onPermEvent = (evt: Event) => {
      const custom = evt as CustomEvent<{ granted?: boolean }>;
      setNativeGranted(Boolean(custom.detail?.granted));
    };
    window.addEventListener('dukango:notification-permission', onPermEvent);
    return () => window.removeEventListener('dukango:notification-permission', onPermEvent);
  }, []);

  useEffect(() => {
    if (!authReady || !isNotifyPortal(portal)) return;
    const isMutedNow = getIsMuted(portal);
    if (isMutedNow) {
      setMuted(true);
      syncNativeDailyReminders(portal, '', true);
      return;
    }

    let cancelled = false;

    const syncBackgroundAlarms = async () => {
      const profileName = user
        ? await fetchProfileDisplayName(portal, user.uid, user.displayName)
        : '';
      if (cancelled || getIsMuted(portal)) return;

      // 1. Always push a fresh 14-day personalized schedule to Android AlarmManager (works when app is closed!)
      const syncedNative = syncNativeDailyReminders(portal, profileName, false);
      if (syncedNative && hasNativeNotificationPermission() === false) {
        try {
          const askedKey = `${PERM_ASKED_KEY_PREFIX}${portal}`;
          if (localStorage.getItem(askedKey) !== '1') {
            localStorage.setItem(askedKey, '1');
            window.setTimeout(() => requestNativeNotificationPermission(), 1600);
          }
        } catch {
          // Ignore storage restrictions
        }
      }

      // 2. Also show tasteful in-app card if currently inside an active IST window (9:30 AM / 5:30 PM)
      const snap = getIstSnapshot();
      if (!snap.activeSlot) return; // Strict quiet hours / midday gap — zero spam
      if (hasSeenSlot(portal, snap.dateKey, snap.activeSlot)) return;

      const rawMsg = pickDailyFunnyMessage(portal, snap.activeSlot, snap.dayOfYear);
      const finalMsg = personalizeFunnyMessage(rawMsg, profileName);
      markSlotSeen(portal, snap.dateKey, snap.activeSlot);
      setActiveMsg(finalMsg);

      // Fire native browser/device notification on web/PWA if permitted
      if (!syncedNative) {
        sendLocalNotification(finalMsg.title, finalMsg.body);
      }
    };

    // Delay slightly on initial load so users settle onto the screen first
    const initTimer = window.setTimeout(() => void syncBackgroundAlarms(), 1400);
    // Re-check every 5 minutes in case the app stays open across 9:30 AM or 5:30 PM IST
    const interval = window.setInterval(() => void syncBackgroundAlarms(), 5 * 60 * 1000);

    return () => {
      cancelled = true;
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, [portal, authReady, user]);

  // Listen for live admin/self preview event
  useEffect(() => {
    const onPreview = (evt: Event) => {
      const custom = evt as CustomEvent<FunnyMessageItem>;
      if (custom.detail) {
        setActiveMsg(custom.detail);
        sendNativeTestNotification(custom.detail.title, custom.detail.body);
      }
    };
    window.addEventListener('dukango:preview-funny-notification', onPreview);
    return () => window.removeEventListener('dukango:preview-funny-notification', onPreview);
  }, []);

  if (!activeMsg || muted) return null;

  const slotMeta = NOTIFY_SLOT_SCHEDULE[activeMsg.slot];

  const handleDismiss = () => {
    setActiveMsg(null);
  };

  const handleMute = () => {
    if (isNotifyPortal(portal)) {
      try {
        localStorage.setItem(`${MUTE_KEY_PREFIX}${portal}`, '1');
      } catch {
        // Ignore storage errors
      }
      syncNativeDailyReminders(portal, '', true);
    }
    setMuted(true);
    setActiveMsg(null);
  };

  const handleEnableAlerts = async () => {
    if (hasNativeBridge) {
      requestNativeNotificationPermission();
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
      if (result === 'granted') {
        sendLocalNotification(activeMsg.title, activeMsg.body);
      }
    } catch {
      // Ignore permission prompt restrictions
    }
  };

  const showEnableButton = hasNativeBridge
    ? !nativeGranted
    : typeof window !== 'undefined' &&
      'Notification' in window &&
      notifPermission === 'default';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-3 right-3 bottom-[calc(5.2rem+env(safe-area-inset-bottom,0px))] z-[65] mx-auto max-w-md sm:left-auto sm:right-5 sm:bottom-6 sm:w-[390px]"
    >
      <div className="dg-slide-up overflow-hidden rounded-3xl border border-orange-200/90 bg-white/95 p-4 shadow-[0_18px_48px_rgba(15,23,42,0.18)] backdrop-blur-md dark:border-white/15 dark:bg-[#111b17]/95">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ff7a3d] to-[#ff5a1f] text-white shadow-md shadow-[#ff5a1f]/25">
            <Sparkles className="h-5 w-5" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-[11px] font-extrabold uppercase tracking-wider text-[#ff5a1f]">
                DukanGo · {slotMeta.timeLabel}
              </p>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Dismiss reminder"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-0.5 text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
              {activeMsg.title}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {activeMsg.body}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {showEnableButton && (
                <button
                  type="button"
                  onClick={() => void handleEnableAlerts()}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-xl bg-neutral-950 px-3 text-[11px] font-bold text-white transition hover:bg-neutral-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 cursor-pointer"
                >
                  <Bell className="h-3 w-3" />
                  <span>Enable Alerts</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleDismiss}
                className="inline-flex min-h-[32px] items-center justify-center rounded-xl border border-slate-200 px-3 text-[11px] font-bold text-slate-700 transition hover:bg-slate-50 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10 cursor-pointer"
              >
                Got it
              </button>
              <button
                type="button"
                onClick={handleMute}
                title="Mute daily reminders on this device"
                className="ml-auto inline-flex min-h-[32px] items-center gap-1 rounded-xl px-2 text-[11px] font-semibold text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200 cursor-pointer"
              >
                <BellOff className="h-3 w-3" />
                <span>Mute</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
