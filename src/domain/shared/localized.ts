import type { Language } from '@/core/config/app';
import type { LocalizedText } from './types';

/** Returns the text for the active language, falling back to English. */
export function pickText(text: LocalizedText | null | undefined, lang: Language): string {
  if (!text) return '';
  if (lang === 'ar' && text.ar && text.ar.trim().length > 0) {
    return text.ar;
  }
  return text.en;
}

/** Builds a localized text from raw values. */
export function localized(en: string, ar: string | null = null): LocalizedText {
  return { en, ar };
}
