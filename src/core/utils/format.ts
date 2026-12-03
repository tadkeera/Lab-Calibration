import type { Language } from '@/core/config/app';

/**
 * Display formatting helpers.
 *
 * These functions are for presentation only. Scientific calculations never pass
 * through this module, so display rounding can never influence a result.
 */

const numberFormatters = new Map<string, Intl.NumberFormat>();

function numberFormatter(lang: Language, maximumFractionDigits: number): Intl.NumberFormat {
  const key = `${lang}:${maximumFractionDigits}`;
  let formatter = numberFormatters.get(key);
  if (!formatter) {
    // Latin digits are forced: laboratory values are always reported with Latin numerals.
    formatter = new Intl.NumberFormat(`${lang}-u-nu-latn`, {
      maximumFractionDigits,
      minimumFractionDigits: 0,
    });
    numberFormatters.set(key, formatter);
  }
  return formatter;
}

/** Formats a number for display without changing the stored value. */
export function formatNumber(
  value: number | null | undefined,
  lang: Language,
  maximumFractionDigits = 6,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return numberFormatter(lang, maximumFractionDigits).format(value);
}

/** Formats an ISO timestamp as `YYYY-MM-DD HH:mm` (local time). */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/** Formats an ISO timestamp or calendar date as `YYYY-MM-DD`. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatBytes(bytes: number | null | undefined, lang: Language): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${formatNumber(value, lang, unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}
