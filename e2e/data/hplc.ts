/**
 * Raw data entered by the end-to-end tests.
 *
 * The values are test data: they are never seeded into the application and they are
 * not the historical values printed in the reference document. They are the same
 * fixtures the unit tests use (`src/test/hplcData.ts`), written out here so that the
 * browser tests do not depend on the application's module resolution.
 *
 * Field and cell names are the visible labels of the form, in English:
 *   fields — the "Test inputs" card (label of the control),
 *   cells  — the raw-reading table (row label → column label).
 */

/** A value of a test input: text, number, checkbox, date or a select option. */
export type FieldValue = string | number | boolean | { date: string } | { option: string };

export interface TestDataset {
  fields: Record<string, FieldValue>;
  cells: Record<string, Record<string, string | number>>;
}

export const TEST_CODES = [
  'HPLC-01',
  'HPLC-02',
  'HPLC-03',
  'HPLC-04',
  'HPLC-05',
  'HPLC-06',
  'HPLC-07',
  'HPLC-08',
  'HPLC-09',
] as const;

export type TestCode = (typeof TEST_CODES)[number];

const FLOW_TIMES: Record<string, string[]> = {
  S1: [
    '9.9640',
    '9.9720',
    '9.9800',
    '9.9880',
    '9.9960',
    '10.0040',
    '10.0120',
    '10.0200',
    '10.0280',
    '10.0360',
  ],
  S2: [
    '6.6427',
    '6.6480',
    '6.6533',
    '6.6587',
    '6.6640',
    '6.6693',
    '6.6747',
    '6.6800',
    '6.6853',
    '6.6907',
  ],
  S3: [
    '4.9820',
    '4.9860',
    '4.9900',
    '4.9940',
    '4.9980',
    '5.0020',
    '5.0060',
    '5.0100',
    '5.0140',
    '5.0180',
  ],
};

function flowCells(): Record<string, Record<string, string | number>> {
  const cells: Record<string, Record<string, string | number>> = {};
  for (const [set, times] of Object.entries(FLOW_TIMES)) {
    times.forEach((time, index) => {
      const reading = index + 1;
      const label = `${set === 'S1' ? '1.0' : set === 'S2' ? '1.5' : '2.0'} mL/min · reading ${reading}`;
      cells[label] = { 'Collected volume': '10.0', 'Elapsed time': time };
    });
  }
  return cells;
}

function temperatureCells(
  readings: [reference: string, display: string][],
): Record<string, Record<string, string | number>> {
  const cells: Record<string, Record<string, string | number>> = {};
  [25, 40, 50, 60].forEach((setpoint, index) => {
    const reading = readings[index];
    if (!reading) return;
    cells[`${setpoint} °C setpoint`] = {
      'Reference thermometer': reading[0],
      'Instrument display': reading[1],
    };
  });
  return cells;
}

function injectionCells(
  values: [retentionTime: string, peakArea: string][],
): Record<string, Record<string, string | number>> {
  const cells: Record<string, Record<string, string | number>> = {};
  values.forEach(([retentionTime, peakArea], index) => {
    cells[`Injection ${index + 1}`] = {
      'Retention time': retentionTime,
      'Peak area': peakArea,
      'Chromatogram ID': `CH-04-${index + 1}`,
    };
  });
  return cells;
}

const WAVELENGTH_RESPONSES = [100, 180, 320, 560, 900, 1200, 880, 520, 260, 150, 90];

