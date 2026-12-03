import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { App as AntdApp, ConfigProvider } from 'antd';
import arEG from 'antd/locale/ar_EG';
import enUS from 'antd/locale/en_US';
import dayjs from 'dayjs';
import 'dayjs/locale/ar';
import 'dayjs/locale/en';
import { useTranslation } from 'react-i18next';
import {
  DEFAULT_LANGUAGE,
  DEFAULT_THEME_MODE,
  STORAGE_KEYS,
  SUPPORTED_LANGUAGES,
  THEME_MODES,
  type Language,
  type ThemeMode,
} from '@/core/config/app';
import { createAppTheme } from '@/theme/createAppTheme';

/* eslint-disable react-refresh/only-export-components */

export interface AppPreferencesContextValue {
  language: Language;
  themeMode: ThemeMode;
  /** The mode actually applied after resolving `system`. */
  resolvedTheme: 'light' | 'dark';
  direction: 'ltr' | 'rtl';
  setLanguage: (language: Language) => void;
  setThemeMode: (mode: ThemeMode) => void;
}

const AppPreferencesContext = createContext<AppPreferencesContextValue | null>(null);

interface StoredPreferences {
  language: Language;
  themeMode: ThemeMode;
}

function readPreferences(): StoredPreferences {
  const fallback: StoredPreferences = {
    language: DEFAULT_LANGUAGE,
    themeMode: DEFAULT_THEME_MODE,
  };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.preferences);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredPreferences>;
    return {
      language: (SUPPORTED_LANGUAGES as readonly string[]).includes(parsed.language ?? '')
        ? (parsed.language as Language)
        : fallback.language,
      themeMode: (THEME_MODES as readonly string[]).includes(parsed.themeMode ?? '')
        ? (parsed.themeMode as ThemeMode)
        : fallback.themeMode,
    };
  } catch {
    return fallback;
  }
}

function prefersDark(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : false;
}

/**
 * Provides interface preferences (language, theme) and configures Ant Design,
 * dayjs and the document direction accordingly.
 */
export function AppPreferencesProvider({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  const [preferences, setPreferences] = useState<StoredPreferences>(readPreferences);
  const [systemDark, setSystemDark] = useState<boolean>(prefersDark);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    query.addEventListener('change', listener);
    return () => query.removeEventListener('change', listener);
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    preferences.themeMode === 'system' ? (systemDark ? 'dark' : 'light') : preferences.themeMode;
  const direction: 'ltr' | 'rtl' = preferences.language === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    const root = document.documentElement;
    root.lang = preferences.language;
    root.dir = direction;
    root.dataset.theme = resolvedTheme;
    if (i18n.language !== preferences.language) {
      void i18n.changeLanguage(preferences.language);
    }
    dayjs.locale(preferences.language);
  }, [preferences.language, direction, resolvedTheme, i18n]);

  const persist = useCallback((next: StoredPreferences) => {
    setPreferences(next);
    try {
      window.localStorage.setItem(STORAGE_KEYS.preferences, JSON.stringify(next));
    } catch {
      // Preferences are a convenience; ignore storage quota errors.
    }
  }, []);

  const setLanguage = useCallback(
    (language: Language) => persist({ ...preferences, language }),
    [persist, preferences],
  );
  const setThemeMode = useCallback(
    (themeMode: ThemeMode) => persist({ ...preferences, themeMode }),
    [persist, preferences],
  );

  const value = useMemo<AppPreferencesContextValue>(
    () => ({
      language: preferences.language,
      themeMode: preferences.themeMode,
      resolvedTheme,
      direction,
      setLanguage,
      setThemeMode,
    }),
    [
      preferences.language,
      preferences.themeMode,
      resolvedTheme,
      direction,
      setLanguage,
      setThemeMode,
    ],
  );

  const antdTheme = useMemo(() => createAppTheme(resolvedTheme), [resolvedTheme]);

  return (
    <AppPreferencesContext.Provider value={value}>
      <ConfigProvider
        locale={preferences.language === 'ar' ? arEG : enUS}
        direction={direction}
        theme={antdTheme}
      >
        <AntdApp>{children}</AntdApp>
      </ConfigProvider>
    </AppPreferencesContext.Provider>
  );
}

export function useAppPreferences(): AppPreferencesContextValue {
  const context = useContext(AppPreferencesContext);
  if (!context) {
    throw new Error('useAppPreferences must be used inside AppPreferencesProvider');
  }
  return context;
}
