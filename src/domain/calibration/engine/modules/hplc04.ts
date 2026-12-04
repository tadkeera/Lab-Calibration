import { localized } from '@/domain/shared/localized';
import type { LocalizedText } from '@/domain/shared/types';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import { criterionFor, limitText, note, parameter, requireDecimal, requireText } from '../calc';
import type { Decimal } from '../decimal';
import { decimalFromRaw, formatDecimal, toNumber } from '../decimal';
import { summarize } from '../statistics';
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
 * HPLC-04 — System and Injector Precision.
 *
 * Five consecutive injections of the 10 ppm caffeine working standard. Retention time
 * and peak area are evaluated separately; both %RSD values must comply.
 */

const INJECTIONS = [1, 2, 3, 4, 5] as const;

const RETENTION_TIME = localized('Retention time', 'زمن الاحتفاظ');
const PEAK_AREA = localized('Peak area', 'مساحة القمة');
const CHROMATOGRAM_ID = localized('Chromatogram ID', 'معرّف الكروماتوغرام');
const MEAN = localized('Mean', 'المتوسط');
const SAMPLE_SD = localized('Sample standard deviation', 'الانحراف المعياري للعينة');
const RSD = localized('%RSD', 'النسبة المئوية للانحراف المعياري النسبي');

const FORMULAS = {
  mean: 'Mean = Σx / n',
  sd: 'SD = √[Σ(xi − mean)² / (n − 1)]',
  rsd: '%RSD = (SD / mean) × 100',
} as const;

function injectionLabel(injection: number): LocalizedText {
  return localized(`Injection ${injection}`, `الحقنة ${injection}`);
}

const rows: TestRowDefinition[] = INJECTIONS.map((injection) => ({
  rowKey: `INJ-${String(injection).padStart(2, '0')}`,
  sequence: injection,
  label: injectionLabel(injection),
  fixed: { injectionNumber: injection },
}));

