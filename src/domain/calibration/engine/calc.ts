import { localized } from '@/domain/shared/localized';
import type { LocalizedText } from '@/domain/shared/types';
import type { AcceptanceCriterion, ComparisonOperator } from '@/domain/criteria/types';
import type { ResultCategory } from '../types';
import { dec, decimalFromRaw, toNumber } from './decimal';
import type { Decimal } from './decimal';
import { EngineDataError, error, joinText } from './issues';
import type { CalculatedParameter, ReadingValues } from './types';

/** Small helpers shared by the test modules. */

const INVALID_NUMBER = localized('a valid number is required', 'يلزم إدخال رقم صحيح');
const DIVISION_BY_ZERO = localized(
  'division by zero: the denominator is zero',
  'قسمة على صفر: المقام يساوي صفراً',
);

/** Decimal value of a required numeric reading. Throws when it is missing or invalid. */
export function requireDecimal(
  values: ReadingValues,
  key: string,
  where: LocalizedText,
  rowKey: string | null = null,
): Decimal {
  const value = decimalFromRaw(values[key]);
  if (value === null) {
    throw new EngineDataError([
      error('INVALID_NUMBER', joinText(': ', where, INVALID_NUMBER), { rowKey, fieldKey: key }),
    ]);
  }
  return value;
}

/** Decimal value of an optional numeric reading; `null` when nothing was entered. */
export function optionalDecimal(values: ReadingValues, key: string): Decimal | null {
  return decimalFromRaw(values[key]);
}

export function requireText(
  values: ReadingValues,
  key: string,
  where: LocalizedText,
  rowKey: string | null = null,
): string {
  const value = values[key];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EngineDataError([
      error(
        'MISSING_VALUE',
        joinText(': ', where, localized('a value is required', 'القيمة مطلوبة')),
        { rowKey, fieldKey: key },
      ),
    ]);
  }
  return value;
}

/** Division that refuses a zero denominator instead of returning infinity. */
export function divide(
  numerator: Decimal,
  denominator: Decimal,
  context: LocalizedText,
  location: { rowKey?: string | null; fieldKey?: string | null } = {},
): Decimal {
  if (denominator.isZero()) {
    throw new EngineDataError([
      error('DIVISION_BY_ZERO', joinText(': ', context, DIVISION_BY_ZERO), location),
    ]);
  }
  return numerator.div(denominator);
}

/** The criterion in force for a calculated parameter, if one is configured. */
export function criterionFor(
  criteria: readonly AcceptanceCriterion[],
  parameterKey: string,
): AcceptanceCriterion | null {
  return criteria.find((criterion) => criterion.parameterKey === parameterKey) ?? null;
}

const OPERATOR_SYMBOLS: Record<Exclude<ComparisonOperator, 'BETWEEN'>, string> = {
  LTE: '≤',
  GTE: '≥',
  LT: '<',
  GT: '>',
};

/** Readable text of an acceptance limit, for graph notes and result summaries. */
export function limitText(criterion: AcceptanceCriterion | null): LocalizedText {
  if (!criterion || criterion.operator === null) {
    return localized('No acceptance limit is configured.', 'لا يوجد حد قبول مُهيأ.');
  }
  const unit = criterion.unit ? ` ${criterion.unit}` : '';
  if (criterion.operator === 'BETWEEN') {
    return localized(
      `Acceptance: ${criterion.limitMin} to ${criterion.limitMax}${unit}.`,
      `القبول: من ${criterion.limitMin} إلى ${criterion.limitMax}${unit}.`,
    );
  }
  return localized(
    `Acceptance: ${OPERATOR_SYMBOLS[criterion.operator]} ${criterion.limitValue}${unit}.`,
    `القبول: ${OPERATOR_SYMBOLS[criterion.operator]} ${criterion.limitValue}${unit}.`,
  );
}

/** `label: value unit` in both languages, for graph notes and summaries. */
export function note(label: LocalizedText, value: string, unit = ''): LocalizedText {
  const suffix = unit.length > 0 ? ` ${unit}` : '';
  return localized(`${label.en}: ${value}${suffix}`, `${label.ar ?? label.en}: ${value}${suffix}`);
}

export interface ParameterScope {
  key: string;
  label: LocalizedText;
}

/** Builds a calculated parameter; decimal values are stored at full precision. */
export function parameter(
  parameterKey: string,
  label: LocalizedText,
  value: Decimal | number | null,
  unit: string,
  formula: string,
  category: ResultCategory,
  scope: ParameterScope | null = null,
  nominal: Decimal | number | null = null,
): CalculatedParameter {
  return {
    parameterKey,
    label,
    category,
    value: value === null ? null : typeof value === 'number' ? value : toNumber(value),
    exact: value === null ? null : typeof value === 'number' ? dec(value) : value,
    unit,
    formula,
    scopeKey: scope?.key ?? null,
    scopeLabel: scope?.label ?? null,
    nominal: nominal === null ? null : typeof nominal === 'number' ? nominal : toNumber(nominal),
  };
}