export const HPLC_DATA: Record<TestCode, TestDataset> = {
  'HPLC-01': {
    fields: {
      'Collection vessel (Class A 10.0 mL flask or calibrated vessel)':
        'Class A 10 mL flask · EQ-1',
      'Timing method': 'Stopwatch',
    },
    cells: flowCells(),
  },
  'HPLC-02': {
    fields: {
      'Detector / lamp type': 'Deuterium lamp',
      'Lamp identification': 'LAMP-01',
      'Inspection date': { date: '2026-12-04' },
      'Instrument status': { option: 'Operational' },
      'Maintenance decision and remarks': 'No replacement required',
    },
    cells: {
      'UV lamp record': { 'Accumulated operating hours': '620', 'Previous recorded hours': '540' },
    },
  },
  'HPLC-03': {
    fields: {
      'Measurement date': { date: '2026-12-04' },
      'Reference thermometer ID': 'TH-01',
      'Calibration certificate number': 'CERT-TH-01',
      'Probe position': 'Centre of the oven',
    },
    cells: temperatureCells([
      ['25.30', '25.50'],
      ['39.60', '39.40'],
      ['50.80', '51.00'],
      ['59.20', '59.00'],
    ]),
  },
  'HPLC-04': {
    fields: {
      'The chromatographic conditions above have been verified against the approved instrument-specific method': true,
    },
    cells: injectionCells([
      ['7.412', '412500'],
      ['7.428', '411980'],
      ['7.401', '413120'],
      ['7.436', '412240'],
      ['7.419', '412890'],
    ]),
  },
  'HPLC-05': {
    fields: {},
    cells: Object.fromEntries(
      WAVELENGTH_RESPONSES.map((response, index) => [
        `${267 + index} nm`,
        { 'Area response': String(response) },
      ]),
    ),
  },
  'HPLC-06': {
    fields: {
      'The chromatographic conditions are those of the precision test and have been verified against the approved method': true,
    },
    cells: Object.fromEntries(
      [10500, 20400, 30600, 40300, 50800].map((area, index) => [
        `${10 + index * 10} ppm`,
        {
          'Peak area': String(area),
          'Chromatogram ID': `CH-06-${index + 1}`,
          'Standard preparation reference': `STD-${10 + index * 10}`,
        },
      ]),
    ),
  },
  'HPLC-07': {
    fields: {
      'Maximum configured injection volume of the autosampler': '100',
      'The autosampler capacity and configuration have been verified to include 100 µL': true,
    },
    cells: Object.fromEntries(
      [2200, 4200, 8200, 20200, 32200, 40200].map((area, index) => [
        `${[5, 10, 20, 50, 80, 100][index]} µL`,
        { 'Peak area': String(area), 'Chromatogram ID': `CH-07-${index + 1}` },
      ]),
    ),
  },
  'HPLC-08': {
    fields: {
      'The water blank was injected immediately after the high-concentration solution': true,
      'The integration method does not suppress a small peak as noise': true,
    },
    cells: {
      'High-concentration caffeine': {
        Concentration: '10000',
        'Injection volume': '20',
        'Peak area': '2500000',
        'Chromatogram ID': 'CH-08-1',
      },
      'Water blank immediately after': {
        Concentration: '0',
        'Injection volume': '20',
        'Peak area': '120',
        'Chromatogram ID': 'CH-08-2',
      },
    },
  },
  'HPLC-09': {
    fields: {
      'The solvent details, wavelength and flow rate have been verified against the approved laboratory method': true,
    },
    cells: Object.fromEntries(
      (
        [
          ['A+B', 0.4],
          ['A+C', -0.6],
          ['A+D', 0.9],
        ] as const
      ).flatMap(([pair, deviation]) =>
        [10, 50, 90].map((setpoint) => [
          `${pair} · ${setpoint}%`,
          {
            'Response at 0%': '100',
            'Response at set point': String(
              Math.round((100 + ((1100 - 100) * (setpoint + deviation)) / 100) * 1000) / 1000,
            ),
            'Response at 100%': '1100',
          },
        ]),
      ),
    ),
  },
};

/** Number of raw readings of a complete calibration: 30 + 1 + 4 + 5 + 11 + 5 + 6 + 2 + 9. */
export const EXPECTED_READINGS = 73;
/** Number of calculated results of a complete calibration. */
export const EXPECTED_RESULTS = 183;
/** Number of calibration graphs of a complete calibration. */
export const EXPECTED_GRAPHS = 18;
