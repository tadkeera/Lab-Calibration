import { describe, expect, it } from 'vitest';
import { CRITERIA_SEED } from '@/domain/criteria/seed';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import { parameter } from './calc';
import { dec } from './decimal';
import { buildCriterionSnapshot, evaluateParameter } from './evaluate';

const base = CRITERIA_SEED[0] as AcceptanceCriterion;

function criterion(overrides: Partial<AcceptanceCriterion>): AcceptanceCriterion {
  return { ...base, ...overrides };
}

function value(number: number, nominal: number | null = null) {
  return parameter('P', { en: 'P', ar: null }, number, 'u', 'f', 'MEASUREMENT', null, nominal);
}

describe('evaluateParameter', () => {
  it('applies an inclusive upper limit', () => {
    const limit = criterion({ operator: 'LTE', limitValue: 1.0, evaluationMode: 'DIRECT' });
    expect(evaluateParameter(value(0.9), limit).outcome).toBe('MEETS');
    expect(evaluateParameter(value(1.0), limit).outcome).toBe('MEETS');
    expect(evaluateParameter(value(1.0001), limit).outcome).toBe('DOES_NOT_MEET');
  });

  it('applies an inclusive lower limit', () => {
    const limit = criterion({ operator: 'GTE', limitValue: 0.99, evaluationMode: 'DIRECT' });
    expect(evaluateParameter(value(0.99), limit).outcome).toBe('MEETS');
    expect(evaluateParameter(value(0.9899), limit).outcome).toBe('DOES_NOT_MEET');
  });

  it('applies strict limits', () => {
    const below = criterion({ operator: 'LT', limitValue: 2, evaluationMode: 'DIRECT' });
    const above = criterion({ operator: 'GT', limitValue: 2, evaluationMode: 'DIRECT' });
    expect(evaluateParameter(value(2), below).outcome).toBe('DOES_NOT_MEET');
    expect(evaluateParameter(value(2), above).outcome).toBe('DOES_NOT_MEET');
    expect(evaluateParameter(value(1.9), below).outcome).toBe('MEETS');
    expect(evaluateParameter(value(2.1), above).outcome).toBe('MEETS');
  });

  it('applies a between range inclusively', () => {
    const range = criterion({
      operator: 'BETWEEN',
      limitValue: null,
      limitMin: 270,
      limitMax: 274,
      evaluationMode: 'DIRECT',
    });
    expect(evaluateParameter(value(270), range).outcome).toBe('MEETS');
    expect(evaluateParameter(value(274), range).outcome).toBe('MEETS');
    expect(evaluateParameter(value(269.99), range).outcome).toBe('DOES_NOT_MEET');
    expect(evaluateParameter(value(274.01), range).outcome).toBe('DOES_NOT_MEET');
  });

  it('compares the magnitude in absolute-deviation mode', () => {
    const limit = criterion({
      operator: 'LTE',
      limitValue: 2.0,
      evaluationMode: 'ABSOLUTE_DEVIATION',
    });
    const result = evaluateParameter(value(-1.5), limit);
    expect(result.evaluatedValue).toBe(1.5);
    expect(result.outcome).toBe('MEETS');
    expect(evaluateParameter(value(-2.5), limit).outcome).toBe('DOES_NOT_MEET');
  });

  it('compares the relative deviation in percentage-deviation mode', () => {
    const limit = criterion({
      operator: 'LTE',
      limitValue: 2.0,
      evaluationMode: 'PERCENTAGE_DEVIATION',
    });
    const result = evaluateParameter(value(52, 50), limit);
    expect(result.evaluatedValue).toBe(4);
    expect(result.outcome).toBe('DOES_NOT_MEET');
    expect(evaluateParameter(value(50.9, 50), limit).outcome).toBe('MEETS');
  });

  it('does not evaluate a relative deviation without a nominal value', () => {
    const limit = criterion({
      operator: 'LTE',
      limitValue: 2.0,
      evaluationMode: 'PERCENTAGE_DEVIATION',
    });
    const result = evaluateParameter(value(52), limit);
    expect(result.outcome).toBe('NOT_EVALUATED');
    expect(result.note?.en).toContain('nominal');
  });

  it('reports a parameter without criterion as not evaluated', () => {
    const result = evaluateParameter(value(1), null);
    expect(result.outcome).toBe('NOT_EVALUATED');
    expect(result.criterion).toBeNull();
  });

  it('reports a criterion without limit as not evaluated', () => {
    const result = evaluateParameter(value(1), criterion({ operator: null, limitValue: null }));
    expect(result.outcome).toBe('NOT_EVALUATED');
    expect(result.evaluatedValue).toBe(1);
  });

  it('reports a missing value as not evaluated', () => {
    const result = evaluateParameter(
      parameter('P', { en: 'P', ar: null }, null, 'u', 'f', 'MEASUREMENT'),
      criterion({ operator: 'LTE', limitValue: 1 }),
    );
    expect(result.outcome).toBe('NOT_EVALUATED');
  });

  it('decides on the exact decimal value, not on a double conversion', () => {
    const limit = criterion({ operator: 'LTE', limitValue: 1, evaluationMode: 'DIRECT' });
    const justAbove = parameter(
      'P',
      { en: 'P', ar: null },
      dec('1.00000000000000000001'),
      'u',
      'f',
      'MEASUREMENT',
    );
    // As a double the value is exactly 1; as a decimal it exceeds the limit.
    expect(justAbove.value).toBe(1);
    expect(evaluateParameter(justAbove, limit).outcome).toBe('DOES_NOT_MEET');
  });
});

describe('buildCriterionSnapshot', () => {
  it('copies the revision that produced the decision', () => {
    const snapshot = buildCriterionSnapshot(
      criterion({ id: 'crit-x', revision: 3 }),
      '2026-12-04T10:00:00.000Z',
    );
    expect(snapshot.criterionId).toBe('crit-x');
    expect(snapshot.revision).toBe(3);
    expect(snapshot.mandatory).toBe(base.mandatory);
    expect(snapshot.approvalStatus).toBe(base.approvalStatus);
    expect(snapshot.snapshotAt).toBe('2026-12-04T10:00:00.000Z');
    expect(snapshot).not.toHaveProperty('notes');
  });
});
