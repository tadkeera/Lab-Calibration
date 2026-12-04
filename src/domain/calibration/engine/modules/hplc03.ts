import { localized } from '@/domain/shared/localized';
import type { LocalizedText } from '@/domain/shared/types';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import { criterionFor, limitText, note, parameter, requireDecimal } from '../calc';
import { dec, decimalFromRaw, formatDecimal, toNumber } from '../decimal';
import { canonicalReadings, validateStructure } from '../structure';
import type {
  CalculatedParameter,
  EngineIssue,
  GraphSeries,
  TestData,
  TestGraph,
  TestInputDefinition,
  TestModule,
  TestPreview,
  TestRowDefinition,
} from '../types';

/**
 * HPLC-03 — Column Oven Temperature.
 *
 * Four setpoints (25, 40, 50 and 60 °C). Acceptance is evaluated on the calibrated
 * reference thermometer against the set temperature; the instrument display is
 * recorded and reported for information.
 */

const SETPOINTS = [25, 40, 50, 60] as const;

const SET_TEMPERATURE = localized('Set temperature', 'درجة الحرارة المضبوطة');
const REFERENCE = localized('Reference thermometer', 'ميزان الحرارة المرجعي');
const DISPLAY = localized('Instrument display', 'عرض الجهاز');
const DIFFERENCE = localized('Temperature difference', 'فرق درجة الحرارة');
const ABSOLUTE_ERROR = localized('Absolute temperature error', 'الخطأ المطلق لدرجة الحرارة');
const DISPLAY_MINUS_REFERENCE = localized(
  'Instrument display − reference temperature',
  'فرق عرض الجهاز عن ميزان الحرارة المرجعي',
);

const FORMULAS = {
  difference: 'Difference = Treference − Tset',
  absoluteError: '|Error| = |Treference − Tset|',
  displayMinusReference: 'Display − reference = Tdisplay − Treference',
} as const;

function pointLabel(setpoint: number): LocalizedText {
  return localized(`${setpoint} °C setpoint`, `نقطة الضبط ${setpoint} درجة مئوية`);
}

const rows: TestRowDefinition[] = SETPOINTS.map((setpoint, index) => ({
  rowKey: `PT-${String(index + 1).padStart(2, '0')}`,
  sequence: index + 1,
  label: pointLabel(setpoint),
  fixed: { setTemperatureC: setpoint },
}));

const input: TestInputDefinition = {
  tableTitle: localized('Oven temperature at four setpoints', 'درجة حرارة الفرن عند أربع نقاط ضبط'),
  fields: [
    {
      key: 'measurementDate',
      label: localized('Measurement date', 'تاريخ القياس'),
      type: 'date',
      required: true,
    },
    {
      key: 'thermometerId',
      label: localized('Reference thermometer ID', 'معرّف ميزان الحرارة المرجعي'),
      type: 'text',
      required: true,
    },
    {
      key: 'certificateNumber',
      label: localized('Calibration certificate number', 'رقم شهادة المعايرة'),
      type: 'text',
      required: true,
    },
    {
      key: 'certificateExpiryDate',
      label: localized('Certificate expiry date', 'تاريخ انتهاء الشهادة'),
      type: 'date',
      required: false,
    },
    {
      key: 'uncertainty',
      label: localized('Stated uncertainty', 'عدم اليقين المعلن'),
      type: 'text',
      required: false,
    },
    {
      key: 'probePosition',
      label: localized('Probe position', 'موضع المسبار'),
      type: 'text',
      required: true,
    },
    {
      key: 'stabilizationMinutes',
      label: localized('Stabilization time', 'زمن الاستقرار'),
      type: 'number',
      unit: 'min',
      required: false,
      gte: 0,
      lte: 1440,
    },
    {
      key: 'ambientTemperatureC',
      label: localized('Ambient temperature', 'درجة حرارة المحيط'),
      type: 'number',
      unit: '°C',
      required: false,
      gte: -50,
      lte: 100,
    },
    {
      key: 'ovenConditions',
      label: localized('Oven conditions', 'ظروف الفرن'),
      type: 'text',
      required: false,
    },
  ],
  columns: [
    {
      key: 'setTemperatureC',
      label: SET_TEMPERATURE,
      kind: 'number',
      unit: '°C',
      editable: false,
      required: true,
      width: 130,
    },
    {
      key: 'referenceC',
      label: REFERENCE,
      kind: 'number',
      unit: '°C',
      editable: true,
      required: true,
      gte: -50,
      lte: 200,
      width: 170,
    },
    {
      key: 'displayC',
      label: DISPLAY,
      kind: 'number',
      unit: '°C',
      editable: true,
      required: true,
      gte: -50,
      lte: 200,
      width: 170,
    },
  ],
  rows,
  calculatedColumns: [
    { key: 'differenceC', label: DIFFERENCE, unit: '°C' },
    { key: 'absoluteErrorC', label: ABSOLUTE_ERROR, unit: '°C' },
  ],
  summaries: [],
};

