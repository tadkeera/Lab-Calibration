import { describe, expect, it } from 'vitest';
import type { useTranslation } from 'react-i18next';
import '@/core/i18n';
import { formatCriterionLimit, unitLabel } from './criteriaFormat';
import type { AcceptanceCriterion } from '@/domain/criteria/types';

type LimitFields = Pick<
  AcceptanceCriterion,
  'operator' | 'limitValue' | 'limitMin' | 'limitMax' | 'unit'
>;

/** Minimal stand-in for the i18n `t` function used by the formatter. */
const t = ((key: string) =>
  key === 'criteria.limit.notConfigured' ? 'Not configured' : key) as ReturnType<
  typeof useTranslation
>['t'];

function limit(overrides: Partial<LimitFields>): LimitFields {
  return {
    operator: 'LTE',
    limitValue: 1,
    limitMin: null,
    limitMax: null,
    unit: '%',
    ...overrides,
  };
}

describe('formatCriterionLimit', () => {
  it('formats a less-than-or-equal limit with its unit', () => {
    expect(formatCriterionLimit(limit({}), 'en', t)).toBe('≤ 1 %');
  });

  it('formats a greater-than-or-equal limit without rounding the value', () => {
    expect(
      formatCriterionLimit(limit({ operator: 'GTE', limitValue: 0.99, unit: '' }), 'en', t),
    ).toBe('≥ 0.99');
  });

  it('formats a range', () => {
    expect(
      formatCriterionLimit(
        limit({ operator: 'BETWEEN', limitValue: null, limitMin: 270, limitMax: 274, unit: 'nm' }),
        'en',
        t,
      ),
    ).toBe('270 – 274 nm');
  });

  it('reports a criterion without a limit as not configured', () => {
    expect(formatCriterionLimit(limit({ operator: null, limitValue: null }), 'en', t)).toBe(
      'Not configured',
    );
  });

  it('keeps Latin digits in Arabic', () => {
    expect(formatCriterionLimit(limit({ limitValue: 2, unit: '°C' }), 'ar', t)).toBe('≤ 2 °C');
  });
});

describe('unitLabel', () => {
  it('translates known units', () => {
    expect(unitLabel('hours', 'en')).toBe('hours');
    expect(unitLabel('hours', 'ar')).toBe('ساعة');
    expect(unitLabel('percentage points', 'ar')).toBe('نقطة مئوية');
  });

  it('describes a dimensionless quantity', () => {
    expect(unitLabel('', 'en')).toBe('unitless');
  });

  it('keeps unknown units unchanged', () => {
    expect(unitLabel('mL/min', 'ar')).toBe('mL/min');
  });
});
