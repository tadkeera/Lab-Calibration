import { describe, expect, it } from 'vitest';
import { CRITERIA_SEED } from '@/domain/criteria/seed';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import { validTestData } from '@/test/hplcData';
import type { TestCode } from '../testDefinitions';
import { EngineDataError } from './issues';
import { inspectTestData } from './inspect';
import { TEST_MODULES, getTestModule } from './registry';
import type { CalculatedParameter, TestData } from './types';

function criteriaFor(testCode: TestCode): AcceptanceCriterion[] {
  return CRITERIA_SEED.filter((criterion) => criterion.testCode === testCode);
}

function errors(data: TestData, testCode: TestCode): string[] {
  return getTestModule(testCode)
    .validate(data)
    .filter((issue) => issue.severity === 'ERROR')
    .map((issue) => issue.code);
}

function find(parameters: CalculatedParameter[], key: string, scope?: string | null) {
  return parameters.find(
    (parameter) =>
      parameter.parameterKey === key && (scope === undefined || parameter.scopeKey === scope),
  );
}

function withoutRow(data: TestData, rowKey: string): TestData {
  return { ...data, readings: data.readings.filter((reading) => reading.rowKey !== rowKey) };
}

function withValue(
  data: TestData,
  rowKey: string,
  key: string,
  value: number | string | null,
): TestData {
  return {
    ...data,
    readings: data.readings.map((reading) =>
      reading.rowKey === rowKey
        ? { ...reading, values: { ...reading.values, [key]: value } }
        : reading,
    ),
  };
}

describe('test module registry', () => {
  it('contains exactly the nine HPLC tests', () => {
    expect(Object.keys(TEST_MODULES)).toEqual([
      'HPLC-01',
      'HPLC-02',
      'HPLC-03',
      'HPLC-04',
      'HPLC-05',
      'HPLC-06',
      'HPLC-07',
      'HPLC-08',
      'HPLC-09',
    ]);
  });

  it('has no module for Lamp Reference Energy', () => {
    expect(Object.keys(TEST_MODULES).some((code) => code.toLowerCase().includes('energy'))).toBe(
      false,
    );
  });

  it('accepts the valid fixture of every test and produces graphs', () => {
    for (const code of Object.keys(TEST_MODULES) as TestCode[]) {
      const module = getTestModule(code);
      const data = validTestData(code);
      expect(errors(data, code), code).toEqual([]);
      const calculation = module.calculate(data, criteriaFor(code));
      expect(calculation.parameters.length, code).toBeGreaterThan(0);
      expect(calculation.graphs.length, code).toBeGreaterThan(0);
      expect(inspectTestData(code, data).ready, code).toBe(true);
    }
  });

  it('reports missing data instead of calculating with zero', () => {
    for (const code of Object.keys(TEST_MODULES) as TestCode[]) {
      const inspection = inspectTestData(code, { inputs: {}, readings: [] });
      expect(inspection.ready, code).toBe(false);
      expect(inspection.hasData, code).toBe(false);
      expect(
        inspection.issues.some((issue) => issue.code === 'NO_DATA'),
        code,
      ).toBe(true);
    }
  });
});