export const hplc03: TestModule = {
  code: 'HPLC-03',
  formulaVersion: '1.0',
  input,

  validate(data: TestData): EngineIssue[] {
    return validateStructure(data, input);
  },

  calculate(data: TestData, criteria: readonly AcceptanceCriterion[]) {
    const readings = canonicalReadings(input, data.readings);
    const criterion = criterionFor(criteria, 'TEMP_ABS_ERROR');
    const parameters: CalculatedParameter[] = [];
    const setPoints: { x: number; y: number }[] = [];
    const referencePoints: { x: number; y: number }[] = [];
    const displayPoints: { x: number; y: number }[] = [];
    let largestError = 0;

    for (const row of rows) {
      const values = readings.get(row.rowKey) ?? {};
      const set = requireDecimal(values, 'setTemperatureC', row.label, row.rowKey);
      const reference = requireDecimal(values, 'referenceC', row.label, row.rowKey);
      const display = requireDecimal(values, 'displayC', row.label, row.rowKey);
      const difference = reference.minus(set);
      const scope = { key: row.rowKey, label: row.label };

      parameters.push(
        parameter(
          'TEMP_DIFFERENCE',
          DIFFERENCE,
          difference,
          '°C',
          FORMULAS.difference,
          'MEASUREMENT',
          scope,
        ),
        parameter(
          'TEMP_ABS_ERROR',
          ABSOLUTE_ERROR,
          difference.abs(),
          '°C',
          FORMULAS.absoluteError,
          'MEASUREMENT',
          scope,
        ),
        parameter(
          'TEMP_DISPLAY_MINUS_REFERENCE',
          DISPLAY_MINUS_REFERENCE,
          display.minus(reference),
          '°C',
          FORMULAS.displayMinusReference,
          'MEASUREMENT',
          scope,
        ),
      );
      setPoints.push({ x: toNumber(set), y: toNumber(set) });
      referencePoints.push({ x: toNumber(set), y: toNumber(reference) });
      displayPoints.push({ x: toNumber(set), y: toNumber(display) });
      largestError = Math.max(largestError, toNumber(difference.abs()));
    }

    const series: GraphSeries[] = [
      {
        key: 'set',
        name: SET_TEMPERATURE,
        type: 'line',
        points: setPoints,
        tone: 'reference',
      },
      {
        key: 'reference',
        name: REFERENCE,
        type: 'line',
        points: referencePoints,
        markers: true,
        tone: 'data',
      },
      {
        key: 'display',
        name: DISPLAY,
        type: 'line',
        points: displayPoints,
        markers: true,
        tone: 'data',
      },
    ];

    // The acceptance boundaries are the set temperature ± the configured limit.
    if (
      criterion &&
      criterion.operator !== null &&
      criterion.limitValue !== null &&
      criterion.evaluationMode === 'ABSOLUTE_DEVIATION'
    ) {
      const limit = dec(criterion.limitValue);
      const upper = localized(
        `Upper acceptance limit (set + ${criterion.limitValue} °C)`,
        `حد القبول الأعلى (المضبوط + ${criterion.limitValue} درجة مئوية)`,
      );
      const lower = localized(
        `Lower acceptance limit (set − ${criterion.limitValue} °C)`,
        `حد القبول الأدنى (المضبوط − ${criterion.limitValue} درجة مئوية)`,
      );
      series.push(
        {
          key: 'upper',
          name: upper,
          type: 'line',
          points: setPoints.map((point) => ({ x: point.x, y: toNumber(dec(point.x).plus(limit)) })),
          dashed: true,
          tone: 'limit',
        },
        {
          key: 'lower',
          name: lower,
          type: 'line',
          points: setPoints.map((point) => ({
            x: point.x,
            y: toNumber(dec(point.x).minus(limit)),
          })),
          dashed: true,
          tone: 'limit',
        },
      );
    }

    const graphs: TestGraph[] = [
      {
        graphKey: 'OVEN-TEMPERATURE',
        spec: {
          title: localized('Column Oven Temperature Accuracy', 'دقة درجة حرارة فرن العمود'),
          xAxis: { label: SET_TEMPERATURE, unit: '°C' },
          yAxis: { label: localized('Temperature', 'درجة الحرارة'), unit: '°C' },
          series,
          referenceLines: [],
          bands: [],
          annotations: [],
          notes: [
            note(ABSOLUTE_ERROR, formatDecimal(dec(largestError), 3), '°C'),
            limitText(criterion),
          ],
        },
      },
    ];

    return { parameters, graphs, warnings: [] };
  },

  preview(data: TestData): TestPreview {
    const readings = canonicalReadings(input, data.readings);
    const preview: TestPreview = { rows: {}, groups: {} };
    for (const row of rows) {
      const values = readings.get(row.rowKey) ?? {};
      const set = decimalFromRaw(values.setTemperatureC);
      const reference = decimalFromRaw(values.referenceC);
      if (set === null || reference === null) {
        preview.rows[row.rowKey] = { differenceC: '—', absoluteErrorC: '—' };
        continue;
      }
      const difference = reference.minus(set);
      preview.rows[row.rowKey] = {
        differenceC: formatDecimal(difference, 3),
        absoluteErrorC: formatDecimal(difference.abs(), 3),
      };
    }
    return preview;
  },
};
