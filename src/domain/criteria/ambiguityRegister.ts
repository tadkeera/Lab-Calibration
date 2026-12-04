import type { TestCode } from '@/domain/calibration/testDefinitions';
import { localized } from '@/domain/shared/localized';
import type { LocalizedText } from '@/domain/shared/types';

/**
 * Ambiguity register.
 *
 * Every scientific decision that the authoritative reference leaves open is listed
 * here. Each entry states what is ambiguous, how the application currently behaves
 * and which laboratory decision is required. The full register with impact analysis
 * is maintained in `docs/03-requirements-and-ambiguity-register.md`.
 */
export interface AmbiguityEntry {
  id: string;
  title: LocalizedText;
  summary: LocalizedText;
  decisionRequired: LocalizedText;
  tests: TestCode[];
  status: 'OPEN' | 'RESOLVED';
}

export const AMBIGUITY_REGISTER: readonly AmbiguityEntry[] = [
  {
    id: 'AMB-01',
    title: localized(
      'Gradient acceptance unit: percentage points or relative percent',
      'وحدة قبول التدرج: نقاط مئوية أم نسبة مئوية نسبية',
    ),
    summary: localized(
      'The source states "Set Value ±2.0" without defining the unit. The revised reconstruction interprets it as percentage points; the application implements that interpretation and flags it as unapproved.',
      'تذكر الوثيقة "القيمة المضبوطة ±2.0" دون تحديد الوحدة. التفسير المنقح يعتبرها نقاطاً مئوية؛ يطبّق التطبيق هذا التفسير ويصنّفه كغير معتمد.',
    ),
    decisionRequired: localized(
      'The approved SOP must define option A (±2.0 percentage points) or option B (±2.0 % relative deviation).',
      'يجب أن تحدد طريقة التشغيل المعتمدة الخيار A (±2.0 نقطة مئوية) أو الخيار B (±2.0٪ انحراف نسبي).',
    ),
    tests: ['HPLC-09'],
    status: 'OPEN',
  },
  {
    id: 'AMB-02',
    title: localized(
      'Flow-rate acceptance rule: per reading or per setpoint',
      'قاعدة قبول معدل التدفق: لكل قراءة أم لكل نقطة ضبط',
    ),
    summary: localized(
      'The limit is applied to each individual reading. The source allows an approved SOP to specify another rule.',
      'يُطبَّق الحد على كل قراءة على حدة. تسمح الوثيقة بأن تحدد طريقة التشغيل المعتمدة قاعدة أخرى.',
    ),
    decisionRequired: localized(
      'Confirm that the limit applies to each of the 30 readings, or define the approved alternative rule.',
      'تأكيد أن الحد ينطبق على كل قراءة من القراءات الثلاثين، أو تحديد القاعدة البديلة المعتمدة.',
    ),
    tests: ['HPLC-01'],
    status: 'OPEN',
  },
  {
    id: 'AMB-03',
    title: localized(
      'Detector linearity: Pearson r versus R²',
      'خطية الكاشف: معامل بيرسون r مقابل R²',
    ),
    summary: localized(
      'The source summary contains contradictory wording. The detailed procedure specifies Pearson r ≥ 0.99; R² is reported for information only.',
      'يتضمن ملخص الوثيقة صياغة متناقضة. الإجراء التفصيلي يحدد معامل بيرسون r ≥ 0.99؛ ويُعرض R² للعلم فقط.',
    ),
    decisionRequired: localized(
      'Confirm that the acceptance criterion is Pearson r ≥ 0.99 and that R² is informational.',
      'تأكيد أن معيار القبول هو معامل بيرسون r ≥ 0.99 وأن R² للعلم فقط.',
    ),
    tests: ['HPLC-06', 'HPLC-07'],
    status: 'OPEN',
  },
  {
    id: 'AMB-04',
    title: localized(
      'UV lamp 1000-hour threshold requires formal site approval',
      'حد 1000 ساعة لمصباح الأشعة فوق البنفسجية يتطلب اعتماداً رسمياً من الموقع',
    ),
    summary: localized(
      'The 1000-hour limit was specified by the project owner and replaces the 2000-hour recommendation of the historical source. It is a maintenance threshold, not a measurement tolerance.',
      'حد 1000 ساعة محدد من مالك المشروع ويحل محل توصية 2000 ساعة في المصدر التاريخي. هو حد صيانة وليس سماحية قياس.',
    ),
    decisionRequired: localized(
      'Formal site approval of the 1000-hour operating-life limit.',
      'اعتماد رسمي من الموقع لحد العمر التشغيلي 1000 ساعة.',
    ),
    tests: ['HPLC-02'],
    status: 'OPEN',
  },
  {
    id: 'AMB-05',
    title: localized('Carryover solution preparation', 'تحضير محلول الأثر المتبقي'),
    summary: localized(
      'The handwritten preparation (100 mg caffeine in a 10 mL volumetric flask, nominal 10,000 ppm) is an interpretation that must be verified.',
      'التحضير المكتوب يدوياً (100 ملغ كافيين في دورق حجمي 10 مل، تركيز اسمي 10,000 جزء بالمليون) تفسير يجب التحقق منه.',
    ),
    decisionRequired: localized(
      'Verify the high-concentration solution preparation against the approved laboratory method.',
      'التحقق من تحضير المحلول عالي التركيز مقابل طريقة المختبر المعتمدة.',
    ),
    tests: ['HPLC-08'],
    status: 'OPEN',
  },
  {
    id: 'AMB-06',
    title: localized(
      'Wavelength accuracy: no certified wavelength reference material',
      'دقة الطول الموجي: لا توجد مادة مرجعية معتمدة للطول الموجي',
    ),
    summary: localized(
      'The source uses caffeine response scanning and does not identify a certified wavelength reference material. This is a method-validation consideration.',
      'تستخدم الوثيقة مسح استجابة الكافيين ولا تحدد مادة مرجعية معتمدة للطول الموجي. هذا اعتبار للتحقق من الطريقة.',
    ),
    decisionRequired: localized(
      'Decide whether a certified wavelength reference material is required, or document the caffeine-scan approach as validated.',
      'تقرير ما إذا كانت هناك حاجة إلى مادة مرجعية معتمدة للطول الموجي، أو توثيق نهج مسح الكافيين كطريقة مُتحقق منها.',
    ),
    tests: ['HPLC-05'],
    status: 'OPEN',
  },
  {
    id: 'AMB-07',
    title: localized('Oven temperature acceptance basis', 'أساس قبول درجة حرارة الفرن'),
    summary: localized(
      'Acceptance is defined on the reference thermometer versus the set temperature. The instrument display versus the reference thermometer is recorded but is not an acceptance criterion in the source.',
      'يُعرَّف القبول على ميزان الحرارة المرجعي مقابل درجة الحرارة المضبوطة. يُسجَّل فرق عرض الجهاز عن المرجع لكنه ليس معيار قبول في الوثيقة.',
    ),
    decisionRequired: localized(
      'Confirm the acceptance basis, or approve an additional criterion on the instrument display.',
      'تأكيد أساس القبول، أو اعتماد معيار إضافي على عرض الجهاز.',
    ),
    tests: ['HPLC-03'],
    status: 'OPEN',
  },
  {
    id: 'AMB-08',
    title: localized(
      'Instrument compatibility: Shimadzu source versus PerkinElmer instrument',
      'توافق الجهاز: مصدر Shimadzu مقابل جهاز PerkinElmer',
    ),
    summary: localized(
      'The authoritative reference identifies a Shimadzu HPLC LC-2030 PLUS. Shimadzu-specific conditions are not assumed to be valid for a PerkinElmer instrument.',
      'تحدد الوثيقة المرجعية جهاز Shimadzu HPLC LC-2030 PLUS. لا يُفترض أن الشروط الخاصة بـ Shimadzu صالحة لجهاز PerkinElmer.',
    ),
    decisionRequired: localized(
      'Technical compatibility review and instrument-specific method approval before official calibration approval.',
      'مراجعة التوافق الفني واعتماد طريقة خاصة بالجهاز قبل الاعتماد الرسمي للمعايرة.',
    ),
    tests: [],
    status: 'OPEN',
  },
  {
    id: 'AMB-09',
    title: localized('Gradient solvent interpretation', 'تفسير مذيبات التدرج'),
    summary: localized(
      'Pump A: 100 % water; pumps B, C and D: 0.3 % acetone. This is a source interpretation that must be verified against the approved method.',
      'المضخة A: ماء 100٪؛ المضخات B وC وD: أسيتون 0.3٪. هذا تفسير من المصدر يجب التحقق منه مقابل الطريقة المعتمدة.',
    ),
    decisionRequired: localized(
      'Verify the solvent composition for each pump channel.',
      'التحقق من تركيب المذيب لكل قناة مضخة.',
    ),
    tests: ['HPLC-09'],
    status: 'OPEN',
  },
  {
    id: 'AMB-10',
    title: localized(
      'Precision test chromatographic conditions',
      'شروط الكروماتوغرافيا لاختبار التكرارية',
    ),
    summary: localized(
      'The recorded conditions (1.5 mL/min, 272 nm, 20 µL, about 12 min, C18 250 × 4.6 mm) must be verified against the approved instrument-specific method.',
      'الشروط المسجلة (1.5 مل/دقيقة، 272 نانومتر، 20 ميكرولتر، نحو 12 دقيقة، عمود C18 250 × 4.6 مم) يجب التحقق منها مقابل الطريقة المعتمدة الخاصة بالجهاز.',
    ),
    decisionRequired: localized(
      'Verify the chromatographic conditions for the instrument in use.',
      'التحقق من شروط الكروماتوغرافيا للجهاز المستخدم.',
    ),
    tests: ['HPLC-04'],
    status: 'OPEN',
  },
  {
    id: 'AMB-11',
    title: localized('Maximum injection volume of 100 µL', 'أقصى حجم حقن 100 ميكرولتر'),
    summary: localized(
      'The autosampler capacity must include 100 µL before the test can be executed.',
      'يجب أن تشمل سعة الحاقن الآلي 100 ميكرولتر قبل تنفيذ الاختبار.',
    ),
    decisionRequired: localized(
      'Verify the maximum configured injection volume of the instrument.',
      'التحقق من أقصى حجم حقن مُهيأ في الجهاز.',
    ),
    tests: ['HPLC-07'],
    status: 'OPEN',
  },
  {
    id: 'AMB-12',
    title: localized(
      'Flow-rate %RSD has no acceptance limit',
      'لا يوجد حد قبول للنسبة المئوية للانحراف المعياري النسبي لمعدل التدفق',
    ),
    summary: localized(
      'The source requires %RSD to be calculated for each setpoint but states no limit. The value is reported for information.',
      'تطلب الوثيقة حساب %RSD لكل نقطة ضبط دون تحديد حد. تُعرض القيمة للعلم.',
    ),
    decisionRequired: localized(
      'Decide whether an RSD limit is required; if so, approve it as a new criterion.',
      'تقرير ما إذا كان حد RSD مطلوباً؛ وإذا كان كذلك، اعتماده كمعيار جديد.',
    ),
    tests: ['HPLC-01'],
    status: 'OPEN',
  },
  {
    id: 'AMB-13',
    title: localized(
      'Primary reference PDF supplied and verified',
      'ملف PDF المرجعي الأساسي زُوِّد وتم التحقق منه',
    ),
    summary: localized(
      'The 32-page PDF was supplied by the laboratory on 2026-12-04 and inspected. Every seeded quotation and page reference was verified verbatim against it.',
      'زُوِّد ملف PDF المكوّن من 32 صفحة من المختبر بتاريخ 2026-12-04 وتم فحصه. تم التحقق حرفياً من كل اقتباس ورقم صفحة في المعايير الأولية مقابله.',
    ),
    decisionRequired: localized(
      'Attach the PDF to the document record in the application so that reviewers can open the cited pages. No scientific decision is pending.',
      'إرفاق ملف PDF بسجل الوثيقة في التطبيق حتى يتمكن المراجعون من فتح الصفحات المستشهد بها. لا يوجد قرار علمي معلّق.',
    ),
    tests: [],
    status: 'RESOLVED',
  },
  {
    id: 'AMB-14',
    title: localized(
      'Reference equipment requirements not specified',
      'متطلبات الأجهزة المرجعية غير محددة',
    ),
    summary: localized(
      'The source requires a calibrated reference thermometer with a valid certificate but does not state uncertainty or resolution requirements.',
      'تتطلب الوثيقة ميزان حرارة مرجعياً معايراً بشهادة سارية، لكنها لا تحدد متطلبات عدم اليقين أو الدقة.',
    ),
    decisionRequired: localized(
      'Define the required uncertainty and resolution of reference equipment per test.',
      'تحديد عدم اليقين والدقة المطلوبة للأجهزة المرجعية لكل اختبار.',
    ),
    tests: ['HPLC-01', 'HPLC-03', 'HPLC-09'],
    status: 'OPEN',
  },
  {
    id: 'AMB-15',
    title: localized(
      'Environmental condition limits not specified',
      'حدود الظروف البيئية غير محددة',
    ),
    summary: localized(
      'Environmental conditions are recorded, but the source defines no acceptable ranges.',
      'تُسجَّل الظروف البيئية، لكن الوثيقة لا تحدد نطاقات مقبولة.',
    ),
    decisionRequired: localized(
      'Define acceptable environmental ranges for calibration sessions.',
      'تحديد النطاقات البيئية المقبولة لجلسات المعايرة.',
    ),
    tests: [],
    status: 'OPEN',
  },
  {
    id: 'AMB-16',
    title: localized('Calibration interval not specified', 'فترة المعايرة غير محددة'),
    summary: localized(
      'The source does not define the interval between calibrations or the rule for the next due date.',
      'لا تحدد الوثيقة الفترة بين المعايرات أو قاعدة تاريخ الاستحقاق القادم.',
    ),
    decisionRequired: localized(
      'Define the calibration interval and the due-date rule.',
      'تحديد فترة المعايرة وقاعدة تاريخ الاستحقاق.',
    ),
    tests: [],
    status: 'OPEN',
  },
  {
    id: 'AMB-17',
    title: localized(
      'Carryover blank sequence and integration method',
      'تسلسل المحلول الفارغ وطريقة التكامل للأثر المتبقي',
    ),
    summary: localized(
      'The blank must be injected immediately after the high-concentration solution. The integration method for the blank response is not defined.',
      'يجب حقن المحلول الفارغ مباشرة بعد المحلول عالي التركيز. طريقة تكامل استجابة المحلول الفارغ غير محددة.',
    ),
    decisionRequired: localized(
      'Verify the blank sequence and define the integration method.',
      'التحقق من تسلسل المحلول الفارغ وتحديد طريقة التكامل.',
    ),
    tests: ['HPLC-08'],
    status: 'OPEN',
  },
  {
    id: 'AMB-18',
    title: localized(
      'Wavelength scan replicates not specified',
      'تكرارات مسح الطول الموجي غير محددة',
    ),
    summary: localized(
      'The source requires one response per wavelength from 267 to 277 nm but does not state whether replicate scans are required.',
      'تتطلب الوثيقة استجابة واحدة لكل طول موجي من 267 إلى 277 نانومتر دون تحديد ما إذا كانت المسحات المكررة مطلوبة.',
    ),
    decisionRequired: localized(
      'Decide whether replicate scans are required per wavelength.',
      'تقرير ما إذا كانت المسحات المكررة مطلوبة لكل طول موجي.',
    ),
    tests: ['HPLC-05'],
    status: 'OPEN',
  },
  {
    id: 'AMB-19',
    title: localized('Linearity replicate injections not specified', 'حقن التكرار للخطية غير محدد'),
    summary: localized(
      'The source requires one injection per level but does not state whether replicate injections are required.',
      'تتطلب الوثيقة حقنة واحدة لكل مستوى دون تحديد ما إذا كانت الحقن المكررة مطلوبة.',
    ),
    decisionRequired: localized(
      'Decide whether replicate injections are required per level.',
      'تقرير ما إذا كانت الحقن المكررة مطلوبة لكل مستوى.',
    ),
    tests: ['HPLC-06', 'HPLC-07'],
    status: 'OPEN',
  },
  {
    id: 'AMB-20',
    title: localized(
      'Gradient endpoint responses (0 % and 100 %)',
      'استجابات نقطتي النهاية للتدرج (0٪ و100٪)',
    ),
    summary: localized(
      'The calculation uses a 0 % and a 100 % response for each condition. The source requires the endpoint responses to be recorded for each pump pair, while the data-entry form provides an endpoint column on every setpoint row.',
      'يستخدم الحساب استجابة 0٪ و100٪ لكل حالة. تطلب الوثيقة تسجيل استجابات نقطتي النهاية لكل زوج مضخات، بينما يوفر نموذج الإدخال عموداً لنقطتي النهاية في كل صف نقطة ضبط.',
    ),
    decisionRequired: localized(
      'Define whether the endpoints are measured once per pump pair or for every setpoint row, and in which sequence.',
      'تحديد ما إذا كانت نقطتا النهاية تُقاس مرة واحدة لكل زوج مضخات أم لكل صف نقطة ضبط، وبأي تسلسل.',
    ),
    tests: ['HPLC-09'],
    status: 'OPEN',
  },
  {
    id: 'AMB-21',
    title: localized(
      'Calibration interval and next due date',
      'فاصل المعايرة وتاريخ الاستحقاق التالي',
    ),
    summary: localized(
      'The reference does not define a calibration interval. An approved calibration records the calibration date on the instrument; the next due date stays empty until the laboratory defines the interval.',
      'لا تحدد الوثيقة فاصلاً للمعايرة. تسجّل المعايرة المعتمدة تاريخ المعايرة على الجهاز؛ ويبقى تاريخ الاستحقاق التالي فارغاً حتى يحدد المختبر الفاصل.',
    ),
    decisionRequired: localized(
      'Define the calibration interval in the approved SOP or the quality system, so that the next due date can be calculated.',
      'تحديد فاصل المعايرة في طريقة التشغيل المعتمدة أو نظام الجودة، حتى يمكن حساب تاريخ الاستحقاق التالي.',
    ),
    tests: [],
    status: 'OPEN',
  },
] as const;

const BY_ID = new Map(AMBIGUITY_REGISTER.map((entry) => [entry.id, entry]));

export function getAmbiguity(id: string): AmbiguityEntry | undefined {
  return BY_ID.get(id);
}
