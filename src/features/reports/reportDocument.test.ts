import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import i18n from '@/core/i18n';
import { formatDate } from '@/core/utils/format';
import { db } from '@/core/db/database';
import { TEST_CODES } from '@/domain/calibration/testDefinitions';
import { reportRepository } from '@/domain/reports/reportRepository';
import { recordDigest } from '@/domain/reports/reportService';
import { certificateNumber, reportNumber, type ReportData } from '@/domain/reports/types';
import { valueLabel } from '@/features/calibration-data/resultFormat';
import { resetDatabase } from '@/test/database';
import { TEST_REVIEW, TEST_SUBMISSION, createApprovedSession } from '@/test/session';
import type { ReportBlock } from './blocks';
import { buildDocument, documentMeta, type DocumentInput, type Translate } from './reportDocument';

/**
 * Content of the calibration report and of the calibration certificate.
 *
 * The document is built from an approved calibration created by the services. The
 * tests check that every required item is present, that every value comes from the
 * stored record, and that the certificate and the report differ where they must.
 */

const t: Translate = (key, options) => i18n.t(key, options) as string;

let data: ReportData;
let digest: string | null;
let sessionId = '';

function input(kind: 'REPORT' | 'CERTIFICATE'): DocumentInput {
  return {
    data,
    kind,
    lang: 'en',
    t,
    digest,
    generatedAt: '2026-12-04T10:00:00.000Z',
    generatedBy: 'Test Manager',
    graphImages: new Map(),
    qrImage: kind === 'CERTIFICATE' ? 'data:image/svg+xml;charset=utf-8,qr' : null,
  };
}

function texts(blocks: readonly ReportBlock[]): string[] {
  const parts: string[] = [];
  const push = (value: string | null | undefined): void => {
    if (value) parts.push(value);
  };
  for (const block of blocks) {
    switch (block.type) {
      case 'title':
        push(block.text);
        push(block.subtitle);
        break;
      case 'heading':
      case 'paragraph':
        push(block.text);
        break;
      case 'decision':
        push(block.label);
        push(block.value);
        push(block.note);
        break;
      case 'keyValues':
        for (const row of block.rows) {
          push(row.label);
          push(row.value);
        }
        break;
      case 'table':
        push(block.caption);
        for (const row of block.rows) for (const value of Object.values(row)) push(value);
        break;
      case 'image':
        push(block.alt);
        push(block.caption);
        for (const note of block.notes ?? []) push(note);
        break;
      case 'signatures':
        for (const field of block.fields) {
          push(field.label);
          push(field.name);
          push(field.date);
        }
        break;
      default:
        break;
    }
  }
  return parts;
}

function keyValue(blocks: readonly ReportBlock[], label: string): string | undefined {
  for (const block of blocks) {
    if (block.type !== 'keyValues') continue;
    const row = block.rows.find((item) => item.label === label);
    if (row) return row.value;
  }
  return undefined;
}

