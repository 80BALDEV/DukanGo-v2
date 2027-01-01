import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';

/**
 * Syncs native Android/iOS Capacitor StatusBar with edge-to-edge overlay
 * and DukanGo Light/Dark theme. Graceful no-op on web browsers and older devices.
 */
export async function syncStatusBarTheme(isDark: boolean): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if (!Capacitor.isNativePlatform()) return;
    await StatusBar.setOverlaysWebView({ overlay: true });
    await StatusBar.setBackgroundColor({ color: '#00000000' });
    await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
  } catch {
    // Ignore on unsupported devices or plugins
  }
}
