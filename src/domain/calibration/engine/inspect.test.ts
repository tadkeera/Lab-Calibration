import { describe, expect, it } from 'vitest';
import { TEST_CODES } from '../testDefinitions';
import { validTestData } from '@/test/hplcData';
import { parseGraphSpec } from './graphSpec';
import { inspectTestData } from './inspect';
import { getTestModule } from './registry';
import { CRITERIA_SEED } from '@/domain/criteria/seed';
import type { TestData } from './types';

const criteriaFor = (code: (typeof TEST_CODES)[number]) =>
  CRITERIA_SEED.filter((criterion) => criterion.testCode === code);

describe('inspectTestData', () => {
  it('never throws for empty data of any test', () => {
    for (const code of TEST_CODES) {
      const data: TestData = { inputs: {}, readings: [] };
      const inspection = inspectTestData(code, data);
      expect(inspection.ready).toBe(false);
      expect(inspection.hasData).toBe(false);
      expect(inspection.errorCount).toBeGreaterThan(0);
    }
  });

  it('accepts complete data and reports no blocking issue', () => {
    for (const code of TEST_CODES) {
      const inspection = inspectTestData(code, validTestData(code));
      expect(inspection.ready, code).toBe(true);
      expect(inspection.hasData, code).toBe(true);
    }
  });

  it('reports an impossible measurement as a blocking issue', () => {
    const data = validTestData('HPLC-08');
    const first = data.readings[0];
    expect(first).toBeDefined();
    data.readings[0] = { rowKey: 'SEQ-01', values: { ...first?.values, peakArea: 0 } };
    const inspection = inspectTestData('HPLC-08', data);
    expect(inspection.ready).toBe(false);
    expect(inspection.issues.some((issue) => issue.code === 'DIVISION_BY_ZERO')).toBe(true);
  });
});

describe('parseGraphSpec', () => {
  it('accepts the specifications produced by the modules', () => {
    for (const code of TEST_CODES) {
      const module = getTestModule(code);
      const calculation = module.calculate(validTestData(code), criteriaFor(code));
      for (const graph of calculation.graphs) {
        expect(
          parseGraphSpec(JSON.parse(JSON.stringify(graph.spec))),
          graph.graphKey,
        ).not.toBeNull();
      }
    }
  });

  it('rejects foreign or damaged records', () => {
    expect(parseGraphSpec(null)).toBeNull();
    expect(parseGraphSpec('graph')).toBeNull();
    expect(parseGraphSpec({})).toBeNull();
    expect(parseGraphSpec({ title: { en: 'x' }, xAxis: {}, yAxis: {} })).toBeNull();
    const valid = getTestModule('HPLC-01').calculate(
      validTestData('HPLC-01'),
      criteriaFor('HPLC-01'),
    ).graphs[0]?.spec;
    expect(valid).toBeDefined();
    const damaged = JSON.parse(JSON.stringify(valid)) as Record<string, unknown>;
    (damaged.series as unknown[])[0] = { key: 'x' };
    expect(parseGraphSpec(damaged)).toBeNull();
  });
});
