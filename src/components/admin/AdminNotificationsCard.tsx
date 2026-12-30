import React, { useState } from 'react';
import {
  Bell,
  Check,
  Clock,
  Copy,
  Eye,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  buildFirebaseScheduleSummary,
  FUNNY_NOTIFICATIONS,
  FunnyMessageItem,
  NOTIFY_SLOT_SCHEDULE,
  NotifyPortal,
  NotifySlot,
  personalizeFunnyMessage,
  PORTAL_NOTIFY_META,
} from '../../config/funnyNotifications';
import { useToast } from '../../context/ToastContext';

const PORTALS: NotifyPortal[] = ['customer', 'shopkeeper', 'rider'];
const SLOTS: NotifySlot[] = ['morning', 'evening'];
const CITY_OPTIONS = ['All Cities', 'Rewari', 'Dharuhera', 'Bhiwani', 'Custom'] as const;
const ZONE_OPTIONS = [
  { value: 'all', label: 'All Zones' },
  { value: 'core_market', label: 'Core Market' },
  { value: 'residential', label: 'Residential' },
  { value: 'industrial', label: 'Industrial' },
  { value: 'highway', label: 'Highway' },
] as const;

const slugifyTarget = (raw: string) =>
  raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

export const AdminNotificationsCard: React.FC = () => {
  const { notify } = useToast();
  const [selectedPortal, setSelectedPortal] = useState<NotifyPortal>('customer');
  const [previewName, setPreviewName] = useState('');
  const [cityChoice, setCityChoice] = useState<(typeof CITY_OPTIONS)[number]>('All Cities');
  const [customCity, setCustomCity] = useState('');
  const [zoneType, setZoneType] = useState<(typeof ZONE_OPTIONS)[number]['value']>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const meta = PORTAL_NOTIFY_META[selectedPortal];
  const effectiveCity = cityChoice === 'Custom' ? customCity.trim() : cityChoice === 'All Cities' ? '' : cityChoice;
  const targetedTopic = [
    meta.topic,
    effectiveCity ? slugifyTarget(effectiveCity) : '',
    zoneType !== 'all' ? zoneType : '',
  ]
    .filter(Boolean)
    .join('-');
  const targetLabel = [
    effectiveCity || 'All Cities',
    ZONE_OPTIONS.find((z) => z.value === zoneType)?.label || 'All Zones',
  ].join(' · ');

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      notify(`${label} copied! Paste in Firebase Console.`, 'success');
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      notify('Could not copy automatically. Please select and copy.', 'error');
    }
  };

  const handlePreview = (msg: FunnyMessageItem) => {
    window.dispatchEvent(
      new CustomEvent<FunnyMessageItem>('dukango:preview-funny-notification', {
        detail: msg,
      })
    );
  };

  return (
    <div className="space-y-5">
      {/* Header & Early-launch Anti-spam Policy */}
      <div className="dg-admin-surface rounded-3xl p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              Smart Funny Notifications
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              100% automatic &amp; free background notifications built into Customer, Partner &amp; Rider APKs (9:30 AM &amp; 5:30 PM IST, personalized with user&apos;s real name, zero manual campaigns needed).
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const targetHeader = `Target Topic: ${targetedTopic}\nCity: ${effectiveCity || 'ALL'}\nZone Type: ${zoneType.toUpperCase()}\n\n`;
              void copyText('all', targetHeader + buildFirebaseScheduleSummary(), 'Targeted FCM schedule');
            }}
            className="dg-admin-btn-primary inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer"
          >
            {copiedId === 'all' ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>Copy Full Schedule</span>
          </button>
        </div>

        {/* Fixed Schedule Slots */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5 dark:border-amber-500/25 dark:bg-amber-950/30">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900 dark:text-amber-300">
              <Sun className="h-4 w-4" />
              <span>Subah Slot · 9:30 AM</span>
            </div>
            <p className="mt-1 text-[11px] text-amber-800/80 dark:text-amber-200/80">
              Daily morning reminder (Asia/Kolkata IST). In-app window: 9:30 AM – 12:30 PM.
            </p>
          </div>

          <div className="rounded-2xl border border-orange-200/80 bg-orange-50/70 p-3.5 dark:border-orange-500/25 dark:bg-orange-950/30">
            <div className="flex items-center gap-2 text-xs font-extrabold text-orange-900 dark:text-orange-300">
              <Clock className="h-4 w-4" />
              <span>Shaam Slot · 5:30 PM</span>
            </div>
            <p className="mt-1 text-[11px] text-orange-800/80 dark:text-orange-200/80">
              Peak evening &amp; last-call reminder. In-app window: 5:30 PM – 8:30 PM.
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-3.5 dark:border-emerald-500/25 dark:bg-emerald-950/30">
            <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-900 dark:text-emerald-300">
              <Moon className="h-4 w-4" />
              <span>Night Silent · Zero Spam</span>
            </div>
            <p className="mt-1 text-[11px] text-emerald-800/80 dark:text-emerald-200/80">
              Hard cap: max 2/day total. Strictly silent from 8:31 PM – 9:29 AM IST.
            </p>
          </div>
        </div>

        {/* Portal selector tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {PORTALS.map((portalKey) => {
            const p = PORTAL_NOTIFY_META[portalKey];
            const active = selectedPortal === portalKey;
            return (
              <button
                key={portalKey}
                type="button"
                onClick={() => setSelectedPortal(portalKey)}
                className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                  active
                    ? 'dg-admin-accent-bg shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
                }`}
              >
                <span>{p.emoji}</span>
                <span>{p.shortLabel}</span>
                <span
                  className={`font-mono text-[10px] ${
                    active ? 'text-white/80' : 'text-slate-400'
                  }`}
                >
                  {p.topic}
                </span>
              </button>
            );
          })}
        </div>

        {/* Optional City / Zone Targeting */}
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 sm:grid-cols-3 dark:border-white/10 dark:bg-white/[0.03]">
          <label className="block">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              City Targeting (optional)
            </span>
            <select
              value={cityChoice}
              onChange={(e) => setCityChoice(e.target.value as (typeof CITY_OPTIONS)[number])}
              className="mt-1 min-h-[38px] w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900 dark:border-white/15 dark:bg-[#0f1714] dark:text-white"
            >
              {CITY_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          {cityChoice === 'Custom' ? (
            <label className="block">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Custom City Name
              </span>
              <input
                type="text"
                maxLength={40}
                value={customCity}
                onChange={(e) => setCustomCity(e.target.value)}
                placeholder="e.g. Kosli"
                className="mt-1 min-h-[38px] w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900 dark:border-white/15 dark:bg-[#0f1714] dark:text-white"
              />
            </label>
          ) : (
            <label className="block">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Zone Type (optional)
              </span>
              <select
                value={zoneType}
                onChange={(e) =>
                  setZoneType(e.target.value as (typeof ZONE_OPTIONS)[number]['value'])
                }
                className="mt-1 min-h-[38px] w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900 dark:border-white/15 dark:bg-[#0f1714] dark:text-white"
              >
                {ZONE_OPTIONS.map((z) => (
                  <option key={z.value} value={z.value}>
                    {z.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="flex flex-col justify-center rounded-xl bg-slate-50 px-3 py-2 text-[11px] dark:bg-white/5">
            <span className="font-semibold text-slate-500 dark:text-slate-400">
              Resolved Topic ({targetLabel})
            </span>
            <code className="mt-0.5 truncate font-mono font-bold text-emerald-700 dark:text-emerald-400">
              {targetedTopic}
            </code>
          </div>
        </div>

        {/* Selected app metadata + optional Name preview */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 px-4 py-3 text-[11px] sm:flex-row sm:items-center sm:justify-between dark:border-white/10 dark:bg-white/5">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <span className="font-semibold text-slate-500 dark:text-slate-400">
              Target App:{' '}
              <strong className="font-mono text-slate-900 dark:text-white">{meta.appId}</strong>
            </span>
            <span className="font-semibold text-slate-500 dark:text-slate-400">
              FCM Topic:{' '}
              <strong className="font-mono text-slate-900 dark:text-white">{targetedTopic}</strong>
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Auto-inserts user&apos;s real name in app
            </span>
          </div>
          <label className="flex items-center gap-2 shrink-0">
            <span className="font-bold text-slate-600 dark:text-slate-300">Test Name:</span>
            <input
              type="text"
              value={previewName}
              onChange={(e) => setPreviewName(e.target.value)}
              placeholder="e.g. Rahul"
              maxLength={24}
              className="w-32 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 outline-none focus:border-emerald-500 dark:border-white/15 dark:bg-[#0f1714] dark:text-white"
            />
          </label>
        </div>

        {/* Slot Message Lists */}
        <div className="space-y-5">
          {SLOTS.map((slot) => {
            const sched = NOTIFY_SLOT_SCHEDULE[slot];
            const messages = FUNNY_NOTIFICATIONS[selectedPortal][slot];
            return (
              <div key={slot} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {slot === 'morning' ? (
                      <Sun className="h-4 w-4 text-amber-500" />
                    ) : (
                      <Clock className="h-4 w-4 text-orange-500" />
                    )}
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {sched.label}
                    </h3>
                    <span className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {sched.timeLabel}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {messages.length} rotating messages
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  {messages.map((rawMsg) => {
                    const msg = personalizeFunnyMessage(rawMsg, previewName);
                    const isCopied = copiedId === msg.id;
                    return (
                      <div
                        key={msg.id}
                        className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-white/10 dark:bg-white/[0.03]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                              {msg.title}
                            </p>
                            {msg.isBonus && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-800 dark:bg-orange-950/60 dark:text-orange-300">
                                <Sparkles className="h-2.5 w-2.5" />
                                Bonus
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {msg.body}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handlePreview(msg)}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-[11px] font-bold text-slate-700 transition hover:bg-slate-50 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void copyText(
                                msg.id,
                                `Topic: ${targetedTopic}\nCity: ${effectiveCity || 'ALL'} | Zone: ${zoneType}\n\n${msg.title}\n${msg.body}`,
                                'Targeted notification'
                              )
                            }
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-slate-900 px-3 text-[11px] font-bold text-white transition hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 cursor-pointer"
                          >
                            {isCopied ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            <span>{isCopied ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Automatic On-Device Background Engine + Optional Firebase Fallback */}
      <div className="dg-admin-surface rounded-3xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <Bell className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <span>How Auto-Scheduling Works (Zero Manual Work)</span>
        </div>
        <ol className="list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <li>
            <strong>Runs automatically on every Android APK:</strong> Each app (
            <code className="font-mono font-bold text-slate-900 dark:text-white">customer</code>,{' '}
            <code className="font-mono font-bold text-slate-900 dark:text-white">partner</code>,{' '}
            <code className="font-mono font-bold text-slate-900 dark:text-white">rider</code>) syncs a rolling <strong>14-day schedule</strong> directly into Android&apos;s built-in <code className="font-mono font-bold text-slate-900 dark:text-white">AlarmManager</code> — <strong>100% free, zero Firebase Console setup needed</strong>.
          </li>
          <li>
            <strong>Works when the app is closed &amp; after phone restarts:</strong> Fires at <strong>9:30 AM IST</strong> and <strong>5:30 PM IST</strong> automatically with the user&apos;s real profile name baked in, and rolls forward automatically even if they don&apos;t open the app for weeks.
          </li>
          <li>
            <strong>Strict quiet hours:</strong> Native safety guard blocks notifications completely outside <strong>9:00 AM – 8:45 PM IST</strong>. Tapping <strong>Mute</strong> cancels all alarms instantly.
          </li>
          <li>
            <strong>Optional Firebase Console backup:</strong> Use the <strong>Copy</strong> buttons above only if you ever want to broadcast a one-off announcement to topic{' '}
            <code className="font-mono font-bold text-slate-900 dark:text-white">{meta.topic}</code>.
          </li>
        </ol>
      </div>
    </div>
  );
};
