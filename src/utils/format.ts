export function formatINR(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

export type TimeLike =
  | string
  | number
  | Date
  | { toDate: () => Date }
  | { seconds: number }
  | null
  | undefined;

export function toDateSafe(value: TimeLike): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'object') {
    if ('toDate' in value && typeof value.toDate === 'function') {
      const d = value.toDate();
      return Number.isNaN(d.getTime()) ? null : d;
    }
    if ('seconds' in value && typeof value.seconds === 'number') {
      const d = new Date(value.seconds * 1000);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  return null;
}

export function formatTime(value: TimeLike): string {
  const date = toDateSafe(value);
  if (!date) return '';
  try {
    return date.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
}

export function getLastActiveInfo(value: TimeLike): {
  label: string;
  shortDate: string;
  daysAgo: number | null;
  severity: 'fresh' | 'warn' | 'stale' | 'unknown';
} {
  const date = toDateSafe(value);
  if (!date) {
    return {
      label: 'No login recorded',
      shortDate: '',
      daysAgo: null,
      severity: 'unknown',
    };
  }
  const diffMs = Math.max(0, Date.now() - date.getTime());
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMs / 3600000);
  const daysAgo = Math.floor(diffMs / 86400000);

  let shortDate = '';
  try {
    shortDate = date.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
    });
  } catch {
    shortDate = '';
  }

  if (diffMin < 2) {
    return { label: 'Just now', shortDate, daysAgo: 0, severity: 'fresh' };
  }
  if (diffMin < 60) {
    return { label: `${diffMin} min ago`, shortDate, daysAgo: 0, severity: 'fresh' };
  }
  if (diffHr < 24) {
    return {
      label: `${diffHr} hr${diffHr > 1 ? 's' : ''} ago`,
      shortDate,
      daysAgo: 0,
      severity: 'fresh',
    };
  }
  if (daysAgo === 1) {
    return { label: '1 day ago', shortDate, daysAgo: 1, severity: 'fresh' };
  }
  return {
    label: `${daysAgo} days ago`,
    shortDate,
    daysAgo,
    severity: daysAgo >= 15 ? 'stale' : daysAgo >= 7 ? 'warn' : 'fresh',
  };
}

export function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(5)}° N, ${lng.toFixed(5)}° E`;
}

export function buildGoogleMapsDirectionsUrl(
  destLat: number,
  destLng: number,
  originLat?: number,
  originLng?: number
): string {
  const dest = `${destLat},${destLng}`;
  if (originLat !== undefined && originLng !== undefined) {
    return `https://www.google.com/maps/dir/?api=1&origin=${originLat},${originLng}&destination=${dest}&travelmode=two-wheeler`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=two-wheeler`;
}

export function generateOtp4(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function clampStr(value: string | undefined | null, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

export function sanitizeUrl(raw: string | undefined | null, fallback = '', maxLen = 100000): string {
  const value = String(raw ?? '').trim();
  if (!value) return fallback;
  if (value.startsWith('/src/assets/')) return value;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(value)) {
    return value.length <= maxLen ? value : fallback;
  }
  try {
    const parsed = new URL(value.slice(0, 500));
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 500);
    }
  } catch {
    return fallback;
  }
  return fallback;
}

export function normalizeIndianPhone(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+') && digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+${digits}`;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }
  return '';
}

export function compressImageToDataUrl(
  source: Blob | File | HTMLVideoElement,
  maxDimension = 640,
  quality = 0.56,
  maxChars = 72000
): Promise<string> {
  return new Promise((resolve, reject) => {
    const drawAndCompress = (
      drawable: CanvasImageSource,
      srcW: number,
      srcH: number
    ) => {
      try {
        const scale = Math.min(1, maxDimension / Math.max(srcW || 1, srcH || 1));
        const targetW = Math.max(120, Math.round(srcW * scale));
        const targetH = Math.max(120, Math.round(srcH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(drawable, 0, 0, targetW, targetH);

        let q = quality;
        let dataUrl = canvas.toDataURL('image/jpeg', q);
        while (dataUrl.length > maxChars && q > 0.25) {
          q -= 0.08;
          dataUrl = canvas.toDataURL('image/jpeg', q);
        }
        if (dataUrl.length > maxChars) {
          const shrink = document.createElement('canvas');
          shrink.width = Math.max(160, Math.round(targetW * 0.72));
          shrink.height = Math.max(160, Math.round(targetH * 0.72));
          const sctx = shrink.getContext('2d');
          if (sctx) {
            sctx.drawImage(canvas, 0, 0, shrink.width, shrink.height);
            dataUrl = shrink.toDataURL('image/jpeg', 0.45);
          }
        }
        resolve(dataUrl);
      } catch (err) {
        reject(err);
      }
    };

    if (source instanceof HTMLVideoElement) {
      drawAndCompress(source, source.videoWidth || 640, source.videoHeight || 480);
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => drawAndCompress(img, img.naturalWidth, img.naturalHeight);
      img.src = String(reader.result);
    };
    reader.readAsDataURL(source);
  });
}

export function sendLocalNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
    });
  } catch {
    // Ignore when iframe/browser restricts direct Notification constructor
  }
}

export function interpolateCoord(
  start: { lat: number; lng: number },
  end: { lat: number; lng: number },
  progressPct: number
): { lat: number; lng: number } {
  const t = Math.max(0, Math.min(1, progressPct / 100));
  return {
    lat: start.lat + (end.lat - start.lat) * t,
    lng: start.lng + (end.lng - start.lng) * t,
  };
}

export function calcDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const km = 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  return Number(Math.max(0.2, km).toFixed(1));
}
