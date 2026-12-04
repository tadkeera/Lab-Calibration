import { localized } from '@/domain/shared/localized';
import type { LocalizedText } from '@/domain/shared/types';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import { criterionFor, divide, limitText, parameter, requireDecimal } from '../calc';
import { HUNDRED, dec, decimalFromRaw, formatDecimal, toNumber } from '../decimal';
import type { Decimal } from '../decimal';
import { joinText } from '../issues';
import { maxAbsolute, summarize } from '../statistics';
import { canonicalReadings, validateStructure } from '../structure';
import type {
  CalculatedParameter,
  EngineIssue,
  GraphReferenceLine,
  TestData,
  TestInputDefinition,
  TestModule,
  TestPreview,
  TestGraph,
  TestRowDefinition,
  ReadingValues,
} from '../types';

/**
 * HPLC-01 — Flow Rate Accuracy.
 *
 * Three setpoints (1.0, 1.5 and 2.0 mL/min) with ten independent readings each.
 * Actual flow is `V / t`; the percentage deviation is evaluated against the
 * programmed flow for every one of the 30 readings.
 */

const SETPOINTS = [1.0, 1.5, 2.0] as const;
const READINGS_PER_SETPOINT = 10;

const SET_FLOW = localized('Set flow', 'معدل التدفق المضبوط');
const READING_NUMBER = localized('Reading', 'القراءة');
const VOLUME = localized('Collected volume', 'الحجم المجمَّع');
const TIME = localized('Elapsed time', 'الزمن المنقضي');
const ACTUAL_FLOW = localized('Actual flow', 'معدل التدفق الفعلي');
const DEVIATION = localized('Percentage deviation', 'الانحراف المئوي');
const ABS_DEVIATION = localized('Absolute percentage deviation', 'الانحراف المئوي المطلق');
const MEAN_FLOW = localized('Mean flow', 'متوسط التدفق');
const SAMPLE_SD = localized('Sample standard deviation', 'الانحراف المعياري للعينة');
const RSD = localized('Flow rate %RSD', 'النسبة المئوية للانحراف المعياري النسبي للتدفق');
const MIN_FLOW = localized('Minimum actual flow', 'أدنى معدل تدفق فعلي');
const MAX_FLOW = localized('Maximum actual flow', 'أقصى معدل تدفق فعلي');
const MAX_ABS_DEVIATION = localized('Maximum absolute deviation', 'أقصى انحراف مطلق');

const FORMULAS = {
  actualFlow: 'Qactual = V / t',
  deviation: 'Dev% = ((Qactual − Qset) / Qset) × 100',
  absoluteDeviation: '|Dev%| = |(Qactual − Qset) / Qset| × 100',
  mean: 'Mean = Σx / n',
  sd: 'SD = √[Σ(xi − mean)² / (n − 1)]',
  rsd: '%RSD = (SD / mean) × 100',
} as const;

function setpointLabel(setFlow: number): LocalizedText {
  const text = setFlow.toFixed(1);
  return localized(`${text} mL/min`, `${text} مل/دقيقة`);
}

function readingLabel(setFlow: number, reading: number): LocalizedText {
  const text = setFlow.toFixed(1);
  return localized(`${text} mL/min · reading ${reading}`, `${text} مل/دقيقة · القراءة ${reading}`);
}

const rows: TestRowDefinition[] = SETPOINTS.flatMap((setFlow, setIndex) =>
  Array.from({ length: READINGS_PER_SETPOINT }, (_, index) => {
    const reading = index + 1;
    return {
      rowKey: `S${setIndex + 1}-R${String(reading).padStart(2, '0')}`,
      sequence: setIndex * READINGS_PER_SETPOINT + reading,
      label: readingLabel(setFlow, reading),
      group: { key: `S${setIndex + 1}`, label: setpointLabel(setFlow) },
      fixed: { readingNumber: reading, setFlowMlMin: setFlow },
    };
  }),
);

const input: TestInputDefinition = {
  tableTitle: localized(
    'Ten readings at each set flow — 10.0 mL collection volume per reading',
    'عشر قراءات عند كل معدل تدفق مضبوط — حجم تجميع 10.0 مل لكل قراءة',
  ),
  fields: [
    {
      key: 'collectionVessel',
      label: localized(
        'Collection vessel (Class A 10.0 mL flask or calibrated vessel)',
        'وعاء التجميع (دورق حجمي Class A سعة 10.0 مل أو وعاء معاير)',
      ),
      type: 'text',
      required: true,
    },
    {
      key: 'timingMethod',
      label: localized('Timing method', 'طريقة قياس الزمن'),
      type: 'text',
      required: true,
      defaultValue: 'Stopwatch',
    },
  ],
  columns: [
    {
      key: 'readingNumber',
      label: READING_NUMBER,
      kind: 'number',
      editable: false,
      required: true,
      width: 80,
    },
    {
      key: 'setFlowMlMin',
      label: SET_FLOW,
      kind: 'number',
      unit: 'mL/min',
      editable: false,
      required: true,
      width: 120,
    },
    {
      key: 'volumeMl',
      label: VOLUME,
      kind: 'number',
      unit: 'mL',
      editable: true,
      required: true,
      gt: 0,
      lte: 1000,
      width: 150,
      // The template of the reference prints 10.0 mL in every row.
      defaultValue: 10.0,
    },
    {
      key: 'timeMin',
      label: TIME,
      kind: 'number',
      unit: 'min',
      editable: true,
      required: true,
      gt: 0,
      lte: 1440,
      width: 150,
    },
  ],
  rows,
  calculatedColumns: [
    { key: 'actualFlowMlMin', label: ACTUAL_FLOW, unit: 'mL/min' },
    { key: 'deviationPct', label: DEVIATION, unit: '%' },
  ],
  summaries: [
    { key: 'mean', label: MEAN_FLOW, unit: 'mL/min' },
    { key: 'sd', label: SAMPLE_SD, unit: 'mL/min' },
    { key: 'rsd', label: RSD, unit: '%' },
    { key: 'maxAbsDev', label: MAX_ABS_DEVIATION, unit: '%' },
  ],
};