describe('HPLC-01 flow rate accuracy', () => {
  const code: TestCode = 'HPLC-01';
  const module = getTestModule(code);
  const criteria = criteriaFor(code);

  it('enforces three setpoints with ten readings each', () => {
    expect(module.input.rows).toHaveLength(30);
    for (const [index, setFlow] of [1.0, 1.5, 2.0].entries()) {
      const rows = module.input.rows.filter((row) => row.fixed.setFlowMlMin === setFlow);
      expect(rows).toHaveLength(10);
      expect(rows.map((row) => row.fixed.readingNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      expect(rows[0]?.rowKey).toBe(`S${index + 1}-R01`);
    }
  });

  it('calculates actual flow and deviation for every reading and statistics per setpoint', () => {
    const calculation = module.calculate(validTestData(code), criteria);
    const first = find(calculation.parameters, 'FLOW_ACTUAL', 'S1-R01');
    // Reading 1 of the fixture collects 10.0 mL in 9.964 min.
    expect(first?.value).toBeCloseTo(10 / 9.964, 10);
    expect(find(calculation.parameters, 'FLOW_ABS_DEV_PCT', 'S1-R01')?.value).toBeLessThan(0.5);

    const perReading = calculation.parameters.filter((p) => p.parameterKey === 'FLOW_ABS_DEV_PCT');
    expect(perReading).toHaveLength(30);

    for (const setKey of ['S1', 'S2', 'S3']) {
      expect(find(calculation.parameters, 'FLOW_MEAN', setKey)).toBeDefined();
      expect(find(calculation.parameters, 'FLOW_SD', setKey)).toBeDefined();
      expect(find(calculation.parameters, 'FLOW_RSD_PCT', setKey)).toBeDefined();
      expect(find(calculation.parameters, 'FLOW_MIN', setKey)).toBeDefined();
      expect(find(calculation.parameters, 'FLOW_MAX', setKey)).toBeDefined();
      expect(find(calculation.parameters, 'FLOW_MAX_ABS_DEV_PCT', setKey)).toBeDefined();
    }
  });

  it('generates three independent graphs with the set flow and the acceptance boundaries', () => {
    const calculation = module.calculate(validTestData(code), criteria);
    expect(calculation.graphs.map((graph) => graph.graphKey)).toEqual([
      'FLOW-S1',
      'FLOW-S2',
      'FLOW-S3',
    ]);
    const spec = calculation.graphs[0]?.spec;
    expect(spec?.series[0]?.points).toHaveLength(10);
    expect(spec?.referenceLines.map((line) => line.value)).toEqual([1.0, 1.0 * 1.01, 1.0 / 1.01]);
  });

  it('rejects a missing reading, a missing value, a zero time and a changed set flow', () => {
    const data = validTestData(code);
    expect(errors(withoutRow(data, 'S2-R07'), code)).toContain('MISSING_ROW');
    expect(errors(withValue(data, 'S1-R03', 'timeMin', null), code)).toEqual(['MISSING_VALUE']);
    expect(errors(withValue(data, 'S1-R03', 'timeMin', 0), code)).toEqual(['IMPOSSIBLE_VALUE']);
    expect(errors(withValue(data, 'S1-R03', 'volumeMl', -10), code)).toEqual(['IMPOSSIBLE_VALUE']);
    expect(errors(withValue(data, 'S1-R03', 'setFlowMlMin', 1.2), code)).toEqual([
      'STRUCTURE_MISMATCH',
    ]);
    expect(
      errors({ ...data, readings: [...data.readings, { rowKey: 'S1-R11', values: {} }] }, code),
    ).toContain('UNKNOWN_ROW');
  });

  it('requires the collection vessel', () => {
    const data = validTestData(code);
    delete data.inputs.collectionVessel;
    expect(errors(data, code)).toEqual(['MISSING_INPUT']);
  });

  it('previews the actual flow of a partially entered row', () => {
    const preview = module.preview(
      withValue(validTestData(code), 'S1-R01', 'timeMin', null),
      criteria,
    );
    expect(preview.rows['S1-R01']?.actualFlowMlMin).toBe('—');
    expect(preview.groups.S1?.mean).toBe('—');
    const complete = module.preview(validTestData(code), criteria);
    expect(complete.rows['S1-R01']?.actualFlowMlMin).not.toBe('—');
    expect(complete.groups.S1?.rsd).not.toBe('—');
  });
});

describe('HPLC-02 UV lamp operating hours', () => {
  const code: TestCode = 'HPLC-02';
  const module = getTestModule(code);
  const criteria = criteriaFor(code);

  it('calculates the remaining hours from the configured limit', () => {
    const calculation = module.calculate(validTestData(code), criteria);
    expect(find(calculation.parameters, 'LAMP_OPERATING_HOURS')?.value).toBe(620);
    expect(find(calculation.parameters, 'LAMP_REMAINING_HOURS')?.value).toBe(380);
    expect(find(calculation.parameters, 'LAMP_PREVIOUS_HOURS')?.value).toBe(540);
  });

  it('reports a negative remaining time when the limit is exceeded', () => {
    const calculation = module.calculate(
      withValue(validTestData(code), 'LAMP-01', 'accumulatedHours', 1200),
      criteria,
    );
    expect(find(calculation.parameters, 'LAMP_REMAINING_HOURS')?.value).toBe(-200);
  });

  it('does not invent a limit when none is configured', () => {
    const withoutLimit = criteria.map((criterion) => ({ ...criterion, limitValue: null }));
    const calculation = module.calculate(validTestData(code), withoutLimit);
    expect(find(calculation.parameters, 'LAMP_REMAINING_HOURS')?.value).toBeNull();
    expect(calculation.graphs[0]?.spec.referenceLines).toHaveLength(0);
  });

  it('warns when the previous record exceeds the accumulated hours', () => {
    const calculation = module.calculate(
      withValue(validTestData(code), 'LAMP-01', 'previousHours', 900),
      criteria,
    );
    expect(calculation.warnings.map((issue) => issue.code)).toEqual(['COUNTER_DECREASED']);
  });

  it('requires the inspection date, the instrument status and the maintenance remarks', () => {
    const data = validTestData(code);
    data.inputs = {};
    // Lamp type, lamp identification, inspection date, instrument status and remarks.
    expect(errors(data, code)).toEqual([
      'MISSING_INPUT',
      'MISSING_INPUT',
      'MISSING_INPUT',
      'MISSING_INPUT',
      'MISSING_INPUT',
    ]);
  });
});

describe('HPLC-03 column oven temperature', () => {
  const code: TestCode = 'HPLC-03';
  const module = getTestModule(code);
  const criteria = criteriaFor(code);

  it('uses the four setpoints of the reference', () => {
    expect(module.input.rows.map((row) => row.fixed.setTemperatureC)).toEqual([25, 40, 50, 60]);
  });

  it('evaluates the reference thermometer against the set temperature', () => {
    const calculation = module.calculate(validTestData(code), criteria);
    expect(find(calculation.parameters, 'TEMP_DIFFERENCE', 'PT-01')?.value).toBeCloseTo(0.3, 10);
    expect(find(calculation.parameters, 'TEMP_ABS_ERROR', 'PT-02')?.value).toBeCloseTo(0.4, 10);
    expect(
      find(calculation.parameters, 'TEMP_DISPLAY_MINUS_REFERENCE', 'PT-01')?.value,
    ).toBeCloseTo(0.2, 10);
  });

  it('draws the acceptance boundaries from the criterion', () => {
    const spec = module.calculate(validTestData(code), criteria).graphs[0]?.spec;
    const upper = spec?.series.find((series) => series.key === 'upper');
    expect(upper?.points.map((point) => point.y)).toEqual([27, 42, 52, 62]);
  });

  it('rejects a missing reference reading', () => {
    expect(errors(withValue(validTestData(code), 'PT-03', 'referenceC', null), code)).toEqual([
      'MISSING_VALUE',
    ]);
  });
});

describe('HPLC-04 system and injector precision', () => {
  const code: TestCode = 'HPLC-04';
  const module = getTestModule(code);
  const criteria = criteriaFor(code);

  it('requires five injections and calculates separate statistics', () => {
    expect(module.input.rows).toHaveLength(5);
    const calculation = module.calculate(validTestData(code), criteria);
    const rt = find(calculation.parameters, 'RETENTION_TIME_RSD_PCT');
    const area = find(calculation.parameters, 'PEAK_AREA_RSD_PCT');
    expect(rt?.value).toBeGreaterThan(0);
    expect(rt?.value).toBeLessThan(1);
    expect(area?.value).toBeLessThan(2);
    expect(find(calculation.parameters, 'RETENTION_TIME_MEAN')?.value).toBeCloseTo(7.4192, 4);
    expect(calculation.graphs.map((graph) => graph.graphKey)).toEqual([
      'RT-PRECISION',
      'AREA-PRECISION',
    ]);
  });

  it('requires the confirmation of the chromatographic conditions', () => {
    const data = validTestData(code);
    data.inputs.conditionsVerified = false;
    expect(errors(data, code)).toEqual(['CONFIRMATION_REQUIRED']);
  });

  it('rejects a zero peak area', () => {
    expect(errors(withValue(validTestData(code), 'INJ-02', 'peakArea', 0), code)).toEqual([
      'IMPOSSIBLE_VALUE',
    ]);
  });
});

describe('HPLC-05 wavelength accuracy', () => {
  const code: TestCode = 'HPLC-05';
  const module = getTestModule(code);
  const criteria = criteriaFor(code);

  it('scans 267–277 nm in 1 nm steps', () => {
    expect(module.input.rows.map((row) => row.fixed.wavelengthNm)).toEqual([
      267, 268, 269, 270, 271, 272, 273, 274, 275, 276, 277,
    ]);
  });

  it('identifies the wavelength of maximum response', () => {
    const calculation = module.calculate(validTestData(code), criteria);
    expect(find(calculation.parameters, 'OBSERVED_LAMBDA_MAX')?.value).toBe(272);
    expect(find(calculation.parameters, 'LAMBDA_DIFFERENCE')?.value).toBe(0);
    expect(calculation.graphs[0]?.spec.bands[0]).toMatchObject({ from: 270, to: 274 });
  });

  it('follows the configured acceptance range for the reference wavelength', () => {
    const shifted = criteria.map((criterion) => ({ ...criterion, limitMin: 271, limitMax: 275 }));
    const calculation = module.calculate(validTestData(code), shifted);
    expect(find(calculation.parameters, 'LAMBDA_DIFFERENCE')?.value).toBe(-1);
  });

  it('refuses to choose when two wavelengths share the maximum', () => {
    const data = validTestData(code);
    const tied = withValue(data, 'WL-273', 'areaResponse', 1200);
    expect(errors(tied, code)).toEqual(['AMBIGUOUS_MAXIMUM']);
  });
});

describe('HPLC-06 detector linearity', () => {
  const code: TestCode = 'HPLC-06';
  const module = getTestModule(code);
  const criteria = criteriaFor(code);

  it('uses the five concentration levels of the reference', () => {
    expect(module.input.rows.map((row) => row.fixed.concentrationPpm)).toEqual([
      10, 20, 30, 40, 50,
    ]);
  });

  it('reports slope, intercept, Pearson r, R² and residuals separately', () => {
    const calculation = module.calculate(validTestData(code), criteria);
    const r = find(calculation.parameters, 'PEARSON_R');
    const rSquared = find(calculation.parameters, 'R_SQUARED');
    expect(r?.value).toBeGreaterThan(0.99);
    expect(rSquared?.value).not.toBe(r?.value);
    expect(find(calculation.parameters, 'REGRESSION_SLOPE')?.value).toBeGreaterThan(990);
    expect(calculation.parameters.filter((p) => p.parameterKey === 'RESIDUAL')).toHaveLength(5);
    expect(calculation.graphs.map((graph) => graph.graphKey)).toEqual([
      'DETECTOR-CURVE',
      'DETECTOR-RESIDUALS',
    ]);
  });

  it('rejects a regression in which the responses do not vary', () => {
    let data = validTestData(code);
    for (const row of module.input.rows) {
      data = withValue(data, row.rowKey, 'peakArea', 1000);
    }
    expect(() => module.calculate(data, criteria)).toThrow(EngineDataError);
    expect(module.preview(data, criteria).groups.default?.r).toBe('—');
  });
});

describe('HPLC-07 autosampler linearity', () => {
  const code: TestCode = 'HPLC-07';
  const module = getTestModule(code);
  const criteria = criteriaFor(code);

  it('uses the six injection volumes of the reference', () => {
    expect(module.input.rows.map((row) => row.fixed.injectionVolumeUl)).toEqual([
      5, 10, 20, 50, 80, 100,
    ]);
  });

  it('regresses peak area on injection volume', () => {
    const calculation = module.calculate(validTestData(code), criteria);
    expect(find(calculation.parameters, 'PEARSON_R')?.value).toBeGreaterThan(0.99);
    expect(find(calculation.parameters, 'REGRESSION_SLOPE')?.unit).toBe('AU/µL');
  });

  it('blocks the test when the autosampler cannot inject 100 µL', () => {
    const data = validTestData(code);
    data.inputs.maxConfiguredVolumeUl = 50;
    expect(errors(data, code)).toEqual(['CAPACITY_EXCEEDED']);
  });

  it('requires the capacity confirmation', () => {
    const data = validTestData(code);
    delete data.inputs.capacityVerified;
    expect(errors(data, code)).toEqual(['MISSING_INPUT']);
  });
});

describe('HPLC-08 carryover', () => {
  const code: TestCode = 'HPLC-08';
  const module = getTestModule(code);
  const criteria = criteriaFor(code);

  it('requires the high-concentration injection followed by the blank', () => {
    expect(module.input.rows.map((row) => row.fixed.solutionType)).toEqual([
      'HIGH_CONCENTRATION_CAFFEINE',
      'WATER_BLANK',
    ]);
  });

  it('calculates carryover as blank relative to high concentration', () => {
    const calculation = module.calculate(validTestData(code), criteria);
    expect(find(calculation.parameters, 'CARRYOVER_PCT')?.value).toBeCloseTo(0.0048, 10);
    expect(find(calculation.parameters, 'HIGH_CONCENTRATION_AREA')?.value).toBe(2500000);
    expect(find(calculation.parameters, 'BLANK_AREA')?.value).toBe(120);
  });

  it('rejects a zero high-concentration area', () => {
    const data = withValue(validTestData(code), 'SEQ-01', 'peakArea', 0);
    expect(errors(data, code)).toEqual(['DIVISION_BY_ZERO']);
  });

  it('warns when the blank exceeds the high-concentration area', () => {
    const data = withValue(validTestData(code), 'SEQ-02', 'peakArea', 3000000);
    expect(errors(data, code)).toEqual([]);
    expect(module.calculate(data, criteria).warnings.map((issue) => issue.code)).toEqual([
      'BLANK_EXCEEDS_HIGH',
    ]);
  });

  it('requires the sequence and integration confirmations', () => {
    const data = validTestData(code);
    delete data.inputs.blankInjectedImmediately;
    delete data.inputs.integrationVerified;
    expect(errors(data, code)).toEqual(['MISSING_INPUT', 'MISSING_INPUT']);
  });
});

describe('HPLC-09 gradient proportioning valve', () => {
  const code: TestCode = 'HPLC-09';
  const module = getTestModule(code);
  const criteria = criteriaFor(code);

  it('covers three pump pairs at three setpoints', () => {
    expect(module.input.rows).toHaveLength(9);
    expect(module.input.rows.map((row) => row.rowKey)).toEqual([
      'AB-10',
      'AB-50',
      'AB-90',
      'AC-10',
      'AC-50',
      'AC-90',
      'AD-10',
      'AD-50',
      'AD-90',
    ]);
  });

  it('calculates actual composition and deviation from the endpoint responses', () => {
    const calculation = module.calculate(validTestData(code), criteria);
    const actual = find(calculation.parameters, 'ACTUAL_COMPOSITION_PCT', 'AB-50');
    const deviation = find(calculation.parameters, 'COMPOSITION_DEVIATION', 'AB-50');
    expect(actual?.value).toBeCloseTo(50.4, 10);
    expect(deviation?.value).toBeCloseTo(0.4, 10);
    expect(deviation?.nominal).toBe(50);
    expect(calculation.graphs.map((graph) => graph.graphKey)).toEqual([
      'GRADIENT-AB',
      'GRADIENT-AC',
      'GRADIENT-AD',
      'GRADIENT-ACTUAL-VS-SET',
      'GRADIENT-DEVIATION',
    ]);
  });

  it('rejects equal 0% and 100% responses', () => {
    let data = validTestData(code);
    data = withValue(data, 'AC-50', 'response100', 100);
    expect(errors(data, code)).toEqual(['DIVISION_BY_ZERO']);
  });

  it('warns when a response lies outside the endpoint range', () => {
    const data = withValue(validTestData(code), 'AD-90', 'responseSet', 2000);
    expect(module.calculate(data, criteria).warnings.map((issue) => issue.code)).toEqual([
      'OUTSIDE_ENDPOINT_RANGE',
    ]);
  });

  it('reports the deviation in percentage points and the nominal setpoint', () => {
    const calculation = module.calculate(validTestData(code), criteria);
    const deviation = find(calculation.parameters, 'COMPOSITION_DEVIATION', 'AC-10');
    expect(deviation?.unit).toBe('percentage points');
    expect(deviation?.nominal).toBe(10);
  });
});
