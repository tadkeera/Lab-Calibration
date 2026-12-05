/**
 * Independently verified numerical vectors for every scientific formula.
 *
 * The expected values in this file were NOT produced by the application. They were
 * derived outside it, by hand and with an independent high-precision calculator
 * (60 significant digits, or exact rational arithmetic), and are written here as
 * literals. The engine is then asked to reproduce them.
 *
 * The engine works with 34 significant digits (see `decimal.ts`), so the comparison
 * is made on the exact decimal value of each parameter with a tolerance of 1e-28.
 *
 * Formulas covered (master prompt, section 31):
 *   Flow Rate · Percentage Deviation · Mean · Sample SD · RSD · Temperature Error ·
 *   Pearson Correlation · Linear Regression · R² · Carryover · Gradient Composition ·
 *   Lamp Operating Hours
 */
import { describe, expect, it } from 'vitest';
import { CRITERIA_SEED } from '@/domain/criteria/seed';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import { validTestData } from '@/test/hplcData';
import type { TestCode } from '../testDefinitions';
import { dec } from './decimal';
import type { Decimal } from './decimal';
import { EngineDataError } from './issues';
import { getTestModule } from './registry';
import { summarize } from './statistics';
import type { RawReadingValue } from '../types';
import type { CalculatedParameter, TestData } from './types';

const TOLERANCE = dec('1e-28');

function criteriaFor(testCode: TestCode): AcceptanceCriterion[] {
  return CRITERIA_SEED.filter((criterion) => criterion.testCode === testCode);
}

function calculate(code: TestCode, data: TestData, criteria = criteriaFor(code)) {
  return getTestModule(code).calculate(data, criteria);
}

function find(
  parameters: CalculatedParameter[],
  key: string,
  scope?: string | null,
): CalculatedParameter | undefined {
  return parameters.find(
    (parameter) =>
      parameter.parameterKey === key && (scope === undefined || parameter.scopeKey === scope),
  );
}

/** Asserts that a decimal result equals an independently derived value. */
function expectDecimal(actual: Decimal | null | undefined, expected: string): void {
  expect(actual, `expected a value, compared with ${expected}`).not.toBeNull();
  expect(actual).not.toBeUndefined();
  const difference = (actual as Decimal).minus(expected).abs();
  expect(
    difference.lt(TOLERANCE),
    `expected ${expected}, received ${(actual as Decimal).toString()} (difference ${difference.toString()})`,
  ).toBe(true);
}

/** Replaces values of the given rows; every other row keeps the fixture value. */
function withValues(
  data: TestData,
  overrides: Record<string, Record<string, RawReadingValue>>,
): TestData {
  return {
    ...data,
    readings: data.readings.map((reading) =>
      overrides[reading.rowKey]
        ? { ...reading, values: { ...reading.values, ...overrides[reading.rowKey] } }
        : reading,
    ),
  };
}

function withInputs(data: TestData, inputs: Record<string, unknown>): TestData {
  return { ...data, inputs: { ...data.inputs, ...inputs } };
}

// ---------------------------------------------------------------------------
// Flow Rate — Qactual = V / t
// ---------------------------------------------------------------------------

/** Elapsed times (minutes) of the 30 readings; 10.0 mL is collected every time. */
const FLOW_TIMES: Record<string, string[]> = {
  S1: [
    '10.000',
    '9.980',
    '10.020',
    '9.960',
    '10.040',
    '9.990',
    '10.010',
    '9.970',
    '10.030',
    '10.000',
  ],
  S2: ['6.660', '6.680', '6.650', '6.670', '6.690', '6.640', '6.700', '6.655', '6.685', '6.665'],
  S3: ['5.000', '5.010', '4.990', '5.020', '4.980', '5.005', '4.995', '5.015', '4.985', '5.000'],
};

function flowData(): TestData {
  const overrides: Record<string, Record<string, RawReadingValue>> = {};
  for (const [setKey, times] of Object.entries(FLOW_TIMES)) {
    times.forEach((time, index) => {
      overrides[`${setKey}-R${String(index + 1).padStart(2, '0')}`] = {
        volumeMl: '10.0',
        timeMin: time,
      };
    });
  }
  return withValues(validTestData('HPLC-01'), overrides);
}

