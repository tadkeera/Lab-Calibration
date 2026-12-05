import type { Language } from '@/core/config/app';
import { formatNumber } from '@/core/utils/format';
import type { CalculatedResult } from '@/domain/calibration/types';
import { limitText } from '@/domain/criteria/limitText';
import type { CriterionSnapshot } from '@/domain/criteria/types';

/**
 * Presentation helpers for calculated results.
 *
 * Display rounding happens here only. The stored value and the comparison with the
 * acceptance limit are never affected by these functions.
 */

export function limitLabel(snapshot: CriterionSnapshot | null, lang: Language): string {
  return limitText(snapshot, lang);
}

/** Numeric value with its unit; small magnitudes keep more decimals. */
export function valueLabel(value: number | null, unit: string, lang: Language): string {
  if (value === null) return '—';
  const magnitude = Math.abs(value);
  const digits = magnitude > 0 && magnitude < 0.001 ? 9 : 6;
  const number = formatNumber(value, lang, digits);
  return unit ? `${number} ${unit}` : number;
}

export function resultValueLabel(result: CalculatedResult, lang: Language): string {
  return valueLabel(result.value, result.unit, lang);
}
