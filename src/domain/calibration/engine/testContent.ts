import { localized } from '@/domain/shared/localized';
import type { LocalizedText } from '@/domain/shared/types';
import type { TestCode } from '../testDefinitions';

/**
 * Procedure, materials, equations and technical notes of the nine tests.
 *
 * The English text follows the authoritative reference (HPLC Calibration – Nine Tests,
 * revised working template). The Arabic text is a translation prepared for this
 * application; the English text remains the reference wording.
 */
export interface TestContent {
  code: TestCode;
  materials: readonly LocalizedText[];
  procedure: readonly LocalizedText[];
  equations: readonly string[];
  technicalNotes: readonly LocalizedText[];
}

const HPLC_01: TestContent = {
  code: 'HPLC-01',
  materials: [
    localized(
      'Class A 10.0 mL volumetric flask or calibrated vessel; stopwatch; suitable liquid.',
      'دورق حجمي Class A سعة 10.0 مل أو وعاء معاير؛ ساعة إيقاف؛ سائل مناسب.',
    ),
  ],
  procedure: [
    localized(
      'Confirm the pump is ready; inspect the flow path for leaks and air bubbles, prime if needed, and allow the flow to stabilize.',
      'تأكد من جاهزية المضخة؛ افحص مسار التدفق بحثاً عن التسريبات وفقاعات الهواء، واملأ المضخة عند الحاجة، واترك التدفق يستقر.',
    ),
    localized(
      'Set the pump to 1.0 mL/min. Collect 10.0 mL and record the elapsed time without rounding.',
      'اضبط المضخة على 1.0 مل/دقيقة. اجمع 10.0 مل وسجّل الزمن المنقضي دون تقريب.',
    ),
    localized(
      'Record ten independent readings at 1.0 mL/min. Repeat the same procedure for 1.5 mL/min and 2.0 mL/min. This produces 30 readings in total.',
      'سجّل عشر قراءات مستقلة عند 1.0 مل/دقيقة. كرّر الإجراء نفسه عند 1.5 مل/دقيقة و2.0 مل/دقيقة. ينتج عن ذلك 30 قراءة إجمالاً.',
    ),
    localized(
      'Use a fresh collection/time measurement for each reading. Keep collection volume and timing method consistent across all setpoints.',
      'استخدم عملية تجميع وقياس زمن جديدة لكل قراءة. حافظ على ثبات حجم التجميع وطريقة قياس الزمن في جميع نقاط الضبط.',
    ),
    localized(
      'Calculate actual flow and percentage deviation for each reading. Calculate mean, sample standard deviation and %RSD for each setpoint.',
      'احسب معدل التدفق الفعلي والانحراف المئوي لكل قراءة. احسب المتوسط والانحراف المعياري للعينة والنسبة المئوية للانحراف المعياري النسبي لكل نقطة ضبط.',
    ),
  ],
  equations: [
    'Qactual = V / t',
    'Dev% = ((Qactual − Qset) / Qset) × 100',
    'Mean = Σx / n',
    'SD = √[Σ(xi − mean)² / (n − 1)]',
    '%RSD = (SD / mean) × 100',
  ],
  technicalNotes: [
    localized(
      'Ten readings are required at each setpoint: 1.0, 1.5 and 2.0 mL/min. The collection volume shown in this form is 10.0 mL per reading. Verify the setpoints, collection volume and acceptance rule against the approved SOP before testing.',
      'يلزم عشر قراءات عند كل نقطة ضبط: 1.0 و1.5 و2.0 مل/دقيقة. حجم التجميع الموضح في هذا النموذج هو 10.0 مل لكل قراءة. تحقّق من نقاط الضبط وحجم التجميع وقاعدة القبول مقابل طريقة التشغيل المعتمدة قبل الاختبار.',
    ),
    localized(
      'Apply the limit to each reading unless the approved SOP explicitly defines an alternative summary rule. Do not substitute the illustrative graph bands for the approved acceptance criterion.',
      'طبّق الحد على كل قراءة ما لم تحدد طريقة التشغيل المعتمدة صراحةً قاعدة ملخصة بديلة. لا تستبدل نطاقات الرسم التوضيحية بمعيار القبول المعتمد.',
    ),
  ],
};

