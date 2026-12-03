import { localized } from '@/domain/shared/localized';
import type { LocalizedText } from '@/domain/shared/types';

/**
 * The nine HPLC calibration tests.
 *
 * This catalogue contains identification and structure metadata only. Procedures,
 * input schemas, equations and graphs are implemented per test in the calibration
 * engine. Acceptance limits are never stored here: they live in the acceptance
 * criteria registry so that every limit keeps its source, page, method version and
 * approval status.
 */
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

export interface TestDefinition {
  code: TestCode;
  sequence: number;
  name: LocalizedText;
  purpose: LocalizedText;
  /** Pages of the authoritative reference that define the test. */
  sourcePages: string;
  /** Short description of the required measurement structure. */
  structure: LocalizedText;
}

export const HPLC_TEST_DEFINITIONS: readonly TestDefinition[] = [
  {
    code: 'HPLC-01',
    sequence: 1,
    name: localized('Flow Rate Accuracy', 'دقة معدل التدفق'),
    purpose: localized(
      'Verify that the actual pump flow rate agrees with the programmed flow rate.',
      'التحقق من أن معدل تدفق المضخة الفعلي يطابق معدل التدفق المضبوط.',
    ),
    sourcePages: '3–6',
    structure: localized(
      '3 setpoints (1.0, 1.5, 2.0 mL/min) × 10 independent readings = 30 readings',
      '3 نقاط ضبط (1.0، 1.5، 2.0 مل/دقيقة) × 10 قراءات مستقلة = 30 قراءة',
    ),
  },
  {
    code: 'HPLC-02',
    sequence: 2,
    name: localized('UV Lamp Operating Hours', 'ساعات تشغيل مصباح الأشعة فوق البنفسجية'),
    purpose: localized(
      'Monitor accumulated UV lamp operating life and replacement status.',
      'متابعة العمر التشغيلي المتراكم لمصباح الأشعة فوق البنفسجية وحالة الاستبدال.',
    ),
    sourcePages: '8–10',
    structure: localized(
      'Single lamp record with accumulated hours and maintenance decision',
      'سجل واحد للمصباح يتضمن الساعات المتراكمة وقرار الصيانة',
    ),
  },
  {
    code: 'HPLC-03',
    sequence: 3,
    name: localized('Column Oven Temperature', 'درجة حرارة فرن العمود'),
    purpose: localized(
      'Verify oven temperature against a calibrated reference thermometer.',
      'التحقق من درجة حرارة الفرن مقابل ميزان حرارة مرجعي معاير.',
    ),
    sourcePages: '11–13',
    structure: localized(
      '4 setpoints (25, 40, 50, 60 °C)',
      '4 نقاط ضبط (25، 40، 50، 60 درجة مئوية)',
    ),
  },
  {
    code: 'HPLC-04',
    sequence: 4,
    name: localized('System and Injector Precision', 'تكرارية النظام والحاقن'),
    purpose: localized(
      'Evaluate repeatability of caffeine retention time and peak area.',
      'تقييم تكرارية زمن الاحتفاظ ومساحة القمة للكافيين.',
    ),
    sourcePages: '14–16',
    structure: localized(
      '5 consecutive injections of 10 ppm caffeine',
      '5 حقن متتالية لمحلول كافيين بتركيز 10 جزء بالمليون',
    ),
  },
  {
    code: 'HPLC-05',
    sequence: 5,
    name: localized('Wavelength Accuracy', 'دقة الطول الموجي'),
    purpose: localized(
      'Identify the wavelength of maximum caffeine response and compare it with the reference wavelength.',
      'تحديد الطول الموجي لأقصى استجابة للكافيين ومقارنته بالطول الموجي المرجعي.',
    ),
    sourcePages: '17–19',
    structure: localized(
      'Scan 267–277 nm at 1 nm intervals (11 points)',
      'مسح من 267 إلى 277 نانومتر بفاصل 1 نانومتر (11 نقطة)',
    ),
  },
  {
    code: 'HPLC-06',
    sequence: 6,
    name: localized('Detector Linearity', 'خطية الكاشف'),
    purpose: localized(
      'Evaluate the proportional relationship between caffeine concentration and detector peak-area response.',
      'تقييم العلاقة التناسبية بين تركيز الكافيين واستجابة مساحة القمة للكاشف.',
    ),
    sourcePages: '20–22',
    structure: localized(
      '5 concentration levels (10–50 ppm)',
      '5 مستويات تركيز (10–50 جزء بالمليون)',
    ),
  },
  {
    code: 'HPLC-07',
    sequence: 7,
    name: localized('Autosampler Linearity', 'خطية الحاقن الآلي'),
    purpose: localized(
      'Verify peak-area proportionality across programmed injection volumes.',
      'التحقق من تناسب مساحة القمة عبر أحجام الحقن المبرمجة.',
    ),
    sourcePages: '23–25',
    structure: localized(
      '6 injection volumes (5, 10, 20, 50, 80, 100 µL)',
      '6 أحجام حقن (5، 10، 20، 50، 80، 100 ميكرولتر)',
    ),
  },
  {
    code: 'HPLC-08',
    sequence: 8,
    name: localized('Carryover', 'الأثر المتبقي (Carryover)'),
    purpose: localized(
      'Measure analyte residue transferred into a blank following a high-concentration caffeine injection.',
      'قياس بقايا المادة المنتقلة إلى المحلول الفارغ بعد حقن محلول كافيين عالي التركيز.',
    ),
    sourcePages: '26–28',
    structure: localized(
      '2 injections: high-concentration caffeine, then water blank',
      'حقنتان: كافيين عالي التركيز ثم محلول ماء فارغ',
    ),
  },
  {
    code: 'HPLC-09',
    sequence: 9,
    name: localized('Gradient Proportioning Valve', 'صمام تناسب التدرج'),
    purpose: localized(
      'Verify solvent mixing accuracy for pump-channel pairs.',
      'التحقق من دقة خلط المذيبات لأزواج قنوات المضخة.',
    ),
    sourcePages: '29–31',
    structure: localized(
      '3 pump pairs (A+B, A+C, A+D) × 3 setpoints (10, 50, 90 %) = 9 conditions',
      '3 أزواج مضخات (A+B، A+C، A+D) × 3 نقاط ضبط (10، 50، 90 %) = 9 حالات',
    ),
  },
] as const;

const DEFINITIONS_BY_CODE = new Map(
  HPLC_TEST_DEFINITIONS.map((definition) => [definition.code, definition]),
);

export function getTestDefinition(code: TestCode): TestDefinition {
  const definition = DEFINITIONS_BY_CODE.get(code);
  if (!definition) {
    throw new Error(`Unknown test code: ${code}`);
  }
  return definition;
}
