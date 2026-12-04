import { localized } from '@/domain/shared/localized';
import type { LocalizedText } from '@/domain/shared/types';
import { decimalFromRaw } from '../decimal';
import { error } from '../issues';
import { createLinearityModule } from './linearity';
import type { EngineIssue, TestData, TestRowDefinition } from '../types';

/**
 * HPLC-07 — Autosampler Linearity.
 *
 * Six injection volumes (5–100 µL) of the caffeine standard. Peak area is regressed
 * on injection volume; acceptance is evaluated on Pearson r. The autosampler must be
 * verified for the 100 µL setting before the test is calculated (AMB-11).
 */

const VOLUMES = [5, 10, 20, 50, 80, 100] as const;
/** Largest volume the test requires; the configured maximum must cover it. */
const REQUIRED_MAXIMUM_UL = 100;

const INJECTION_VOLUME = localized('Injection volume', 'حجم الحقن');
const PEAK_AREA = localized('Peak area', 'مساحة القمة');

function volumeLabel(volume: number): LocalizedText {
  return localized(`${volume} µL`, `${volume} ميكرولتر`);
}

const rows: TestRowDefinition[] = VOLUMES.map((volume, index) => ({
  rowKey: `VOL-${String(index + 1).padStart(2, '0')}`,
  sequence: index + 1,
  label: volumeLabel(volume),
  fixed: { injectionVolumeUl: volume },
}));

function checkCapacity(data: TestData): EngineIssue[] {
  const configured = decimalFromRaw(data.inputs?.maxConfiguredVolumeUl as number | null);
  if (configured !== null && configured.lt(REQUIRED_MAXIMUM_UL)) {
    return [
      error(
        'CAPACITY_EXCEEDED',
        localized(
          `The test requires injections up to ${REQUIRED_MAXIMUM_UL} µL, but the maximum configured injection volume is ${configured.toString()} µL.`,
          `يتطلب الاختبار حقناً حتى ${REQUIRED_MAXIMUM_UL} ميكرولتر، بينما الحد الأقصى المهيأ لحجم الحقن هو ${configured.toString()} ميكرولتر.`,
        ),
        { fieldKey: 'maxConfiguredVolumeUl' },
      ),
    ];
  }
  return [];
}

export const hplc07 = createLinearityModule({
  code: 'HPLC-07',
  tableTitle: localized(
    'Six injection volumes — peak area against injection volume',
    'ستة أحجام حقن — مساحة القمة مقابل حجم الحقن',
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
      key: 'maxConfiguredVolumeUl',
      label: localized(
        'Maximum configured injection volume of the autosampler',
        'الحد الأقصى المهيأ لحجم الحقن في الحاقن الآلي',
      ),
      type: 'number',
      unit: 'µL',
      required: true,
      gt: 0,
      lte: 10000,
      help: localized(
        'The value is read from the instrument configuration. It must cover the 100 µL injection required by this test.',
        'تُقرأ القيمة من تهيئة الجهاز. يجب أن تغطي حقنة 100 ميكرولتر التي يتطلبها هذا الاختبار.',
      ),
    },
    {
      key: 'capacityVerified',
      label: localized(
        'The autosampler capacity and configuration have been verified to include 100 µL',
        'تم التحقق من أن سعة الحاقن الآلي وتهيئته تشمل 100 ميكرولتر',
      ),
      type: 'boolean',
      required: true,
      mustBeTrue: true,
    },
  ],
  rows,
  x: { key: 'injectionVolumeUl', label: INJECTION_VOLUME, unit: 'µL' },
  y: { key: 'peakArea', label: PEAK_AREA, unit: 'AU' },
  extraColumns: [
    {
      key: 'chromatogramId',
      label: localized('Chromatogram ID', 'معرّف الكروماتوغرام'),
      kind: 'text',
      editable: true,
      required: true,
      width: 180,
    },
  ],
  curveTitle: localized('Autosampler Linearity Curve', 'منحنى خطية الحاقن الآلي'),
  residualTitle: localized(
    'Autosampler Linearity — Residual Plot',
    'خطية الحاقن الآلي — مخطط البواقي',
  ),
  graphPrefix: 'AUTOSAMPLER',
  extraValidate: checkCapacity,
});
