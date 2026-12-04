import { localized } from '@/domain/shared/localized';
import type { LocalizedText } from '@/domain/shared/types';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import { criterionFor, limitText, note, parameter, requireDecimal } from '../calc';
import type { Decimal } from '../decimal';
import { dec, decimalFromRaw, formatDecimal, toNumber } from '../decimal';
import { error } from '../issues';
import { canonicalReadings, validateStructure } from '../structure';
import type {
  CalculatedParameter,
  EngineIssue,
  TestData,
  TestGraph,
  TestInputDefinition,
  TestModule,
  TestPreview,
  TestRowDefinition,
} from '../types';

/**
 * HPLC-05 — Wavelength Accuracy.
 *
 * Area response at 267–277 nm in 1 nm steps. The observed wavelength of maximum
 * response is compared with the reference wavelength. The reference uses a caffeine
 * response scan and identifies no certified wavelength reference material; this is
 * recorded as a method-validation consideration (AMB-06).
 */

const WAVELENGTHS = [267, 268, 269, 270, 271, 272, 273, 274, 275, 276, 277] as const;
/** Reference wavelength stated by the source, used when no criterion range is configured. */
const SOURCE_REFERENCE_NM = 272;

const WAVELENGTH = localized('Wavelength', 'الطول الموجي');
const AREA_RESPONSE = localized('Area response', 'استجابة المساحة');
const SCAN_ID = localized('Measurement / scan ID', 'معرّف القياس / المسح');
const LAMBDA_MAX = localized('Observed λmax', 'الطول الموجي الأقصى المرصود (λmax)');
const DIFFERENCE = localized(
  'Difference from the reference wavelength',
  'الفرق عن الطول الموجي المرجعي',
);
const MAX_RESPONSE = localized('Maximum area response', 'أقصى استجابة مساحة');

const FORMULAS = {
  lambdaMax: 'λmax = wavelength at which the area response is maximum',
  difference: 'Difference = observed λmax − reference wavelength',
} as const;

function wavelengthLabel(wavelength: number): LocalizedText {
  return localized(`${wavelength} nm`, `${wavelength} نانومتر`);
}

const rows: TestRowDefinition[] = WAVELENGTHS.map((wavelength, index) => ({
  rowKey: `WL-${wavelength}`,
  sequence: index + 1,
  label: wavelengthLabel(wavelength),
  fixed: { wavelengthNm: wavelength },
}));

const input: TestInputDefinition = {
  tableTitle: localized(
    'Area response at 267–277 nm in 1 nm steps',
    'استجابة المساحة من 267 إلى 277 نانومتر بفاصل 1 نانومتر',
  ),
  fields: [
    {
      key: 'standardConcentrationPpm',
      label: localized('Caffeine standard concentration', 'تركيز محلول الكافيين القياسي'),
      type: 'number',
      unit: 'ppm',
      required: true,
      defaultValue: 10,
      gt: 0,
      lte: 100000,
    },
    {
      key: 'scanId',
      label: localized('Measurement / scan ID', 'معرّف القياس / المسح'),
      type: 'text',
      required: false,
    },
  ],
  columns: [
    {
      key: 'wavelengthNm',
      label: WAVELENGTH,
      kind: 'number',
      unit: 'nm',
      editable: false,
      required: true,
      width: 130,
    },
    {
      key: 'areaResponse',
      label: AREA_RESPONSE,
      kind: 'number',
      unit: 'AU',
      editable: true,
      required: true,
      gte: 0,
      width: 180,
    },
    {
      key: 'scanId',
      label: SCAN_ID,
      kind: 'text',
      editable: true,
      required: false,
      width: 180,
    },
  ],
  rows,
  calculatedColumns: [],
  summaries: [
    { key: 'lambdaMax', label: LAMBDA_MAX, unit: 'nm' },
    { key: 'difference', label: DIFFERENCE, unit: 'nm' },
  ],
};

/**
 * Reference wavelength of the comparison. It follows the configured acceptance range
 * (the middle of a between-range) and falls back to the value stated by the source.
 */
function referenceWavelength(criterion: AcceptanceCriterion | null): number {
  if (
    criterion &&
    criterion.operator === 'BETWEEN' &&
    criterion.limitMin !== null &&
    criterion.limitMax !== null
  ) {
    return (criterion.limitMin + criterion.limitMax) / 2;
  }
  if (criterion && criterion.limitValue !== null) return criterion.limitValue;
  return SOURCE_REFERENCE_NM;
}

function responses(data: TestData): (Decimal | null)[] {
  const readings = canonicalReadings(input, data.readings);
  return rows.map((row) => decimalFromRaw(readings.get(row.rowKey)?.areaResponse));
}