describe('Flow Rate — Qactual = V / t', () => {
  const parameters = calculate('HPLC-01', flowData()).parameters;

  it('divides the collected volume by the elapsed time for every reading', () => {
    // 10.0 mL / 10.000 min = 1 mL/min exactly; 10.0 / 6.660 = 1.50150150…; 10.0 / 5.000 = 2.
    expectDecimal(find(parameters, 'FLOW_ACTUAL', 'S1-R01')?.exact, '1');
    expectDecimal(find(parameters, 'FLOW_ACTUAL', 'S1-R10')?.exact, '1');
    expectDecimal(
      find(parameters, 'FLOW_ACTUAL', 'S1-R04')?.exact,
      '1.00401606425702811244979919678714859437751004016064257028112',
    );
    expectDecimal(
      find(parameters, 'FLOW_ACTUAL', 'S2-R01')?.exact,
      '1.5015015015015015015015015015015015015015015015015015015015',
    );
    expectDecimal(
      find(parameters, 'FLOW_ACTUAL', 'S2-R07')?.exact,
      '1.49253731343283582089552238805970149253731343283582089552239',
    );
    expectDecimal(find(parameters, 'FLOW_ACTUAL', 'S3-R01')?.exact, '2');
    expectDecimal(
      find(parameters, 'FLOW_ACTUAL', 'S3-R05')?.exact,
      '2.00803212851405622489959839357429718875502008032128514056225',
    );
    expect(find(parameters, 'FLOW_ACTUAL')).toBeDefined();
    expect(parameters.filter((p) => p.parameterKey === 'FLOW_ACTUAL')).toHaveLength(30);
  });

  it('carries the unit and the formula text on every calculated flow', () => {
    const first = find(parameters, 'FLOW_ACTUAL', 'S1-R01');
    expect(first?.unit).toBe('mL/min');
    expect(first?.formula).toBe('Qactual = V / t');
  });

  it('refuses a zero elapsed time instead of returning infinity', () => {
    const data = withValues(flowData(), { 'S1-R03': { timeMin: 0 } });
    try {
      calculate('HPLC-01', data);
      throw new Error('expected a rejection');
    } catch (cause) {
      expect(cause).toBeInstanceOf(EngineDataError);
      expect((cause as EngineDataError).issues[0]?.code).toBe('DIVISION_BY_ZERO');
      expect((cause as EngineDataError).issues[0]?.rowKey).toBe('S1-R03');
    }
  });

  it('never treats a missing reading as zero', () => {
    const data = withValues(flowData(), { 'S1-R03': { timeMin: null } });
    try {
      calculate('HPLC-01', data);
      throw new Error('expected a rejection');
    } catch (cause) {
      expect(cause).toBeInstanceOf(EngineDataError);
      expect((cause as EngineDataError).issues[0]?.code).toBe('INVALID_NUMBER');
    }
  });
});

// ---------------------------------------------------------------------------
// Percentage Deviation — Dev% = ((Qactual − Qset) / Qset) × 100
// ---------------------------------------------------------------------------

describe('Percentage Deviation — Dev% = ((Qactual − Qset) / Qset) × 100', () => {
  const parameters = calculate('HPLC-01', flowData()).parameters;

  it('compares the actual flow with the programmed flow of the same reading', () => {
    // Qactual = 1.004016064… at 1.0 mL/min → +0.401606425… %.
    expectDecimal(
      find(parameters, 'FLOW_DEVIATION_PCT', 'S1-R04')?.exact,
      '0.401606425702811244979919678714859437751004016064257028112',
    );
    // Qactual = 0.998003992… at 1.0 mL/min → −0.199600798… %.
    expectDecimal(
      find(parameters, 'FLOW_DEVIATION_PCT', 'S1-R03')?.exact,
      '-0.1996007984031936127744510978043912175648702594810379241517',
    );
    // Qactual = 1.501501501… at 1.5 mL/min → +0.100100100… %.
    expectDecimal(
      find(parameters, 'FLOW_DEVIATION_PCT', 'S2-R01')?.exact,
      '0.1001001001001001001001001001001001001001001001001001001',
    );
    // Qactual = 1.492537313… at 1.5 mL/min → −0.497512437… %.
    expectDecimal(
      find(parameters, 'FLOW_DEVIATION_PCT', 'S2-R07')?.exact,
      '-0.497512437810945273631840796019900497512437810945273631840667',
    );
    // Qactual = 2.008032128… at 2.0 mL/min → +0.401606425… %.
    expectDecimal(
      find(parameters, 'FLOW_DEVIATION_PCT', 'S3-R05')?.exact,
      '0.4016064257028112449799196787148594377510040160642570281125',
    );
    // An exact setpoint gives exactly zero.
    expectDecimal(find(parameters, 'FLOW_DEVIATION_PCT', 'S1-R01')?.exact, '0');
    expectDecimal(find(parameters, 'FLOW_DEVIATION_PCT', 'S3-R01')?.exact, '0');
  });

  it('reports the absolute deviation as the magnitude of the signed deviation', () => {
    expectDecimal(
      find(parameters, 'FLOW_ABS_DEV_PCT', 'S1-R03')?.exact,
      '0.1996007984031936127744510978043912175648702594810379241517',
    );
    expectDecimal(
      find(parameters, 'FLOW_ABS_DEV_PCT', 'S2-R07')?.exact,
      '0.497512437810945273631840796019900497512437810945273631840667',
    );
    for (const parameter of parameters.filter((p) => p.parameterKey === 'FLOW_ABS_DEV_PCT')) {
      const signed = find(parameters, 'FLOW_DEVIATION_PCT', parameter.scopeKey);
      expectDecimal(parameter.exact, (signed?.exact as Decimal).abs().toString());
    }
  });

  it('keeps the largest absolute deviation of every setpoint', () => {
    expectDecimal(
      find(parameters, 'FLOW_MAX_ABS_DEV_PCT', 'S1')?.exact,
      '0.401606425702811244979919678714859437751004016064257028112',
    );
    expectDecimal(
      find(parameters, 'FLOW_MAX_ABS_DEV_PCT', 'S2')?.exact,
      '0.497512437810945273631840796019900497512437810945273631840667',
    );
    expectDecimal(
      find(parameters, 'FLOW_MAX_ABS_DEV_PCT', 'S3')?.exact,
      '0.4016064257028112449799196787148594377510040160642570281125',
    );
  });
});

