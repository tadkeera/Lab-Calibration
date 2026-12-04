import type { Language } from '@/core/config/app';
import { formatNumber } from '@/core/utils/format';
import type { CalculatedResult } from '@/domain/calibration/types';
import type { ComparisonOperator, CriterionSnapshot } from '@/domain/criteria/types';

/**
 * Presentation helpers for calculated results.
 *
 * Display rounding happens here only. The stored value and the comparison with the
 * acceptance limit are never affected by these functions.
 */

const SYMBOLS: Record<Exclude<ComparisonOperator, 'BETWEEN'>, string> = {
  LTE: '≤',
  GTE: '≥',
  LT: '<',
  GT: '>',
};

/** Text of the acceptance limit stored in a criterion snapshot. */
export function limitLabel(snapshot: CriterionSnapshot | null, lang: Language): string {
  if (!snapshot) return '—';
  if (snapshot.operator === null) {
    return lang === 'ar' ? 'غير مُهيأ' : 'Not configured';
  }
  const unit = snapshot.unit ? ` ${snapshot.unit}` : '';
  if (snapshot.operator === 'BETWEEN') {
    return `${snapshot.limitMin} – ${snapshot.limitMax}${unit}`;
  }
  return `${SYMBOLS[snapshot.operator]} ${snapshot.limitValue}${unit}`;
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