const HPLC_02: TestContent = {
  code: 'HPLC-02',
  materials: [
    localized(
      'Instrument lamp-hours counter or controlled maintenance log.',
      'عدّاد ساعات تشغيل المصباح في الجهاز أو سجل الصيانة المنضبط.',
    ),
  ],
  procedure: [
    localized(
      'Open the UV lamp operating-hours counter or consult the controlled maintenance log.',
      'افتح عدّاد ساعات تشغيل مصباح الأشعة فوق البنفسجية أو راجع سجل الصيانة المنضبط.',
    ),
    localized(
      'Record the accumulated hours, lamp identification, inspection date and instrument status.',
      'سجّل الساعات المتراكمة ومعرّف المصباح وتاريخ الفحص وحالة الجهاز.',
    ),
    localized(
      'Compare the accumulated hours with the revised 1,000-hour limit.',
      'قارن الساعات المتراكمة بالحد المنقّح البالغ 1000 ساعة.',
    ),
    localized(
      'Record the maintenance decision and any replacement action in the instrument log.',
      'سجّل قرار الصيانة وأي إجراء استبدال في سجل الجهاز.',
    ),
  ],
  equations: ['Remaining hours = limit − recorded operating hours'],
  technicalNotes: [
    localized(
      'This is an operating-life/maintenance check, not an optical performance calibration. The 1,000-hour threshold must be formally approved in the site maintenance procedure.',
      'هذا فحص للعمر التشغيلي والصيانة، وليس معايرة للأداء الضوئي. يجب اعتماد حد 1000 ساعة رسمياً في إجراء الصيانة بالموقع.',
    ),
  ],
};

const HPLC_03: TestContent = {
  code: 'HPLC-03',
  materials: [
    localized(
      'Calibrated reference thermometer/probe with valid certificate.',
      'ميزان حرارة/مسبار مرجعي معاير بشهادة سارية.',
    ),
  ],
  procedure: [
    localized(
      'Position the calibrated thermometer at a representative point inside the oven, avoiding contact with heated surfaces.',
      'ضع ميزان الحرارة المعاير في نقطة ممثِّلة داخل الفرن مع تجنب ملامسة الأسطح الساخنة.',
    ),
    localized(
      'Set 25, 40, 50 and 60 °C, as listed in the source.',
      'اضبط درجات الحرارة 25 و40 و50 و60 درجة مئوية كما وردت في الوثيقة.',
    ),
    localized(
      'Allow stabilization at each point and record instrument display and reference thermometer reading.',
      'اترك القراءة تستقر عند كل نقطة وسجّل عرض الجهاز وقراءة ميزان الحرارة المرجعي.',
    ),
    localized(
      'Calculate reference error and compare the absolute error with the limit.',
      'احسب خطأ المرجع وقارن الخطأ المطلق بالحد.',
    ),
  ],
  equations: [
    'Difference = Treference − Tset',
    '|Error| = |Treference − Tset|',
    'Display − reference = Tdisplay − Treference',
  ],
  technicalNotes: [
    localized(
      'Record thermometer ID, certificate number, uncertainty, probe position, stabilization time and ambient conditions.',
      'سجّل معرّف ميزان الحرارة ورقم الشهادة وعدم اليقين وموضع المسبار وزمن الاستقرار والظروف المحيطة.',
    ),
  ],
};

