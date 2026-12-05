import type { Language } from '@/core/config/app';
import { APP_VERSION, DB_SCHEMA_VERSION } from '@/core/config/app';
import { formatBytes, formatDate, formatDateTime } from '@/core/utils/format';
import { getTestModule } from '@/domain/calibration/engine/registry';
import { parseGraphSpec } from '@/domain/calibration/engine/graphSpec';
import { getTestDefinition } from '@/domain/calibration/testDefinitions';
import type {
  ApprovalAction,
  ApprovalRecord,
  CalculatedResult,
  CalibrationTestRecord,
  RawReading,
  SubmissionDetails,
  TechnicalReview,
} from '@/domain/calibration/types';
import { limitText } from '@/domain/criteria/limitText';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import { effectiveStatus, type ReferenceEquipment } from '@/domain/reference-equipment/types';
import {
  certificateNumber,
  reportNumber,
  type ReportData,
  type ReportKind,
} from '@/domain/reports/types';
import { pickText } from '@/domain/shared/localized';
import { valueLabel } from '@/features/calibration-data/resultFormat';
import type { DecisionTone, KeyValueRow, ReportBlock, SignatureField, TableColumn } from './blocks';

/**
 * Builds the blocks of a calibration report or of a calibration certificate from the
 * stored calibration record.
 *
 * The builder only reads: it formats stored values for display and never calculates,
 * decides or completes a missing value. The same record always produces the same
 * document.
 */

export type Translate = (key: string, options?: Record<string, unknown>) => string;

export interface DocumentInput {
  data: ReportData;
  kind: ReportKind;
  lang: Language;
  t: Translate;
  /** SHA-256 of the calibration record, or `null` when it could not be computed. */
  digest: string | null;
  /** ISO timestamp of the generation. */
  generatedAt: string;
  generatedBy: string;
  /** PNG data URL of each graph, by graph id; `null` when it could not be rendered. */
  graphImages: ReadonlyMap<string, string | null>;
  /** SVG data URL of the QR code of a certificate, or `null`. */
  qrImage: string | null;
}

/** Text shown in the running header and in the footer of every page. */
export interface DocumentMeta {
  title: string;
  number: string;
  revision: number;
  sessionLabel: string;
  /** Text of the QR code. */
  qrPayload: string;
}

const DASH = '—';

function isTechnicalReview(details: unknown): details is TechnicalReview {
  return typeof details === 'object' && details !== null && 'checklist' in details;
}

function isSubmission(details: unknown): details is SubmissionDetails {
  return typeof details === 'object' && details !== null && 'rawDataArchiveLocation' in details;
}

function decisionTone(decision: string): DecisionTone {
  switch (decision) {
    case 'OFFICIAL_PASS':
      return 'pass';
    case 'OFFICIAL_FAIL':
      return 'fail';
    case 'PROVISIONAL':
      return 'pending';
    default:
      return 'neutral';
  }
}

/** A stored number exactly as stored: raw data is never rounded for display. */
function rawText(value: unknown): string {
  if (value === null || value === undefined || value === '') return DASH;
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : DASH;
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  return String(value);
}

function criterionLimit(criterion: AcceptanceCriterion, t: Translate): string {
  if (criterion.operator === null) return t('criteria.limit.notConfigured');
  const unit = criterion.unit ? ` ${criterion.unit}` : '';
  if (criterion.operator === 'BETWEEN') {
    return `${criterion.limitMin} – ${criterion.limitMax}${unit}`;
  }
  const symbol = { LTE: '≤', GTE: '≥', LT: '<', GT: '>' }[criterion.operator];
  return `${symbol} ${criterion.limitValue}${unit}`;
}

function resultRow(result: CalculatedResult, lang: Language, t: Translate): Record<string, string> {
  return {
    parameter: result.scopeLabel
      ? `${pickText(result.label, lang)} · ${pickText(result.scopeLabel, lang)}`
      : pickText(result.label, lang),
    value: result.textValue ?? valueLabel(result.value, result.unit, lang),
    formula: result.formula || DASH,
    limit: limitText(result.criterionSnapshot, lang),
    evaluation: t(`results.outcome.${result.outcome}`),
    note: result.note ? pickText(result.note, lang) : '',
  };
}

