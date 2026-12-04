import { getTestModule } from '@/domain/calibration/engine/registry';
import type { ReadingValues, TestData } from '@/domain/calibration/engine/types';
import type { TestCode } from '@/domain/calibration/testDefinitions';

/**
 * Test fixtures.
 *
 * The values below exist only for automated tests. They are never seeded into the
 * application, and they are not the historical values printed in the reference.
 */

/** Inputs of a test: every field default of the form plus the given overrides. */
export function inputsFor(
  code: TestCode,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  const inputs: Record<string, unknown> = {};
  for (const field of getTestModule(code).input.fields) {
    if (field.defaultValue !== undefined && field.defaultValue !== null) {
      inputs[field.key] = field.defaultValue;
    }
  }
  return { ...inputs, ...overrides };
}

/** Rows of a test, built from a function of the fixed values of each row. */
function rowsFor(
  code: TestCode,
  build: (fixed: Record<string, number | string>, index: number) => ReadingValues,
): TestData['readings'] {
  return getTestModule(code).input.rows.map((row, index) => ({
    rowKey: row.rowKey,
    values: { ...row.fixed, ...build(row.fixed, index) },
  }));
}

export function validReadings(code: TestCode): TestData['readings'] {
  switch (code) {
    case 'HPLC-01':
      // Ten readings per setpoint; every deviation stays below 0.5 %.
      return rowsFor(code, (fixed, index) => {
        const setFlow = fixed.setFlowMlMin as number;
        const time = (10 / setFlow) * (1 + ((index % 10) - 4.5) * 0.0008);
        return { volumeMl: 10.0, timeMin: Number(time.toFixed(4)) };
      });
    case 'HPLC-02':
      return rowsFor(code, () => ({ accumulatedHours: 620, previousHours: 540 }));
    case 'HPLC-03':
      return rowsFor(code, (fixed, index) => {
        const set = fixed.setTemperatureC as number;
        const offsets = [0.3, -0.4, 0.8, -0.2];
        const reference = set + (offsets[index % offsets.length] as number);
        return { referenceC: reference, displayC: Number((reference + 0.2).toFixed(2)) };
      });
    case 'HPLC-04':
      return rowsFor(code, (_fixed, index) => ({
        retentionTimeMin: [7.412, 7.428, 7.401, 7.436, 7.419][index] as number,
        peakArea: [412500, 411980, 413120, 412240, 412890][index] as number,
        chromatogramId: `CH-04-${index + 1}`,
      }));
    case 'HPLC-05':
      return rowsFor(code, (_fixed, index) => ({
        areaResponse: [100, 180, 320, 560, 900, 1200, 880, 520, 260, 150, 90][index] as number,
      }));
    case 'HPLC-06':
      return rowsFor(code, (fixed, index) => ({
        peakArea: [10500, 20400, 30600, 40300, 50800][index] as number,
        chromatogramId: `CH-06-${index + 1}`,
        preparationReference: `STD-${fixed.concentrationPpm as number}`,
      }));
    case 'HPLC-07':
      return rowsFor(code, (_fixed, index) => ({
        peakArea: [2200, 4200, 8200, 20200, 32200, 40200][index] as number,
        chromatogramId: `CH-07-${index + 1}`,
      }));
    case 'HPLC-08':
      return rowsFor(code, (_fixed, index) =>
        index === 0
          ? {
              concentrationPpm: 10000,
              injectionVolumeUl: 20,
              peakArea: 2500000,
              chromatogramId: 'CH-08-1',
            }
          : {
              concentrationPpm: 0,
              injectionVolumeUl: 20,
              peakArea: 120,
              chromatogramId: 'CH-08-2',
            },
      );
    case 'HPLC-09':
      return rowsFor(code, (fixed) => {
        const pair = fixed.pumpPair as string;
        const set = fixed.setCompositionPct as number;
        const deviation = pair === 'A+B' ? 0.4 : pair === 'A+C' ? -0.6 : 0.9;
        const r0 = 100;
        const r100 = 1100;
        return {
          response0: r0,
          responseSet: r0 + ((r100 - r0) * (set + deviation)) / 100,
          response100: r100,
        };
      });
  }
}

const REQUIRED_INPUTS: Partial<Record<TestCode, Record<string, unknown>>> = {
  'HPLC-01': { collectionVessel: 'Class A 10 mL flask · EQ-1' },
  'HPLC-02': {
    lampType: 'Deuterium lamp',
    lampId: 'LAMP-01',
    inspectionDate: '2026-12-04',
    instrumentStatus: 'OPERATIONAL',
    maintenanceRemarks: 'No replacement required',
  },
  'HPLC-03': {
    measurementDate: '2026-12-04',
    thermometerId: 'TH-01',
    certificateNumber: 'CERT-TH-01',
    probePosition: 'Centre of the oven',
  },
  'HPLC-04': { conditionsVerified: true },
  'HPLC-06': { conditionsVerified: true },
  'HPLC-07': { maxConfiguredVolumeUl: 100, capacityVerified: true },
  'HPLC-08': { blankInjectedImmediately: true, integrationVerified: true },
  'HPLC-09': { solventDetailsVerified: true },
};

/** Complete, valid raw data of a test. */
export function validTestData(code: TestCode): TestData {
  return {
    inputs: inputsFor(code, REQUIRED_INPUTS[code] ?? {}),
    readings: validReadings(code),
  };
}

/** Valid data of all nine tests. */
export function validSessionData(): Record<TestCode, TestData> {
  return {
    'HPLC-01': validTestData('HPLC-01'),
    'HPLC-02': validTestData('HPLC-02'),
    'HPLC-03': validTestData('HPLC-03'),
    'HPLC-04': validTestData('HPLC-04'),
    'HPLC-05': validTestData('HPLC-05'),
    'HPLC-06': validTestData('HPLC-06'),
    'HPLC-07': validTestData('HPLC-07'),
    'HPLC-08': validTestData('HPLC-08'),
    'HPLC-09': validTestData('HPLC-09'),
  };
}