const HPLC_04: TestContent = {
  code: 'HPLC-04',
  materials: [
    localized(
      'Caffeine reference standard; volumetric glassware; water; methanol; C18 column 250 × 4.6 mm.',
      'معيار كافيين مرجعي؛ أدوات زجاجية حجمية؛ ماء؛ ميثانول؛ عمود C18 بأبعاد 250 × 4.6 مم.',
    ),
  ],
  procedure: [
    localized(
      'Prepare mobile phase as recorded: 750 mL water + 250 mL methanol; mix and degas for 15 min (verify against approved method).',
      'حضّر الطور المتحرك كما هو مسجّل: 750 مل ماء + 250 مل ميثانول؛ اخلطهما وأزل الغازات لمدة 15 دقيقة (تحقّق من ذلك مقابل الطريقة المعتمدة).',
    ),
    localized(
      'Prepare 1,000 ppm caffeine stock: dissolve 50.0 mg in a 50 mL volumetric flask and make to volume with water.',
      'حضّر محلول الكافيين الأصلي بتركيز 1000 جزء بالمليون: أذب 50.0 ملغ في دورق حجمي سعة 50 مل وأكمل الحجم بالماء.',
    ),
    localized(
      'Prepare 10 ppm working standard by diluting 1 mL of 1,000 ppm stock to 100 mL with water.',
      'حضّر المحلول القياسي العامل بتركيز 10 جزء بالمليون بتخفيف 1 مل من المحلول الأصلي (1000 جزء بالمليون) إلى 100 مل بالماء.',
    ),
    localized(
      'Use source conditions subject to verification: flow 1.5 mL/min, wavelength 272 nm, injection 20 µL, run time about 12 min.',
      'استخدم الظروف المسجّلة في الوثيقة مع وجوب التحقق منها: تدفق 1.5 مل/دقيقة، طول موجي 272 نانومتر، حقن 20 ميكرولتر، زمن تشغيل نحو 12 دقيقة.',
    ),
    localized(
      'Equilibrate to stable baseline; inject the 10 ppm standard five consecutive times. Record RT and peak area for every injection.',
      'اترك النظام يتوازن حتى يستقر خط الأساس؛ احقن المحلول القياسي (10 جزء بالمليون) خمس مرات متتالية. سجّل زمن الاحتفاظ ومساحة القمة لكل حقنة.',
    ),
  ],
  equations: ['Mean = Σx / n', 'SD = √[Σ(xi − mean)² / (n − 1)]', '%RSD = (SD / mean) × 100'],
  technicalNotes: [
    localized(
      'These conditions must be verified against the approved instrument-specific method before execution.',
      'يجب التحقق من هذه الظروف مقابل الطريقة المعتمدة الخاصة بالجهاز قبل التنفيذ.',
    ),
    localized(
      'Historical source summary only: RT mean 7.463 min, SD 0.014, %RSD 0.192%; area mean 415,695, SD 361, %RSD 0.087%. Do not use as new readings.',
      'ملخص تاريخي من الوثيقة فقط: متوسط زمن الاحتفاظ 7.463 دقيقة، الانحراف المعياري 0.014، النسبة المئوية 0.192٪؛ متوسط المساحة 415,695، الانحراف المعياري 361، النسبة المئوية 0.087٪. لا تستخدم هذه القيم كقراءات جديدة.',
    ),
  ],
};

const HPLC_05: TestContent = {
  code: 'HPLC-05',
  materials: [
    localized(
      '10 ppm caffeine standard; HPLC UV detector.',
      'معيار كافيين 10 جزء بالمليون؛ كاشف أشعة فوق بنفسجية لجهاز HPLC.',
    ),
  ],
  procedure: [
    localized(
      'Prepare/obtain the 10 ppm caffeine standard according to the approved method.',
      'حضّر/احصل على محلول الكافيين القياسي بتركيز 10 جزء بالمليون وفقاً للطريقة المعتمدة.',
    ),
    localized(
      'Stabilize the HPLC using the approved chromatographic conditions.',
      'ثبّت جهاز HPLC باستخدام الظروف الكروماتوغرافية المعتمدة.',
    ),
    localized(
      'Record area response at 267–277 nm in 1 nm increments.',
      'سجّل استجابة المساحة من 267 إلى 277 نانومتر بفواصل 1 نانومتر.',
    ),
    localized(
      'Identify the wavelength giving maximum response and compare with 272 ±2 nm.',
      'حدّد الطول الموجي الذي يعطي أقصى استجابة وقارنه بـ 272 ± 2 نانومتر.',
    ),
  ],
  equations: [
    'λmax = wavelength at which the area response is maximum',
    'Difference = observed λmax − reference wavelength',
  ],
  technicalNotes: [
    localized(
      'The source uses a caffeine response scan and does not identify a certified wavelength reference material. The approved SOP should justify the reference method.',
      'تستخدم الوثيقة مسح استجابة الكافيين ولا تحدد مادة مرجعية معتمدة للطول الموجي. ينبغي أن تبرر طريقة التشغيل المعتمدة الطريقة المرجعية.',
    ),
  ],
};

