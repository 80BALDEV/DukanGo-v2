import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronRight, Globe, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { LanguageCode } from '../i18n/types';

interface LanguageSelectorProps {
  variant?: 'button' | 'card' | 'compact';
  className?: string;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  variant = 'button',
  className = '',
}) => {
  const { language, meta, languages, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);

  const handleSelect = (code: LanguageCode) => {
    setLanguage(code);
    setOpen(false);
  };

  return (
    <>
      {variant === 'card' ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`flex w-full items-center justify-between gap-3 rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#161b19] px-4 py-3 text-start transition hover:border-neutral-300 dark:hover:border-white/25 cursor-pointer ${className}`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400">
              <Globe className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-neutral-950 dark:text-zinc-100">
                {t('lang.title')}
              </p>
              <p className="truncate text-xs text-neutral-500 dark:text-zinc-400">
                {meta.nativeName} ({meta.englishName})
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="rounded-lg bg-neutral-100 dark:bg-white/10 px-2 py-1 text-[11px] font-bold text-neutral-700 dark:text-zinc-200">
              {meta.shortLabel}
            </span>
            <ChevronRight className="h-4 w-4 text-neutral-400 dark:text-zinc-500 rtl-flip" />
          </div>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t('lang.choose')}
          title={`${t('lang.title')}: ${meta.nativeName}`}
          className={`inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl border border-neutral-200 dark:border-white/15 bg-white dark:bg-neutral-800 px-2.5 text-neutral-700 dark:text-zinc-100 transition hover:bg-neutral-50 dark:hover:bg-neutral-700 cursor-pointer ${className}`}
        >
          <Globe className="h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400" />
          {variant !== 'compact' && (
            <span className="max-w-[44px] truncate text-[11px] font-extrabold leading-none">
              {meta.shortLabel}
            </span>
          )}
        </button>
      )}

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[130] flex items-end justify-center bg-neutral-950/60 backdrop-blur-xs sm:items-center sm:p-4"
            onClick={() => setOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label={t('lang.choose')}
          >
            <div
              className="dg-slide-up flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#161b19] border-t sm:border border-neutral-200 dark:border-white/10 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 flex items-center justify-between gap-3 border-b border-neutral-100 dark:border-white/10 px-5 py-4">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400">
                    <Globe className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-extrabold text-neutral-950 dark:text-zinc-100">
                      {t('lang.choose')}
                    </h2>
                    <p className="truncate text-xs text-neutral-500 dark:text-zinc-400">
                      {t('lang.subtitle')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t('common.close')}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-neutral-200 dark:border-white/15 bg-white dark:bg-[#0f1412] text-neutral-600 dark:text-zinc-300 hover:bg-neutral-50 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain p-4 pb-[max(20px,env(safe-area-inset-bottom))] [-webkit-overflow-scrolling:touch]">
                <div className="grid grid-cols-2 gap-2.5">
                  {languages.map((lang) => {
                    const selected = language === lang.code;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => handleSelect(lang.code)}
                        dir={lang.dir}
                        className={`relative flex min-h-[60px] flex-col items-start justify-center rounded-2xl border px-3.5 py-2.5 text-start transition active:scale-[0.98] cursor-pointer ${
                          selected
                            ? 'border-orange-500 bg-orange-50 dark:border-orange-500 dark:bg-orange-950/40 shadow-sm'
                            : 'border-neutral-200 dark:border-white/10 bg-neutral-50/70 dark:bg-[#0f1412] hover:border-neutral-300 dark:hover:border-white/25'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1.5">
                          <span
                            className={`truncate text-sm font-extrabold ${
                              selected
                                ? 'text-orange-700 dark:text-orange-300'
                                : 'text-neutral-950 dark:text-zinc-100'
                            }`}
                          >
                            {lang.nativeName}
                          </span>
                          {selected && (
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-500 text-white">
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                        <span className="mt-0.5 truncate text-[11px] font-medium text-neutral-500 dark:text-zinc-400">
                          {lang.englishName}
                          {lang.dir === 'rtl' ? ' · RTL' : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