const RESULT_COLUMNS = (t: Translate): TableColumn[] => [
  { key: 'parameter', label: t('results.columns.parameter'), width: '34%' },
  { key: 'value', label: t('results.columns.value'), width: '16%', ltr: true, align: 'end' },
  { key: 'formula', label: t('reports.document.columns.formula'), width: '20%', ltr: true },
  { key: 'limit', label: t('results.columns.limit'), width: '16%', ltr: true, align: 'end' },
  { key: 'evaluation', label: t('results.columns.outcome'), width: '14%' },
];

const RESULT_CATEGORIES = ['MEASUREMENT', 'STATISTIC', 'REGRESSION', 'RESIDUAL'] as const;

/**
 * Results shown on a certificate: every value that was evaluated against an
 * acceptance limit, for each reading, setpoint or for the whole test. These are the
 * values the individual decisions were taken from. Results without a limit are
 * reported in the calibration report only.
 */
function certificateResults(results: readonly CalculatedResult[]): CalculatedResult[] {
  return results.filter((result) => result.criterionSnapshot !== null);
}

function equipmentRow(
  equipment: ReferenceEquipment,
  onDate: string,
  t: Translate,
): Record<string, string> {
  return {
    name: equipment.name,
    category: t(`referenceEquipment.categories.${equipment.category}`),
    serialNumber: equipment.serialNumber || DASH,
    certificateNumber: equipment.certificateNumber || DASH,
    calibratedBy: equipment.calibratedBy || DASH,
    calibrationDate: formatDate(equipment.calibrationDate),
    expiryDate: formatDate(equipment.expiryDate),
    status: t(`referenceEquipment.status.${effectiveStatus(equipment, onDate)}`),
  };
}

function inputRows(
  test: CalibrationTestRecord,
  lang: Language,
  t: Translate,
): Record<string, string>[] {
  const definition = getTestModule(test.testCode).input;
  return definition.fields.map((field) => {
    const value = test.inputs[field.key];
    let text: string;
    if (value === null || value === undefined || value === '') {
      text = DASH;
    } else if (typeof value === 'boolean') {
      text = value ? t('common.yes') : t('common.no');
    } else if (field.options) {
      const option = field.options.find((item) => item.value === String(value));
      text = option ? pickText(option.label, lang) : String(value);
    } else {
      text = rawText(value);
    }
    return { field: pickText(field.label, lang), value: text };
  });
}

function readingColumns(test: CalibrationTestRecord, lang: Language): TableColumn[] {
  const definition = getTestModule(test.testCode).input;
  return [
    { key: '__row', label: '#', width: '9%' },
    ...definition.columns.map((column) => ({
      key: column.key,
      label: `${pickText(column.label, lang)}${column.unit ? ` (${column.unit})` : ''}`,
      ltr: true,
      align: 'end' as const,
    })),
  ];
}

function readingRows(
  test: CalibrationTestRecord,
  readings: readonly RawReading[],
  lang: Language,
): Record<string, string>[] {
  const definition = getTestModule(test.testCode).input;
  const rowsByKey = new Map(definition.rows.map((row) => [row.rowKey, row]));
  return readings
    .filter((reading) => reading.testRecordId === test.id)
    .map((reading) => {
      const row = rowsByKey.get(reading.rowKey);
      const cells: Record<string, string> = {
        __row: row ? pickText(row.label, lang) : reading.rowKey,
      };
      for (const column of definition.columns) {
        const display = row?.display?.[column.key];
        cells[column.key] = display ? pickText(display, lang) : rawText(reading.values[column.key]);
      }
      return cells;
    });
}