/** Actual flow and deviation of one reading, or `null` while the reading is incomplete. */
function readingResult(
  values: ReadingValues,
): { set: Decimal; actual: Decimal; deviation: Decimal } | null {
  const set = decimalFromRaw(values.setFlowMlMin);
  const volume = decimalFromRaw(values.volumeMl);
  const time = decimalFromRaw(values.timeMin);
  if (set === null || volume === null || time === null || set.isZero() || time.isZero()) {
    return null;
  }
  const actual = volume.div(time);
  return { set, actual, deviation: actual.minus(set).div(set).times(HUNDRED) };
}

function acceptanceLines(
  setFlow: number,
  criterion: AcceptanceCriterion | null,
): GraphReferenceLine[] {
  const lines: GraphReferenceLine[] = [
    {
      axis: 'y',
      value: setFlow,
      label: localized('Set flow', 'معدل التدفق المضبوط'),
      style: 'solid',
      tone: 'reference',
    },
  ];
  if (criterion && criterion.operator !== null && criterion.limitValue !== null) {
    const limit = dec(criterion.limitValue);
    const factor = HUNDRED.plus(limit).div(HUNDRED);
    lines.push(
      {
        axis: 'y',
        value: toNumber(dec(setFlow).times(factor)),
        label: localized(
          `Upper acceptance limit (set + ${criterion.limitValue}%)`,
          `حد القبول الأعلى (المضبوط + ${criterion.limitValue}٪)`,
        ),
        style: 'dashed',
        tone: 'limit',
      },
      {
        axis: 'y',
        value: toNumber(dec(setFlow).div(factor)),
        label: localized(
          `Lower acceptance limit (set − ${criterion.limitValue}%)`,
          `حد القبول الأدنى (المضبوط − ${criterion.limitValue}٪)`,
        ),
        style: 'dashed',
        tone: 'limit',
      },
    );
  }
  return lines;
}

