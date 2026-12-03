import type { TFunction } from 'i18next';
import type { Language } from '@/core/config/app';
import { formatNumber } from '@/core/utils/format';
import type { AcceptanceCriterion, ComparisonOperator } from '@/domain/criteria/types';

export const OPERATOR_SYMBOLS: Record<Exclude<ComparisonOperator, 'BETWEEN'>, string> = {
  LTE: '≤',
  GTE: '≥',
  LT: '<',
  GT: '>',
};

const UNIT_LABELS: Record<string, { en: string; ar: string }> = {
  hours: { en: 'hours', ar: 'ساعة' },
  'percentage points': { en: 'percentage points', ar: 'نقطة مئوية' },
};

/** Human-readable unit label. An empty unit denotes a dimensionless quantity. */
export function unitLabel(unit: string, lang: Language): string {
  if (!unit) return lang === 'ar' ? 'بلا وحدة' : 'unitless';
  const entry = UNIT_LABELS[unit];
  return entry ? entry[lang] : unit;
}

type LimitFields = Pick<
  AcceptanceCriterion,
  'operator' | 'limitValue' | 'limitMin' | 'limitMax' | 'unit'
>;

/** Formats an acceptance limit for display, e.g. `≤ 1 %` or `270 – 274 nm`. */
export function formatCriterionLimit(criterion: LimitFields, lang: Language, t: TFunction): string {
  if (criterion.operator === null) {
    return t('criteria.limit.notConfigured');
  }
  const unit = unitLabel(criterion.unit, lang);
  const withUnit = (value: string) => (criterion.unit ? `${value} ${unit}` : value);

  if (criterion.operator === 'BETWEEN') {
    return withUnit(
      `${formatNumber(criterion.limitMin, lang)} – ${formatNumber(criterion.limitMax, lang)}`,
    );
  }
  return withUnit(
    `${OPERATOR_SYMBOLS[criterion.operator]} ${formatNumber(criterion.limitValue, lang)}`,
  );
}
