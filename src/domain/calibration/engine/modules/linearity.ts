import { localized } from '@/domain/shared/localized';
import type { LocalizedText } from '@/domain/shared/types';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import type { TestCode } from '../../testDefinitions';
import { criterionFor, limitText, note, parameter, requireDecimal } from '../calc';
import type { Decimal } from '../decimal';
import { ZERO, decimalFromRaw, formatDecimal, toNumber } from '../decimal';
import { linearRegression } from '../statistics';
import { canonicalReadings, validateStructure } from '../structure';
import type {
  CalculatedParameter,
  EngineIssue,
  TestColumn,
  TestData,
  TestGraph,
  TestInputDefinition,
  TestInputField,
  TestModule,
  TestPreview,
  TestRowDefinition,
} from '../types';

/**
 * Shared implementation of the two linearity tests.
 *
 * HPLC-06 regresses peak area on concentration, HPLC-07 on injection volume. Pearson's
 * `r` is the acceptance parameter; `R²` is calculated and reported separately and is
 * never substituted for `r` (AMB-03).
 */

const SLOPE = localized('Slope', 'الميل');
const INTERCEPT = localized('Intercept', 'الجزء المقطوع');
const PEARSON_R = localized('Pearson correlation coefficient (r)', 'معامل ارتباط بيرسون (r)');
const R_SQUARED = localized('Coefficient of determination (R²)', 'معامل التحديد (R²)');
const PREDICTED = localized('Predicted response', 'الاستجابة المتوقعة');
const RESIDUAL = localized('Residual', 'الباقي');
const MEASURED = localized('Measured', 'القياس');
const REGRESSION_LINE = localized('Regression line', 'خط الانحدار');

const FORMULAS = {
  slope: 'm = Σ(x − x̄)(y − ȳ) / Σ(x − x̄)²',
  intercept: 'b = ȳ − m·x̄',
  r: 'r = cov(X,Y) / (SDx · SDy)',
  rSquared: 'R² = r²',
  predicted: 'ŷ = m·x + b',
  residual: 'e = y − ŷ',
} as const;

export interface LinearityConfig {
  code: TestCode;
  tableTitle: LocalizedText;
  fields: readonly TestInputField[];
  rows: readonly TestRowDefinition[];
  x: { key: string; label: LocalizedText; unit: string };
  y: { key: string; label: LocalizedText; unit: string };
  extraColumns: readonly TestColumn[];
  curveTitle: LocalizedText;
  residualTitle: LocalizedText;
  graphPrefix: string;
  extraValidate?: (data: TestData) => EngineIssue[];
}

/** `y = m·x + b` with a correctly signed intercept. */
function equation(slope: Decimal, intercept: Decimal): string {
  const sign = intercept.isNegative() ? '−' : '+';
  return `y = ${formatDecimal(slope, 6)}·x ${sign} ${formatDecimal(intercept.abs(), 6)}`;
}

