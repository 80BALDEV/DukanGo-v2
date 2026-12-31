import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getLanguageMeta,
  isValidLanguageCode,
  LanguageCode,
  LanguageMeta,
  SUPPORTED_LANGUAGES,
  translate,
  TranslationKey,
} from './translations';

export const LANG_STORAGE_KEY = 'dukango_lang';

interface LanguageContextValue {
  language: LanguageCode;
  meta: LanguageMeta;
  isRtl: boolean;
  setLanguage: (code: LanguageCode) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  languages: LanguageMeta[];
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readInitialLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (isValidLanguageCode(saved)) return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'en';
}

function applyDocumentLocale(code: LanguageCode) {
  const meta = getLanguageMeta(code);
  document.documentElement.lang = code;
  document.documentElement.dir = meta.dir;
  document.documentElement.dataset.lang = code;
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<LanguageCode>(readInitialLanguage);

  useEffect(() => {
    applyDocumentLocale(language);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, language);
    } catch {
      // Ignore storage access errors
    }
  }, [language]);

  const setLanguage = useCallback((code: LanguageCode) => {
    if (!isValidLanguageCode(code)) return;
    setLanguageState(code);
  }, []);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => translate(language, key, vars),
    [language]
  );

  const meta = useMemo(() => getLanguageMeta(language), [language]);
  const isRtl = meta.dir === 'rtl';

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      meta,
      isRtl,
      setLanguage,
      t,
      languages: SUPPORTED_LANGUAGES,
    }),
    [language, meta, isRtl, setLanguage, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used inside LanguageProvider');
  }
  return ctx;
}
