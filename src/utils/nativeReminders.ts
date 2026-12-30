import {
  FunnyMessageItem,
  NOTIFY_SLOT_SCHEDULE,
  NotifyPortal,
  NotifySlot,
  personalizeFunnyMessage,
  pickDailyFunnyMessage,
} from '../config/funnyNotifications';

export interface ScheduledReminderEntry {
  id: number;
  triggerAtMs: number;
  slot: NotifySlot;
  title: string;
  body: string;
}

export interface NativeRemindersBridge {
  isAvailable?: () => boolean;
  hasNotificationPermission?: () => boolean;
  requestNotificationPermission?: () => void;
  syncSchedule?: (jsonPayload: string) => boolean;
  cancelAll?: () => void;
  sendTestNotification?: (title: string, body: string) => void;
}

export function getNativeRemindersBridge(): NativeRemindersBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { DukanGoReminders?: NativeRemindersBridge })
    .DukanGoReminders;
  if (!bridge || typeof bridge.syncSchedule !== 'function') return null;
  try {
    if (typeof bridge.isAvailable === 'function' && !bridge.isAvailable()) {
      return null;
    }
  } catch {
    return null;
  }
  return bridge;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function computeIstSlotUtcMs(
  year: number,
  monthZeroBased: number,
  dayOfMonth: number,
  slot: NotifySlot
): number {
  const sched = NOTIFY_SLOT_SCHEDULE[slot];
  const hoursIst = Math.floor(sched.startMinutesIst / 60);
  const minutesIst = sched.startMinutesIst % 60;
  // Convert IST wall-clock time to exact UTC epoch milliseconds
  return Date.UTC(year, monthZeroBased, dayOfMonth, hoursIst, minutesIst, 0, 0) - IST_OFFSET_MS;
}

/**
 * Generates a rolling multi-day queue of exact 9:30 AM IST and 5:30 PM IST
 * reminders pre-personalized with the user's real profile first name.
 * Quiet hours (night) are completely excluded by construction.
 */
export function buildUpcomingSchedulePayload(
  portal: NotifyPortal,
  profileName: string,
  daysAhead = 14,
  now: Date = new Date()
): ScheduledReminderEntry[] {
  const nowMs = now.getTime();
  const istNow = new Date(nowMs + IST_OFFSET_MS);
  const baseYear = istNow.getUTCFullYear();
  const baseMonth = istNow.getUTCMonth();
  const baseDay = istNow.getUTCDate();

  const entries: ScheduledReminderEntry[] = [];
  let idSeq = portal === 'customer' ? 1000 : portal === 'shopkeeper' ? 2000 : 3000;

  for (let offset = 0; offset < daysAhead; offset += 1) {
    const targetIst = new Date(Date.UTC(baseYear, baseMonth, baseDay + offset));
    const y = targetIst.getUTCFullYear();
    const m = targetIst.getUTCMonth();
    const d = targetIst.getUTCDate();
    const startOfYearUtc = Date.UTC(y, 0, 1);
    const dayOfYear = Math.floor((targetIst.getTime() - startOfYearUtc) / 86400000) + 1;

    (['morning', 'evening'] as NotifySlot[]).forEach((slot) => {
      const triggerAtMs = computeIstSlotUtcMs(y, m, d, slot);
      // Skip slots that already passed (keep 30s safety buffer)
      if (triggerAtMs <= nowMs + 30_000) return;

      const raw: FunnyMessageItem = pickDailyFunnyMessage(portal, slot, dayOfYear);
      const personalized = personalizeFunnyMessage(raw, profileName);
      idSeq += 1;

      entries.push({
        id: idSeq,
        triggerAtMs,
        slot,
        title: personalized.title,
        body: personalized.body,
      });
    });
  }

  return entries.sort((a, b) => a.triggerAtMs - b.triggerAtMs);
}

/**
 * Syncs the personalized 14-day schedule directly into Android AlarmManager
 * via the native DukanGoReminders bridge. Returns true if synced natively.
 */
export function syncNativeDailyReminders(
  portal: NotifyPortal,
  profileName: string,
  muted: boolean
): boolean {
  const bridge = getNativeRemindersBridge();
  if (!bridge) return false;

  try {
    if (muted) {
      bridge.cancelAll?.();
      return true;
    }
    const entries = buildUpcomingSchedulePayload(portal, profileName, 14);
    const payload = JSON.stringify({
      portal,
      updatedAtMs: Date.now(),
      entries,
    });
    return Boolean(bridge.syncSchedule?.(payload));
  } catch {
    return false;
  }
}

export function requestNativeNotificationPermission(): boolean {
  const bridge = getNativeRemindersBridge();
  if (!bridge || typeof bridge.requestNotificationPermission !== 'function') {
    return false;
  }
  try {
    bridge.requestNotificationPermission();
    return true;
  } catch {
    return false;
  }
}

export function hasNativeNotificationPermission(): boolean | null {
  const bridge = getNativeRemindersBridge();
  if (!bridge || typeof bridge.hasNotificationPermission !== 'function') {
    return null;
  }
  try {
    return Boolean(bridge.hasNotificationPermission());
  } catch {
    return null;
  }
}

export function sendNativeTestNotification(title: string, body: string): boolean {
  const bridge = getNativeRemindersBridge();
  if (!bridge || typeof bridge.sendTestNotification !== 'function') {
    return false;
  }
  try {
    bridge.sendTestNotification(title, body);
    return true;
  } catch {
    return false;
  }
}