export function createLinearityModule(config: LinearityConfig): TestModule {
  const input: TestInputDefinition = {
    tableTitle: config.tableTitle,
    fields: config.fields,
    columns: [
      {
        key: config.x.key,
        label: config.x.label,
        kind: 'number',
        unit: config.x.unit,
        editable: false,
        required: true,
        width: 150,
      },
      {
        key: config.y.key,
        label: config.y.label,
        kind: 'number',
        unit: config.y.unit,
        editable: true,
        required: true,
        gt: 0,
        width: 180,
      },
      ...config.extraColumns,
    ],
    rows: config.rows,
    calculatedColumns: [
      { key: 'predicted', label: PREDICTED, unit: config.y.unit },
      { key: 'residual', label: RESIDUAL, unit: config.y.unit },
    ],
    summaries: [
      { key: 'slope', label: SLOPE, unit: `${config.y.unit}/${config.x.unit}` },
      { key: 'intercept', label: INTERCEPT, unit: config.y.unit },
      { key: 'r', label: PEARSON_R },
      { key: 'rSquared', label: R_SQUARED },
    ],
  };

  const readPoints = (
    data: TestData,
    strict: boolean,
  ): { x: Decimal | null; y: Decimal | null }[] =>
    config.rows.map((row) => {
      const values = canonicalReadings(input, data.readings).get(row.rowKey) ?? {};
      if (strict) {
        return {
          x: requireDecimal(values, config.x.key, row.label, row.rowKey),
          y: requireDecimal(values, config.y.key, row.label, row.rowKey),
        };
      }
      return {
        x: decimalFromRaw(values[config.x.key]),
        y: decimalFromRaw(values[config.y.key]),
      };
    });

  return {
    code: config.code,
    formulaVersion: '1.0',
    input,

    validate(data: TestData): EngineIssue[] {
      return [...validateStructure(data, input), ...(config.extraValidate?.(data) ?? [])];
    },

    calculate(data: TestData, criteria: readonly AcceptanceCriterion[]) {
      const points = readPoints(data, true).map((point) => ({ x: point.x!, y: point.y! }));
      const regression = linearRegression(points);
      const criterion = criterionFor(criteria, 'PEARSON_R');

      const parameters: CalculatedParameter[] = [
        parameter(
          'REGRESSION_SLOPE',
          SLOPE,
          regression.slope,
          `${config.y.unit}/${config.x.unit}`,
          FORMULAS.slope,
          'REGRESSION',
        ),
        parameter(
          'REGRESSION_INTERCEPT',
          INTERCEPT,
          regression.intercept,
          config.y.unit,
          FORMULAS.intercept,
          'REGRESSION',
        ),
        parameter('PEARSON_R', PEARSON_R, regression.pearsonR, '', FORMULAS.r, 'REGRESSION'),
        parameter('R_SQUARED', R_SQUARED, regression.rSquared, '', FORMULAS.rSquared, 'REGRESSION'),
      ];

      config.rows.forEach((row, index) => {
        const residual = regression.residuals[index];
        if (!residual) return;
        const scope = { key: row.rowKey, label: row.label };
        parameters.push(
          parameter(
            'PREDICTED_RESPONSE',
            PREDICTED,
            residual.predicted,
            config.y.unit,
            FORMULAS.predicted,
            'RESIDUAL',
            scope,
          ),
          parameter(
            'RESIDUAL',
            RESIDUAL,
            residual.residual,
            config.y.unit,
            FORMULAS.residual,
            'RESIDUAL',
            scope,
          ),
        );
      });

      const lowestX = points.reduce(
        (min, point) => (point.x.lt(min) ? point.x : min),
        points[0]!.x,
      );
      const highestX = points.reduce(
        (max, point) => (point.x.gt(max) ? point.x : max),
        points[0]!.x,
      );
      const at = (x: Decimal) => regression.slope.times(x).plus(regression.intercept);
      const largestResidual = regression.residuals.reduce(
        (max, residual) => (residual.residual.abs().gt(max) ? residual.residual.abs() : max),
        ZERO,
      );

      const statisticsNotes = [
        localized(
          `Equation: ${equation(regression.slope, regression.intercept)}`,
          `المعادلة: ${equation(regression.slope, regression.intercept)}`,
        ),
        note(SLOPE, formatDecimal(regression.slope, 6), `${config.y.unit}/${config.x.unit}`),
        note(INTERCEPT, formatDecimal(regression.intercept, 6), config.y.unit),
        note(PEARSON_R, formatDecimal(regression.pearsonR, 6)),
        note(R_SQUARED, formatDecimal(regression.rSquared, 6)),
      ];

      const graphs: TestGraph[] = [
        {
          graphKey: `${config.graphPrefix}-CURVE`,
          spec: {
            title: config.curveTitle,
            xAxis: { label: config.x.label, unit: config.x.unit },
            yAxis: { label: config.y.label, unit: config.y.unit },
            series: [
              {
                key: 'measured',
                name: MEASURED,
                type: 'scatter',
                points: points.map((point) => ({ x: toNumber(point.x), y: toNumber(point.y) })),
                tone: 'data',
              },
              {
                key: 'regression',
                name: REGRESSION_LINE,
                type: 'line',
                points: [
                  { x: toNumber(lowestX), y: toNumber(at(lowestX)) },
                  { x: toNumber(highestX), y: toNumber(at(highestX)) },
                ],
                tone: 'reference',
              },
            ],
            referenceLines: [],
            bands: [],
            annotations: [],
            notes: [...statisticsNotes, limitText(criterion)],
          },
        },
        {
          graphKey: `${config.graphPrefix}-RESIDUALS`,
          spec: {
            title: config.residualTitle,
            xAxis: { label: config.x.label, unit: config.x.unit },
            yAxis: { label: RESIDUAL, unit: config.y.unit },
            series: [
              {
                key: 'residuals',
                name: RESIDUAL,
                type: 'scatter',
                points: regression.residuals.map((residual) => ({
                  x: toNumber(residual.x),
                  y: toNumber(residual.residual),
                })),
                tone: 'data',
              },
            ],
            referenceLines: [
              {
                axis: 'y',
                value: 0,
                label: localized('Zero residual', 'باقي صفري'),
                style: 'solid',
                tone: 'reference',
              },
            ],
            bands: [],
            annotations: [],
            notes: [
              note(
                localized('Largest absolute residual', 'أكبر باقي مطلق'),
                formatDecimal(largestResidual, 6),
                config.y.unit,
              ),
              localized(
                'Residuals are a diagnostic; the acceptance criterion is evaluated on Pearson r.',
                'البواقي مؤشر تشخيصي؛ يُقيَّم معيار القبول على معامل بيرسون r.',
              ),
            ],
          },
        },
      ];

      return { parameters, graphs, warnings: [] };
    },

    preview(data: TestData): TestPreview {
      const points = readPoints(data, false);
      const preview: TestPreview = { rows: {}, groups: {} };
      const complete = points.every((point) => point.x !== null && point.y !== null);
      const summary = { slope: '—', intercept: '—', r: '—', rSquared: '—' };

      if (complete) {
        try {
          const regression = linearRegression(
            points.map((point) => ({ x: point.x!, y: point.y! })),
          );
          summary.slope = formatDecimal(regression.slope, 6);
          summary.intercept = formatDecimal(regression.intercept, 6);
          summary.r = formatDecimal(regression.pearsonR, 6);
          summary.rSquared = formatDecimal(regression.rSquared, 6);
          config.rows.forEach((row, index) => {
            const residual = regression.residuals[index];
            preview.rows[row.rowKey] = residual
              ? {
                  predicted: formatDecimal(residual.predicted, 3),
                  residual: formatDecimal(residual.residual, 3),
                }
              : { predicted: '—', residual: '—' };
          });
        } catch {
          // Degenerate data: the run reports the problem; the preview stays empty.
        }
      } else {
        for (const row of config.rows) {
          preview.rows[row.rowKey] = { predicted: '—', residual: '—' };
        }
      }

      preview.groups.default = summary;
      return preview;
    },
  };
}
