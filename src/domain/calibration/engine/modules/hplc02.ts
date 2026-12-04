import { localized } from '@/domain/shared/localized';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import { criterionFor, limitText, note, optionalDecimal, parameter, requireDecimal } from '../calc';
import { dec, formatDecimal, toNumber } from '../decimal';
import type { Decimal } from '../decimal';
import { warning } from '../issues';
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
 * HPLC-02 — UV Lamp Operating Hours.
 *
 * An operating-life and maintenance check, not an optical performance calibration.
 * The limit (1000 h, specified by the project owner) comes from the acceptance
 * criteria registry and stays configurable; the remaining hours are derived from it.
 */

const ACCUMULATED = localized('Accumulated operating hours', 'ساعات التشغيل المتراكمة');
const PREVIOUS = localized('Previous recorded hours', 'الساعات المسجلة سابقاً');
const REMAINING = localized('Remaining to the limit', 'المتبقي حتى الحد');
const MAXIMUM = localized('Maximum allowed hours', 'الحد الأقصى المسموح للساعات');

const FORMULAS = {
  accumulated: 'Recorded operating hours (instrument counter or controlled maintenance log)',
  remaining: 'Remaining hours = limit − recorded operating hours',
} as const;

const input: TestInputDefinition = {
  tableTitle: localized(
    'UV lamp operating-hours record',
    'سجل ساعات تشغيل مصباح الأشعة فوق البنفسجية',
  ),
  fields: [
    {
      key: 'lampType',
      label: localized('Detector / lamp type', 'نوع الكاشف / المصباح'),
      type: 'text',
      required: true,
    },
    {
      key: 'lampId',
      label: localized('Lamp identification', 'معرّف المصباح'),
      type: 'text',
      required: true,
    },
    {
      key: 'lampSerialNumber',
      label: localized('Lamp serial number', 'الرقم التسلسلي للمصباح'),
      type: 'text',
      required: false,
    },
    {
      key: 'installationDate',
      label: localized('Installation date', 'تاريخ التركيب'),
      type: 'date',
      required: false,
    },
    {
      key: 'inspectionDate',
      label: localized('Inspection date', 'تاريخ الفحص'),
      type: 'date',
      required: true,
    },
    {
      key: 'instrumentStatus',
      label: localized('Instrument status', 'حالة الجهاز'),
      type: 'text',
      required: true,
      options: [
        { value: 'OPERATIONAL', label: localized('Operational', 'قيد التشغيل') },
        {
          value: 'MAINTENANCE_REQUIRED',
          label: localized('Maintenance required', 'يتطلب صيانة'),
        },
        { value: 'LAMP_REPLACED', label: localized('Lamp replaced', 'تم استبدال المصباح') },
        { value: 'OUT_OF_SERVICE', label: localized('Out of service', 'خارج الخدمة') },
      ],
    },
    {
      key: 'maintenanceRemarks',
      label: localized('Maintenance decision and remarks', 'قرار الصيانة والملاحظات'),
      type: 'textarea',
      required: true,
    },
  ],
  columns: [
    {
      key: 'accumulatedHours',
      label: ACCUMULATED,
      kind: 'number',
      unit: 'hours',
      editable: true,
      required: true,
      gte: 0,
      lte: 100000,
      width: 220,
    },
    {
      key: 'previousHours',
      label: PREVIOUS,
      kind: 'number',
      unit: 'hours',
      editable: true,
      required: false,
      gte: 0,
      lte: 100000,
      width: 220,
    },
  ],
  rows: [
    {
      rowKey: 'LAMP-01',
      sequence: 1,
      label: localized('UV lamp record', 'سجل مصباح الأشعة فوق البنفسجية'),
      fixed: {},
    },
  ],
  calculatedColumns: [],
  summaries: [
    { key: 'limit', label: MAXIMUM, unit: 'hours' },
    { key: 'remaining', label: REMAINING, unit: 'hours' },
  ],
};

function limitOf(criterion: AcceptanceCriterion | null): Decimal | null {
  return criterion && criterion.limitValue !== null ? dec(criterion.limitValue) : null;
}

