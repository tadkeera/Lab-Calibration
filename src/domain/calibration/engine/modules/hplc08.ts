import { localized } from '@/domain/shared/localized';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import { criterionFor, divide, limitText, note, parameter, requireDecimal } from '../calc';
import type { Decimal } from '../decimal';
import { HUNDRED, decimalFromRaw, formatDecimal, toNumber } from '../decimal';
import { error, joinText, warning } from '../issues';
import { canonicalReadings, validateStructure } from '../structure';
import type {
  CalculatedParameter,
  EngineIssue,
  TestData,
  TestGraph,
  TestInputDefinition,
  TestModule,
  TestPreview,
} from '../types';

/**
 * HPLC-08 — Carryover.
 *
 * A high-concentration caffeine solution is injected, followed immediately by a water
 * blank. Carryover is the blank response relative to the high-concentration response.
 * The preparation of the high-concentration solution is a source interpretation that
 * must be verified against the approved laboratory method (AMB-05).
 */

const HIGH = localized('High-concentration caffeine', 'كافيين عالي التركيز');
const BLANK = localized('Water blank immediately after', 'محلول ماء فارغ مباشرة بعد الحقن');
const SOLUTION = localized('Solution', 'المحلول');
const CONCENTRATION = localized('Concentration', 'التركيز');
const INJECTION_VOLUME = localized('Injection volume', 'حجم الحقن');
const PEAK_AREA = localized('Peak area', 'مساحة القمة');
const CARRYOVER = localized('Carryover', 'الأثر المتبقي');

const FORMULAS = {
  carryover: '%Carryover = (blank analyte peak area / high-concentration analyte peak area) × 100',
} as const;

const HIGH_ROW = 'SEQ-01';
const BLANK_ROW = 'SEQ-02';

const input: TestInputDefinition = {
  tableTitle: localized(
    'Two injections: high-concentration caffeine, then water blank',
    'حقنتان: كافيين عالي التركيز ثم محلول ماء فارغ',
  ),
  fields: [
    {
      key: 'preparationReference',
      label: localized('High-concentration solution preparation', 'تحضير المحلول عالي التركيز'),
      type: 'textarea',
      required: true,
      defaultValue:
        '100 mg caffeine in a 10 mL volumetric flask (nominal 10,000 ppm) — source interpretation, verify against the approved method',
    },
    {
      key: 'nominalConcentrationPpm',
      label: localized(
        'Nominal concentration of the carryover solution',
        'التركيز الاسمي لمحلول الأثر المتبقي',
      ),
      type: 'number',
      unit: 'ppm',
      required: false,
      defaultValue: 10000,
      gt: 0,
      lte: 1000000,
    },
    {
      key: 'blankInjectedImmediately',
      label: localized(
        'The water blank was injected immediately after the high-concentration solution',
        'تم حقن المحلول الفارغ مباشرة بعد المحلول عالي التركيز',
      ),
      type: 'boolean',
      required: true,
      mustBeTrue: true,
    },
    {
      key: 'integrationVerified',
      label: localized(
        'The integration method does not suppress a small peak as noise',
        'طريقة التكامل لا تستبعد القمة الصغيرة باعتبارها ضجيجاً',
      ),
      type: 'boolean',
      required: true,
      mustBeTrue: true,
    },
  ],
  columns: [
    {
      key: 'solutionType',
      label: SOLUTION,
      kind: 'text',
      editable: false,
      required: true,
      width: 240,
    },
    {
      key: 'concentrationPpm',
      label: CONCENTRATION,
      kind: 'number',
      unit: 'ppm',
      editable: true,
      required: false,
      gte: 0,
      lte: 1000000,
      width: 150,
    },
    {
      key: 'injectionVolumeUl',
      label: INJECTION_VOLUME,
      kind: 'number',
      unit: 'µL',
      editable: true,
      required: false,
      gt: 0,
      lte: 1000,
      width: 150,
    },
    {
      key: 'peakArea',
      label: PEAK_AREA,
      kind: 'number',
      unit: 'AU',
      editable: true,
      required: true,
      gte: 0,
      width: 170,
    },
    {
      key: 'chromatogramId',
      label: localized('Chromatogram ID', 'معرّف الكروماتوغرام'),
      kind: 'text',
      editable: true,
      required: true,
      width: 180,
    },
  ],
  rows: [
    {
      rowKey: HIGH_ROW,
      sequence: 1,
      label: HIGH,
      fixed: { solutionType: 'HIGH_CONCENTRATION_CAFFEINE' },
      display: { solutionType: HIGH },
    },
    {
      rowKey: BLANK_ROW,
      sequence: 2,
      label: BLANK,
      fixed: { solutionType: 'WATER_BLANK' },
      display: { solutionType: BLANK },
    },
  ],
  calculatedColumns: [],
  summaries: [
    {
      key: 'highArea',
      label: localized('High-concentration peak area', 'مساحة قمة المحلول عالي التركيز'),
      unit: 'AU',
    },
    {
      key: 'blankArea',
      label: localized('Blank peak area', 'مساحة قمة المحلول الفارغ'),
      unit: 'AU',
    },
    { key: 'carryover', label: CARRYOVER, unit: '%' },
  ],
};

function areas(data: TestData): { high: Decimal | null; blank: Decimal | null } {
  const readings = canonicalReadings(input, data.readings);
  return {
    high: decimalFromRaw(readings.get(HIGH_ROW)?.peakArea),
    blank: decimalFromRaw(readings.get(BLANK_ROW)?.peakArea),
  };
}