// ---------------------------------------------------------------------------
// Mean, Sample SD and RSD
// ---------------------------------------------------------------------------

describe('Mean — Mean = Σx / n', () => {
  const parameters = calculate('HPLC-01', flowData()).parameters;

  it('averages the ten actual flows of each setpoint', () => {
    expectDecimal(
      find(parameters, 'FLOW_MEAN', 'S1')?.exact,
      '1.00000600007080097801447102173346260544782962973245247741692',
    );
    expectDecimal(
      find(parameters, 'FLOW_MEAN', 'S2')?.exact,
      '1.49937379917813127860025135097721932390126312577960337436587',
    );
    expectDecimal(
      find(parameters, 'FLOW_MEAN', 'S3')?.exact,
      '2.00001200014160195602894204346692521089565925946490495483385',
    );
  });

  it('reproduces the textbook vector 2, 4, 4, 4, 5, 5, 7, 9 → mean 5', () => {
    const statistics = summarize([2, 4, 4, 4, 5, 5, 7, 9].map(dec));
    expectDecimal(statistics.mean, '5');
    expect(statistics.n).toBe(8);
  });

  it('is exact for 0.1, 0.2, 0.3, where binary floating point is not', () => {
    const statistics = summarize(['0.1', '0.2', '0.3'].map(dec));
    expectDecimal(statistics.mean, '0.2');
  });
});

describe('Sample SD — SD = √[Σ(xi − mean)² / (n − 1)]', () => {
  const parameters = calculate('HPLC-01', flowData()).parameters;

  it('uses the sample denominator n − 1 for each setpoint of ten readings', () => {
    expectDecimal(
      find(parameters, 'FLOW_SD', 'S1')?.exact,
      '0.00258202685329879827393257290089937144988564435319837956548974',
    );
    expectDecimal(
      find(parameters, 'FLOW_SD', 'S2')?.exact,
      '0.00428592370709296381778787683942537897418196970021716829701689',
    );
    expectDecimal(
      find(parameters, 'FLOW_SD', 'S3')?.exact,
      '0.00516405370659759654786514580179874289977128870639675913097941',
    );
  });

  it('reproduces the textbook vector 2, 4, 4, 4, 5, 5, 7, 9 → √(32/7)', () => {
    const statistics = summarize([2, 4, 4, 4, 5, 5, 7, 9].map(dec));
    // Σ(x − 5)² = 9 + 1 + 1 + 1 + 0 + 0 + 4 + 16 = 32; variance = 32 / 7.
    expectDecimal(
      statistics.standardDeviation,
      '2.13808993529939507747642784703802817243201131873070111217357',
    );
  });

  it('is zero for identical readings and undefined for a single reading', () => {
    expectDecimal(summarize([3, 3, 3].map(dec)).standardDeviation, '0');
    expect(() => summarize([dec(3)])).toThrow(EngineDataError);
  });
});

