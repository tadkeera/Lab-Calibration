/**
 * Central application constants.
 *
 * Every version identifier that ends up inside a persisted record is defined here so
 * that stored data can always be traced to the software that produced it.
 */

/** Application release version (from package.json). */
export const APP_VERSION: string = __APP_VERSION__;

/** IndexedDB database name. */
export const DB_NAME = 'SBDMA-LabCalibration';

/**
 * Current Dexie schema version. Increment together with a migration.
 *
 * - Version 2: review and approval fields on sessions and tests (stage 4). No index
 *   was added; existing records receive the defaults of the new fields.
 */
export const DB_SCHEMA_VERSION = 2;

/**
 * Version of the configuration seed (roles, reference documents, methods, criteria).
 *
 * Increment when seeded configuration changes.
 *
 * - Version 2: criteria quotations and page references verified against the reference
 *   PDF supplied on 2026-12-04.
 * - Version 3: the System Administrator role holds every permission (owner decision of
 *   2026-12-04). Roles and permissions are code-owned and are refreshed on upgrade.
 */
export const SEED_VERSION = 3;

export const SUPPORTED_LANGUAGES = ['en', 'ar'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = 'en';

export const THEME_MODES = ['light', 'dark', 'system'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export const DEFAULT_THEME_MODE: ThemeMode = 'light';

/** localStorage keys (device-local UI preferences, not laboratory data). */
export const STORAGE_KEYS = {
  preferences: 'sbdma.preferences.v1',
  activeUserId: 'sbdma.activeUserId.v1',
  sidebarCollapsed: 'sbdma.sidebarCollapsed.v1',
} as const;
