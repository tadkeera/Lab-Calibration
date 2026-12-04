import { localized } from '@/domain/shared/localized';
import type { LocalizedText } from '@/domain/shared/types';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import { criterionFor, divide, limitText, note, parameter, requireDecimal } from '../calc';
import type { Decimal } from '../decimal';
import { HUNDRED, dec, decimalFromRaw, formatDecimal, toNumber } from '../decimal';
import { error, joinText, warning } from '../issues';
import { canonicalReadings, validateStructure } from '../structure';
import type {
  CalculatedParameter,
  EngineIssue,
  GraphSeries,
  ReadingValues,
  TestData,
  TestGraph,
  TestInputDefinition,
  TestModule,
  TestPreview,
  TestRowDefinition,
} from '../types';

/**
 * HPLC-09 — Gradient Proportioning Valve.
 *
 * Pump pairs A+B, A+C and A+D at 10, 50 and 90 % (nine conditions). The actual
 * composition is derived from the 0 % and 100 % endpoint responses of each pair.
 *
 * The source states "Set value ±2.0" without a unit. The criterion is evaluated with
 * the mode configured in the acceptance criteria registry: absolute deviation in
 * percentage points or relative deviation in percent (AMB-01). The engine never
 * chooses between the two.
 */

const PAIRS = [
  { key: 'AB', label: 'A+B' },
  { key: 'AC', label: 'A+C' },
  { key: 'AD', label: 'A+D' },
] as const;
const SETPOINTS = [10, 50, 90] as const;

const PUMP_PAIR = localized('Pump pair', 'زوج المضخات');
const SET_COMPOSITION = localized('Set composition', 'التركيب المضبوط');
const RESPONSE_0 = localized('Response at 0%', 'الاستجابة عند 0٪');
const RESPONSE_SET = localized('Response at set point', 'الاستجابة عند نقطة الضبط');
const RESPONSE_100 = localized('Response at 100%', 'الاستجابة عند 100٪');
const ACTUAL_COMPOSITION = localized('Actual composition', 'التركيب الفعلي');
const DEVIATION = localized('Deviation', 'الانحراف');

const FORMULAS = {
  actual: 'Actual% = [(Rset − R0) / (R100 − R0)] × 100',
  deviation: 'Deviation = Actual% − Set%',
} as const;

function conditionLabel(pair: string, setpoint: number): LocalizedText {
  return localized(`${pair} · ${setpoint}%`, `${pair} · ${setpoint}٪`);
}

const rows: TestRowDefinition[] = PAIRS.flatMap((pair, pairIndex) =>
  SETPOINTS.map((setpoint, setIndex) => ({
    rowKey: `${pair.key}-${setpoint}`,
    sequence: pairIndex * SETPOINTS.length + setIndex + 1,
    label: conditionLabel(pair.label, setpoint),
    group: {
      key: pair.key,
      label: localized(`Pump pair ${pair.label}`, `زوج المضخات ${pair.label}`),
    },
    fixed: { pumpPair: pair.label, setCompositionPct: setpoint },
  })),
);