describe('RSD — %RSD = (SD / mean) × 100', () => {
  const parameters = calculate('HPLC-01', flowData()).parameters;

  it('divides the sample standard deviation by the mean of the same set', () => {
    expectDecimal(
      find(parameters, 'FLOW_RSD_PCT', 'S1')?.exact,
      '0.258201136104782305738756725574007671304041985367066159852018',
    );
    expectDecimal(
      find(parameters, 'FLOW_RSD_PCT', 'S2')?.exact,
      '0.285847579132185427113219128174336207891180587928005402176738',
    );
    // Setpoint 3 is setpoint 1 scaled by two: the relative standard deviation is the same.
    expectDecimal(
      find(parameters, 'FLOW_RSD_PCT', 'S3')?.exact,
      '0.258201136104782305738756725574007671304041985367066159852013',
    );
  });

  it('reproduces the textbook vector 2, 4, 4, 4, 5, 5, 7, 9 → 42.7617987… %', () => {
    const statistics = summarize([2, 4, 4, 4, 5, 5, 7, 9].map(dec));
    expectDecimal(
      statistics.rsdPercent,
      '42.7617987059879015495285569407605634486402263746140222434714',
    );
  });

  it('is not defined when the mean is zero', () => {
    expect(summarize([dec(-1), dec(1)]).rsdPercent).toBeNull();
  });

  it('is calculated separately for retention time and peak area (HPLC-04)', () => {
    const precision = calculate('HPLC-04', validTestData('HPLC-04')).parameters;
    // Retention times 7.412, 7.428, 7.401, 7.436, 7.419 min.
    expectDecimal(find(precision, 'RETENTION_TIME_MEAN')?.exact, '7.4192');
    expectDecimal(
      find(precision, 'RETENTION_TIME_SD')?.exact,
      '0.0136271787248865272963897053439994187139474043324641991767571',
    );
    expectDecimal(
      find(precision, 'RETENTION_TIME_RSD_PCT')?.exact,
      '0.183674502977228370934732927323692833647123737498169602878438',
    );
    // Peak areas 412500, 411980, 413120, 412240, 412890 AU.
    expectDecimal(find(precision, 'PEAK_AREA_MEAN')?.exact, '412546');
    expectDecimal(
      find(precision, 'PEAK_AREA_SD')?.exact,
      '464.736484472652523420777517549032539739759562852701888861549',
    );
    expectDecimal(
      find(precision, 'PEAK_AREA_RSD_PCT')?.exact,
      '0.112650827901046798034831877547966175830030969359223429353708',
    );
  });
});

// ---------------------------------------------------------------------------
// Temperature Error — Difference = Treference − Tset
// ---------------------------------------------------------------------------

describe('Temperature Error — Difference = Treference − Tset', () => {
  // Setpoints 25, 40, 50 and 60 °C with hand-entered reference and display readings.
  const data = withValues(validTestData('HPLC-03'), {
    'PT-01': { referenceC: '25.30', displayC: '25.50' },
    'PT-02': { referenceC: '39.60', displayC: '39.40' },
    'PT-03': { referenceC: '50.80', displayC: '51.00' },
    'PT-04': { referenceC: '59.20', displayC: '59.00' },
  });
  const parameters = calculate('HPLC-03', data).parameters;
  const rowKeys = getTestModule('HPLC-03').input.rows.map((row) => row.rowKey);

  it('subtracts the set temperature from the reference thermometer reading', () => {
    expect(rowKeys).toEqual(['PT-01', 'PT-02', 'PT-03', 'PT-04']);
    expectDecimal(find(parameters, 'TEMP_DIFFERENCE', 'PT-01')?.exact, '0.30');
    expectDecimal(find(parameters, 'TEMP_DIFFERENCE', 'PT-02')?.exact, '-0.40');
    expectDecimal(find(parameters, 'TEMP_DIFFERENCE', 'PT-03')?.exact, '0.80');
    expectDecimal(find(parameters, 'TEMP_DIFFERENCE', 'PT-04')?.exact, '-0.80');
  });

  it('reports the absolute error as the magnitude of the difference', () => {
    expectDecimal(find(parameters, 'TEMP_ABS_ERROR', 'PT-01')?.exact, '0.30');
    expectDecimal(find(parameters, 'TEMP_ABS_ERROR', 'PT-02')?.exact, '0.40');
    expectDecimal(find(parameters, 'TEMP_ABS_ERROR', 'PT-03')?.exact, '0.80');
    expectDecimal(find(parameters, 'TEMP_ABS_ERROR', 'PT-04')?.exact, '0.80');
  });

  it('reports the display deviation from the reference separately', () => {
    expectDecimal(find(parameters, 'TEMP_DISPLAY_MINUS_REFERENCE', 'PT-01')?.exact, '0.20');
    expectDecimal(find(parameters, 'TEMP_DISPLAY_MINUS_REFERENCE', 'PT-02')?.exact, '-0.20');
    expectDecimal(find(parameters, 'TEMP_DISPLAY_MINUS_REFERENCE', 'PT-03')?.exact, '0.20');
    expectDecimal(find(parameters, 'TEMP_DISPLAY_MINUS_REFERENCE', 'PT-04')?.exact, '-0.20');
  });

  it('keeps the sign of a negative error (no silent absolute value)', () => {
    const signed = find(parameters, 'TEMP_DIFFERENCE', 'PT-02')?.exact as Decimal;
    expect(signed.isNegative()).toBe(true);
    expect(signed.toString()).toBe('-0.4');
  });
});