export const hplc05: TestModule = {
  code: 'HPLC-05',
  formulaVersion: '1.0',
  input,

  validate(data: TestData): EngineIssue[] {
    const issues = validateStructure(data, input);
    const measured = responses(data);
    if (measured.every((value) => value !== null)) {
      const highest = (measured as Decimal[]).reduce((max, value) => (value.gt(max) ? value : max));
      const maxima = rows.filter((_row, index) => measured[index]?.eq(highest) === true);
      if (maxima.length > 1) {
        issues.push(
          error(
            'AMBIGUOUS_MAXIMUM',
            localized(
              `The maximum response occurs at more than one wavelength (${maxima
                .map((row) => row.label.en)
                .join(', ')}). The wavelength of maximum response cannot be determined.`,
              `تحدث الاستجابة القصوى عند أكثر من طول موجي (${maxima
                .map((row) => row.label.ar ?? row.label.en)
                .join('، ')}). لا يمكن تحديد الطول الموجي للاستجابة القصوى.`,
            ),
          ),
        );
      }
    }
    return issues;
  },

  calculate(data: TestData, criteria: readonly AcceptanceCriterion[]) {
    const readings = canonicalReadings(input, data.readings);
    const criterion = criterionFor(criteria, 'OBSERVED_LAMBDA_MAX');
    const reference = referenceWavelength(criterion);

    let bestRow = rows[0];
    let bestResponse: Decimal | null = null;
    const points: { x: number; y: number }[] = [];
    for (const row of rows) {
      const values = readings.get(row.rowKey) ?? {};
      const response = requireDecimal(values, 'areaResponse', row.label, row.rowKey);
      const wavelength = requireDecimal(values, 'wavelengthNm', row.label, row.rowKey);
      points.push({ x: toNumber(wavelength), y: toNumber(response) });
      if (bestResponse === null || response.gt(bestResponse)) {
        bestResponse = response;
        bestRow = row;
      }
    }
    if (bestResponse === null) {
      throw new Error('Unreachable: the scan contains at least one row.');
    }

    const observed = dec(bestRow.fixed.wavelengthNm as number);
    const parameters: CalculatedParameter[] = [
      parameter(
        'OBSERVED_LAMBDA_MAX',
        LAMBDA_MAX,
        observed,
        'nm',
        FORMULAS.lambdaMax,
        'MEASUREMENT',
      ),
      parameter(
        'LAMBDA_DIFFERENCE',
        DIFFERENCE,
        observed.minus(reference),
        'nm',
        FORMULAS.difference,
        'MEASUREMENT',
      ),
      parameter(
        'MAX_AREA_RESPONSE',
        MAX_RESPONSE,
        bestResponse,
        'AU',
        'max(area response)',
        'MEASUREMENT',
      ),
    ];

    const graphs: TestGraph[] = [
      {
        graphKey: 'WAVELENGTH-RESPONSE',
        spec: {
          title: localized('Wavelength Response Curve', 'منحنى الاستجابة مقابل الطول الموجي'),
          xAxis: { label: WAVELENGTH, unit: 'nm' },
          yAxis: { label: AREA_RESPONSE, unit: 'AU' },
          series: [
            {
              key: 'response',
              name: AREA_RESPONSE,
              type: 'line',
              points,
              markers: true,
              tone: 'data',
            },
          ],
          referenceLines: [
            {
              axis: 'x',
              value: reference,
              label: localized(
                `Reference wavelength (${reference} nm)`,
                `الطول الموجي المرجعي (${reference} نانومتر)`,
              ),
              style: 'solid',
              tone: 'reference',
            },
          ],
          bands:
            criterion &&
            criterion.operator === 'BETWEEN' &&
            criterion.limitMin !== null &&
            criterion.limitMax !== null
              ? [
                  {
                    axis: 'x',
                    from: criterion.limitMin,
                    to: criterion.limitMax,
                    label: localized('Acceptance range', 'نطاق القبول'),
                    tone: 'acceptance',
                  },
                ]
              : [],
          annotations: [
            {
              x: toNumber(observed),
              y: toNumber(bestResponse),
              label: localized(
                `λmax = ${bestRow.fixed.wavelengthNm} nm`,
                `λmax = ${bestRow.fixed.wavelengthNm} نانومتر`,
              ),
            },
          ],
          notes: [
            note(LAMBDA_MAX, String(bestRow.fixed.wavelengthNm), 'nm'),
            note(DIFFERENCE, formatDecimal(observed.minus(reference), 3), 'nm'),
            limitText(criterion),
          ],
        },
      },
    ];

    return { parameters, graphs, warnings: [] };
  },

  preview(data: TestData, criteria: readonly AcceptanceCriterion[]): TestPreview {
    const measured = responses(data);
    const criterion = criterionFor(criteria, 'OBSERVED_LAMBDA_MAX');
    const reference = referenceWavelength(criterion);
    const summary = { lambdaMax: '—', difference: '—' };

    if (measured.every((value) => value !== null)) {
      const values = measured as Decimal[];
      const highest = values.reduce((max, value) => (value.gt(max) ? value : max));
      const maxima = rows.filter((_row, index) => values[index].eq(highest));
      if (maxima.length === 1) {
        const observed = maxima[0].fixed.wavelengthNm as number;
        summary.lambdaMax = String(observed);
        summary.difference = formatDecimal(dec(observed).minus(reference), 3);
      }
    }
    return { rows: {}, groups: { default: summary } };
  },
};
