import { SEED_AUTHORED_AT, SYSTEM_ACTOR } from '@/domain/identity/seed';
import { localized } from '@/domain/shared/localized';
import { HPLC_METHOD_ID } from '@/domain/methods/seed';
import type { TestCode } from '@/domain/calibration/testDefinitions';
import type {
  AcceptanceCriterion,
  ComparisonOperator,
  CriterionClass,
  CriterionOrigin,
  CriterionScope,
  EvaluationMode,
} from './types';

const PDF_DOCUMENT_ID = 'doc-hplc-9-tests-en-revised';
const PDF_DOCUMENT_CODE = 'HPLC-9-TESTS-EN-REVISED';
const PDF_DOCUMENT_TITLE =
  'HPLC Calibration – Nine Tests – Instructions, Equations, Data-Entry Forms & Graph Templates';
const PROMPT_DOCUMENT_ID = 'doc-master-engineering-prompt';
const METHOD_CODE = 'HPLC-CAL-9T';
const METHOD_VERSION = '1.0-DRAFT';

interface SeedCriterion {
  code: string;
  testCode: TestCode;
  parameterKey: string;
  parameterEn: string;
  parameterAr: string;
  descriptionEn: string;
  descriptionAr: string;
  operator: ComparisonOperator | null;
  evaluationMode: EvaluationMode;
  limitValue: number | null;
  limitMin: number | null;
  limitMax: number | null;
  unit: string;
  scope: CriterionScope;
  criterionClass: CriterionClass;
  mandatory: boolean;
  /** Page of the source document on which the requirement is stated. */
  sourcePages: string;
  /** Heading of the section on that page. */
  sourceSection: string;
  /** Verbatim text of the source document. */
  sourceQuote: string;
  /** Section of the master engineering prompt in which the requirement was first transcribed. */
  transcriptionSection: string;
  origin: CriterionOrigin;
  ambiguityRefs: string[];
  notes: string;
}

function build(seed: SeedCriterion): AcceptanceCriterion {
  return {
    id: `crit-${seed.code.toLowerCase()}-r1`,
    code: seed.code,
    testCode: seed.testCode,
    parameterKey: seed.parameterKey,
    parameter: localized(seed.parameterEn, seed.parameterAr),
    description: localized(seed.descriptionEn, seed.descriptionAr),
    operator: seed.operator,
    evaluationMode: seed.evaluationMode,
    limitValue: seed.limitValue,
    limitMin: seed.limitMin,
    limitMax: seed.limitMax,
    unit: seed.unit,
    scope: seed.scope,
    criterionClass: seed.criterionClass,
    mandatory: seed.mandatory,
    sourceDocumentId: PDF_DOCUMENT_ID,
    sourceDocumentCode: PDF_DOCUMENT_CODE,
    sourceDocumentTitle: PDF_DOCUMENT_TITLE,
    sourceRevision: 'REVISED',
    sourcePages: seed.sourcePages,
    sourceSection: seed.sourceSection,
    sourceQuote: seed.sourceQuote,
    transcriptionDocumentId: PROMPT_DOCUMENT_ID,
    transcriptionSection: seed.transcriptionSection,
    origin: seed.origin,
    methodId: HPLC_METHOD_ID,
    methodCode: METHOD_CODE,
    methodVersion: METHOD_VERSION,
    ambiguityRefs: seed.ambiguityRefs,
    revision: 1,
    supersedesId: null,
    supersededById: null,
    effectiveFrom: SEED_AUTHORED_AT,
    effectiveTo: null,
    approvalStatus: seed.operator === null ? 'NOT_CONFIGURED' : 'PENDING_TECHNICAL_APPROVAL',
    approvedBy: null,
    approvedByName: null,
    approvalDate: null,
    approvalNote: null,
    notes: seed.notes,
    createdAt: SEED_AUTHORED_AT,
    createdBy: SYSTEM_ACTOR.userId,
    createdByName: SYSTEM_ACTOR.userName,
  };
}