// ---------------------------------------------------------------------------
// Linear Regression, Pearson Correlation and R²
// ---------------------------------------------------------------------------

/** Peak areas (AU) of the five caffeine standards 10–50 ppm. */
const DETECTOR_AREAS = ['10500', '20400', '30600', '40300', '50800'];
/** Peak areas (AU) of the six injection volumes 5–100 µL. */
const AUTOSAMPLER_AREAS = ['2300', '4150', '8050', '20300', '31900', '40400'];

function detectorData(): TestData {
  const overrides: Record<string, Record<string, RawReadingValue>> = {};
  DETECTOR_AREAS.forEach((area, index) => {
    overrides[`LVL-${String(index + 1).padStart(2, '0')}`] = { peakArea: area };
  });
  return withValues(validTestData('HPLC-06'), overrides);
}

function autosamplerData(): TestData {
  const overrides: Record<string, Record<string, RawReadingValue>> = {};
  AUTOSAMPLER_AREAS.forEach((area, index) => {
    overrides[`VOL-${String(index + 1).padStart(2, '0')}`] = { peakArea: area };
  });
  return withValues(validTestData('HPLC-07'), overrides);
}

describe('Linear Regression — m = Σ(x − x̄)(y − ȳ) / Σ(x − x̄)², b = ȳ − m·x̄', () => {
  it('recovers the exact slope and intercept of the detector standards', () => {
    const parameters = calculate('HPLC-06', detectorData()).parameters;
    // x̄ = 30 ppm, ȳ = 30520 AU, Σ(x − x̄)² = 1000, Σ(x − x̄)(y − ȳ) = 1 005 000.
    expectDecimal(find(parameters, 'REGRESSION_SLOPE')?.exact, '1005');
    expectDecimal(find(parameters, 'REGRESSION_INTERCEPT')?.exact, '370');
    expect(find(parameters, 'REGRESSION_SLOPE')?.unit).toBe('AU/ppm');
  });

  it('predicts every response from ŷ = m·x + b and returns the residual e = y − ŷ', () => {
    const parameters = calculate('HPLC-06', detectorData()).parameters;
    const predicted = ['10420', '20470', '30520', '40570', '50620'];
    const residuals = ['80', '-70', '80', '-270', '180'];
    predicted.forEach((value, index) => {
      const rowKey = `LVL-${String(index + 1).padStart(2, '0')}`;
      expectDecimal(find(parameters, 'PREDICTED_RESPONSE', rowKey)?.exact, value);
      expectDecimal(find(parameters, 'RESIDUAL', rowKey)?.exact, residuals[index] as string);
    });
  });

  it('regresses peak area on injection volume for the autosampler', () => {
    const parameters = calculate('HPLC-07', autosamplerData()).parameters;
    expectDecimal(
      find(parameters, 'REGRESSION_SLOPE')?.exact,
      '400.313005936319481921208850512682137075013491635186184565569',
    );
    expectDecimal(
      find(parameters, 'REGRESSION_INTERCEPT')?.exact,
      '169.508904479222881813275769023205612520237452779276848354',
    );
    expect(find(parameters, 'REGRESSION_SLOPE')?.unit).toBe('AU/µL');
    const total = parameters
      .filter((parameter) => parameter.parameterKey === 'RESIDUAL')
      .reduce((sum, parameter) => sum.plus(parameter.exact as Decimal), dec(0));
    expect(total.abs().lt(dec('1e-25'))).toBe(true);
  });
});