const HPLC_06: TestContent = {
  code: 'HPLC-06',
  materials: [
    localized(
      '1,000 ppm caffeine stock; five separate 100 mL volumetric flasks; water.',
      'محلول كافيين أصلي بتركيز 1000 جزء بالمليون؛ خمسة دوارق حجمية منفصلة سعة 100 مل؛ ماء.',
    ),
  ],
  procedure: [
    localized(
      'Prepare 10, 20, 30, 40 and 50 ppm standards by transferring 1, 2, 3, 4 and 5 mL of 1,000 ppm stock into separate 100 mL flasks and making to volume.',
      'حضّر المعايير بتركيز 10 و20 و30 و40 و50 جزء بالمليون بنقل 1 و2 و3 و4 و5 مل من المحلول الأصلي (1000 جزء بالمليون) إلى دوارق منفصلة سعة 100 مل وإكمال الحجم.',
    ),
    localized(
      'Label and mix each standard. Use the chromatographic conditions from the precision test.',
      'ضع ملصقاً على كل معيار واخلطه. استخدم الظروف الكروماتوغرافية الخاصة باختبار التكرارية.',
    ),
    localized(
      'Inject each level and record caffeine peak area and chromatogram ID.',
      'احقن كل مستوى وسجّل مساحة قمة الكافيين ومعرّف الكروماتوغرام.',
    ),
    localized(
      'Plot peak area (Y) against concentration (X), calculate regression and Pearson r, and inspect residuals.',
      'ارسم مساحة القمة (Y) مقابل التركيز (X)، واحسب الانحدار ومعامل بيرسون r، وافحص البواقي.',
    ),
  ],
  equations: ['y = m·x + b', 'r = cov(X,Y) / (SDx · SDy)', 'R² = r²', 'e = y − ŷ'],
  technicalNotes: [
    localized(
      'Do not substitute R² ≥ 0.99 for r ≥ 0.99. The source summary contains contradictory wording; the detailed procedure specifies Pearson r.',
      'لا تستبدل الشرط R² ≥ 0.99 بالشرط r ≥ 0.99. يتضمن ملخص الوثيقة صياغة متناقضة؛ الإجراء التفصيلي يحدد معامل بيرسون r.',
    ),
    localized(
      'Historical peak areas are approximate transcriptions and must not be copied into current data.',
      'مساحات القمم التاريخية نُسخ تقريبية ويجب عدم نسخها إلى البيانات الحالية.',
    ),
  ],
};

const HPLC_07: TestContent = {
  code: 'HPLC-07',
  materials: [
    localized(
      'Caffeine standard solution; suitable vials; autosampler verified for 100 µL.',
      'محلول كافيين قياسي؛ قوارير مناسبة؛ حاقن آلي تم التحقق من أنه يدعم 100 ميكرولتر.',
    ),
  ],
  procedure: [
    localized(
      'Use the same mobile phase, column, flow, wavelength and standard as the precision test.',
      'استخدم الطور المتحرك والعمود والتدفق والطول الموجي والمعيار نفسها المستخدمة في اختبار التكرارية.',
    ),
    localized(
      'Verify the autosampler capacity/configuration includes 100 µL.',
      'تحقّق من أن سعة/تهيئة الحاقن الآلي تشمل 100 ميكرولتر.',
    ),
    localized(
      'Inject 5, 10, 20, 50, 80 and 100 µL separately.',
      'احقن 5 و10 و20 و50 و80 و100 ميكرولتر بشكل منفصل.',
    ),
    localized(
      'Record peak area and chromatogram ID at each volume.',
      'سجّل مساحة القمة ومعرّف الكروماتوغرام عند كل حجم.',
    ),
    localized(
      'Plot area against injection volume; calculate regression and Pearson r; inspect residuals.',
      'ارسم المساحة مقابل حجم الحقن؛ واحسب الانحدار ومعامل بيرسون r؛ وافحص البواقي.',
    ),
  ],
  equations: [
    'Peak area = m × injection volume + b',
    'r = cov(X,Y) / (SDx · SDy)',
    'R² = r²',
    'e = y − ŷ',
  ],
  technicalNotes: [
    localized(
      'The source handwritten peak area at 100 µL is uncertain. Verify against raw chromatograms; do not reuse the unclear historical value.',
      'مساحة القمة المكتوبة يدوياً في الوثيقة عند 100 ميكرولتر غير مؤكدة. تحقّق منها مقابل الكروماتوغرامات الأولية؛ ولا تعِد استخدام القيمة التاريخية غير الواضحة.',
    ),
  ],
};

