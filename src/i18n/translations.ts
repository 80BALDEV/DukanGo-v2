import { bn } from './locales/bn';
import { en } from './locales/en';
import { gu } from './locales/gu';
import { hi } from './locales/hi';
import { hiLatn } from './locales/hiLatn';
import { kn } from './locales/kn';
import { ml } from './locales/ml';
import { mr } from './locales/mr';
import { or } from './locales/or';
import { pa } from './locales/pa';
import { ta } from './locales/ta';
import { te } from './locales/te';
import { ur } from './locales/ur';
import {
  LanguageCode,
  LanguageMeta,
  SUPPORTED_LANGUAGES,
  TranslationDict,
  TranslationKey,
} from './types';

export { SUPPORTED_LANGUAGES };
export type { LanguageCode, LanguageMeta, TranslationDict, TranslationKey };

export const TRANSLATIONS: Record<LanguageCode, TranslationDict> = {
  en,
  hi,
  pa,
  'hi-Latn': hiLatn,
  bn,
  mr,
  te,
  ta,
  gu,
  kn,
  ml,
  or,
  ur,
};

export function isValidLanguageCode(value: string | null | undefined): value is LanguageCode {
  if (!value) return false;
  return Object.prototype.hasOwnProperty.call(TRANSLATIONS, value);
}

export function getLanguageMeta(code: LanguageCode): LanguageMeta {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) || SUPPORTED_LANGUAGES[0];
}

export function translate(
  lang: LanguageCode,
  key: TranslationKey,
  vars?: Record<string, string | number>
): string {
  const dict = TRANSLATIONS[lang] || en;
  const raw = dict[key] || en[key] || key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (_, name: string) =>
    vars[name] !== undefined ? String(vars[name]) : `{${name}}`
  );
}

export function getCategoryLabel(
  t: (key: TranslationKey) => string,
  category: string
): string {
  switch (category) {
    case 'All':
      return t('cat.all');
    case 'Kirana':
      return t('cat.kirana');
    case 'Garments':
      return t('cat.garments');
    case 'Handloom':
      return t('cat.handloom');
    case 'Medical':
      return t('cat.medical');
    case 'Food':
      return t('cat.food');
    case 'General':
      return t('cat.general');
    default:
      return category;
  }
}