describe('Pearson Correlation — r = cov(X,Y) / (SDx · SDy)', () => {
  it('calculates r of the detector standards', () => {
    const parameters = calculate('HPLC-06', detectorData()).parameters;
    // Σ(y − ȳ)² = 1 010 148 000 → r = 1 005 000 / √(1000 × 1 010 148 000).
    expectDecimal(
      find(parameters, 'PEARSON_R')?.exact,
      '0.999939115978806425917783667068871028559094447200047700350297',
    );
  });

  it('calculates r of the autosampler volumes', () => {
    const parameters = calculate('HPLC-07', autosamplerData()).parameters;
    expectDecimal(
      find(parameters, 'PEARSON_R')?.exact,
      '0.999930266146335742791404298775793813465678603459571803024438',
    );
  });

  it('is exactly 1 for a perfect line and −1 for a perfectly decreasing line', () => {
    const perfect = withValues(validTestData('HPLC-07'), {
      'VOL-01': { peakArea: '2200' },
      'VOL-02': { peakArea: '4200' },
      'VOL-03': { peakArea: '8200' },
      'VOL-04': { peakArea: '20200' },
      'VOL-05': { peakArea: '32200' },
      'VOL-06': { peakArea: '40200' },
    });
    const parameters = calculate('HPLC-07', perfect).parameters;
    // y = 400·x + 200 for every volume.
    expectDecimal(find(parameters, 'REGRESSION_SLOPE')?.exact, '400');
    expectDecimal(find(parameters, 'REGRESSION_INTERCEPT')?.exact, '200');
    expectDecimal(find(parameters, 'PEARSON_R')?.exact, '1');
  });
});

describe('R² — R² = r²', () => {
  it('is the square of r and is never reported as r itself', () => {
    const parameters = calculate('HPLC-06', detectorData()).parameters;
    // R² = 1 005 000² / (1000 × 1 010 148 000) = 1 010 025 000 000 / 1 010 148 000 000.
    expectDecimal(
      find(parameters, 'R_SQUARED')?.exact,
      '0.99987823566447688853514534503854880670951187350764442438138',
    );
    const r = find(parameters, 'PEARSON_R')?.exact as Decimal;
    const rSquared = find(parameters, 'R_SQUARED')?.exact as Decimal;
    expectDecimal(rSquared, r.times(r).toString());
    expect(rSquared.eq(r)).toBe(false);
    expect(find(parameters, 'PEARSON_R')?.formula).toBe('r = cov(X,Y) / (SDx · SDy)');
    expect(find(parameters, 'R_SQUARED')?.formula).toBe('R² = r²');
  });

  it('is the square of r for the autosampler volumes as well', () => {
    const parameters = calculate('HPLC-07', autosamplerData()).parameters;
    expectDecimal(
      find(parameters, 'R_SQUARED')?.exact,
      '0.999860537155481832450847115595157999712792498441501567709165',
    );
  });
});

// ---------------------------------------------------------------------------
// Carryover — %Carryover = (blank area / high-concentration area) × 100
// ---------------------------------------------------------------------------

describe('Carryover — %Carryover = (blank area / high-concentration area) × 100', () => {
  it('divides the blank response by the high-concentration response', () => {
    const first = withValues(validTestData('HPLC-08'), {
      'SEQ-01': { peakArea: '2500000' },
      'SEQ-02': { peakArea: '120' },
    });
    expectDecimal(find(calculate('HPLC-08', first).parameters, 'CARRYOVER_PCT')?.exact, '0.0048');

    const second = withValues(validTestData('HPLC-08'), {
      'SEQ-01': { peakArea: '1000000' },
      'SEQ-02': { peakArea: '250' },
    });
    expectDecimal(find(calculate('HPLC-08', second).parameters, 'CARRYOVER_PCT')?.exact, '0.025');
  });

  it('is exactly zero for a blank without any analyte response', () => {
    const data = withValues(validTestData('HPLC-08'), {
      'SEQ-01': { peakArea: '400000' },
      'SEQ-02': { peakArea: '0' },
    });
    expectDecimal(find(calculate('HPLC-08', data).parameters, 'CARRYOVER_PCT')?.exact, '0');
  });

  it('refuses a zero high-concentration area instead of dividing by zero', () => {
    const data = withValues(validTestData('HPLC-08'), {
      'SEQ-01': { peakArea: '0' },
      'SEQ-02': { peakArea: '120' },
    });
    try {
      calculate('HPLC-08', data);
      throw new Error('expected a rejection');
    } catch (cause) {
      expect(cause).toBeInstanceOf(EngineDataError);
      expect((cause as EngineDataError).issues[0]?.code).toBe('DIVISION_BY_ZERO');
    }
  });
});