const HPLC_08: TestContent = {
  code: 'HPLC-08',
  materials: [
    localized(
      'Caffeine carryover solution; water blank; volumetric flask; HPLC.',
      'محلول كافيين للأثر المتبقي؛ محلول ماء فارغ؛ دورق حجمي؛ جهاز HPLC.',
    ),
  ],
  procedure: [
    localized(
      'Prepare the source solution as interpreted: 100 mg caffeine in a 10 mL volumetric flask (nominally 10,000 ppm; verify handwritten preparation).',
      'حضّر المحلول كما فُسِّر من الوثيقة: 100 ملغ كافيين في دورق حجمي سعة 10 مل (تركيز اسمي 10,000 جزء بالمليون؛ تحقّق من التحضير المكتوب يدوياً).',
    ),
    localized(
      'Inject the carryover solution and record caffeine peak area.',
      'احقن محلول الأثر المتبقي وسجّل مساحة قمة الكافيين.',
    ),
    localized(
      'Immediately inject a water blank under the same chromatographic conditions.',
      'احقن مباشرةً محلول ماء فارغ في الظروف الكروماتوغرافية نفسها.',
    ),
    localized(
      'Record blank area at the caffeine retention-time window and retain both chromatograms.',
      'سجّل مساحة المحلول الفارغ عند نافذة زمن احتجاز الكافيين واحتفظ بالكروماتوغرامين.',
    ),
    localized(
      'Calculate blank response relative to carryover-solution response.',
      'احسب استجابة المحلول الفارغ نسبةً إلى استجابة محلول الأثر المتبقي.',
    ),
  ],
  equations: [
    '%Carryover = (blank analyte peak area / high-concentration analyte peak area) × 100',
  ],
  technicalNotes: [
    localized(
      'Verify the preparation mass/volume. Confirm the blank follows immediately and the integration method does not suppress a small peak as noise.',
      'تحقّق من كتلة/حجم التحضير. تأكد من أن المحلول الفارغ يلي الحقنة مباشرة وأن طريقة التكامل لا تستبعد القمة الصغيرة باعتبارها ضجيجاً.',
    ),
  ],
};

const HPLC_09: TestContent = {
  code: 'HPLC-09',
  materials: [
    localized(
      'Solvents for channels A–D; acetone marker solution as approved; UV detector.',
      'مذيبات للقنوات A–D؛ محلول أسيتون كعلامة حسب المعتمد؛ كاشف أشعة فوق بنفسجية.',
    ),
  ],
  procedure: [
    localized(
      'Prepare solvents. Source interpretation: Pump A = 100% water; Pumps B, C and D = 0.3% acetone. Verify handwritten details.',
      'حضّر المذيبات. التفسير الوارد في الوثيقة: المضخة A = ماء 100٪؛ المضخات B وC وD = أسيتون 0.3٪. تحقّق من التفاصيل المكتوبة يدوياً.',
    ),
    localized(
      'Prime each channel. Set wavelength 254 nm and flow 1.0 mL/min, as recorded, and stabilize baseline.',
      'املأ كل قناة. اضبط الطول الموجي على 254 نانومتر والتدفق على 1.0 مل/دقيقة كما هو مسجّل، وثبّت خط الأساس.',
    ),
    localized(
      'For each pair A+B, A+C and A+D, run 10%, 50% and 90% setpoints and record detector peak height/response.',
      'لكل زوج A+B وA+C وA+D، شغّل نقاط الضبط 10٪ و50٪ و90٪ وسجّل ارتفاع القمة/استجابة الكاشف.',
    ),
    localized(
      'Record 0% and 100% endpoint responses for each pair.',
      'سجّل استجابتي النهايتين 0٪ و100٪ لكل زوج.',
    ),
    localized(
      'Calculate actual composition and deviation for all nine setpoints.',
      'احسب التركيب الفعلي والانحراف لنقاط الضبط التسع.',
    ),
  ],
  equations: ['Actual% = [(Rset − R0) / (R100 − R0)] × 100', 'Deviation = Actual% − Set%'],
  technicalNotes: [
    localized(
      'Retain endpoint responses for every pump pair. Historical solvent/wavelength notes require verification.',
      'احتفظ باستجابات النهايتين لكل زوج مضخات. الملاحظات التاريخية حول المذيبات/الطول الموجي تتطلب تحققاً.',
    ),
    localized(
      'The approved SOP must define whether the limit is ±2.0 percentage points or ±2.0% relative deviation.',
      'يجب أن تحدد طريقة التشغيل المعتمدة ما إذا كان الحد ±2.0 نقطة مئوية أم ±2.0٪ انحرافاً نسبياً.',
    ),
  ],
};

export const TEST_CONTENT: Readonly<Record<TestCode, TestContent>> = {
  'HPLC-01': HPLC_01,
  'HPLC-02': HPLC_02,
  'HPLC-03': HPLC_03,
  'HPLC-04': HPLC_04,
  'HPLC-05': HPLC_05,
  'HPLC-06': HPLC_06,
  'HPLC-07': HPLC_07,
  'HPLC-08': HPLC_08,
  'HPLC-09': HPLC_09,
};

export function getTestContent(code: TestCode): TestContent {
  return TEST_CONTENT[code];
}