export const hplc08: TestModule = {
  code: 'HPLC-08',
  formulaVersion: '1.0',
  input,

  validate(data: TestData): EngineIssue[] {
    const issues = validateStructure(data, input);
    const { high, blank } = areas(data);
    if (high !== null && high.isZero()) {
      issues.push(
        error(
          'DIVISION_BY_ZERO',
          localized(
            'The peak area of the high-concentration solution is zero, so carryover cannot be calculated.',
            'مساحة قمة المحلول عالي التركيز تساوي صفراً، لذلك لا يمكن حساب الأثر المتبقي.',
          ),
          { rowKey: HIGH_ROW, fieldKey: 'peakArea' },
        ),
      );
    }
    if (high !== null && blank !== null && blank.gt(high)) {
      issues.push(
        warning(
          'BLANK_EXCEEDS_HIGH',
          localized(
            'The blank peak area exceeds the high-concentration peak area. Confirm the injection sequence and the integration.',
            'مساحة قمة المحلول الفارغ تتجاوز مساحة قمة المحلول عالي التركيز. تأكد من تسلسل الحقن والتكامل.',
          ),
          { rowKey: BLANK_ROW, fieldKey: 'peakArea' },
        ),
      );
    }
    return issues;
  },

  calculate(data: TestData, criteria: readonly AcceptanceCriterion[]) {
    const readings = canonicalReadings(input, data.readings);
    const criterion = criterionFor(criteria, 'CARRYOVER_PCT');
    const highRow = input.rows[0];
    const blankRow = input.rows[1];
    const high = requireDecimal(readings.get(HIGH_ROW) ?? {}, 'peakArea', highRow.label, HIGH_ROW);
    const blank = requireDecimal(
      readings.get(BLANK_ROW) ?? {},
      'peakArea',
      blankRow.label,
      BLANK_ROW,
    );
    const carryover = divide(blank, high, joinText(' · ', CARRYOVER, HIGH), {
      rowKey: HIGH_ROW,
      fieldKey: 'peakArea',
    }).times(HUNDRED);

    const parameters: CalculatedParameter[] = [
      parameter(
        'HIGH_CONCENTRATION_AREA',
        localized('High-concentration peak area', 'مساحة قمة المحلول عالي التركيز'),
        high,
        'AU',
        'Recorded peak area of the high-concentration solution',
        'MEASUREMENT',
        { key: HIGH_ROW, label: HIGH },
      ),
      parameter(
        'BLANK_AREA',
        localized('Blank peak area', 'مساحة قمة المحلول الفارغ'),
        blank,
        'AU',
        'Recorded peak area of the water blank at the caffeine retention-time window',
        'MEASUREMENT',
        { key: BLANK_ROW, label: BLANK },
      ),
      parameter('CARRYOVER_PCT', CARRYOVER, carryover, '%', FORMULAS.carryover, 'MEASUREMENT'),
    ];

    const graphs: TestGraph[] = [
      {
        graphKey: 'CARRYOVER',
        spec: {
          title: localized('Carryover Response Comparison', 'مقارنة استجابة الأثر المتبقي'),
          xAxis: {
            label: localized(
              'Injection sequence (1 = high-concentration caffeine, 2 = water blank)',
              'تسلسل الحقن (1 = كافيين عالي التركيز، 2 = محلول ماء فارغ)',
            ),
            unit: '',
          },
          yAxis: { label: PEAK_AREA, unit: 'AU' },
          series: [
            {
              key: 'area',
              name: PEAK_AREA,
              type: 'bar',
              points: [
                { x: 1, y: toNumber(high) },
                { x: 2, y: toNumber(blank) },
              ],
              tone: 'data',
            },
          ],
          referenceLines: [],
          bands: [],
          annotations: [],
          notes: [
            note(
              localized('High-concentration peak area', 'مساحة قمة المحلول عالي التركيز'),
              formatDecimal(high, 3),
              'AU',
            ),
            note(
              localized('Blank peak area', 'مساحة قمة المحلول الفارغ'),
              formatDecimal(blank, 3),
              'AU',
            ),
            note(CARRYOVER, formatDecimal(carryover, 6), '%'),
            limitText(criterion),
          ],
        },
      },
    ];

    const warnings: EngineIssue[] = [];
    if (blank.gt(high)) {
      warnings.push(
        warning(
          'BLANK_EXCEEDS_HIGH',
          localized(
            'The blank peak area exceeds the high-concentration peak area. Confirm the injection sequence and the integration.',
            'مساحة قمة المحلول الفارغ تتجاوز مساحة قمة المحلول عالي التركيز. تأكد من تسلسل الحقن والتكامل.',
          ),
          { rowKey: BLANK_ROW, fieldKey: 'peakArea' },
        ),
      );
    }

    return { parameters, graphs, warnings };
  },

  preview(data: TestData): TestPreview {
    const { high, blank } = areas(data);
    const summary = { highArea: '—', blankArea: '—', carryover: '—' };
    if (high !== null) summary.highArea = formatDecimal(high, 3);
    if (blank !== null) summary.blankArea = formatDecimal(blank, 3);
    if (high !== null && blank !== null && !high.isZero()) {
      summary.carryover = formatDecimal(blank.div(high).times(HUNDRED), 6);
    }
    return { rows: {}, groups: { default: summary } };
  },
};