export function documentMeta(input: DocumentInput): DocumentMeta {
  const { data, kind, t } = input;
  const number =
    kind === 'CERTIFICATE' ? certificateNumber(data.session) : reportNumber(data.session);
  return {
    title:
      kind === 'CERTIFICATE'
        ? t('reports.document.certificateTitle')
        : t('reports.document.reportTitle'),
    number,
    revision: data.session.revision,
    sessionLabel: data.session.calibrationId,
    qrPayload: [
      'SBDMA',
      number,
      data.session.calibrationId,
      `R${data.session.revision}`,
      input.digest ? input.digest.slice(0, 16) : 'no-digest',
    ].join('|'),
  };
}

/** Builds the blocks of the document. */
export function buildDocument(input: DocumentInput): ReportBlock[] {
  const { data, kind, lang, t } = input;
  const { session, device, method } = data;
  const meta = documentMeta(input);
  const blocks: ReportBlock[] = [];
  let counter = 0;
  const id = (name: string): string => `${name}-${counter++}`;

  const heading = (text: string, level: 1 | 2 | 3): void => {
    blocks.push({ id: id('heading'), type: 'heading', text, level });
  };
  const paragraph = (text: string, tone: 'normal' | 'muted' | 'notice' = 'normal'): void => {
    if (text.trim().length === 0) return;
    blocks.push({ id: id('paragraph'), type: 'paragraph', text, tone });
  };
  const keyValues = (rows: KeyValueRow[]): void => {
    blocks.push({ id: id('keyValues'), type: 'keyValues', rows });
  };
  const table = (
    caption: string | undefined,
    columns: TableColumn[],
    rows: Record<string, string>[],
  ): void => {
    blocks.push({ id: id('table'), type: 'table', caption, columns, rows });
  };
  const latest = (action: ApprovalAction): ApprovalRecord | undefined =>
    data.approvalRecords.filter((record) => record.action === action).at(-1);

  const submissionRecord = latest('RESUBMIT') ?? latest('SUBMIT');
  const reviewRecord = latest('REVIEW');
  const decisionRecord = latest('APPROVE') ?? latest('REJECT') ?? latest('REQUEST_CORRECTION');
  const submission =
    submissionRecord && isSubmission(submissionRecord.details) ? submissionRecord.details : null;
  const review =
    reviewRecord && isTechnicalReview(reviewRecord.details) ? reviewRecord.details : null;

  // ---- Title ---------------------------------------------------------------
  blocks.push({ id: id('letterhead'), type: 'letterhead' });
  blocks.push({
    id: id('title'),
    type: 'title',
    text: meta.title,
    subtitle: `${meta.number} · ${t('reports.document.revision', { revision: session.revision })}`,
  });

  // ---- Notices -------------------------------------------------------------
  if (session.status === 'SUPERSEDED') {
    paragraph(t('reports.document.notices.superseded'), 'notice');
  }
  if (session.status === 'REJECTED') {
    paragraph(t('reports.document.notices.rejected'), 'notice');
  }
  if (session.officialDecision === 'PROVISIONAL' || session.officialDecision === 'NONE') {
    paragraph(t('reports.document.notices.provisional'), 'notice');
  }

  // ---- Identification ------------------------------------------------------
  heading(t('reports.document.sections.identification'), 1);
  keyValues([
    { label: t('reports.document.fields.session'), value: session.calibrationId, ltr: true },
    { label: t('common.revision'), value: String(session.revision), ltr: true },
    { label: t('sessions.fields.status'), value: t(`sessions.status.${session.status}`) },
    { label: t('sessions.fields.instrument'), value: device?.name ?? DASH, ltr: true },
    {
      label: t('devices.fields.instrumentType'),
      value: device?.instrumentType || DASH,
      ltr: true,
    },
    { label: t('devices.fields.manufacturer'), value: device?.manufacturer || DASH, ltr: true },
    { label: t('devices.fields.model'), value: device?.model || DASH, ltr: true },
    {
      label: t('devices.fields.serialNumber'),
      value: device?.serialNumber || DASH,
      ltr: true,
    },
    { label: t('devices.fields.idNumber'), value: device?.idNumber || DASH, ltr: true },
    { label: t('devices.fields.sopNumber'), value: session.sopReference || DASH, ltr: true },
    { label: t('sessions.fields.date'), value: formatDate(session.calibrationDate), ltr: true },
    { label: t('sessions.fields.operator'), value: session.operatorName || DASH },
    {
      label: t('sessions.fields.method'),
      value: method
        ? `${method.code} · ${lang === 'ar' && method.titleAr ? method.titleAr : method.title}`
        : `${session.methodCode} · ${session.methodVersion}`,
      ltr: true,
    },
    {
      label: t('reports.document.fields.methodVersion'),
      value: method
        ? `${method.version} · ${t(`methods.status.${method.status}`)}`
        : session.methodVersion,
      ltr: true,
    },
    {
      label: t('sessions.detail.temperature'),
      value:
        session.environmental.temperatureC === null
          ? DASH
          : `${session.environmental.temperatureC} °C`,
      ltr: true,
    },
    {
      label: t('sessions.detail.humidity'),
      value:
        session.environmental.relativeHumidityPct === null
          ? DASH
          : `${session.environmental.relativeHumidityPct} %`,
      ltr: true,
    },
    {
      label: t('sessions.detail.pressure'),
      value:
        session.environmental.ambientPressureHpa === null
          ? DASH
          : `${session.environmental.ambientPressureHpa} hPa`,
      ltr: true,
    },
    { label: t('common.notes'), value: session.environmental.notes || DASH },
    {
      label: t('devices.details.nextDue'),
      value: device?.nextCalibrationDueDate
        ? formatDate(device.nextCalibrationDueDate)
        : t('reports.document.notices.dueNotConfigured'),
      ltr: Boolean(device?.nextCalibrationDueDate),
    },
  ]);

  if (data.referenceEquipment.length === 0) {
    paragraph(t('reports.document.notices.noReferenceEquipment'), 'muted');
  } else {
    table(
      t('reports.document.tables.equipment'),
      [
        { key: 'name', label: t('referenceEquipment.fields.name') },
        { key: 'category', label: t('referenceEquipment.fields.category') },
        { key: 'serialNumber', label: t('referenceEquipment.fields.serialNumber'), ltr: true },
        {
          key: 'certificateNumber',
          label: t('referenceEquipment.fields.certificateNumber'),
          ltr: true,
        },
        { key: 'calibratedBy', label: t('referenceEquipment.fields.calibratedBy') },
        {
          key: 'calibrationDate',
          label: t('referenceEquipment.fields.calibrationDate'),
          ltr: true,
        },
        { key: 'expiryDate', label: t('referenceEquipment.fields.expiryDate'), ltr: true },
        { key: 'status', label: t('common.status') },
      ],
      data.referenceEquipment.map((item) => equipmentRow(item, session.calibrationDate, t)),
    );
  }

  // ---- Overall result ------------------------------------------------------
  heading(t('reports.document.sections.overall'), 1);
  blocks.push({
    id: id('decision'),
    type: 'decision',
    label: t('approval.officialDecision.label'),
    value: t(`approval.officialDecision.${session.officialDecision}`),
    tone: decisionTone(session.officialDecision),
    note: `${t('results.overall')}: ${t(`sessions.overallStatus.${session.overallStatus}`)}`,
  });
  for (const reason of session.overallReasons) {
    paragraph(`• ${pickText(reason, lang)}`);
  }

  table(
    t('reports.document.sections.summary'),
    [
      { key: 'code', label: t('common.test'), width: '12%', ltr: true },
      { key: 'name', label: t('common.name') },
      { key: 'decision', label: t('decision.title'), width: '16%' },
      { key: 'status', label: t('common.status'), width: '14%' },
      { key: 'executedBy', label: t('reports.document.fields.executedBy'), width: '18%' },
      {
        key: 'executedAt',
        label: t('reports.document.fields.executedAt'),
        width: '16%',
        ltr: true,
      },
    ],
    data.tests.map((test) => ({
      code: test.testCode,
      name: pickText(getTestDefinition(test.testCode).name, lang),
      decision: t(`decision.${test.decision}`),
      status: t(`sessions.testStatus.${test.status}`),
      executedBy: test.executedByName ?? DASH,
      executedAt: formatDateTime(test.executedAt),
    })),
  );

  // ---- Tests ---------------------------------------------------------------
  blocks.push({ id: id('pageBreak'), type: 'pageBreak' });
  heading(t('reports.document.sections.tests'), 1);
  for (const test of data.tests) {
    const definition = getTestDefinition(test.testCode);
    heading(`${test.testCode} · ${pickText(definition.name, lang)}`, 2);
    const calculated = test.status === 'CALCULATED' || test.status === 'REVIEWED';
    if (!calculated) {
      paragraph(t('reports.document.notices.notCalculated'), 'notice');
      continue;
    }

    keyValues([
      { label: t('decision.title'), value: t(`decision.${test.decision}`) },
      { label: t('reports.document.fields.outcome'), value: t(`results.outcome.${test.outcome}`) },
      { label: t('reports.document.fields.executedBy'), value: test.executedByName ?? DASH },
      {
        label: t('reports.document.fields.executedAt'),
        value: formatDateTime(test.executedAt),
        ltr: true,
      },
      { label: t('results.engineVersion'), value: test.engineVersion ?? DASH, ltr: true },
      { label: t('results.formulaVersion'), value: test.formulaVersion ?? DASH, ltr: true },
      { label: t('results.inputSchemaVersion'), value: test.inputSchemaVersion, ltr: true },
      { label: t('dataEntry.remarks'), value: test.remarks || DASH },
    ]);
    for (const reason of test.reasons) {
      paragraph(`• ${pickText(reason, lang)}`);
    }
    const reviewNote = review?.testNotes[test.testCode];
    if (reviewNote) {
      paragraph(`${t('approval.review.testNotes')}: ${reviewNote}`, 'muted');
    }

    const inputs = inputRows(test, lang, t);
    if (inputs.length > 0) {
      table(
        t('reports.document.tables.inputs'),
        [
          { key: 'field', label: t('common.parameter'), width: '45%' },
          { key: 'value', label: t('results.columns.value') },
        ],
        inputs,
      );
    }

    const readings = data.readings.filter((reading) => reading.testRecordId === test.id);
    if (kind === 'REPORT') {
      if (readings.length > 0) {
        table(
          t('reports.document.tables.readings'),
          readingColumns(test, lang),
          readingRows(test, readings, lang),
        );
      }
    } else {
      keyValues([
        {
          label: t('reports.document.fields.readings'),
          value: String(readings.length),
          ltr: true,
        },
        { label: t('approval.history.archive'), value: session.rawDataArchiveLocation || DASH },
      ]);
    }

    const testResults = data.results
      .filter((result) => result.testRecordId === test.id)
      .sort((a, b) => a.id.localeCompare(b.id));
    if (kind === 'REPORT') {
      for (const category of RESULT_CATEGORIES) {
        const rows = testResults
          .filter((result) => result.category === category)
          .map((result) => resultRow(result, lang, t));
        if (rows.length > 0) {
          table(t(`reports.document.categories.${category}`), RESULT_COLUMNS(t), rows);
        }
      }
    } else {
      const rows = certificateResults(testResults).map((result) => resultRow(result, lang, t));
      if (rows.length > 0) {
        table(t('reports.document.tables.results'), RESULT_COLUMNS(t), rows);
      }
    }

    const criteria = data.criteria.filter((criterion) => criterion.testCode === test.testCode);
    if (criteria.length > 0) {
      table(
        t('reports.document.tables.criteria'),
        [
          { key: 'code', label: t('common.code'), width: '18%', ltr: true },
          { key: 'revision', label: t('common.revision'), width: '6%', ltr: true, align: 'end' },
          { key: 'parameter', label: t('common.parameter'), width: '18%' },
          { key: 'limit', label: t('common.limit'), width: '12%', ltr: true, align: 'end' },
          { key: 'scope', label: t('common.scope'), width: '10%' },
          { key: 'mandatory', label: t('results.mandatory'), width: '8%' },
          { key: 'source', label: t('common.source'), width: '14%' },
          { key: 'approval', label: t('common.approval'), width: '14%' },
        ],
        criteria.map((criterion) => ({
          code: criterion.code,
          revision: String(criterion.revision),
          parameter: pickText(criterion.parameter, lang),
          limit: criterionLimit(criterion, t),
          scope: t(`criteria.scope.${criterion.scope}`),
          mandatory: criterion.mandatory ? t('common.yes') : t('common.no'),
          source: `${criterion.sourceDocumentCode} · ${t('criteria.pagesValue', { pages: criterion.sourcePages })}`,
          approval: t(`criteria.status.${criterion.approvalStatus}`),
        })),
      );
    }

    for (const graph of data.graphs.filter((item) => item.testRecordId === test.id)) {
      const spec = parseGraphSpec(graph.spec);
      blocks.push({
        id: id('graph'),
        type: 'image',
        src: input.graphImages.get(graph.id) ?? null,
        alt: pickText(graph.title, lang),
        caption: pickText(graph.title, lang),
        notes: spec ? spec.notes.map((note) => pickText(note, lang)) : [],
        heightMm: 58,
      });
    }
  }

  // ---- Submission ----------------------------------------------------------
  blocks.push({ id: id('pageBreak'), type: 'pageBreak' });
  heading(t('reports.document.sections.submission'), 1);
  keyValues([
    {
      label: t('approval.submit.technicalRemarks'),
      value: submission?.technicalRemarks ?? (session.technicalRemarks || DASH),
    },
    {
      label: t('approval.submit.deviations'),
      value: submission?.deviations ?? (session.deviations || DASH),
    },
    {
      label: t('approval.submit.rawDataArchiveLocation'),
      value: submission?.rawDataArchiveLocation ?? (session.rawDataArchiveLocation || DASH),
    },
    {
      label: t('approval.submit.attachmentReferences'),
      value: submission?.attachmentReferences ?? (session.attachmentReferences || DASH),
    },
    { label: t('common.createdBy'), value: submissionRecord?.actorName ?? DASH },
    { label: t('common.createdAt'), value: formatDateTime(submissionRecord?.timestamp), ltr: true },
  ]);

  // ---- Technical review ----------------------------------------------------
  heading(t('reports.document.sections.review'), 1);
  if (!review || !reviewRecord) {
    paragraph(t('approval.history.empty'), 'muted');
  } else {
    keyValues([
      { label: t('approval.review.reviewedBy'), value: reviewRecord.actorName },
      {
        label: t('approval.review.reviewedAt'),
        value: formatDateTime(reviewRecord.timestamp),
        ltr: true,
      },
      ...(['rawData', 'calculations', 'graphs', 'criteria', 'attachments'] as const).map(
        (item): KeyValueRow => ({
          label: t(`approval.review.checklist.${item}`),
          value: review.checklist[item] ? t('common.yes') : t('common.no'),
        }),
      ),
      { label: t('approval.review.overallAssessment'), value: review.overallAssessment },
      { label: t('approval.review.openDeviations'), value: review.openDeviations || DASH },
    ]);
  }

  // ---- Decision ------------------------------------------------------------
  heading(t('reports.document.sections.decision'), 1);
  if (!decisionRecord) {
    paragraph(t('approval.history.empty'), 'muted');
  } else {
    keyValues([
      { label: t('decision.title'), value: t(`approval.actions.${decisionRecord.action}`) },
      { label: t('common.approvedBy'), value: decisionRecord.actorName },
      {
        label: t('common.approvalDate'),
        value: formatDateTime(decisionRecord.timestamp),
        ltr: true,
      },
      { label: t('common.reason'), value: decisionRecord.reason || DASH },
    ]);
  }

  // ---- Approval history ----------------------------------------------------
  heading(t('reports.document.sections.history'), 1);
  if (data.approvalRecords.length === 0) {
    paragraph(t('approval.history.empty'), 'muted');
  } else {
    table(
      undefined,
      [
        { key: 'timestamp', label: t('audit.columns.timestamp'), width: '18%', ltr: true },
        { key: 'action', label: t('audit.columns.action'), width: '16%' },
        { key: 'actor', label: t('audit.columns.user'), width: '20%' },
        { key: 'role', label: t('common.role'), width: '14%' },
        { key: 'revision', label: t('common.revision'), width: '8%', ltr: true, align: 'end' },
        { key: 'reason', label: t('common.reason'), width: '24%' },
      ],
      data.approvalRecords.map((record) => ({
        timestamp: formatDateTime(record.timestamp),
        action: t(`approval.actions.${record.action}`),
        actor: record.actorName,
        role: t(`roles.${record.actorRole}`),
        revision: String(record.sessionRevision),
        reason: record.reason || DASH,
      })),
    );
  }

  // ---- Attachments ---------------------------------------------------------
  if (data.attachments.length > 0) {
    heading(t('reports.document.sections.attachments'), 1);
    table(
      t('reports.document.tables.attachments'),
      [
        { key: 'fileName', label: t('common.file'), width: '40%', ltr: true },
        {
          key: 'size',
          label: t('reports.document.columns.size'),
          width: '20%',
          ltr: true,
          align: 'end',
        },
        { key: 'hash', label: t('reports.document.columns.hash'), width: '40%', ltr: true },
      ],
      data.attachments.map((attachment) => ({
        fileName: attachment.fileName,
        size: formatBytes(attachment.sizeBytes, lang),
        hash: attachment.sha256 ?? DASH,
      })),
    );
  }

  // ---- Document control ----------------------------------------------------
  heading(t('reports.document.sections.control'), 1);
  keyValues([
    { label: t('reports.document.fields.number'), value: meta.number, ltr: true },
    { label: t('common.revision'), value: String(session.revision), ltr: true },
    {
      label: t('reports.document.fields.generatedAt'),
      value: formatDateTime(input.generatedAt),
      ltr: true,
    },
    { label: t('reports.document.fields.generatedBy'), value: input.generatedBy },
    { label: t('common.version'), value: APP_VERSION, ltr: true },
    { label: t('settings.storage.schemaVersion'), value: String(DB_SCHEMA_VERSION), ltr: true },
    { label: t('reports.document.fields.digest'), value: input.digest ?? DASH, ltr: true },
  ]);
  paragraph(t('reports.document.notices.signature'), 'muted');

  if (kind === 'CERTIFICATE') {
    blocks.push({
      id: id('qr'),
      type: 'image',
      src: input.qrImage,
      alt: t('reports.document.columns.qr'),
      caption: t('reports.document.notices.qr'),
      heightMm: 34,
    });
  }

  // ---- Signatures ----------------------------------------------------------
  blocks.push({ id: id('pageBreak'), type: 'pageBreak' });
  heading(t('reports.document.sections.signatures'), 1);
  const signatures: SignatureField[] = [
    {
      label: t('reports.document.signatures.executedBy'),
      name: session.operatorName || DASH,
      date: formatDate(session.calibrationDate),
    },
    {
      label: t('reports.document.signatures.reviewedBy'),
      name: session.reviewedByName ?? DASH,
      date: formatDateTime(session.reviewedAt),
    },
    {
      label: t('reports.document.signatures.approvedBy'),
      name: session.approvedByName ?? DASH,
      date: formatDateTime(session.approvedAt),
    },
  ];
  blocks.push({ id: id('signatures'), type: 'signatures', fields: signatures });

  return blocks;
}