export const hplc01: TestModule = {
  code: 'HPLC-01',
  formulaVersion: '1.0',
  input,

  validate(data: TestData): EngineIssue[] {
    return validateStructure(data, input);
  },

  calculate(data: TestData, criteria: readonly AcceptanceCriterion[]) {
    const readings = canonicalReadings(input, data.readings);
    const criterion = criterionFor(criteria, 'FLOW_ABS_DEV_PCT');
    const parameters: CalculatedParameter[] = [];
    const graphs: TestGraph[] = [];

    SETPOINTS.forEach((setFlow, setIndex) => {
      const setKey = `S${setIndex + 1}`;
      const setScope = { key: setKey, label: setpointLabel(setFlow) };
      const flows: Decimal[] = [];
      const absoluteDeviations: Decimal[] = [];
      const points: { x: number; y: number }[] = [];

      for (let index = 0; index < READINGS_PER_SETPOINT; index += 1) {
        const row = rows[setIndex * READINGS_PER_SETPOINT + index];
        const values = readings.get(row.rowKey) ?? {};
        const set = requireDecimal(values, 'setFlowMlMin', row.label, row.rowKey);
        const volume = requireDecimal(values, 'volumeMl', row.label, row.rowKey);
        const time = requireDecimal(values, 'timeMin', row.label, row.rowKey);
        const actual = divide(volume, time, joinText(' · ', row.label, ACTUAL_FLOW), {
          rowKey: row.rowKey,
          fieldKey: 'timeMin',
        });
        const deviation = divide(actual.minus(set), set, joinText(' · ', row.label, DEVIATION), {
          rowKey: row.rowKey,
          fieldKey: 'setFlowMlMin',
        }).times(HUNDRED);

        const rowScope = { key: row.rowKey, label: row.label };
        parameters.push(
          parameter(
            'FLOW_ACTUAL',
            ACTUAL_FLOW,
            actual,
            'mL/min',
            FORMULAS.actualFlow,
            'MEASUREMENT',
            rowScope,
          ),
          parameter(
            'FLOW_DEVIATION_PCT',
            DEVIATION,
            deviation,
            '%',
            FORMULAS.deviation,
            'MEASUREMENT',
            rowScope,
          ),
          parameter(
            'FLOW_ABS_DEV_PCT',
            ABS_DEVIATION,
            deviation.abs(),
            '%',
            FORMULAS.absoluteDeviation,
            'MEASUREMENT',
            rowScope,
          ),
        );
        flows.push(actual);
        absoluteDeviations.push(deviation.abs());
        points.push({ x: index + 1, y: toNumber(actual) });
      }

      const statistics = summarize(flows);
      const maximumDeviation = maxAbsolute(absoluteDeviations);
      parameters.push(
        parameter(
          'FLOW_MEAN',
          MEAN_FLOW,
          statistics.mean,
          'mL/min',
          FORMULAS.mean,
          'STATISTIC',
          setScope,
        ),
        parameter(
          'FLOW_SD',
          SAMPLE_SD,
          statistics.standardDeviation,
          'mL/min',
          FORMULAS.sd,
          'STATISTIC',
          setScope,
        ),
        parameter(
          'FLOW_RSD_PCT',
          RSD,
          statistics.rsdPercent,
          '%',
          FORMULAS.rsd,
          'STATISTIC',
          setScope,
        ),
        parameter('FLOW_MIN', MIN_FLOW, statistics.min, 'mL/min', 'min(xi)', 'STATISTIC', setScope),
        parameter('FLOW_MAX', MAX_FLOW, statistics.max, 'mL/min', 'max(xi)', 'STATISTIC', setScope),
        parameter(
          'FLOW_MAX_ABS_DEV_PCT',
          MAX_ABS_DEVIATION,
          maximumDeviation,
          '%',
          'max |Dev%|',
          'STATISTIC',
          setScope,
        ),
      );

      graphs.push({
        graphKey: `FLOW-${setKey}`,
        spec: {
          title: joinText(
            ' – ',
            localized('Flow Rate Accuracy', 'دقة معدل التدفق'),
            setScope.label,
          ),
          xAxis: { label: READING_NUMBER, unit: '' },
          yAxis: { label: ACTUAL_FLOW, unit: 'mL/min' },
          series: [
            {
              key: 'actual',
              name: ACTUAL_FLOW,
              type: 'line' as const,
              points,
              markers: true,
              tone: 'data' as const,
            },
          ],
          referenceLines: acceptanceLines(setFlow, criterion),
          bands: [],
          annotations: [],
          notes: [
            joinText(
              ': ',
              MEAN_FLOW,
              localized(
                `${formatDecimal(statistics.mean)} mL/min`,
                `${formatDecimal(statistics.mean)} مل/دقيقة`,
              ),
            ),
            joinText(
              ': ',
              SAMPLE_SD,
              localized(
                `${formatDecimal(statistics.standardDeviation)} mL/min`,
                `${formatDecimal(statistics.standardDeviation)} مل/دقيقة`,
              ),
            ),
            joinText(
              ': ',
              RSD,
              localized(
                `${formatDecimal(statistics.rsdPercent)} %`,
                `${formatDecimal(statistics.rsdPercent)}٪`,
              ),
            ),
            joinText(
              ': ',
              MAX_ABS_DEVIATION,
              localized(
                `${formatDecimal(maximumDeviation)} %`,
                `${formatDecimal(maximumDeviation)}٪`,
              ),
            ),
            limitText(criterion),
          ],
        },
      });
    });

    return { parameters, graphs, warnings: [] };
  },

  preview(data: TestData): TestPreview {
    const readings = canonicalReadings(input, data.readings);
    const preview: TestPreview = { rows: {}, groups: {} };

    SETPOINTS.forEach((_setFlow, setIndex) => {
      const setKey = `S${setIndex + 1}`;
      const flows: Decimal[] = [];
      const deviations: Decimal[] = [];

      for (let index = 0; index < READINGS_PER_SETPOINT; index += 1) {
        const row = rows[setIndex * READINGS_PER_SETPOINT + index];
        const result = readingResult(readings.get(row.rowKey) ?? {});
        if (!result) {
          preview.rows[row.rowKey] = { actualFlowMlMin: '—', deviationPct: '—' };
          continue;
        }
        preview.rows[row.rowKey] = {
          actualFlowMlMin: formatDecimal(result.actual),
          deviationPct: formatDecimal(result.deviation),
        };
        flows.push(result.actual);
        deviations.push(result.deviation.abs());
      }

      if (flows.length === READINGS_PER_SETPOINT) {
        const statistics = summarize(flows);
        preview.groups[setKey] = {
          mean: formatDecimal(statistics.mean),
          sd: formatDecimal(statistics.standardDeviation),
          rsd: formatDecimal(statistics.rsdPercent),
          maxAbsDev: formatDecimal(maxAbsolute(deviations)),
        };
      } else {
        preview.groups[setKey] = { mean: '—', sd: '—', rsd: '—', maxAbsDev: '—' };
      }
    });

    return preview;
  },
};