// ---------------------------------------------------------------------------
// Gradient Composition — Actual% = [(Rset − R0) / (R100 − R0)] × 100
// ---------------------------------------------------------------------------

describe('Gradient Composition — Actual% = [(Rset − R0) / (R100 − R0)] × 100', () => {
  // Endpoint responses R0 = 100 and R100 = 1100 for every pump pair.
  const data = withValues(validTestData('HPLC-09'), {
    'AB-10': { response0: '100', responseSet: '104', response100: '1100' },
    'AB-50': { response0: '100', responseSet: '604', response100: '1100' },
    'AB-90': { response0: '100', responseSet: '1091', response100: '1100' },
    'AC-10': { response0: '100', responseSet: '105', response100: '1100' },
    'AC-50': { response0: '100', responseSet: '495', response100: '1100' },
    'AC-90': { response0: '100', responseSet: '895', response100: '1100' },
    'AD-10': { response0: '100', responseSet: '107', response100: '1100' },
    'AD-50': { response0: '100', responseSet: '506', response100: '1100' },
    'AD-90': { response0: '100', responseSet: '1100', response100: '1100' },
  });
  const parameters = calculate('HPLC-09', data).parameters;

  it('converts the setpoint response into an actual composition', () => {
    // (104 − 100) / (1100 − 100) × 100 = 0.4 %; (604 − 100) / 1000 × 100 = 50.4 %; …
    expectDecimal(find(parameters, 'ACTUAL_COMPOSITION_PCT', 'AB-10')?.exact, '0.4');
    expectDecimal(find(parameters, 'ACTUAL_COMPOSITION_PCT', 'AB-50')?.exact, '50.4');
    expectDecimal(find(parameters, 'ACTUAL_COMPOSITION_PCT', 'AB-90')?.exact, '99.1');
    expectDecimal(find(parameters, 'ACTUAL_COMPOSITION_PCT', 'AC-10')?.exact, '0.5');
    expectDecimal(find(parameters, 'ACTUAL_COMPOSITION_PCT', 'AC-50')?.exact, '39.5');
    expectDecimal(find(parameters, 'ACTUAL_COMPOSITION_PCT', 'AC-90')?.exact, '79.5');
    expectDecimal(find(parameters, 'ACTUAL_COMPOSITION_PCT', 'AD-10')?.exact, '0.7');
    expectDecimal(find(parameters, 'ACTUAL_COMPOSITION_PCT', 'AD-50')?.exact, '40.6');
    expectDecimal(find(parameters, 'ACTUAL_COMPOSITION_PCT', 'AD-90')?.exact, '100');
  });

  it('reports the deviation from the setpoint in percentage points, with its sign', () => {
    expectDecimal(find(parameters, 'COMPOSITION_DEVIATION', 'AB-10')?.exact, '-9.6');
    expectDecimal(find(parameters, 'COMPOSITION_DEVIATION', 'AB-50')?.exact, '0.4');
    expectDecimal(find(parameters, 'COMPOSITION_DEVIATION', 'AB-90')?.exact, '9.1');
    expectDecimal(find(parameters, 'COMPOSITION_DEVIATION', 'AC-10')?.exact, '-9.5');
    expectDecimal(find(parameters, 'COMPOSITION_DEVIATION', 'AC-50')?.exact, '-10.5');
    expectDecimal(find(parameters, 'COMPOSITION_DEVIATION', 'AC-90')?.exact, '-10.5');
    expectDecimal(find(parameters, 'COMPOSITION_DEVIATION', 'AD-10')?.exact, '-9.3');
    expectDecimal(find(parameters, 'COMPOSITION_DEVIATION', 'AD-50')?.exact, '-9.4');
    expectDecimal(find(parameters, 'COMPOSITION_DEVIATION', 'AD-90')?.exact, '10');
    expect(find(parameters, 'COMPOSITION_DEVIATION', 'AB-50')?.unit).toBe('percentage points');
    expect(find(parameters, 'COMPOSITION_DEVIATION', 'AB-50')?.nominal).toBe(50);
  });

  it('refuses equal 0 % and 100 % endpoint responses', () => {
    const invalid = withValues(data, {
      'AB-50': { response0: '500', responseSet: '500', response100: '500' },
    });
    const issues = getTestModule('HPLC-09')
      .validate(invalid)
      .filter((issue) => issue.severity === 'ERROR');
    expect(issues.map((issue) => issue.code)).toEqual(['DIVISION_BY_ZERO']);
    expect(issues[0]?.rowKey).toBe('AB-50');
  });
});

