import { localized } from '@/domain/shared/localized';
import type { LocalizedText, ISODateTime } from '@/domain/shared/types';
import type { AcceptanceCriterion, CriterionSnapshot } from '@/domain/criteria/types';
import type { ResultOutcome } from '../types';
import { HUNDRED, dec } from './decimal';
import type { Decimal } from './decimal';
import type { CalculatedParameter } from './types';

/**
 * Evaluation of a calculated value against an acceptance criterion.
 *
 * The comparison is made on decimal values, so a result is never decided on a value
 * that was rounded for display. A criterion without a limit, or a value that cannot
 * be compared, is reported as `NOT_EVALUATED` — never as a pass.
 */

export interface ParameterEvaluation {
  parameter: CalculatedParameter;
  criterion: AcceptanceCriterion | null;
  /** Value actually compared with the limit, in the unit of the criterion. */
  evaluatedValue: number | null;
  outcome: ResultOutcome;
  /** Why the value could not be evaluated, when applicable. */
  note: LocalizedText | null;
}

const NO_CRITERION = localized(
  'No acceptance criterion is configured for this parameter.',
  'لا يوجد معيار قبول مُهيأ لهذه القيمة.',
);
const NO_LIMIT = localized(
  'No acceptance limit is configured; the value is reported for information.',
  'لا يوجد حد قبول مُهيأ؛ تُعرض القيمة للعلم فقط.',
);
const NO_VALUE = localized('The value could not be calculated.', 'لم يتم حساب القيمة.');
const NO_NOMINAL = localized(
  'The nominal value required for a relative deviation is not available.',
  'القيمة الاسمية المطلوبة لحساب الانحراف النسبي غير متوفرة.',
);
const LIMIT_NOT_SET = localized('The acceptance limit is not defined.', 'حد القبول غير محدد.');

/** Immutable copy of the criterion revision that produced a decision. */
export function buildCriterionSnapshot(
  criterion: AcceptanceCriterion,
  at: ISODateTime,
): CriterionSnapshot {
  return {
    criterionId: criterion.id,
    code: criterion.code,
    revision: criterion.revision,
    parameter: criterion.parameter,
    operator: criterion.operator,
    evaluationMode: criterion.evaluationMode,
    limitValue: criterion.limitValue,
    limitMin: criterion.limitMin,
    limitMax: criterion.limitMax,
    unit: criterion.unit,
    scope: criterion.scope,
    mandatory: criterion.mandatory,
    criterionClass: criterion.criterionClass,
    sourceDocumentCode: criterion.sourceDocumentCode,
    sourceDocumentTitle: criterion.sourceDocumentTitle,
    sourceRevision: criterion.sourceRevision,
    sourcePages: criterion.sourcePages,
    sourceSection: criterion.sourceSection,
    methodCode: criterion.methodCode,
    methodVersion: criterion.methodVersion,
    origin: criterion.origin,
    approvalStatus: criterion.approvalStatus,
    approvedByName: criterion.approvedByName,
    approvalDate: criterion.approvalDate,
    snapshotAt: at,
  };
}

function compare(value: Decimal, criterion: AcceptanceCriterion): boolean | null {
  switch (criterion.operator) {
    case 'LTE':
      return criterion.limitValue === null ? null : value.lte(dec(criterion.limitValue));
    case 'GTE':
      return criterion.limitValue === null ? null : value.gte(dec(criterion.limitValue));
    case 'LT':
      return criterion.limitValue === null ? null : value.lt(dec(criterion.limitValue));
    case 'GT':
      return criterion.limitValue === null ? null : value.gt(dec(criterion.limitValue));
    case 'BETWEEN':
      if (criterion.limitMin === null || criterion.limitMax === null) return null;
      return value.gte(dec(criterion.limitMin)) && value.lte(dec(criterion.limitMax));
    case null:
      return null;
  }
}

/**
 * Evaluates one calculated parameter.
 *
 * - `DIRECT`: the value itself is compared with the limit.
 * - `ABSOLUTE_DEVIATION`: the magnitude of the value (a signed deviation) is compared.
 * - `PERCENTAGE_DEVIATION`: `|value − nominal| / |nominal| × 100` is compared.
 */
export function evaluateParameter(
  parameter: CalculatedParameter,
  criterion: AcceptanceCriterion | null,
): ParameterEvaluation {
  if (criterion === null) {
    return {
      parameter,
      criterion,
      evaluatedValue: null,
      outcome: 'NOT_EVALUATED',
      note: NO_CRITERION,
    };
  }
  if (parameter.value === null) {
    return { parameter, criterion, evaluatedValue: null, outcome: 'NOT_EVALUATED', note: NO_VALUE };
  }

  const value = parameter.exact ?? dec(parameter.value);
  let evaluated: Decimal | null;
  if (criterion.evaluationMode === 'ABSOLUTE_DEVIATION') {
    evaluated = value.abs();
  } else if (criterion.evaluationMode === 'PERCENTAGE_DEVIATION') {
    if (parameter.nominal === null || dec(parameter.nominal).isZero()) {
      return {
        parameter,
        criterion,
        evaluatedValue: null,
        outcome: 'NOT_EVALUATED',
        note: NO_NOMINAL,
      };
    }
    const nominal = dec(parameter.nominal);
    evaluated = value.minus(nominal).abs().div(nominal.abs()).times(HUNDRED);
  } else {
    evaluated = value;
  }

  const evaluatedValue = evaluated.toNumber();
  if (criterion.operator === null) {
    return { parameter, criterion, evaluatedValue, outcome: 'NOT_EVALUATED', note: NO_LIMIT };
  }
  const meets = compare(evaluated, criterion);
  if (meets === null) {
    return { parameter, criterion, evaluatedValue, outcome: 'NOT_EVALUATED', note: LIMIT_NOT_SET };
  }
  return {
    parameter,
    criterion,
    evaluatedValue,
    outcome: meets ? 'MEETS' : 'DOES_NOT_MEET',
    note: null,
  };
}
