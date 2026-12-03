import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from '@/locales/ar/translation.json';
import en from '@/locales/en/translation.json';
import {
  DEFAULT_LANGUAGE,
  STORAGE_KEYS,
  SUPPORTED_LANGUAGES,
  type Language,
} from '@/core/config/app';

export const resources = {
  en: { translation: en },
  ar: { translation: ar },
} as const;

function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

/** Reads the initial language from localStorage (set by the preferences provider). */
export function readStoredLanguage(): Language {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.preferences);
    if (raw) {
      const parsed = JSON.parse(raw) as { language?: unknown };
      if (isLanguage(parsed.language)) return parsed.language;
    }
  } catch {
    // Ignore storage access errors and fall back to the default.
  }
  return DEFAULT_LANGUAGE;
}

void i18n.use(initReactI18next).init({
  resources,
  lng: readStoredLanguage(),
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: [...SUPPORTED_LANGUAGES],
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;