// ---------------------------------------------------------------------------
// Lamp Operating Hours — Remaining hours = limit − recorded operating hours
// ---------------------------------------------------------------------------

describe('Lamp Operating Hours — Remaining hours = limit − recorded operating hours', () => {
  it('subtracts the recorded hours from the configured 1000-hour limit', () => {
    const criterion = criteriaFor('HPLC-02').find(
      (item) => item.parameterKey === 'LAMP_OPERATING_HOURS',
    );
    expect(criterion?.limitValue).toBe(1000);

    const below = withValues(validTestData('HPLC-02'), {
      'LAMP-01': { accumulatedHours: '620', previousHours: '540' },
    });
    const belowParameters = calculate('HPLC-02', below).parameters;
    expectDecimal(find(belowParameters, 'LAMP_OPERATING_HOURS')?.exact, '620');
    expectDecimal(find(belowParameters, 'LAMP_PREVIOUS_HOURS')?.exact, '540');
    expectDecimal(find(belowParameters, 'LAMP_REMAINING_HOURS')?.exact, '380');

    const atLimit = withValues(validTestData('HPLC-02'), {
      'LAMP-01': { accumulatedHours: '1000' },
    });
    expectDecimal(
      find(calculate('HPLC-02', atLimit).parameters, 'LAMP_REMAINING_HOURS')?.exact,
      '0',
    );

    const above = withValues(validTestData('HPLC-02'), {
      'LAMP-01': { accumulatedHours: '1250.5' },
    });
    const aboveParameters = calculate('HPLC-02', above).parameters;
    expectDecimal(find(aboveParameters, 'LAMP_REMAINING_HOURS')?.exact, '-250.5');
    // A negative remaining time is reported as such; it is never clamped to zero.
    expect((find(aboveParameters, 'LAMP_REMAINING_HOURS')?.exact as Decimal).isNegative()).toBe(
      true,
    );
  });

  it('does not invent a limit when the criterion is not configured', () => {
    const data = withInputs(withValues(validTestData('HPLC-02'), {}), {});
    const parameters = calculate('HPLC-02', data, []).parameters;
    expect(find(parameters, 'LAMP_REMAINING_HOURS')?.value).toBeNull();
    expect(find(parameters, 'LAMP_REMAINING_HOURS')?.exact).toBeNull();
  });

  it('never treats a missing counter reading as zero hours', () => {
    const data = withValues(validTestData('HPLC-02'), { 'LAMP-01': { accumulatedHours: null } });
    try {
      calculate('HPLC-02', data);
      throw new Error('expected a rejection');
    } catch (cause) {
      expect(cause).toBeInstanceOf(EngineDataError);
      expect((cause as EngineDataError).issues[0]?.code).toBe('INVALID_NUMBER');
    }
  });
});

// ---------------------------------------------------------------------------
// Wavelength accuracy (supporting formula of HPLC-05)
// ---------------------------------------------------------------------------

describe('Wavelength accuracy — λmax and difference from the reference wavelength', () => {
  it('identifies the wavelength of maximum response and compares it with 272 nm', () => {
    const parameters = calculate('HPLC-05', validTestData('HPLC-05')).parameters;
    expectDecimal(find(parameters, 'OBSERVED_LAMBDA_MAX')?.exact, '272');
    expectDecimal(find(parameters, 'LAMBDA_DIFFERENCE')?.exact, '0');
    expectDecimal(find(parameters, 'MAX_AREA_RESPONSE')?.exact, '1200');
  });

  it('keeps the sign of a deviation from the reference', () => {
    const responses = ['100', '180', '320', '560', '900', '1200', '880', '520', '260', '150', '90'];
    const overrides: Record<string, Record<string, RawReadingValue>> = {};
    getTestModule('HPLC-05').input.rows.forEach((row, index) => {
      overrides[row.rowKey] = { areaResponse: responses[index] as string };
    });
    // Move the maximum from 272 nm to 270 nm.
    overrides['WL-270'] = { areaResponse: '1500' };
    const parameters = calculate(
      'HPLC-05',
      withValues(validTestData('HPLC-05'), overrides),
    ).parameters;
    expectDecimal(find(parameters, 'OBSERVED_LAMBDA_MAX')?.exact, '270');
    expectDecimal(find(parameters, 'LAMBDA_DIFFERENCE')?.exact, '-2');
  });
});