const SEED_CRITERIA: SeedCriterion[] = [
  {
    code: 'HPLC-01-FLOW-ABS-DEV',
    testCode: 'HPLC-01',
    parameterKey: 'FLOW_ABS_DEV_PCT',
    parameterEn: 'Absolute Percentage Deviation',
    parameterAr: 'الانحراف المئوي المطلق',
    descriptionEn:
      'Absolute difference between the actual flow rate and the programmed set flow, expressed as a percentage of the set flow. Applied to each of the 30 readings.',
    descriptionAr:
      'الفرق المطلق بين معدل التدفق الفعلي ومعدل التدفق المضبوط، معبَّراً عنه كنسبة مئوية من المعدل المضبوط. يُطبَّق على كل قراءة من القراءات الثلاثين.',
    operator: 'LTE',
    evaluationMode: 'DIRECT',
    limitValue: 1.0,
    limitMin: null,
    limitMax: null,
    unit: '%',
    scope: 'EACH_READING',
    criterionClass: 'MEASUREMENT_TOLERANCE',
    mandatory: true,
    sourcePages: '3',
    sourceSection: 'ACCEPTANCE CRITERIA',
    sourceQuote:
      'The detailed source reconstruction specifies absolute flow deviation ≤1.0%. Apply this limit to each reading unless the approved SOP explicitly defines an alternative summary rule. Do not substitute the illustrative graph bands for the approved acceptance criterion.',
    transcriptionSection: '§10',
    origin: 'SOURCE_DOCUMENT',
    ambiguityRefs: ['AMB-02'],
    notes:
      'The source applies the limit to each individual reading. An approved SOP may define another rule (for example a setpoint-level rule).',
  },
  {
    code: 'HPLC-01-FLOW-RSD',
    testCode: 'HPLC-01',
    parameterKey: 'FLOW_RSD_PCT',
    parameterEn: 'Flow Rate %RSD (per setpoint)',
    parameterAr: 'النسبة المئوية للانحراف المعياري النسبي لمعدل التدفق (لكل نقطة ضبط)',
    descriptionEn:
      'Relative standard deviation of the ten actual flow readings at each setpoint. The source requires the value to be calculated but states no acceptance limit.',
    descriptionAr:
      'الانحراف المعياري النسبي للقراءات العشر لمعدل التدفق الفعلي عند كل نقطة ضبط. تطلب الوثيقة حساب القيمة دون تحديد حد قبول.',
    operator: null,
    evaluationMode: 'DIRECT',
    limitValue: null,
    limitMin: null,
    limitMax: null,
    unit: '%',
    scope: 'EACH_SETPOINT',
    criterionClass: 'MEASUREMENT_TOLERANCE',
    mandatory: false,
    sourcePages: '3',
    sourceSection: 'PROCEDURE',
    sourceQuote:
      'Calculate actual flow and percentage deviation for each reading. Calculate mean, sample standard deviation and %RSD for each setpoint.',
    transcriptionSection: '§10',
    origin: 'SOURCE_DOCUMENT',
    ambiguityRefs: ['AMB-12'],
    notes: 'Informational parameter. No limit is defined in the source.',
  },
  {
    code: 'HPLC-02-LAMP-HOURS',
    testCode: 'HPLC-02',
    parameterKey: 'LAMP_OPERATING_HOURS',
    parameterEn: 'Accumulated UV Lamp Operating Hours',
    parameterAr: 'ساعات تشغيل مصباح الأشعة فوق البنفسجية المتراكمة',
    descriptionEn:
      'Total operating hours accumulated by the UV lamp. This is an operating-life and maintenance criterion, not a measurement calibration tolerance.',
    descriptionAr:
      'إجمالي ساعات التشغيل المتراكمة لمصباح الأشعة فوق البنفسجية. هذا معيار عمر تشغيلي وصيانة، وليس سماحية معايرة قياس.',
    operator: 'LTE',
    evaluationMode: 'DIRECT',
    limitValue: 1000,
    limitMin: null,
    limitMax: null,
    unit: 'hours',
    scope: 'TEST_OVERALL',
    criterionClass: 'MAINTENANCE_THRESHOLD',
    mandatory: true,
    sourcePages: '8',
    sourceSection: 'ACCEPTANCE CRITERIA',
    sourceQuote:
      'USER-SPECIFIED acceptance limit: accumulated operating hours ≤1,000 h. This replaces the 2,000-hour recommendation transcribed in the source report.',
    transcriptionSection: '§11',
    origin: 'USER_SPECIFIED',
    ambiguityRefs: ['AMB-04'],
    notes:
      'Configurable threshold that requires formal site approval. The original 2000-hour recommendation of the historical source is replaced by this user-specified value.',
  },
  {
    code: 'HPLC-03-TEMP-ABS-ERROR',
    testCode: 'HPLC-03',
    parameterKey: 'TEMP_ABS_ERROR',
    parameterEn: 'Absolute Temperature Error',
    parameterAr: 'الخطأ المطلق لدرجة الحرارة',
    descriptionEn:
      'Absolute difference between the calibrated reference thermometer reading and the set temperature, evaluated at each temperature point.',
    descriptionAr:
      'الفرق المطلق بين قراءة ميزان الحرارة المرجعي المعاير ودرجة الحرارة المضبوطة، ويُقيَّم عند كل نقطة حرارة.',
    operator: 'LTE',
    evaluationMode: 'ABSOLUTE_DEVIATION',
    limitValue: 2.0,
    limitMin: null,
    limitMax: null,
    unit: '°C',
    scope: 'EACH_SETPOINT',
    criterionClass: 'MEASUREMENT_TOLERANCE',
    mandatory: true,
    sourcePages: '11',
    sourceSection: 'ACCEPTANCE CRITERIA',
    sourceQuote: '|Temperature difference| ≤2.0 °C at every test point.',
    transcriptionSection: '§12',
    origin: 'SOURCE_DOCUMENT',
    ambiguityRefs: ['AMB-07'],
    notes:
      'The deviation is measured from the set temperature. The source does not define an acceptance criterion on the instrument display versus the reference thermometer.',
  },
  {
    code: 'HPLC-03-TEMP-DISPLAY-DIFF',
    testCode: 'HPLC-03',
    parameterKey: 'TEMP_DISPLAY_MINUS_REFERENCE',
    parameterEn: 'Instrument Display − Reference Temperature',
    parameterAr: 'فرق عرض الجهاز عن ميزان الحرارة المرجعي',
    descriptionEn:
      'Difference between the instrument display temperature and the reference thermometer reading. Informational only: the source defines acceptance on the reference thermometer versus the set temperature.',
    descriptionAr:
      'الفرق بين درجة الحرارة المعروضة على الجهاز وقراءة ميزان الحرارة المرجعي. للعلم فقط: الوثيقة تعرّف القبول على ميزان الحرارة المرجعي مقابل درجة الحرارة المضبوطة.',
    operator: null,
    evaluationMode: 'DIRECT',
    limitValue: null,
    limitMin: null,
    limitMax: null,
    unit: '°C',
    scope: 'EACH_SETPOINT',
    criterionClass: 'MEASUREMENT_TOLERANCE',
    mandatory: false,
    sourcePages: '11',
    sourceSection: 'PROCEDURE',
    sourceQuote:
      'Allow stabilization at each point and record instrument display and reference thermometer reading.',
    transcriptionSection: '§12',
    origin: 'SOURCE_DOCUMENT',
    ambiguityRefs: ['AMB-07'],
    notes: 'Informational parameter. No limit is defined in the source.',
  },
  {
    code: 'HPLC-04-RT-RSD',
    testCode: 'HPLC-04',
    parameterKey: 'RETENTION_TIME_RSD_PCT',
    parameterEn: 'Retention Time %RSD',
    parameterAr: 'النسبة المئوية للانحراف المعياري النسبي لزمن الاحتفاظ',
    descriptionEn:
      'Relative standard deviation of the retention times of five consecutive caffeine injections.',
    descriptionAr: 'الانحراف المعياري النسبي لأزمنة الاحتفاظ لخمس حقن متتالية من الكافيين.',
    operator: 'LTE',
    evaluationMode: 'DIRECT',
    limitValue: 1.0,
    limitMin: null,
    limitMax: null,
    unit: '%',
    scope: 'TEST_OVERALL',
    criterionClass: 'MEASUREMENT_TOLERANCE',
    mandatory: true,
    sourcePages: '14',
    sourceSection: 'ACCEPTANCE CRITERIA',
    sourceQuote: 'Retention-time %RSD ≤1.0%; peak-area %RSD ≤2.0%. Both must comply.',
    transcriptionSection: '§13',
    origin: 'SOURCE_DOCUMENT',
    ambiguityRefs: [],
    notes: 'Both HPLC-04 criteria must pass for the test to pass.',
  },
  {
    code: 'HPLC-04-AREA-RSD',
    testCode: 'HPLC-04',
    parameterKey: 'PEAK_AREA_RSD_PCT',
    parameterEn: 'Peak Area %RSD',
    parameterAr: 'النسبة المئوية للانحراف المعياري النسبي لمساحة القمة',
    descriptionEn:
      'Relative standard deviation of the peak areas of five consecutive caffeine injections.',
    descriptionAr: 'الانحراف المعياري النسبي لمساحات القمم لخمس حقن متتالية من الكافيين.',
    operator: 'LTE',
    evaluationMode: 'DIRECT',
    limitValue: 2.0,
    limitMin: null,
    limitMax: null,
    unit: '%',
    scope: 'TEST_OVERALL',
    criterionClass: 'MEASUREMENT_TOLERANCE',
    mandatory: true,
    sourcePages: '14',
    sourceSection: 'ACCEPTANCE CRITERIA',
    sourceQuote: 'Retention-time %RSD ≤1.0%; peak-area %RSD ≤2.0%. Both must comply.',
    transcriptionSection: '§13',
    origin: 'SOURCE_DOCUMENT',
    ambiguityRefs: [],
    notes: 'Both HPLC-04 criteria must pass for the test to pass.',
  },
  {
    code: 'HPLC-05-LAMBDA-MAX',
    testCode: 'HPLC-05',
    parameterKey: 'OBSERVED_LAMBDA_MAX',
    parameterEn: 'Observed λmax',
    parameterAr: 'الطول الموجي الأقصى المرصود (λmax)',
    descriptionEn:
      'Wavelength of maximum caffeine area response in the 267–277 nm scan, compared with the 272 nm reference.',
    descriptionAr:
      'الطول الموجي لأقصى استجابة مساحة للكافيين في المسح من 267 إلى 277 نانومتر، ومقارنته بالطول الموجي المرجعي 272 نانومتر.',
    operator: 'BETWEEN',
    evaluationMode: 'DIRECT',
    limitValue: null,
    limitMin: 270,
    limitMax: 274,
    unit: 'nm',
    scope: 'TEST_OVERALL',
    criterionClass: 'MEASUREMENT_TOLERANCE',
    mandatory: true,
    sourcePages: '17',
    sourceSection: 'ACCEPTANCE CRITERIA',
    sourceQuote: 'Observed λmax must be 270–274 nm (272 ±2 nm).',
    transcriptionSection: '§14',
    origin: 'SOURCE_DOCUMENT',
    ambiguityRefs: ['AMB-06'],
    notes:
      'Method-validation consideration: the source uses caffeine response scanning and does not identify a certified wavelength reference material.',
  },
  {
    code: 'HPLC-06-PEARSON-R',
    testCode: 'HPLC-06',
    parameterKey: 'PEARSON_R',
    parameterEn: 'Pearson Correlation Coefficient (r)',
    parameterAr: 'معامل ارتباط بيرسون (r)',
    descriptionEn:
      'Pearson correlation coefficient between caffeine concentration (10–50 ppm) and peak area.',
    descriptionAr: 'معامل ارتباط بيرسون بين تركيز الكافيين (10–50 جزء بالمليون) ومساحة القمة.',
    operator: 'GTE',
    evaluationMode: 'DIRECT',
    limitValue: 0.99,
    limitMin: null,
    limitMax: null,
    unit: '',
    scope: 'TEST_OVERALL',
    criterionClass: 'MEASUREMENT_TOLERANCE',
    mandatory: true,
    sourcePages: '20',
    sourceSection: 'ACCEPTANCE CRITERIA',
    sourceQuote:
      'Correlation coefficient r ≥0.99, following detailed procedure wording. The source summary wording appears reversed; verify the approved SOP.',
    transcriptionSection: '§15',
    origin: 'SOURCE_DOCUMENT',
    ambiguityRefs: ['AMB-03'],
    notes:
      'The criterion is Pearson r. R² is reported for information only and must not replace r.',
  },
  {
    code: 'HPLC-06-R-SQUARED',
    testCode: 'HPLC-06',
    parameterKey: 'R_SQUARED',
    parameterEn: 'Coefficient of Determination (R²)',
    parameterAr: 'معامل التحديد (R²)',
    descriptionEn:
      'Calculated and reported for information. It is not an acceptance criterion; the source specifies Pearson r.',
    descriptionAr: 'يُحسب ويُعرض للعلم فقط. ليس معيار قبول؛ الوثيقة تحدد معامل ارتباط بيرسون r.',
    operator: null,
    evaluationMode: 'DIRECT',
    limitValue: null,
    limitMin: null,
    limitMax: null,
    unit: '',
    scope: 'TEST_OVERALL',
    criterionClass: 'MEASUREMENT_TOLERANCE',
    mandatory: false,
    sourcePages: '20',
    sourceSection: 'EQUATIONS AND CALCULATIONS',
    sourceQuote:
      'Pearson r = cov(X,Y)/(SDx × SDy). Report R² and residuals as supplementary diagnostics.',
    transcriptionSection: '§15',
    origin: 'SOURCE_DOCUMENT',
    ambiguityRefs: ['AMB-03'],
    notes: 'Informational parameter. No limit is defined in the source.',
  },
  {
    code: 'HPLC-07-PEARSON-R',
    testCode: 'HPLC-07',
    parameterKey: 'PEARSON_R',
    parameterEn: 'Pearson Correlation Coefficient (r)',
    parameterAr: 'معامل ارتباط بيرسون (r)',
    descriptionEn:
      'Pearson correlation coefficient between programmed injection volume (5–100 µL) and peak area.',
    descriptionAr: 'معامل ارتباط بيرسون بين حجم الحقن المبرمج (5–100 ميكرولتر) ومساحة القمة.',
    operator: 'GTE',
    evaluationMode: 'DIRECT',
    limitValue: 0.99,
    limitMin: null,
    limitMax: null,
    unit: '',
    scope: 'TEST_OVERALL',
    criterionClass: 'MEASUREMENT_TOLERANCE',
    mandatory: true,
    sourcePages: '23',
    sourceSection: 'ACCEPTANCE CRITERIA',
    sourceQuote: 'Correlation coefficient r ≥0.99.',
    transcriptionSection: '§16',
    origin: 'SOURCE_DOCUMENT',
    ambiguityRefs: [],
    notes: '',
  },
  {
    code: 'HPLC-07-R-SQUARED',
    testCode: 'HPLC-07',
    parameterKey: 'R_SQUARED',
    parameterEn: 'Coefficient of Determination (R²)',
    parameterAr: 'معامل التحديد (R²)',
    descriptionEn:
      'Calculated and reported for information. It is not an acceptance criterion; the source specifies Pearson r.',
    descriptionAr: 'يُحسب ويُعرض للعلم فقط. ليس معيار قبول؛ الوثيقة تحدد معامل ارتباط بيرسون r.',
    operator: null,
    evaluationMode: 'DIRECT',
    limitValue: null,
    limitMin: null,
    limitMax: null,
    unit: '',
    scope: 'TEST_OVERALL',
    criterionClass: 'MEASUREMENT_TOLERANCE',
    mandatory: false,
    sourcePages: '23',
    sourceSection: 'EQUATIONS AND CALCULATIONS',
    sourceQuote: 'Calculate Pearson r and R²; inspect residuals and point-wise deviations.',
    transcriptionSection: '§16',
    origin: 'SOURCE_DOCUMENT',
    ambiguityRefs: [],
    notes: 'Informational parameter. No limit is defined in the source.',
  },
  {
    code: 'HPLC-08-CARRYOVER',
    testCode: 'HPLC-08',
    parameterKey: 'CARRYOVER_PCT',
    parameterEn: 'Carryover',
    parameterAr: 'الأثر المتبقي (Carryover)',
    descriptionEn:
      'Blank analyte peak area expressed as a percentage of the preceding high-concentration caffeine peak area.',
    descriptionAr:
      'مساحة قمة المادة في المحلول الفارغ معبَّراً عنها كنسبة مئوية من مساحة قمة الكافيين عالي التركيز التي تسبقها.',
    operator: 'LTE',
    evaluationMode: 'DIRECT',
    limitValue: 0.01,
    limitMin: null,
    limitMax: null,
    unit: '%',
    scope: 'TEST_OVERALL',
    criterionClass: 'MEASUREMENT_TOLERANCE',
    mandatory: true,
    sourcePages: '26',
    sourceSection: 'ACCEPTANCE CRITERIA',
    sourceQuote: '%Carryover ≤0.01%.',
    transcriptionSection: '§17',
    origin: 'SOURCE_DOCUMENT',
    ambiguityRefs: ['AMB-05', 'AMB-17'],
    notes:
      'The solution preparation (100 mg caffeine in a 10 mL volumetric flask, nominal 10,000 ppm) and the blank integration method require verification against the approved laboratory method.',
  },
  {
    code: 'HPLC-09-COMPOSITION-DEV',
    testCode: 'HPLC-09',
    parameterKey: 'COMPOSITION_DEVIATION',
    parameterEn: 'Composition Deviation (percentage points)',
    parameterAr: 'انحراف التركيب (نقاط مئوية)',
    descriptionEn:
      'Absolute difference between the actual composition calculated from detector response and the set composition. The source states "Set Value ±2.0" without defining whether the unit is percentage points or relative percent; the revised technical reconstruction interprets it as percentage points. The final rule must be confirmed by the approved SOP.',
    descriptionAr:
      'الفرق المطلق بين التركيب الفعلي المحسوب من استجابة الكاشف والتركيب المضبوط. تذكر الوثيقة "القيمة المضبوطة ±2.0" دون تحديد ما إذا كانت الوحدة نقاطاً مئوية أم نسبة مئوية نسبية؛ التفسير الفني المنقح يعتبرها نقاطاً مئوية. يجب تأكيد القاعدة النهائية بموجب طريقة التشغيل المعتمدة.',
    operator: 'LTE',
    evaluationMode: 'ABSOLUTE_DEVIATION',
    limitValue: 2.0,
    limitMin: null,
    limitMax: null,
    unit: 'percentage points',
    scope: 'EACH_SETPOINT',
    criterionClass: 'MEASUREMENT_TOLERANCE',
    mandatory: true,
    sourcePages: '29',
    sourceSection: 'ACCEPTANCE CRITERIA',
    sourceQuote:
      'Set value ±2.0. SOP must define whether this is ±2.0 percentage points or ±2.0% relative deviation. Source reconstruction assessed as percentage points.',
    transcriptionSection: '§18',
    origin: 'TECHNICAL_INTERPRETATION',
    ambiguityRefs: ['AMB-01'],
    notes:
      'Unresolved interpretation. This revision implements option A (percentage points). If the approved SOP defines option B, create a new revision with a relative percentage deviation.',
  },
];

/**
 * Acceptance criteria shipped with the application.
 *
 * Every quotation and page reference was verified verbatim against the 32-page PDF
 * supplied by the laboratory on 2026-12-04. None of the criteria is approved: the
 * source is a working template, not an approved SOP, and several limits are
 * user-specified or interpreted. They therefore start as
 * `PENDING_TECHNICAL_APPROVAL` and can only support provisional results until the
 * laboratory approves them.
 */
export const CRITERIA_SEED: AcceptanceCriterion[] = SEED_CRITERIA.map(build);
