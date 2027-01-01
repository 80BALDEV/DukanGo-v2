import React from 'react';

export type AdminThemePresetId =
  | 'obsidian'
  | 'emerald'
  | 'royal'
  | 'titanium'
  | 'stealth'
  | 'liquid'
  | 'cyber'
  | 'holo'
  | 'frosted'
  | 'minimal';

export interface AdminThemeConfig {
  presetId: AdminThemePresetId;
  bgBase: string;
  glowColor: string;
  glowSecondaryColor: string;
  accentColor: string;
  accentDeepColor: string;
  glowIntensity: number; // 0–100
  cardOpacity: number; // 10–96 (%)
  blurLevel: number; // 0–40 (px)
  borderGlow: number; // 0–100 (%)
  borderRadius: number; // 8–28 (px)
  fontScale: number; // 90–112 (%)
  sidebarOpacity: number; // 20–98 (%)
  isLightPreset: boolean;
  hoverGlowLift: boolean;
  tilt3d: boolean;
  smoothTransitions: boolean;
  clickRipple: boolean;
  performanceMode: boolean;
}

export interface AdminThemePreset {
  id: AdminThemePresetId;
  name: string;
  badge: string;
  description: string;
  isExtra?: boolean;
  config: AdminThemeConfig;
}

export const ADMIN_THEME_STORAGE_KEY = 'dukango_admin_theme_config_v1';
export const ADMIN_THEME_DEFAULT_KEY = 'dukango_admin_theme_default_v1';

const DEFAULT_TOGGLES = {
  hoverGlowLift: true,
  tilt3d: true,
  smoothTransitions: true,
  clickRipple: true,
  performanceMode: false,
};