const input: TestInputDefinition = {
  tableTitle: localized(
    'Three pump pairs × three setpoints — endpoint responses per pair',
    'ثلاثة أزواج مضخات × ثلاث نقاط ضبط — استجابات النهايتين لكل زوج',
  ),
  fields: [
    {
      key: 'solventA',
      label: localized('Solvent A', 'المذيب A'),
      type: 'text',
      required: true,
      defaultValue: 'Water',
    },
    {
      key: 'solventB',
      label: localized('Solvent B', 'المذيب B'),
      type: 'text',
      required: true,
      defaultValue: '0.3% acetone',
    },
    {
      key: 'solventC',
      label: localized('Solvent C', 'المذيب C'),
      type: 'text',
      required: true,
      defaultValue: '0.3% acetone',
    },
    {
      key: 'solventD',
      label: localized('Solvent D', 'المذيب D'),
      type: 'text',
      required: true,
      defaultValue: '0.3% acetone',
    },
    {
      key: 'wavelengthNm',
      label: localized('Detector wavelength', 'الطول الموجي للكاشف'),
      type: 'number',
      unit: 'nm',
      required: true,
      defaultValue: 254,
      gt: 0,
      lte: 1000,
    },
    {
      key: 'flowRateMlMin',
      label: localized('Flow rate', 'معدل التدفق'),
      type: 'number',
      unit: 'mL/min',
      required: true,
      defaultValue: 1.0,
      gt: 0,
      lte: 10,
    },
    {
      key: 'solventDetailsVerified',
      label: localized(
        'The solvent details, wavelength and flow rate have been verified against the approved laboratory method',
        'تم التحقق من تفاصيل المذيبات والطول الموجي ومعدل التدفق مقابل طريقة المختبر المعتمدة',
      ),
      type: 'boolean',
      required: true,
      mustBeTrue: true,
    },
  ],
  columns: [
    {
      key: 'pumpPair',
      label: PUMP_PAIR,
      kind: 'text',
      editable: false,
      required: true,
      width: 110,
    },
    {
      key: 'setCompositionPct',
      label: SET_COMPOSITION,
      kind: 'number',
      unit: '%',
      editable: false,
      required: true,
      width: 130,
    },
    {
      key: 'response0',
      label: RESPONSE_0,
      kind: 'number',
      editable: true,
      required: true,
      width: 150,
    },
    {
      key: 'responseSet',
      label: RESPONSE_SET,
      kind: 'number',
      editable: true,
      required: true,
      width: 150,
    },
    {
      key: 'response100',
      label: RESPONSE_100,
      kind: 'number',
      editable: true,
      required: true,
      width: 150,
    },
  ],
  rows,
  calculatedColumns: [
    { key: 'actualCompositionPct', label: ACTUAL_COMPOSITION, unit: '%' },
    { key: 'deviationPp', label: DEVIATION, unit: 'pp' },
  ],
  summaries: [],
};

interface Condition {
  row: TestRowDefinition;
  pair: (typeof PAIRS)[number];
  set: Decimal;
  actual: Decimal;
  deviation: Decimal;
}

/** Actual composition and deviation of one condition, or `null` while incomplete. */
function conditionResult(values: ReadingValues): {
  set: Decimal;
  actual: Decimal;
  deviation: Decimal;
} | null {
  const set = decimalFromRaw(values.setCompositionPct);
  const r0 = decimalFromRaw(values.response0);
  const rSet = decimalFromRaw(values.responseSet);
  const r100 = decimalFromRaw(values.response100);
  if (set === null || r0 === null || rSet === null || r100 === null) return null;
  const span = r100.minus(r0);
  if (span.isZero()) return null;
  const actual = rSet.minus(r0).div(span).times(HUNDRED);
  return { set, actual, deviation: actual.minus(set) };
}

/** Boundary `y` for a set composition, according to the configured evaluation mode. */
function boundary(
  set: Decimal,
  limit: Decimal,
  mode: AcceptanceCriterion['evaluationMode'],
  sign: 1 | -1,
): Decimal {
  if (mode === 'PERCENTAGE_DEVIATION') {
    return set.times(HUNDRED.plus(limit.times(sign))).div(HUNDRED);
  }
  return set.plus(limit.times(sign));
}

