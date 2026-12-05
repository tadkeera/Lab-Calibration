import type { Language } from '@/core/config/app';
import type { ComparisonOperator, CriterionSnapshot } from './types';

/**
 * Text of an acceptance limit, as printed next to a calculated value.
 *
 * The text is read from the snapshot stored with the result, so a limit always shows
 * the revision that produced the decision.
 */
const SYMBOLS: Record<Exclude<ComparisonOperator, 'BETWEEN'>, string> = {
  LTE: '≤',
  GTE: '≥',
  LT: '<',
  GT: '>',
};

export function limitText(snapshot: CriterionSnapshot | null, lang: Language): string {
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