const input: TestInputDefinition = {
  tableTitle: localized(
    'Five consecutive injections of the 10 ppm caffeine standard',
    'خمس حقن متتالية لمحلول الكافيين القياسي بتركيز 10 جزء بالمليون',
  ),
  fields: [
    {
      key: 'standardConcentrationPpm',
      label: localized('Working standard concentration', 'تركيز المحلول القياسي العامل'),
      type: 'number',
      unit: 'ppm',
      required: true,
      defaultValue: 10,
      gt: 0,
      lte: 100000,
    },
    {
      key: 'mobilePhase',
      label: localized('Mobile phase', 'الطور المتحرك'),
      type: 'textarea',
      required: true,
      defaultValue: '750 mL water + 250 mL methanol; mix and degas for 15 min',
    },
    {
      key: 'standardPreparation',
      label: localized('Standard preparation', 'تحضير المحلول القياسي'),
      type: 'textarea',
      required: false,
      defaultValue:
        '50.0 mg caffeine in a 50 mL volumetric flask (1000 ppm); 1 mL diluted to 100 mL (10 ppm)',
    },
    {
      key: 'columnDescription',
      label: localized('Column', 'العمود'),
      type: 'text',
      required: true,
      defaultValue: 'C18 250 × 4.6 mm',
    },
    {
      key: 'flowRateMlMin',
      label: localized('Flow rate', 'معدل التدفق'),
      type: 'number',
      unit: 'mL/min',
      required: true,
      defaultValue: 1.5,
      gt: 0,
      lte: 10,
    },
    {
      key: 'wavelengthNm',
      label: localized('Detection wavelength', 'الطول الموجي للكشف'),
      type: 'number',
      unit: 'nm',
      required: true,
      defaultValue: 272,
      gt: 0,
      lte: 1000,
    },
    {
      key: 'injectionVolumeUl',
      label: localized('Injection volume', 'حجم الحقن'),
      type: 'number',
      unit: 'µL',
      required: true,
      defaultValue: 20,
      gt: 0,
      lte: 1000,
    },
    {
      key: 'runTimeMin',
      label: localized('Run time', 'زمن التشغيل'),
      type: 'number',
      unit: 'min',
      required: false,
      defaultValue: 12,
      gt: 0,
      lte: 1000,
    },
    {
      key: 'conditionsVerified',
      label: localized(
        'The chromatographic conditions above have been verified against the approved instrument-specific method',
        'تم التحقق من الظروف الكروماتوغرافية أعلاه مقابل طريقة التشغيل المعتمدة الخاصة بالجهاز',
      ),
      type: 'boolean',
      required: true,
      mustBeTrue: true,
    },
  ],
  columns: [
    {
      key: 'injectionNumber',
      label: localized('Injection', 'الحقنة'),
      kind: 'number',
      editable: false,
      required: true,
      width: 90,
    },
    {
      key: 'retentionTimeMin',
      label: RETENTION_TIME,
      kind: 'number',
      unit: 'min',
      editable: true,
      required: true,
      gt: 0,
      lte: 1000,
      width: 170,
    },
    {
      key: 'peakArea',
      label: PEAK_AREA,
      kind: 'number',
      unit: 'AU',
      editable: true,
      required: true,
      gt: 0,
      width: 170,
    },
    {
      key: 'chromatogramId',
      label: CHROMATOGRAM_ID,
      kind: 'text',
      editable: true,
      required: true,
      width: 180,
    },
  ],
  rows,
  calculatedColumns: [],
  summaries: [
    { key: 'rtMean', label: localized('Retention time mean', 'متوسط زمن الاحتفاظ'), unit: 'min' },
    {
      key: 'rtSd',
      label: localized('Retention time SD', 'الانحراف المعياري لزمن الاحتفاظ'),
      unit: 'min',
    },
    {
      key: 'rtRsd',
      label: localized(
        'Retention time %RSD',
        'النسبة المئوية للانحراف المعياري النسبي لزمن الاحتفاظ',
      ),
      unit: '%',
    },
    { key: 'areaMean', label: localized('Peak area mean', 'متوسط مساحة القمة'), unit: 'AU' },
    {
      key: 'areaSd',
      label: localized('Peak area SD', 'الانحراف المعياري لمساحة القمة'),
      unit: 'AU',
    },
    {
      key: 'areaRsd',
      label: localized('Peak area %RSD', 'النسبة المئوية للانحراف المعياري النسبي لمساحة القمة'),
      unit: '%',
    },
  ],
};

interface Series {
  key: 'rt' | 'area';
  label: LocalizedText;
  unit: string;
  parameterPrefix: 'RETENTION_TIME' | 'PEAK_AREA';
  criterionKey: 'RETENTION_TIME_RSD_PCT' | 'PEAK_AREA_RSD_PCT';
  graphKey: string;
  graphTitle: LocalizedText;
}

const SERIES: readonly Series[] = [
  {
    key: 'rt',
    label: RETENTION_TIME,
    unit: 'min',
    parameterPrefix: 'RETENTION_TIME',
    criterionKey: 'RETENTION_TIME_RSD_PCT',
    graphKey: 'RT-PRECISION',
    graphTitle: localized('Retention Time Precision', 'تكرارية زمن الاحتفاظ'),
  },
  {
    key: 'area',
    label: PEAK_AREA,
    unit: 'AU',
    parameterPrefix: 'PEAK_AREA',
    criterionKey: 'PEAK_AREA_RSD_PCT',
    graphKey: 'AREA-PRECISION',
    graphTitle: localized('Peak Area Precision', 'تكرارية مساحة القمة'),
  },
];

const COLUMN_KEYS = { rt: 'retentionTimeMin', area: 'peakArea' } as const;

function readSeries(data: TestData): { rt: Decimal[]; area: Decimal[] } {
  const readings = canonicalReadings(input, data.readings);
  const rt: Decimal[] = [];
  const area: Decimal[] = [];
  for (const row of rows) {
    const values = readings.get(row.rowKey) ?? {};
    rt.push(requireDecimal(values, 'retentionTimeMin', row.label, row.rowKey));
    area.push(requireDecimal(values, 'peakArea', row.label, row.rowKey));
    requireText(values, 'chromatogramId', row.label, row.rowKey);
  }
  return { rt, area };
}