export const ADMIN_THEME_PRESETS: AdminThemePreset[] = [
  {
    id: 'obsidian',
    name: 'Obsidian Glass',
    badge: 'Default CEO',
    description: 'Deep navy-black backdrop, electric cyan glow, frosted 2xl glass cards.',
    config: {
      presetId: 'obsidian',
      bgBase: '#050b14',
      glowColor: '#06b6d4',
      glowSecondaryColor: '#0ea5e9',
      accentColor: '#06b6d4',
      accentDeepColor: '#0284c7',
      glowIntensity: 68,
      cardOpacity: 36,
      blurLevel: 28,
      borderGlow: 42,
      borderRadius: 16,
      fontScale: 100,
      sidebarOpacity: 44,
      isLightPreset: false,
      ...DEFAULT_TOGGLES,
    },
  },
  {
    id: 'emerald',
    name: 'Emerald Executive',
    badge: 'Fintech',
    description: 'Dark forest-slate backdrop with crisp emerald and mint neon accents.',
    config: {
      presetId: 'emerald',
      bgBase: '#04120e',
      glowColor: '#10b981',
      glowSecondaryColor: '#34d399',
      accentColor: '#10b981',
      accentDeepColor: '#059669',
      glowIntensity: 64,
      cardOpacity: 38,
      blurLevel: 26,
      borderGlow: 45,
      borderRadius: 16,
      fontScale: 100,
      sidebarOpacity: 48,
      isLightPreset: false,
      ...DEFAULT_TOGGLES,
    },
  },
  {
    id: 'royal',
    name: 'Royal Midnight',
    badge: 'Luxury',
    description: 'Deep indigo-black with violet sheen, gold corner glow, thin glossy borders.',
    config: {
      presetId: 'royal',
      bgBase: '#080619',
      glowColor: '#8b5cf6',
      glowSecondaryColor: '#f59e0b',
      accentColor: '#a78bfa',
      accentDeepColor: '#6d28d9',
      glowIntensity: 70,
      cardOpacity: 36,
      blurLevel: 28,
      borderGlow: 48,
      borderRadius: 18,
      fontScale: 100,
      sidebarOpacity: 46,
      isLightPreset: false,
      ...DEFAULT_TOGGLES,
    },
  },
  {
    id: 'titanium',
    name: 'Titanium Light',
    badge: 'Daytime',
    description: 'Clean off-white frosted glass with crisp shadows and slate typography.',
    config: {
      presetId: 'titanium',
      bgBase: '#f4f6fb',
      glowColor: '#38bdf8',
      glowSecondaryColor: '#a5b4fc',
      accentColor: '#0284c7',
      accentDeepColor: '#0369a1',
      glowIntensity: 38,
      cardOpacity: 88,
      blurLevel: 18,
      borderGlow: 28,
      borderRadius: 16,
      fontScale: 100,
      sidebarOpacity: 90,
      isLightPreset: true,
      hoverGlowLift: true,
      tilt3d: false,
      smoothTransitions: true,
      clickRipple: true,
      performanceMode: false,
    },
  },
  {
    id: 'stealth',
    name: 'Stealth Amber',
    badge: 'Ops Mode',
    description: 'Pure matte charcoal with warm amber/orange accents for Rewari live ops.',
    config: {
      presetId: 'stealth',
      bgBase: '#0b0c0e',
      glowColor: '#f59e0b',
      glowSecondaryColor: '#f97316',
      accentColor: '#f59e0b',
      accentDeepColor: '#d97706',
      glowIntensity: 52,
      cardOpacity: 46,
      blurLevel: 20,
      borderGlow: 36,
      borderRadius: 14,
      fontScale: 100,
      sidebarOpacity: 62,
      isLightPreset: false,
      ...DEFAULT_TOGGLES,
    },
  },
  {
    id: 'liquid',
    name: 'Liquid Glass',
    badge: 'Extra',
    description: 'Ultra-translucent deep ocean glass with maximum blur depth.',
    isExtra: true,
    config: {
      presetId: 'liquid',
      bgBase: '#040f1c',
      glowColor: '#38bdf8',
      glowSecondaryColor: '#2dd4bf',
      accentColor: '#38bdf8',
      accentDeepColor: '#0284c7',
      glowIntensity: 78,
      cardOpacity: 24,
      blurLevel: 36,
      borderGlow: 58,
      borderRadius: 22,
      fontScale: 100,
      sidebarOpacity: 32,
      isLightPreset: false,
      ...DEFAULT_TOGGLES,
    },
  },
  {
    id: 'cyber',
    name: 'Neon Cyber',
    badge: 'Extra',
    description: 'High-contrast obsidian-magenta backdrop with electric pink & cyan.',
    isExtra: true,
    config: {
      presetId: 'cyber',
      bgBase: '#090412',
      glowColor: '#ec4899',
      glowSecondaryColor: '#22d3ee',
      accentColor: '#ec4899',
      accentDeepColor: '#be185d',
      glowIntensity: 84,
      cardOpacity: 34,
      blurLevel: 26,
      borderGlow: 68,
      borderRadius: 14,
      fontScale: 100,
      sidebarOpacity: 44,
      isLightPreset: false,
      ...DEFAULT_TOGGLES,
    },
  },
  {
    id: 'holo',
    name: 'Holographic',
    badge: 'Extra',
    description: 'Iridescent violet-to-sky dark shimmer with crisp luminous borders.',
    isExtra: true,
    config: {
      presetId: 'holo',
      bgBase: '#070c1a',
      glowColor: '#a78bfa',
      glowSecondaryColor: '#22d3ee',
      accentColor: '#818cf8',
      accentDeepColor: '#4f46e5',
      glowIntensity: 76,
      cardOpacity: 30,
      blurLevel: 32,
      borderGlow: 60,
      borderRadius: 20,
      fontScale: 100,
      sidebarOpacity: 40,
      isLightPreset: false,
      ...DEFAULT_TOGGLES,
    },
  },
  {
    id: 'frosted',
    name: 'Frosted Glass',
    badge: 'Extra',
    description: 'Crisp arctic-slate frost with calm ice-blue luminance.',
    isExtra: true,
    config: {
      presetId: 'frosted',
      bgBase: '#091421',
      glowColor: '#7dd3fc',
      glowSecondaryColor: '#cbd5e1',
      accentColor: '#7dd3fc',
      accentDeepColor: '#0284c7',
      glowIntensity: 48,
      cardOpacity: 42,
      blurLevel: 30,
      borderGlow: 40,
      borderRadius: 18,
      fontScale: 100,
      sidebarOpacity: 50,
      isLightPreset: false,
      ...DEFAULT_TOGGLES,
    },
  },
  {
    id: 'minimal',
    name: 'Minimal Professional',
    badge: 'Extra',
    description: 'Clean matte graphite surface with restrained glow for long sessions.',
    isExtra: true,
    config: {
      presetId: 'minimal',
      bgBase: '#0f1115',
      glowColor: '#64748b',
      glowSecondaryColor: '#38bdf8',
      accentColor: '#38bdf8',
      accentDeepColor: '#0369a1',
      glowIntensity: 20,
      cardOpacity: 72,
      blurLevel: 10,
      borderGlow: 18,
      borderRadius: 12,
      fontScale: 100,
      sidebarOpacity: 82,
      isLightPreset: false,
      hoverGlowLift: true,
      tilt3d: false,
      smoothTransitions: true,
      clickRipple: false,
      performanceMode: true,
    },
  },
];