export const hplc02: TestModule = {
  code: 'HPLC-02',
  formulaVersion: '1.0',
  input,

  validate(data: TestData): EngineIssue[] {
    return validateStructure(data, input);
  },

  calculate(data: TestData, criteria: readonly AcceptanceCriterion[]) {
    const readings = canonicalReadings(input, data.readings);
    const criterion = criterionFor(criteria, 'LAMP_OPERATING_HOURS');
    const limit = limitOf(criterion);
    const row = input.rows[0];
    const values = readings.get(row.rowKey) ?? {};
    const accumulated = requireDecimal(values, 'accumulatedHours', row.label, row.rowKey);
    const previous = optionalDecimal(values, 'previousHours');
    const remaining = limit === null ? null : limit.minus(accumulated);

    const parameters: CalculatedParameter[] = [
      parameter(
        'LAMP_OPERATING_HOURS',
        ACCUMULATED,
        accumulated,
        'hours',
        FORMULAS.accumulated,
        'MEASUREMENT',
      ),
      parameter(
        'LAMP_PREVIOUS_HOURS',
        PREVIOUS,
        previous,
        'hours',
        'Previous recorded hours',
        'MEASUREMENT',
      ),
      parameter(
        'LAMP_REMAINING_HOURS',
        REMAINING,
        remaining,
        'hours',
        FORMULAS.remaining,
        'MEASUREMENT',
      ),
    ];

    const warnings: EngineIssue[] = [];
    if (previous !== null && previous.gt(accumulated)) {
      warnings.push(
        warning(
          'COUNTER_DECREASED',
          localized(
            'The previous recorded hours exceed the accumulated hours. Confirm whether the counter was reset or the lamp was replaced.',
            'الساعات المسجلة سابقاً تتجاوز الساعات المتراكمة. تأكد مما إذا كان العداد قد صُفِّر أو تم استبدال المصباح.',
          ),
          { rowKey: row.rowKey, fieldKey: 'previousHours' },
        ),
      );
    }

    const points = [];
    if (previous !== null) points.push({ x: 0, y: toNumber(previous) });
    points.push({ x: 1, y: toNumber(accumulated) });
    const highest = points.reduce((max, point) => Math.max(max, point.y), 0);

    const graphs: TestGraph[] = [
      {
        graphKey: 'LAMP-HOURS',
        spec: {
          title: localized('UV Lamp Operating Hours', 'ساعات تشغيل مصباح الأشعة فوق البنفسجية'),
          xAxis: {
            label: localized(
              'Measurement sequence (0 = previous record, 1 = current inspection)',
              'تسلسل القياس (0 = السجل السابق، 1 = الفحص الحالي)',
            ),
            unit: '',
          },
          yAxis: { label: ACCUMULATED, unit: 'hours' },
          series: [
            {
              key: 'hours',
              name: ACCUMULATED,
              type: 'line',
              points,
              markers: true,
              tone: 'data',
            },
          ],
          referenceLines:
            limit === null
              ? []
              : [
                  {
                    axis: 'y',
                    value: toNumber(limit),
                    label: MAXIMUM,
                    style: 'solid',
                    tone: 'limit',
                  },
                ],
          bands:
            limit === null
              ? []
              : [
                  {
                    axis: 'y',
                    from: toNumber(limit),
                    to: Math.max(toNumber(limit) * 1.25, highest * 1.05),
                    label: localized('Maintenance warning region', 'منطقة تحذير الصيانة'),
                    tone: 'warning',
                  },
                ],
          annotations: [],
          notes: [
            note(ACCUMULATED, formatDecimal(accumulated, 2), 'hours'),
            limit === null
              ? limitText(criterion)
              : note(REMAINING, formatDecimal(remaining, 2), 'hours'),
            limitText(criterion),
          ],
        },
      },
    ];

    return { parameters, graphs, warnings };
  },

  preview(data: TestData, criteria: readonly AcceptanceCriterion[]): TestPreview {
    const readings = canonicalReadings(input, data.readings);
    const criterion = criterionFor(criteria, 'LAMP_OPERATING_HOURS');
    const limit = limitOf(criterion);
    const values = readings.get('LAMP-01') ?? {};
    const accumulated = optionalDecimal(values, 'accumulatedHours');
    return {
      rows: {},
      groups: {
        default: {
          limit: limit === null ? '—' : formatDecimal(limit, 2),
          remaining:
            limit === null || accumulated === null
              ? '—'
              : formatDecimal(limit.minus(accumulated), 2),
        },
      },
    };
  },
};