export const hplc04: TestModule = {
  code: 'HPLC-04',
  formulaVersion: '1.0',
  input,

  validate(data: TestData): EngineIssue[] {
    return validateStructure(data, input);
  },

  calculate(data: TestData, criteria: readonly AcceptanceCriterion[]) {
    const values = readSeries(data);
    const parameters: CalculatedParameter[] = [];
    const graphs: TestGraph[] = [];

    for (const series of SERIES) {
      const measured = values[series.key];
      const statistics = summarize(measured);
      const criterion = criterionFor(criteria, series.criterionKey);
      const meanLabel = localized(`${series.label.en} — mean`, `${series.label.ar} — المتوسط`);
      const sdLabel = localized(
        `${series.label.en} — SD`,
        `${series.label.ar} — الانحراف المعياري`,
      );
      const rsdLabel = localized(
        `${series.label.en} — %RSD`,
        `${series.label.ar} — النسبة المئوية للانحراف المعياري النسبي`,
      );

      parameters.push(
        parameter(
          `${series.parameterPrefix}_MEAN`,
          meanLabel,
          statistics.mean,
          series.unit,
          FORMULAS.mean,
          'STATISTIC',
        ),
        parameter(
          `${series.parameterPrefix}_SD`,
          sdLabel,
          statistics.standardDeviation,
          series.unit,
          FORMULAS.sd,
          'STATISTIC',
        ),
        parameter(
          series.criterionKey,
          rsdLabel,
          statistics.rsdPercent,
          '%',
          FORMULAS.rsd,
          'STATISTIC',
        ),
      );

      graphs.push({
        graphKey: series.graphKey,
        spec: {
          title: series.graphTitle,
          xAxis: { label: localized('Injection number', 'رقم الحقنة'), unit: '' },
          yAxis: { label: series.label, unit: series.unit },
          series: [
            {
              key: series.key,
              name: series.label,
              type: 'line',
              points: measured.map((value, index) => ({ x: index + 1, y: toNumber(value) })),
              markers: true,
              tone: 'data',
            },
          ],
          referenceLines: [
            {
              axis: 'y',
              value: toNumber(statistics.mean),
              label: MEAN,
              style: 'solid',
              tone: 'mean',
            },
          ],
          bands: [],
          annotations: [],
          notes: [
            note(MEAN, formatDecimal(statistics.mean, 4), series.unit),
            note(SAMPLE_SD, formatDecimal(statistics.standardDeviation, 4), series.unit),
            note(RSD, formatDecimal(statistics.rsdPercent, 3), '%'),
            limitText(criterion),
          ],
        },
      });
    }

    return { parameters, graphs, warnings: [] };
  },

  preview(data: TestData): TestPreview {
    const readings = canonicalReadings(input, data.readings);
    const collected: { rt: Decimal[]; area: Decimal[] } = { rt: [], area: [] };
    for (const row of rows) {
      const values = readings.get(row.rowKey) ?? {};
      for (const series of SERIES) {
        const value = decimalFromRaw(values[COLUMN_KEYS[series.key]]);
        if (value !== null) collected[series.key].push(value);
      }
    }
    const summary: Record<string, string> = {
      rtMean: '—',
      rtSd: '—',
      rtRsd: '—',
      areaMean: '—',
      areaSd: '—',
      areaRsd: '—',
    };
    if (collected.rt.length === rows.length && collected.area.length === rows.length) {
      const rt = summarize(collected.rt);
      const area = summarize(collected.area);
      summary.rtMean = formatDecimal(rt.mean, 4);
      summary.rtSd = formatDecimal(rt.standardDeviation, 4);
      summary.rtRsd = formatDecimal(rt.rsdPercent, 3);
      summary.areaMean = formatDecimal(area.mean, 2);
      summary.areaSd = formatDecimal(area.standardDeviation, 2);
      summary.areaRsd = formatDecimal(area.rsdPercent, 3);
    }
    return { rows: {}, groups: { default: summary } };
  },
};
