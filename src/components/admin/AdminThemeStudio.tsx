import React, { useEffect, useState } from 'react';
import {
  Check,
  Monitor,
  Moon,
  RotateCcw,
  Save,
  Sparkles,
  Sun,
  TrendingUp,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  ADMIN_THEME_PRESETS,
  AdminThemeConfig,
  buildAdminThemeCssVars,
  isColorLight,
  OBSIDIAN_DEFAULT_CONFIG,
} from './adminTheme';
import { WeekStart } from './adminTypes';

interface AdminThemeStudioProps {
  appliedConfig: AdminThemeConfig;
  defaultConfig: AdminThemeConfig;
  isDark: boolean;
  weekStart: WeekStart;
  soundEnabled: boolean;
  onToggleThemeMode: () => void;
  onChangeWeekStart: (next: WeekStart) => void;
  onToggleSound: () => void;
  onApplyTheme: (config: AdminThemeConfig) => void;
  onSaveAsDefault: (config: AdminThemeConfig) => void;
  onResetToObsidian: () => void;
}

const ToggleSwitch: React.FC<{
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ label, description, checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/70 px-3.5 py-3 text-left transition hover:border-cyan-400/40 dark:border-white/10 dark:bg-white/[0.03] cursor-pointer"
  >
    <div className="min-w-0">
      <p className="text-xs font-semibold text-slate-900 dark:text-white">{label}</p>
      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{description}</p>
    </div>
    <span
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
        checked ? 'bg-cyan-500' : 'bg-slate-300 dark:bg-white/15'
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
        }`}
      />
    </span>
  </button>
);

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, unit, onChange }) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between text-xs">
      <span className="font-medium text-slate-700 dark:text-slate-300">{label}</span>
      <span className="font-mono text-[11px] font-semibold text-slate-900 dark:text-cyan-300 tabular-nums">
        {value}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-cyan-500 dark:bg-white/15"
    />
  </div>
);

export const AdminThemeStudio: React.FC<AdminThemeStudioProps> = ({
  appliedConfig,
  defaultConfig,
  isDark,
  weekStart,
  soundEnabled,
  onToggleThemeMode,
  onChangeWeekStart,
  onToggleSound,
  onApplyTheme,
  onSaveAsDefault,
  onResetToObsidian,
}) => {
  const [draft, setDraft] = useState<AdminThemeConfig>(appliedConfig);
  const [showExtras, setShowExtras] = useState(false);
  const [previewTilt, setPreviewTilt] = useState({ x: 0, y: 0 });

  useEffect(() => {
    setDraft(appliedConfig);
  }, [appliedConfig]);

  const flagshipPresets = ADMIN_THEME_PRESETS.filter((p) => !p.isExtra);
  const extraPresets = ADMIN_THEME_PRESETS.filter((p) => p.isExtra);
  const hasUnsavedChanges = JSON.stringify(draft) !== JSON.stringify(appliedConfig);
  const isCurrentDefault = JSON.stringify(draft) === JSON.stringify(defaultConfig);

  const previewCss = buildAdminThemeCssVars(draft);
  const previewLight = draft.isLightPreset;
  const activePresetMeta =
    ADMIN_THEME_PRESETS.find((p) => p.id === draft.presetId) || ADMIN_THEME_PRESETS[0];

  const handleSelectPreset = (presetConfig: AdminThemeConfig) => {
    setDraft({ ...presetConfig });
  };

  const handlePreviewPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draft.tilt3d || draft.performanceMode || e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setPreviewTilt({ x: -py * 8, y: px * 10 });
  };

  const handlePreviewPointerLeave = () => {
    setPreviewTilt({ x: 0, y: 0 });
  };

  return (
    <div className="space-y-5">
      {/* Main Header Card */}
      <div className="dg-ceo-glass rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
                Appearance &amp; Theme Studio
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
                <Monitor className="h-3 w-3" /> Web Admin Only
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Customize presets, glass depth, glow, typography scale, and desktop motion strictly inside the Admin Web Portal. Customer, Shopkeeper, Rider &amp; mobile APK layouts stay untouched.
            </p>
          </div>

          {hasUnsavedChanges && (
            <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              Unapplied draft
            </span>
          )}
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-4 dark:border-white/10">
          <button
            type="button"
            onClick={() => onApplyTheme(draft)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 px-4 text-xs font-semibold text-cyan-700 dark:text-cyan-200 hover:bg-cyan-500/30 transition cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" /> Apply Theme
          </button>
          <button
            type="button"
            onClick={() => onSaveAsDefault(draft)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />{' '}
            {isCurrentDefault && !hasUnsavedChanges ? 'Saved as Default' : 'Save as Default'}
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft({ ...OBSIDIAN_DEFAULT_CONFIG });
              onResetToObsidian();
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white/80 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08] transition cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset to Obsidian Glass
          </button>
        </div>
      </div>

      {/* Live Preview + Presets Split */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 items-start">
        {/* Preset Selector (7 cols) */}
        <div className="xl:col-span-7 dg-ceo-glass rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Theme Presets
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                One-click visual presets powered by live CSS variables.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowExtras((v) => !v)}
              className="rounded-full border border-slate-200 px-3 py-1 text-[11px] font-semibold text-slate-600 hover:border-cyan-400/40 dark:border-white/10 dark:text-slate-300 cursor-pointer"
            >
              {showExtras ? 'Hide Extras' : `More Presets (${extraPresets.length})`}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[...flagshipPresets, ...(showExtras ? extraPresets : [])].map((preset) => {
              const selected = draft.presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset.config)}
                  className={`group relative flex flex-col justify-between rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                    selected
                      ? 'border-cyan-400/60 bg-cyan-500/10 shadow-[0_0_20px_-6px_rgba(6,182,212,0.35)]'
                      : 'border-slate-200/80 bg-white/60 hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/25 shadow-sm"
                        style={{
                          background: `radial-gradient(circle at 30% 20%, ${preset.config.glowColor}, ${preset.config.bgBase} 78%)`,
                        }}
                      >
                        {selected && (
                          <Check
                            className={`h-3.5 w-3.5 ${
                              preset.config.isLightPreset ? 'text-slate-900' : 'text-white'
                            }`}
                          />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                          {preset.name}
                        </p>
                        <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {preset.badge}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-white/30"
                        style={{ backgroundColor: preset.config.bgBase }}
                      />
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-white/30"
                        style={{ backgroundColor: preset.config.accentColor }}
                      />
                    </div>
                  </div>
                  <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Preview Card (5 cols) */}
        <div className="xl:col-span-5 dg-ceo-glass rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Live Preview
            </p>
            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
              {activePresetMeta.name}
            </span>
          </div>

          <div
            style={{
              ...previewCss,
              backgroundImage: previewLight
                ? `linear-gradient(145deg, ${draft.bgBase} 0%, #eef2f8 55%, ${draft.bgBase} 100%)`
                : `linear-gradient(145deg, ${draft.bgBase} 0%, #081222 55%, ${draft.bgBase} 100%)`,
              fontSize: `${Math.round(14 * (draft.fontScale / 100))}px`,
            }}
            className="relative overflow-hidden rounded-2xl border border-white/15 p-4 shadow-xl"
          >
            {/* Preview Ambient Orbs */}
            {!draft.performanceMode && draft.glowIntensity > 0 && (
              <>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-10 -right-10 h-36 w-36 rounded-full blur-3xl"
                  style={{
                    backgroundColor: draft.glowColor,
                    opacity: (draft.glowIntensity / 100) * 0.48,
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-10 -left-8 h-32 w-32 rounded-full blur-3xl"
                  style={{
                    backgroundColor: draft.glowSecondaryColor,
                    opacity: (draft.glowIntensity / 100) * 0.36,
                  }}
                />
              </>
            )}

            {/* Interactive KPI Preview Card */}
            <div
              onPointerMove={handlePreviewPointerMove}
              onPointerLeave={handlePreviewPointerLeave}
              style={{
                backgroundColor: 'var(--dg-studio-card-bg)',
                backdropFilter: `blur(${draft.performanceMode ? Math.min(8, draft.blurLevel) : draft.blurLevel}px)`,
                WebkitBackdropFilter: `blur(${draft.performanceMode ? Math.min(8, draft.blurLevel) : draft.blurLevel}px)`,
                borderColor: 'var(--dg-studio-border-glow)',
                borderRadius: `${draft.borderRadius}px`,
                transform: `perspective(700px) rotateX(${previewTilt.x}deg) rotateY(${previewTilt.y}deg)`,
                transition:
                  previewTilt.x === 0 && previewTilt.y === 0
                    ? 'transform 220ms ease, box-shadow 220ms ease'
                    : 'transform 60ms linear',
                boxShadow:
                  draft.hoverGlowLift && !draft.performanceMode
                    ? 'var(--dg-studio-glow-shadow)'
                    : 'none',
              }}
              className="relative z-10 border p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wider ${
                    previewLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  Today&apos;s GMV Preview
                </span>
                <span
                  style={{
                    backgroundColor: 'var(--dg-studio-accent-soft)',
                    borderColor: 'var(--dg-studio-accent-border)',
                    color: previewLight ? draft.accentDeepColor : draft.accentColor,
                  }}
                  className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                >
                  <TrendingUp className="h-2.5 w-2.5" /> +12.4%
                </span>
              </div>

              <p
                className={`text-2xl font-semibold tracking-tight tabular-nums ${
                  previewLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                ₹48,250
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span
                  style={{
                    backgroundColor: draft.accentColor,
                    borderRadius: `${Math.max(8, draft.borderRadius - 4)}px`,
                  }}
                  className="inline-flex items-center px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm"
                >
                  Primary CTA
                </span>
                <span
                  style={{
                    backgroundColor: 'var(--dg-studio-accent-soft)',
                    borderColor: 'var(--dg-studio-accent-border)',
                    color: previewLight ? draft.accentDeepColor : draft.accentColor,
                    borderRadius: `${Math.max(8, draft.borderRadius - 4)}px`,
                  }}
                  className="inline-flex items-center border px-3 py-1.5 text-[11px] font-semibold"
                >
                  Live Sync
                </span>
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-semibold border ${
                    previewLight
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700'
                      : 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                  }`}
                >
                  Delivered
                </span>
              </div>
            </div>

            <p
              className={`relative z-10 mt-3 text-[10px] ${
                previewLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              {draft.tilt3d && !draft.performanceMode
                ? 'Move your mouse over the card above to test subtle 3D tilt.'
                : '3D tilt disabled (performance mode or preset default).'}
            </p>
          </div>
        </div>
      </div>

      {/* Fine-Grained CSS Variable Controls */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Colors & Sliders */}
        <div className="dg-ceo-glass rounded-2xl p-5 space-y-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Live CSS Variable Controls
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Tune colors, glass transparency, blur, corners, and font scaling.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="space-y-1.5 text-xs">
              <span className="block font-medium text-slate-700 dark:text-slate-300">Base BG</span>
              <input
                type="color"
                value={draft.bgBase}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraft((d) => ({ ...d, bgBase: val, isLightPreset: isColorLight(val) }));
                }}
                className="h-9 w-full cursor-pointer rounded-lg border border-slate-200 bg-transparent p-0.5 dark:border-white/15"
              />
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="block font-medium text-slate-700 dark:text-slate-300">Glow</span>
              <input
                type="color"
                value={draft.glowColor}
                onChange={(e) => setDraft((d) => ({ ...d, glowColor: e.target.value }))}
                className="h-9 w-full cursor-pointer rounded-lg border border-slate-200 bg-transparent p-0.5 dark:border-white/15"
              />
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="block font-medium text-slate-700 dark:text-slate-300">Accent</span>
              <input
                type="color"
                value={draft.accentColor}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    accentColor: e.target.value,
                    accentDeepColor: e.target.value,
                  }))
                }
                className="h-9 w-full cursor-pointer rounded-lg border border-slate-200 bg-transparent p-0.5 dark:border-white/15"
              />
            </label>
          </div>

          <div className="space-y-3.5">
            <SliderRow
              label="Ambient Glow Intensity"
              value={draft.glowIntensity}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => setDraft((d) => ({ ...d, glowIntensity: v }))}
            />
            <SliderRow
              label="Glass Card Opacity"
              value={draft.cardOpacity}
              min={10}
              max={96}
              unit="%"
              onChange={(v) => setDraft((d) => ({ ...d, cardOpacity: v }))}
            />
            <SliderRow
              label="Backdrop Blur Level"
              value={draft.blurLevel}
              min={0}
              max={40}
              unit="px"
              onChange={(v) => setDraft((d) => ({ ...d, blurLevel: v }))}
            />
            <SliderRow
              label="Border Glow"
              value={draft.borderGlow}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => setDraft((d) => ({ ...d, borderGlow: v }))}
            />
            <SliderRow
              label="Corner Radius"
              value={draft.borderRadius}
              min={8}
              max={28}
              unit="px"
              onChange={(v) => setDraft((d) => ({ ...d, borderRadius: v }))}
            />
            <SliderRow
              label="Typography Scale"
              value={draft.fontScale}
              min={90}
              max={112}
              unit="%"
              onChange={(v) => setDraft((d) => ({ ...d, fontScale: v }))}
            />
            <SliderRow
              label="Sidebar Opacity"
              value={draft.sidebarOpacity}
              min={20}
              max={98}
              unit="%"
              onChange={(v) => setDraft((d) => ({ ...d, sidebarOpacity: v }))}
            />
          </div>
        </div>

        {/* Interactive Motion Toggles + Existing Preferences */}
        <div className="dg-ceo-glass rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Effects &amp; Performance (Desktop Web)
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Mouse-tracking effects auto-disable on touch/mobile viewports.
              </p>
            </div>
            <Zap className="h-4 w-4 text-cyan-500 shrink-0" />
          </div>

          <div className="space-y-2.5">
            <ToggleSwitch
              label="Hover Glow & Subtle Card Lift"
              description="Elevates KPI cards with a soft accent halo on hover"
              checked={draft.hoverGlowLift}
              onChange={(v) => setDraft((d) => ({ ...d, hoverGlowLift: v }))}
            />
            <ToggleSwitch
              label="Interactive 3D Tilt (Desktop Only)"
              description="Smooth mouse-tracked perspective tilt on KPI cards"
              checked={draft.tilt3d}
              onChange={(v) => setDraft((d) => ({ ...d, tilt3d: v }))}
            />
            <ToggleSwitch
              label="Smooth Transitions & Micro-Motion"
              description="GPU-friendly opacity and transform easing across tabs"
              checked={draft.smoothTransitions}
              onChange={(v) => setDraft((d) => ({ ...d, smoothTransitions: v }))}
            />
            <ToggleSwitch
              label="Click Ripple Feedback"
              description="Subtle translucent ripple on button clicks (desktop)"
              checked={draft.clickRipple}
              onChange={(v) => setDraft((d) => ({ ...d, clickRipple: v }))}
            />
            <ToggleSwitch
              label="Performance / Reduced-Motion Mode"
              description="Disables heavy blur, ambient glow orbs, and 3D tilt"
              checked={draft.performanceMode}
              onChange={(v) => setDraft((d) => ({ ...d, performanceMode: v }))}
            />
          </div>

          {/* Sound Effects + Theme Mode + Calendar Week Start */}
          <div className="border-t border-slate-200/70 pt-4 dark:border-white/10 space-y-4">
            <button
              type="button"
              onClick={onToggleSound}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/70 px-3.5 py-2.5 text-left transition hover:border-cyan-400/40 dark:border-white/10 dark:bg-white/[0.03] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                {soundEnabled ? (
                  <Volume2 className="h-4 w-4 text-cyan-500" />
                ) : (
                  <VolumeX className="h-4 w-4 text-slate-400" />
                )}
                System Error Sound Alert
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  soundEnabled
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-200/80 text-slate-600 dark:bg-white/10 dark:text-slate-400'
                }`}
              >
                {soundEnabled ? 'ON' : 'MUTED'}
              </span>
            </button>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Base Mode
                </p>
                <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-0.5 dark:border-white/10 dark:bg-white/5">
                  <button
                    type="button"
                    onClick={() => isDark && onToggleThemeMode()}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      !isDark
                        ? 'bg-cyan-500/20 text-cyan-700'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Sun className="h-3 w-3" /> Light
                  </button>
                  <button
                    type="button"
                    onClick={() => !isDark && onToggleThemeMode()}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      isDark
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'text-slate-500'
                    }`}
                  >
                    <Moon className="h-3 w-3" /> Dark
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Week Starts On
                </p>
                <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-0.5 dark:border-white/10 dark:bg-white/5">
                  {(['sunday', 'monday'] as WeekStart[]).map((day) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => onChangeWeekStart(day)}
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold capitalize transition cursor-pointer ${
                        weekStart === day
                          ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {day}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