describe('calibration document', () => {
  beforeAll(async () => {
    await resetDatabase();
    const created = await createApprovedSession();
    sessionId = created.sessionId;
    data = await reportRepository.load(sessionId);
    digest = await recordDigest(data);
  });

  afterAll(() => {
    db.close();
  });

  it('derives the document number from the session', () => {
    const meta = documentMeta(input('CERTIFICATE'));
    expect(meta.number).toBe(certificateNumber(data.session));
    expect(meta.number).toBe(`CERT-${data.session.calibrationId}`);
    expect(meta.title).toBe('CALIBRATION CERTIFICATE');
    expect(documentMeta(input('REPORT')).number).toBe(reportNumber(data.session));
    expect(meta.qrPayload).toContain(meta.number);
    expect(meta.qrPayload).toContain(data.session.calibrationId);
    expect(meta.qrPayload).not.toMatch(/https?:/);
  });

  it('contains the thirty required items of a certificate', () => {
    const blocks = buildDocument(input('CERTIFICATE'));
    const all = texts(blocks).join('\n');
    const has = (value: string | undefined | null): boolean =>
      typeof value === 'string' && value.length > 0 && all.includes(value);
    const testHeadings = blocks.filter(
      (block) => block.type === 'heading' && /^HPLC-0\d · /.test(block.text),
    );
    const images = blocks.filter((block) => block.type === 'image');
    const signatures = blocks.find((block) => block.type === 'signatures');
    const criteriaTables = blocks.filter(
      (block) => block.type === 'table' && block.caption === 'Acceptance criteria applied',
    );
    const resultTables = blocks.filter(
      (block) => block.type === 'table' && block.caption === 'Calculated results',
    );
    const evaluated = data.results.filter((result) => result.criterionSnapshot !== null);
    const formula = evaluated.find((result) => result.formula.length > 0)?.formula;
    const statistics = data.results.filter(
      (result) => result.category === 'STATISTIC' && result.criterionSnapshot !== null,
    );
    const certificateValues = resultTables.flatMap((table) =>
      table.type === 'table' ? table.rows.map((row) => row.value) : [],
    );
    const readingCounts = blocks
      .filter((block) => block.type === 'keyValues')
      .flatMap((block) => (block.type === 'keyValues' ? block.rows : []))
      .filter((row) => row.label === 'Raw readings recorded')
      .map((row) => Number(row.value));

    const checks: Record<string, boolean> = {
      '1 organization header': blocks[0]?.type === 'letterhead',
      '2 laboratory identification': blocks[0]?.type === 'letterhead',
      '3 certificate number': has(certificateNumber(data.session)),
      '4 session ID': has(data.session.calibrationId),
      '5 instrument information': has(data.device?.name) && has(data.device?.instrumentType),
      '6 manufacturer': has(data.device?.manufacturer),
      '7 model': keyValue(blocks, 'Model') !== undefined,
      '8 serial number': keyValue(blocks, 'Serial number') !== undefined,
      '9 instrument ID': keyValue(blocks, 'Instrument ID') !== undefined,
      '10 SOP number': has(data.session.sopReference),
      '11 calibration date': has(formatDate(data.session.calibrationDate)),
      '12 operator': has(data.session.operatorName),
      '13 reference equipment': has('No reference equipment is recorded for this calibration.'),
      '14 environmental conditions': has('22.4 °C') && has('48 %') && has('1008 hPa'),
      '15 calibration method': has(data.session.methodCode),
      '16 nine test results':
        testHeadings.length === 9 &&
        resultTables.length === 9 &&
        resultTables.every((table) => table.type === 'table' && table.rows.length > 0),
      '17 raw data summary':
        readingCounts.length === 9 &&
        readingCounts.reduce((sum, value) => sum + value, 0) === data.readings.length &&
        has(data.session.rawDataArchiveLocation),
      '18 mathematical calculations': has(formula),
      '19 acceptance criteria':
        criteriaTables.length === 9 &&
        criteriaTables.every((table) => table.type === 'table' && table.rows.length > 0),
      '20 statistical analysis':
        statistics.length > 0 &&
        statistics.some((result) =>
          certificateValues.includes(valueLabel(result.value, result.unit, 'en')),
        ),
      '21 calibration graphs':
        images.filter((image) => image.type === 'image' && image.heightMm > 40).length ===
        data.graphs.length,
      '22 individual decisions': TEST_CODES.every((code) => has(code)),
      '23 overall decision': has('Official PASS'),
      '24 technical remarks': has(TEST_SUBMISSION.technicalRemarks),
      '25 deviations': all.includes('Deviations'),
      '26 reviewer information':
        has(data.session.reviewedByName) && has(TEST_REVIEW.overallAssessment),
      '27 manager approval': has(data.session.approvedByName) && has(t('common.approvalDate')),
      '28 document revision': has('Rev. 1'),
      '29 QR code': has('QR code: document number'),
      '30 signature fields':
        signatures !== undefined &&
        signatures.type === 'signatures' &&
        signatures.fields.length === 3 &&
        signatures.fields[0]?.name === data.session.operatorName &&
        signatures.fields[1]?.name === data.session.reviewedByName &&
        signatures.fields[2]?.name === data.session.approvedByName,
    };

    expect(
      Object.entries(checks)
        .filter(([, ok]) => !ok)
        .map(([name]) => name),
    ).toEqual([]);
  });

  it('copies identification values from the record and never fills a missing one', () => {
    const blocks = buildDocument(input('CERTIFICATE'));
    expect(keyValue(blocks, 'Manufacturer')).toBe('PerkinElmer');
    expect(keyValue(blocks, 'SOP number')).toBe('SOP-HPLC-01');
    expect(keyValue(blocks, t('sessions.detail.temperature'))).toBe('22.4 °C');
    // The test instrument has no model, serial number or instrument ID.
    expect(keyValue(blocks, 'Model')).toBe('—');
    expect(keyValue(blocks, 'Serial number')).toBe('—');
    expect(keyValue(blocks, 'Instrument ID')).toBe('—');
    // The next calibration due date is not configured (AMB-21).
    expect(keyValue(blocks, 'Next calibration due')).toBe('Not configured');
  });

  it('prints the record digest and the generation data in the document control section', () => {
    const blocks = buildDocument(input('CERTIFICATE'));
    expect(keyValue(blocks, 'Record digest (SHA-256)')).toBe(digest);
    expect(keyValue(blocks, 'Generated by')).toBe('Test Manager');
    expect(keyValue(blocks, 'Document number')).toBe(certificateNumber(data.session));
  });

  it('lists the approval history exactly as recorded', () => {
    const blocks = buildDocument(input('CERTIFICATE'));
    const history = blocks.find(
      (block) => block.type === 'table' && block.columns.some((column) => column.key === 'action'),
    );
    expect(history?.type).toBe('table');
    if (history?.type !== 'table') return;
    expect(history.rows).toHaveLength(data.approvalRecords.length);
    expect(history.rows.map((row) => row.action)).toEqual(
      data.approvalRecords.map((record) => t(`approval.actions.${record.action}`)),
    );
  });

  it('shows a graph as a titled placeholder when no image could be rendered', () => {
    const blocks = buildDocument(input('CERTIFICATE'));
    const images = blocks.filter((block) => block.type === 'image');
    const first = images[0];
    expect(first?.type).toBe('image');
    if (first?.type !== 'image') return;
    expect(first.src).toBeNull();
    expect(data.graphs.some((graph) => graph.title.en === first.alt)).toBe(true);
    // Every stored graph is represented once.
    expect(images.filter((image) => image.type === 'image' && image.heightMm > 40)).toHaveLength(
      data.graphs.length,
    );
  });

  it('keeps the raw readings in the report and only summarises them in the certificate', () => {
    const report = buildDocument(input('REPORT'));
    const certificate = buildDocument(input('CERTIFICATE'));
    const readingsCaption = t('reports.document.tables.readings');
    const count = (blocks: ReportBlock[]): number =>
      blocks.filter((block) => block.type === 'table' && block.caption === readingsCaption).length;
    expect(count(report)).toBe(9);
    expect(count(certificate)).toBe(0);
    expect(texts(certificate).join('\n')).not.toContain('Raw readings\n');
  });

  it('has no QR code in a report', () => {
    const report = buildDocument(input('REPORT'));
    expect(report.some((block) => block.type === 'image' && block.heightMm === 34)).toBe(false);
    expect(texts(report).join('\n')).not.toContain('QR code: document number');
  });

  it('states that a local approval is not a legally binding signature', () => {
    const blocks = buildDocument(input('CERTIFICATE'));
    expect(texts(blocks).join('\n')).toContain('not a legally binding electronic signature');
  });

  it('builds the same document from the same record', () => {
    expect(buildDocument(input('CERTIFICATE'))).toEqual(buildDocument(input('CERTIFICATE')));
  });
});
