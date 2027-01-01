import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { auth, db, registerSystemErrorReporter } from '../firebase/config';
import { SystemErrorAppName, SystemErrorSource } from '../types/firebase';

export interface ReportSystemErrorInput {
  appName?: SystemErrorAppName;
  errorMessage: string;
  stackSummary?: string;
  screenRoute?: string;
  source?: SystemErrorSource;
  path?: string | null;
}

const VALID_APPS = new Set<SystemErrorAppName>([
  'dukango-customer',
  'dukango-partner',
  'dukango-rider',
  'dukango-admin',
]);

let activeAppName: SystemErrorAppName = 'dukango-customer';
let isLoggingError = false;

const recentSignatures = new Map<string, number>();
const writeTimestamps: number[] = [];
const DEDUPE_WINDOW_MS = 60_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_WRITES_PER_MINUTE = 10;

function sanitizeSensitiveText(input: string): string {
  return input
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\bAIza[0-9A-Za-z\-_]{20,}\b/g, '[REDACTED_KEY]')
    .replace(/\brzp_(live|test)_[0-9A-Za-z]{8,}\b/g, '[REDACTED_RZP_KEY]')
    .replace(/\bsk_(live|test)_[0-9A-Za-z]{12,}\b/g, '[REDACTED_SECRET]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[REDACTED_JWT]')
    .replace(/\b(password|passwd|secret|key_secret|token)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]')
    .replace(/\b\d{11,18}\b/g, '[REDACTED_NUMBER]');
}

function truncate(value: unknown, maxLen: number): string {
  const str = typeof value === 'string' ? value : value instanceof Error ? value.message : String(value ?? '');
  return sanitizeSensitiveText(str.replace(/\s+/g, ' ').trim()).slice(0, maxLen);
}

function getDeviceInfo(): string {
  if (typeof navigator === 'undefined') return 'unknown';
  const ua = (navigator.userAgent || '').trim();
  const platform = (navigator.platform || '').trim();
  const combined = platform ? `${platform} · ${ua}` : ua;
  return combined.slice(0, 240) || 'unknown';
}

function getViewportSize(): string {
  if (typeof window === 'undefined') return '0x0';
  return `${Math.round(window.innerWidth || 0)}x${Math.round(window.innerHeight || 0)}`.slice(0, 40);
}

function getScreenRoute(): string {
  if (typeof window === 'undefined') return '/';
  return `${window.location.pathname || '/'}${window.location.hash || ''}`.slice(0, 240);
}

function shouldIgnoreNoise(message: string, path?: string | null): boolean {
  const lower = message.toLowerCase();
  if (!lower) return true;
  if (lower.includes('system_errors')) return true;
  if (path && path.toLowerCase().includes('system_errors')) return true;
  if (lower.includes('resizeobserver loop')) return true;
  if (lower.includes('websocket') && lower.includes('hmr')) return true;
  if (lower.includes('vite') && lower.includes('websocket')) return true;
  if (lower === 'script error.') return true;
  if (lower.includes('non-error promise rejection captured with value: undefined')) return true;
  return false;
}

function canWriteNow(signature: string): boolean {
  const now = Date.now();
  // Prune old rate-limit timestamps
  while (writeTimestamps.length > 0 && now - writeTimestamps[0] > RATE_LIMIT_WINDOW_MS) {
    writeTimestamps.shift();
  }
  if (writeTimestamps.length >= MAX_WRITES_PER_MINUTE) {
    return false;
  }
  // Prune old dedupe entries
  if (recentSignatures.size > 80) {
    for (const [k, ts] of recentSignatures) {
      if (now - ts > DEDUPE_WINDOW_MS) recentSignatures.delete(k);
    }
  }
  const prev = recentSignatures.get(signature);
  if (prev && now - prev < DEDUPE_WINDOW_MS) {
    return false;
  }
  recentSignatures.set(signature, now);
  writeTimestamps.push(now);
  return true;
}

export function setActiveErrorAppName(appName: SystemErrorAppName): void {
  if (VALID_APPS.has(appName)) {
    activeAppName = appName;
  }
}

export function mapPortalToAppName(portal: string): SystemErrorAppName {
  if (portal === 'shopkeeper' || portal === 'partner') return 'dukango-partner';
  if (portal === 'rider') return 'dukango-rider';
  if (portal === 'admin') return 'dukango-admin';
  return 'dukango-customer';
}

/**
 * Logs runtime crashes, API/payment failures, and Firestore permission errors
 * to the live `system_errors` collection with strict anti-loop throttling.
 */