export const hplc09: TestModule = {
  code: 'HPLC-09',
  formulaVersion: '1.0',
  input,

  validate(data: TestData): EngineIssue[] {
    const issues = validateStructure(data, input);
    const readings = canonicalReadings(input, data.readings);
    for (const row of rows) {
      const values = readings.get(row.rowKey) ?? {};
      const r0 = decimalFromRaw(values.response0);
      const r100 = decimalFromRaw(values.response100);
      if (r0 !== null && r100 !== null && r100.minus(r0).isZero()) {
        issues.push(
          error(
            'DIVISION_BY_ZERO',
            localized(
              `${row.label.en}: the 0% and 100% responses are equal, so the actual composition cannot be calculated.`,
              `${row.label.ar}: استجابتا 0٪ و100٪ متساويتان، لذلك لا يمكن حساب التركيب الفعلي.`,
            ),
            { rowKey: row.rowKey, fieldKey: 'response100' },
          ),
        );
      }
    }
    return issues;
  },

  calculate(data: TestData, criteria: readonly AcceptanceCriterion[]) {
    const readings = canonicalReadings(input, data.readings);
    const criterion = criterionFor(criteria, 'COMPOSITION_DEVIATION');
    const parameters: CalculatedParameter[] = [];
    const warnings: EngineIssue[] = [];
    const conditions: Condition[] = [];

    for (const row of rows) {
      const values = readings.get(row.rowKey) ?? {};
      const set = requireDecimal(values, 'setCompositionPct', row.label, row.rowKey);
      const r0 = requireDecimal(values, 'response0', row.label, row.rowKey);
      const rSet = requireDecimal(values, 'responseSet', row.label, row.rowKey);
      const r100 = requireDecimal(values, 'response100', row.label, row.rowKey);
      const actual = divide(
        rSet.minus(r0),
        r100.minus(r0),
        joinText(' · ', row.label, ACTUAL_COMPOSITION),
        {
          rowKey: row.rowKey,
          fieldKey: 'response100',
        },
      ).times(HUNDRED);
      const deviation = actual.minus(set);
      const scope = { key: row.rowKey, label: row.label };

      parameters.push(
        parameter(
          'ACTUAL_COMPOSITION_PCT',
          ACTUAL_COMPOSITION,
          actual,
          '%',
          FORMULAS.actual,
          'MEASUREMENT',
          scope,
        ),
        // The signed deviation in percentage points is the reported value; the
        // criterion decides whether it is compared as absolute or relative deviation.
        parameter(
          'COMPOSITION_DEVIATION',
          DEVIATION,
          deviation,
          'percentage points',
          FORMULAS.deviation,
          'MEASUREMENT',
          scope,
          set,
        ),
      );

      const pair = PAIRS.find((candidate) => row.rowKey.startsWith(candidate.key));
      if (pair) conditions.push({ row, pair, set, actual, deviation });

      if (actual.lt(-5) || actual.gt(105)) {
        warnings.push(
          warning(
            'OUTSIDE_ENDPOINT_RANGE',
            localized(
              `${row.label.en}: the response lies outside the 0%–100% endpoint range (actual ${formatDecimal(actual, 2)}%). Confirm the endpoint responses.`,
              `${row.label.ar}: الاستجابة تقع خارج نطاق النهايتين 0٪–100٪ (الفعلي ${formatDecimal(actual, 2)}٪). تأكد من استجابات النهايتين.`,
            ),
            { rowKey: row.rowKey, fieldKey: 'responseSet' },
          ),
        );
      }
    }

    const hasLimit =
      criterion !== null && criterion.operator !== null && criterion.limitValue !== null;
    const limit = hasLimit ? dec(criterion.limitValue as number) : null;
    const mode = criterion?.evaluationMode ?? 'DIRECT';
    const relative = mode === 'PERCENTAGE_DEVIATION';
    const boundaryLines = (pairConditions: Condition[]): GraphSeries[] => {
      if (limit === null || mode === 'DIRECT') return [];
      const upper = localized(
        relative
          ? `Upper limit (+${limit.toString()}% relative)`
          : `Upper limit (+${limit.toString()} pp)`,
        relative
          ? `الحد الأعلى (+${limit.toString()}٪ نسبي)`
          : `الحد الأعلى (+${limit.toString()} نقطة مئوية)`,
      );
      const lower = localized(
        relative
          ? `Lower limit (−${limit.toString()}% relative)`
          : `Lower limit (−${limit.toString()} pp)`,
        relative
          ? `الحد الأدنى (−${limit.toString()}٪ نسبي)`
          : `الحد الأدنى (−${limit.toString()} نقطة مئوية)`,
      );
      return [
        {
          key: 'upper',
          name: upper,
          type: 'line',
          points: pairConditions.map((condition) => ({
            x: toNumber(condition.set),
            y: toNumber(boundary(condition.set, limit, mode, 1)),
          })),
          dashed: true,
          tone: 'limit',
        },
        {
          key: 'lower',
          name: lower,
          type: 'line',
          points: pairConditions.map((condition) => ({
            x: toNumber(condition.set),
            y: toNumber(boundary(condition.set, limit, mode, -1)),
          })),
          dashed: true,
          tone: 'limit',
        },
      ];
    };

    const graphs: TestGraph[] = [];
    const yLabel = localized('Actual composition', 'التركيب الفعلي');

    for (const pair of PAIRS) {
      const pairConditions = conditions.filter((condition) => condition.pair.key === pair.key);
      const deviations = pairConditions.map((condition) =>
        note(condition.row.label, formatDecimal(condition.deviation, 3), 'pp'),
      );
      graphs.push({
        graphKey: `GRADIENT-${pair.key}`,
        spec: {
          title: localized(
            `Gradient Composition Accuracy — ${pair.label}`,
            `دقة تركيب التدرج — ${pair.label}`,
          ),
          xAxis: { label: SET_COMPOSITION, unit: '%' },
          yAxis: { label: yLabel, unit: '%' },
          series: [
            {
              key: 'actual',
              name: localized(`Actual composition ${pair.label}`, `التركيب الفعلي ${pair.label}`),
              type: 'line',
              points: pairConditions.map((condition) => ({
                x: toNumber(condition.set),
                y: toNumber(condition.actual),
              })),
              markers: true,
              tone: 'data',
            },
            {
              key: 'ideal',
              name: localized('Set = actual', 'المضبوط = الفعلي'),
              type: 'line',
              points: pairConditions.map((condition) => ({
                x: toNumber(condition.set),
                y: toNumber(condition.set),
              })),
              tone: 'reference',
            },
            ...boundaryLines(pairConditions),
          ],
          referenceLines: [],
          bands: [],
          annotations: [],
          notes: [...deviations, limitText(criterion)],
        },
      });
    }

    graphs.push({
      graphKey: 'GRADIENT-ACTUAL-VS-SET',
      spec: {
        title: localized(
          'Gradient Proportioning — Actual vs Set Composition',
          'صمام تناسب التدرج — التركيب الفعلي مقابل المضبوط',
        ),
        xAxis: { label: SET_COMPOSITION, unit: '%' },
        yAxis: { label: yLabel, unit: '%' },
        series: [
          ...PAIRS.map((pair) => ({
            key: pair.key,
            name: localized(`Pump pair ${pair.label}`, `زوج المضخات ${pair.label}`),
            type: 'line' as const,
            points: conditions
              .filter((condition) => condition.pair.key === pair.key)
              .map((condition) => ({ x: toNumber(condition.set), y: toNumber(condition.actual) })),
            markers: true,
            tone: 'data' as const,
          })),
          {
            key: 'ideal',
            name: localized('Set = actual', 'المضبوط = الفعلي'),
            type: 'line' as const,
            points: SETPOINTS.map((setpoint) => ({ x: setpoint, y: setpoint })),
            tone: 'reference' as const,
          },
        ],
        referenceLines: [],
        bands: [],
        annotations: [],
        notes: [limitText(criterion)],
      },
    });

    const deviationUnit = relative ? '%' : 'pp';
    const deviationLabel = relative
      ? localized('Relative deviation', 'الانحراف النسبي')
      : localized('Deviation', 'الانحراف');
    graphs.push({
      graphKey: 'GRADIENT-DEVIATION',
      spec: {
        title: localized(
          'Gradient Proportioning — Deviation per Condition',
          'صمام تناسب التدرج — الانحراف لكل حالة',
        ),
        xAxis: { label: SET_COMPOSITION, unit: '%' },
        yAxis: { label: deviationLabel, unit: deviationUnit },
        series: PAIRS.map((pair) => ({
          key: pair.key,
          name: localized(`Pump pair ${pair.label}`, `زوج المضخات ${pair.label}`),
          type: 'bar' as const,
          points: conditions
            .filter((condition) => condition.pair.key === pair.key)
            .map((condition) => ({
              x: toNumber(condition.set),
              y: relative
                ? toNumber(condition.deviation.div(condition.set).times(HUNDRED))
                : toNumber(condition.deviation),
            })),
          tone: 'data' as const,
        })),
        referenceLines:
          limit === null
            ? []
            : [
                {
                  axis: 'y',
                  value: toNumber(limit),
                  label: localized(
                    `Upper limit (+${limit.toString()} ${deviationUnit})`,
                    `الحد الأعلى (+${limit.toString()} ${deviationUnit})`,
                  ),
                  style: 'dashed',
                  tone: 'limit',
                },
                {
                  axis: 'y',
                  value: -toNumber(limit),
                  label: localized(
                    `Lower limit (−${limit.toString()} ${deviationUnit})`,
                    `الحد الأدنى (−${limit.toString()} ${deviationUnit})`,
                  ),
                  style: 'dashed',
                  tone: 'limit',
                },
              ],
        bands: [],
        annotations: [],
        notes: [limitText(criterion)],
      },
    });

    return { parameters, graphs, warnings };
  },

  preview(data: TestData): TestPreview {
    const readings = canonicalReadings(input, data.readings);
    const preview: TestPreview = { rows: {}, groups: {} };
    for (const row of rows) {
      const result = conditionResult(readings.get(row.rowKey) ?? {});
      preview.rows[row.rowKey] = result
        ? {
            actualCompositionPct: formatDecimal(result.actual, 3),
            deviationPp: formatDecimal(result.deviation, 3),
          }
        : { actualCompositionPct: '—', deviationPp: '—' };
    }
    return preview;
  },
};
