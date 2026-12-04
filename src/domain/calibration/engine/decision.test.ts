import { describe, expect, it } from 'vitest';
import { CRITERIA_SEED } from '@/domain/criteria/seed';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import { parameter } from './calc';
import { decideTest, evaluateOverall, type OverallTestState } from './decision';
import { evaluateParameter, type ParameterEvaluation } from './evaluate';
import type { TestCode } from '../testDefinitions';

const base = CRITERIA_SEED[0] as AcceptanceCriterion;

function criterion(overrides: Partial<AcceptanceCriterion>): AcceptanceCriterion {
  return { ...base, ...overrides };
}

function evaluation(
  value: number,
  criterionOverrides: Partial<AcceptanceCriterion>,
): ParameterEvaluation {
  return evaluateParameter(
    parameter('P', { en: 'Parameter', ar: 'القيمة' }, value, '%', 'f', 'MEASUREMENT'),
    criterion({ operator: 'LTE', limitValue: 1, evaluationMode: 'DIRECT', ...criterionOverrides }),
  );
}

const ALL_TESTS: TestCode[] = [
  'HPLC-01',
  'HPLC-02',
  'HPLC-03',
  'HPLC-04',
  'HPLC-05',
  'HPLC-06',
  'HPLC-07',
  'HPLC-08',
  'HPLC-09',
];

function states(
  overrides: Partial<Record<TestCode, Partial<OverallTestState>>> = {},
): OverallTestState[] {
  return ALL_TESTS.map((testCode) => ({
    testCode,
    decision: 'PASS' as const,
    mandatoryApproval: ['APPROVED' as const],
    ...overrides[testCode],
  }));
}

describe('decideTest', () => {
  it('passes when every mandatory criterion is met', () => {
    const result = decideTest([
      evaluation(0.5, { mandatory: true }),
      evaluation(0.9, { mandatory: true, parameterKey: 'Q' }),
    ]);
    expect(result.decision).toBe('PASS');
    expect(result.outcome).toBe('MEETS');
    expect(result.reasons).toHaveLength(0);
  });

  it('fails when a mandatory criterion is not met and explains it', () => {
    const result = decideTest([
      evaluation(0.5, { mandatory: true }),
      evaluation(1.4, { mandatory: true }),
    ]);
    expect(result.decision).toBe('FAIL');
    expect(result.outcome).toBe('DOES_NOT_MEET');
    expect(result.reasons).toHaveLength(1);
    expect(result.reasons[0]?.en).toContain('1.4');
  });

  it('is pending review when a mandatory criterion cannot be evaluated', () => {
    const result = decideTest([
      evaluation(0.5, { mandatory: true }),
      evaluation(0.5, { mandatory: true, operator: null, limitValue: null }),
    ]);
    expect(result.decision).toBe('PENDING_REVIEW');
    expect(result.outcome).toBe('INDETERMINATE');
    expect(result.reasons).toHaveLength(1);
  });

  it('prefers FAIL over PENDING_REVIEW', () => {
    const result = decideTest([
      evaluation(2, { mandatory: true }),
      evaluation(0.5, { mandatory: true, operator: null, limitValue: null }),
    ]);
    expect(result.decision).toBe('FAIL');
  });

  it('ignores informational criteria for the decision', () => {
    const result = decideTest([
      evaluation(0.5, { mandatory: true }),
      evaluation(99, { mandatory: false }),
    ]);
    expect(result.decision).toBe('PASS');
  });
});

describe('evaluateOverall', () => {
  it('passes only when all nine tests pass with approved criteria and verified compatibility', () => {
    const result = evaluateOverall(states(), 'VERIFIED');
    expect(result.overallStatus).toBe('PASS');
    expect(result.reasons).toHaveLength(0);
  });

  it('is not evaluated when no test has been calculated', () => {
    const result = evaluateOverall(
      states(Object.fromEntries(ALL_TESTS.map((code) => [code, { decision: 'NOT_EXECUTED' }]))),
      'VERIFIED',
    );
    expect(result.overallStatus).toBe('NOT_EVALUATED');
  });

  it('fails when a mandatory test fails', () => {
    const result = evaluateOverall(states({ 'HPLC-06': { decision: 'FAIL' } }), 'VERIFIED');
    expect(result.overallStatus).toBe('FAIL');
    expect(result.reasons[0]?.en).toContain('HPLC-06');
  });

  it('is pending review when a test is missing', () => {
    const result = evaluateOverall(states({ 'HPLC-09': { decision: 'NOT_EXECUTED' } }), 'VERIFIED');
    expect(result.overallStatus).toBe('PENDING_REVIEW');
    expect(result.reasons[0]?.en).toContain('HPLC-09');
  });

  it('is pending review when a test is pending review', () => {
    const result = evaluateOverall(
      states({ 'HPLC-02': { decision: 'PENDING_REVIEW' } }),
      'VERIFIED',
    );
    expect(result.overallStatus).toBe('PENDING_REVIEW');
  });

  it('never passes with a mandatory criterion that is not approved', () => {
    const result = evaluateOverall(
      states({ 'HPLC-02': { mandatoryApproval: ['PENDING_TECHNICAL_APPROVAL'] } }),
      'VERIFIED',
    );
    expect(result.overallStatus).toBe('PENDING_REVIEW');
    expect(result.reasons[0]?.en).toContain('not approved');
  });

  it('never passes with a mandatory criterion that is not configured', () => {
    const result = evaluateOverall(
      states({ 'HPLC-02': { mandatoryApproval: ['NOT_CONFIGURED'] } }),
      'VERIFIED',
    );
    expect(result.overallStatus).toBe('PENDING_REVIEW');
  });

  it('never passes with unverified instrument compatibility', () => {
    expect(evaluateOverall(states(), 'UNVERIFIED').overallStatus).toBe('PENDING_REVIEW');
    expect(evaluateOverall(states(), 'REVIEW_REQUIRED').overallStatus).toBe('PENDING_REVIEW');
    expect(evaluateOverall(states(), 'NOT_COMPATIBLE').overallStatus).toBe('PENDING_REVIEW');
  });

  it('reports FAIL even when other reasons are pending', () => {
    const result = evaluateOverall(
      states({
        'HPLC-01': { decision: 'FAIL' },
        'HPLC-02': { mandatoryApproval: ['PENDING_TECHNICAL_APPROVAL'] },
      }),
      'UNVERIFIED',
    );
    expect(result.overallStatus).toBe('FAIL');
    expect(result.reasons).toHaveLength(3);
  });
});