export async function reportSystemError(input: ReportSystemErrorInput): Promise<void> {
  if (typeof window === 'undefined' || isLoggingError) return;
  const message = truncate(input.errorMessage, 500);
  if (shouldIgnoreNoise(message, input.path)) return;

  const appName: SystemErrorAppName =
    input.appName && VALID_APPS.has(input.appName) ? input.appName : activeAppName;
  const screenRoute = truncate(input.screenRoute || getScreenRoute(), 200) || '/';
  const signature = `${appName}|${screenRoute}|${message.slice(0, 160)}`;
  if (!canWriteNow(signature)) return;

  const source: SystemErrorSource = input.source || 'onerror';
  const rawStack = truncate(input.stackSummary || '', 1450);
  const stackSummary = truncate(
    rawStack ? `[${source}] ${rawStack}` : `[${source}]`,
    1500
  );
  const deviceInfo = getDeviceInfo();
  const viewportSize = getViewportSize();
  const signedInUid = auth.currentUser?.uid ? auth.currentUser.uid.slice(0, 128) : undefined;

  isLoggingError = true;
  try {
    await addDoc(collection(db, 'system_errors'), {
      appName,
      errorMessage: message,
      stackSummary,
      screenRoute,
      deviceInfo,
      viewportSize,
      ...(signedInUid ? { userId: signedInUid } : {}),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Never throw or recursively log from the error logger itself
  } finally {
    isLoggingError = false;
  }
}

// Wire Firestore centralized error reporter without circular imports
registerSystemErrorReporter((errInfo) => {
  void reportSystemError({
    errorMessage: `[${errInfo.operationType}] ${errInfo.path || 'unknown'}: ${errInfo.error}`,
    stackSummary: `Firestore ${errInfo.operationType} on ${errInfo.path || 'unknown'} (uid: ${errInfo.authInfo?.userId || 'anon'})`,
    source: 'firestore',
    path: errInfo.path,
  });
});

/**
 * Registers global `error` and `unhandledrejection` listeners for the active app.
 */
export function installGlobalErrorListeners(appName: SystemErrorAppName): () => void {
  setActiveErrorAppName(appName);
  if (typeof window === 'undefined') return () => {};

  const onWindowError = (event: ErrorEvent) => {
    const err = event.error;
    const message = event.message || (err instanceof Error ? err.message : 'Uncaught runtime error');
    const stack =
      err instanceof Error && err.stack
        ? err.stack
        : event.filename
          ? `${event.filename}:${event.lineno || 0}:${event.colno || 0}`
          : '';
    void reportSystemError({
      appName,
      errorMessage: message,
      stackSummary: stack,
      source: 'onerror',
    });
  };

  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : reason && typeof reason === 'object' && 'message' in reason
            ? String((reason as { message?: unknown }).message || 'Unhandled promise rejection')
            : String(reason ?? 'Unhandled promise rejection');
    const stack = reason instanceof Error && reason.stack ? reason.stack : '';
    void reportSystemError({
      appName,
      errorMessage: message,
      stackSummary: stack,
      source: 'unhandledrejection',
    });
  };

  window.addEventListener('error', onWindowError);
  window.addEventListener('unhandledrejection', onUnhandledRejection);

  return () => {
    window.removeEventListener('error', onWindowError);
    window.removeEventListener('unhandledrejection', onUnhandledRejection);
  };
}

/**
 * Safe self-recovery helper: clears sessionStorage, caches API entries,
 * unregisters service workers, and reloads the current screen.
 */
export async function reloadAndResetCache(): Promise<void> {
  try {
    window.sessionStorage.clear();
  } catch {
    // Ignore storage restrictions
  }
  try {
    if ('caches' in window && window.caches?.keys) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }
  } catch {
    // Ignore Cache API restrictions
  }
  try {
    if ('serviceWorker' in navigator && navigator.serviceWorker?.getRegistrations) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((reg) => reg.unregister()));
    }
  } catch {
    // Ignore SW restrictions
  }
  window.location.reload();
}

let sharedAudioCtx: AudioContext | null = null;

/**
 * Plays a gentle two-tone chime for NEW critical system errors in Admin.
 * Silently no-ops if autoplay is blocked or Web Audio is unavailable.
 */
export function playErrorAlertChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtor();
    }
    const ctx = sharedAudioCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.09, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };
    playTone(587.33, now, 0.22); // D5
    playTone(783.99, now + 0.14, 0.28); // G5
  } catch {
    // Ignore autoplay/Web Audio errors silently
  }
}