export const OBSIDIAN_DEFAULT_CONFIG: AdminThemeConfig = {
  ...ADMIN_THEME_PRESETS[0].config,
};

export function getPresetById(id: AdminThemePresetId): AdminThemePreset {
  return ADMIN_THEME_PRESETS.find((p) => p.id === id) || ADMIN_THEME_PRESETS[0];
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = (hex || '').trim().replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 6, g: 182, b: 212 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

function clamp(n: number, min: number, max: number, fallback: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

export function isValidHex(val: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test((val || '').trim());
}

export function isColorLight(hex: string): boolean {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}

export function sanitizeThemeConfig(raw: unknown): AdminThemeConfig {
  if (!raw || typeof raw !== 'object') return { ...OBSIDIAN_DEFAULT_CONFIG };
  const obj = raw as Partial<AdminThemeConfig>;
  const basePreset = getPresetById(
    (obj.presetId as AdminThemePresetId) || 'obsidian'
  ).config;
  const bgBase = isValidHex(obj.bgBase || '') ? (obj.bgBase as string) : basePreset.bgBase;
  return {
    presetId: basePreset.presetId,
    bgBase,
    glowColor: isValidHex(obj.glowColor || '') ? (obj.glowColor as string) : basePreset.glowColor,
    glowSecondaryColor: isValidHex(obj.glowSecondaryColor || '')
      ? (obj.glowSecondaryColor as string)
      : basePreset.glowSecondaryColor,
    accentColor: isValidHex(obj.accentColor || '')
      ? (obj.accentColor as string)
      : basePreset.accentColor,
    accentDeepColor: isValidHex(obj.accentDeepColor || '')
      ? (obj.accentDeepColor as string)
      : basePreset.accentDeepColor,
    glowIntensity: clamp(obj.glowIntensity ?? basePreset.glowIntensity, 0, 100, basePreset.glowIntensity),
    cardOpacity: clamp(obj.cardOpacity ?? basePreset.cardOpacity, 10, 96, basePreset.cardOpacity),
    blurLevel: clamp(obj.blurLevel ?? basePreset.blurLevel, 0, 40, basePreset.blurLevel),
    borderGlow: clamp(obj.borderGlow ?? basePreset.borderGlow, 0, 100, basePreset.borderGlow),
    borderRadius: clamp(obj.borderRadius ?? basePreset.borderRadius, 8, 28, basePreset.borderRadius),
    fontScale: clamp(obj.fontScale ?? basePreset.fontScale, 90, 112, basePreset.fontScale),
    sidebarOpacity: clamp(obj.sidebarOpacity ?? basePreset.sidebarOpacity, 20, 98, basePreset.sidebarOpacity),
    isLightPreset: typeof obj.isLightPreset === 'boolean' ? obj.isLightPreset : isColorLight(bgBase),
    hoverGlowLift: typeof obj.hoverGlowLift === 'boolean' ? obj.hoverGlowLift : basePreset.hoverGlowLift,
    tilt3d: typeof obj.tilt3d === 'boolean' ? obj.tilt3d : basePreset.tilt3d,
    smoothTransitions:
      typeof obj.smoothTransitions === 'boolean'
        ? obj.smoothTransitions
        : basePreset.smoothTransitions,
    clickRipple: typeof obj.clickRipple === 'boolean' ? obj.clickRipple : basePreset.clickRipple,
    performanceMode:
      typeof obj.performanceMode === 'boolean' ? obj.performanceMode : basePreset.performanceMode,
  };
}

export function loadAdminThemeConfig(): AdminThemeConfig {
  try {
    const raw = localStorage.getItem(ADMIN_THEME_STORAGE_KEY);
    if (raw) return sanitizeThemeConfig(JSON.parse(raw));
    const def = localStorage.getItem(ADMIN_THEME_DEFAULT_KEY);
    if (def) return sanitizeThemeConfig(JSON.parse(def));
  } catch {
    // Ignore storage read errors
  }
  return { ...OBSIDIAN_DEFAULT_CONFIG };
}

export function loadAdminThemeDefault(): AdminThemeConfig {
  try {
    const def = localStorage.getItem(ADMIN_THEME_DEFAULT_KEY);
    if (def) return sanitizeThemeConfig(JSON.parse(def));
  } catch {
    // Ignore storage read errors
  }
  return { ...OBSIDIAN_DEFAULT_CONFIG };
}

export function saveAdminThemeConfig(config: AdminThemeConfig): void {
  try {
    localStorage.setItem(ADMIN_THEME_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveAdminThemeDefault(config: AdminThemeConfig): void {
  try {
    const serialized = JSON.stringify(config);
    localStorage.setItem(ADMIN_THEME_DEFAULT_KEY, serialized);
    localStorage.setItem(ADMIN_THEME_STORAGE_KEY, serialized);
  } catch {
    // Ignore storage quota errors
  }
}

export function clearAdminThemeToObsidian(): AdminThemeConfig {
  const clean = { ...OBSIDIAN_DEFAULT_CONFIG };
  try {
    localStorage.removeItem(ADMIN_THEME_DEFAULT_KEY);
    localStorage.setItem(ADMIN_THEME_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage errors
  }
  return clean;
}

/**
 * Generates CSS Custom Properties strictly scoped to `.dg-admin-root` on desktop/tablet web.
 * Never affects Customer, Shopkeeper, Rider portals or mobile APK views.
 */
export function buildAdminThemeCssVars(config: AdminThemeConfig): React.CSSProperties {
  const light = config.isLightPreset;
  const effectiveBlur = config.performanceMode ? Math.min(8, config.blurLevel) : config.blurLevel;
  const glowRatio = config.performanceMode ? 0 : config.glowIntensity / 100;
  const cardAlpha = config.cardOpacity / 100;
  const sideAlpha = config.sidebarOpacity / 100;
  const borderGlowAlpha = Math.max(0.08, (config.borderGlow / 100) * 0.62);

  const cardBg = light
    ? rgba('#ffffff', Math.max(0.5, cardAlpha))
    : rgba('#0f172a', Math.max(0.12, Math.min(0.95, cardAlpha)));
  const cardBgStrong = light
    ? rgba('#ffffff', Math.max(0.7, Math.min(0.98, cardAlpha + 0.08)))
    : rgba('#070d18', Math.max(0.28, Math.min(0.96, sideAlpha + 0.08)));
  const sidebarBg = light
    ? rgba('#ffffff', Math.max(0.6, sideAlpha))
    : rgba('#020617', Math.max(0.2, sideAlpha));
  const borderColor = light ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.11)';

  return {
    '--dg-studio-bg': config.bgBase,
    '--dg-studio-bg-gradient': light
      ? `linear-gradient(145deg, ${config.bgBase} 0%, #eef2f8 52%, ${config.bgBase} 100%)`
      : `linear-gradient(145deg, ${config.bgBase} 0%, #07101f 52%, ${config.bgBase} 100%)`,
    '--dg-studio-glow': config.glowColor,
    '--dg-studio-glow-2': config.glowSecondaryColor,
    '--dg-studio-glow-opacity': (glowRatio * 0.28).toFixed(3),
    '--dg-studio-glow-2-opacity': (glowRatio * 0.22).toFixed(3),
    '--dg-studio-card-bg': cardBg,
    '--dg-studio-card-strong': cardBgStrong,
    '--dg-studio-sidebar-bg': sidebarBg,
    '--dg-studio-blur': `${effectiveBlur}px`,
    '--dg-studio-border': borderColor,
    '--dg-studio-border-glow': rgba(config.accentColor, borderGlowAlpha),
    '--dg-studio-glow-shadow': `0 0 ${Math.round(28 * Math.max(0.25, glowRatio))}px -6px ${rgba(config.glowColor, Math.max(0.08, glowRatio * 0.48))}`,
    '--dg-studio-radius': `${config.borderRadius}px`,
    '--dg-studio-font-scale': `${(config.fontScale / 100).toFixed(3)}`,
    '--dg-studio-accent': config.accentColor,
    '--dg-studio-accent-soft': rgba(config.accentColor, light ? 0.12 : 0.16),
    '--dg-studio-accent-border': rgba(config.accentColor, light ? 0.28 : 0.36),
    // Sync existing Admin accent custom properties globally across all tabs
    '--dg-accent': config.accentColor,
    '--dg-accent-mid': config.accentColor,
    '--dg-accent-deep': config.accentDeepColor,
    '--dg-accent-soft': rgba(config.accentColor, light ? 0.12 : 0.16),
    '--dg-accent-tint': rgba(config.accentColor, light ? 0.1 : 0.16),
    '--dg-accent-ring': rgba(config.accentColor, light ? 0.3 : 0.38),
    '--dg-accent-glow': rgba(config.accentColor, light ? 0.22 : 0.34),
    '--dg-accent-text': light ? config.accentDeepColor : config.accentColor,
  } as React.CSSProperties;
}
