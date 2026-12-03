import { useTranslation } from 'react-i18next';
import type { Language } from '@/core/config/app';

/** Active interface language. */
export function useLanguage(): Language {
  const { i18n } = useTranslation();
  return i18n.language.startsWith('ar') ? 'ar' : 'en';
}
