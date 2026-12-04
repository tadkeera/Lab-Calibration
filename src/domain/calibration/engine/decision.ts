import { localized } from '@/domain/shared/localized';
import type { LocalizedText } from '@/domain/shared/types';
import type { CriterionApprovalStatus } from '@/domain/criteria/types';
import type { CompatibilityStatus } from '@/domain/devices/types';
import type { TestCode } from '../testDefinitions';
import type { TestDecision, TestOutcome, OverallStatus } from '../types';
import { limitText } from './calc';
import type { ParameterEvaluation } from './evaluate';

/**
 * Decisions.
 *
 * A test passes only when every mandatory criterion is evaluated and met. A criterion
 * that is not configured, or a value that cannot be compared, leaves the test pending
 * review. An overall PASS additionally requires all nine tests to be executed, every
 * mandatory criterion to be approved and the instrument compatibility to be verified.
 */

export interface TestDecisionResult {
  outcome: TestOutcome;
  decision: TestDecision;
  /** Explanation of every failed or unresolved mandatory criterion. */
  reasons: LocalizedText[];
}

function where(evaluation: ParameterEvaluation): LocalizedText {
  const scope = evaluation.parameter.scopeLabel;
  const label = evaluation.parameter.label;
  return scope
    ? localized(`${scope.en} · ${label.en}`, `${scope.ar ?? scope.en} · ${label.ar ?? label.en}`)
    : label;
}

function numberText(value: number | null): string {
  if (value === null) return '—';
  if (Number.isInteger(value)) return String(value);
  const text = value.toPrecision(10);
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text;
}

function failureReason(evaluation: ParameterEvaluation): LocalizedText {
  const subject = where(evaluation);
  const value = numberText(evaluation.evaluatedValue);
  const unit = evaluation.criterion?.unit ?? '';
  const limit = limitText(evaluation.criterion);
  return localized(
    `${subject.en}: ${value}${unit ? ` ${unit}` : ''} — ${limit.en} Not met.`,
    `${subject.ar}: ${value}${unit ? ` ${unit}` : ''} — ${limit.ar} غير مستوفى.`,
  );
}

function pendingReason(evaluation: ParameterEvaluation): LocalizedText {
  const subject = where(evaluation);
  const note = evaluation.note;
  return localized(
    `${subject.en}: ${note?.en ?? 'not evaluated.'}`,
    `${subject.ar}: ${note?.ar ?? note?.en ?? 'غير مقيَّمة.'}`,
  );
}

export function decideTest(evaluations: readonly ParameterEvaluation[]): TestDecisionResult {
  const mandatory = evaluations.filter((evaluation) => evaluation.criterion?.mandatory === true);
  const failed = mandatory.filter((evaluation) => evaluation.outcome === 'DOES_NOT_MEET');
  if (failed.length > 0) {
    return {
      outcome: 'DOES_NOT_MEET',
      decision: 'FAIL',
      reasons: failed.map(failureReason),
    };
  }
  const pending = mandatory.filter((evaluation) => evaluation.outcome === 'NOT_EVALUATED');
  if (pending.length > 0) {
    return {
      outcome: 'INDETERMINATE',
      decision: 'PENDING_REVIEW',
      reasons: pending.map(pendingReason),
    };
  }
  return { outcome: 'MEETS', decision: 'PASS', reasons: [] };
}

export interface OverallTestState {
  testCode: TestCode;
  decision: TestDecision;
  /** Approval status of every mandatory criterion applied to the test. */
  mandatoryApproval: readonly CriterionApprovalStatus[];
}

export interface OverallEvaluation {
  overallStatus: OverallStatus;
  reasons: LocalizedText[];
}

function testList(tests: readonly OverallTestState[]): LocalizedText {
  const codes = tests.map((test) => test.testCode).join(', ');
  return localized(codes, codes);
}

/**
 * Overall status of a session.
 *
 * `PASS` is only returned when all nine tests are executed and pass, every mandatory
 * criterion is approved and the instrument compatibility is verified. Otherwise the
 * reasons explain what is missing.
 */
export function evaluateOverall(
  tests: readonly OverallTestState[],
  compatibilityStatus: CompatibilityStatus,
): OverallEvaluation {
  const executed = tests.filter((test) => test.decision !== 'NOT_EXECUTED');
  if (executed.length === 0) {
    return {
      overallStatus: 'NOT_EVALUATED',
      reasons: [localized('No test has been calculated yet.', 'لم يتم حساب أي اختبار بعد.')],
    };
  }

  const reasons: LocalizedText[] = [];
  const failed = tests.filter((test) => test.decision === 'FAIL');
  if (failed.length > 0) {
    reasons.push(
      localized(
        `Failed tests: ${testList(failed).en}.`,
        `اختبارات غير مستوفية: ${testList(failed).ar}.`,
      ),
    );
  }

  const notExecuted = tests.filter((test) => test.decision === 'NOT_EXECUTED');
  if (notExecuted.length > 0) {
    reasons.push(
      localized(
        `Tests without complete raw data: ${testList(notExecuted).en}.`,
        `اختبارات بدون بيانات أولية مكتملة: ${testList(notExecuted).ar}.`,
      ),
    );
  }

  const pending = tests.filter((test) => test.decision === 'PENDING_REVIEW');
  if (pending.length > 0) {
    reasons.push(
      localized(
        `Tests pending review: ${testList(pending).en}.`,
        `اختبارات بانتظار المراجعة: ${testList(pending).ar}.`,
      ),
    );
  }

  const unapproved = tests.filter((test) =>
    test.mandatoryApproval.some((status) => status !== 'APPROVED'),
  );
  if (unapproved.length > 0) {
    reasons.push(
      localized(
        `Mandatory acceptance criteria are not approved for: ${testList(unapproved).en}.`,
        `معايير القبول الإلزامية غير معتمدة لـ: ${testList(unapproved).ar}.`,
      ),
    );
  }

  if (compatibilityStatus !== 'VERIFIED') {
    reasons.push(
      localized(
        'The compatibility of the instrument with the calibration method is not verified.',
        'لم يتم التحقق من توافق الجهاز مع طريقة المعايرة.',
      ),
    );
  }

  if (failed.length > 0) {
    return { overallStatus: 'FAIL', reasons };
  }
  if (reasons.length > 0) {
    return { overallStatus: 'PENDING_REVIEW', reasons };
  }
  return { overallStatus: 'PASS', reasons: [] };
}
