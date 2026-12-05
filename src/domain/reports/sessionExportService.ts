import { nowIso } from '@/core/services/clock';
import { approvalRepository } from '@/domain/calibration/approvalRepository';
import { resultsRepository } from '@/domain/calibration/resultsRepository';
import { sessionsRepository } from '@/domain/calibration/sessionsRepository';
import { limitText } from '@/domain/criteria/limitText';
import type { ActorContext } from '@/domain/identity/types';
import { NotFoundError } from '@/domain/shared/errors';
import { requirePermission } from '@/domain/shared/requirePermission';
import { pickText } from '@/domain/shared/localized';
import type { EntityId } from '@/domain/shared/types';

/**
 * Exports of the data of one calibration session (master prompt, section 25).
 *
 * The files are plain CSV or JSON for use outside the application. They are not
 * backups: a backup is the complete database with its integrity hash and is produced
 * by `backupService`.
 */

export interface SessionExport {
  fileName: string;
  mimeType: string;
  content: string;
}

const BOM = '\uFEFF';

/**
 * One CSV cell.
 *
 * Numbers are written exactly as stored (no rounding). A text that starts with a
 * character a spreadsheet would treat as a formula is prefixed with an apostrophe, so
 * an exported remark can never become a formula when the file is opened.
 */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function csvRow(cells: readonly unknown[]): string {
  return cells.map(csvCell).join(',');
}

function json(value: unknown): string {
  return value === null || value === undefined ? '' : JSON.stringify(value);
}

async function requireSession(sessionId: EntityId) {
  const session = await sessionsRepository.getById(sessionId);
  if (!session) throw new NotFoundError(`Calibration session not found: ${sessionId}`);
  return session;
}

export const sessionExportService = {
  /** Raw readings of the nine tests: one row per reading, one column per field. */
  async readingsCsv(sessionId: EntityId, actor: ActorContext): Promise<SessionExport> {
    requirePermission(actor, 'report:generate');
    const session = await requireSession(sessionId);
    const tests = await sessionsRepository.listTests(sessionId);
    const readings = await resultsRepository.listSessionReadings(sessionId);

    const valueKeys: string[] = [];
    for (const reading of readings) {
      for (const key of Object.keys(reading.values)) {
        if (!valueKeys.includes(key)) valueKeys.push(key);
      }
    }
    const header = ['calibrationId', 'testCode', 'rowKey', 'sequence', ...valueKeys, 'revision'];
    const lines = [csvRow(header)];
    for (const test of tests) {
      for (const reading of readings.filter((item) => item.testRecordId === test.id)) {
        lines.push(
          csvRow([
            session.calibrationId,
            test.testCode,
            reading.rowKey,
            reading.sequence,
            ...valueKeys.map((key) => reading.values[key] ?? null),
            reading.revision,
          ]),
        );
      }
    }
    return {
      fileName: `${session.calibrationId}-raw-readings.csv`,
      mimeType: 'text/csv;charset=utf-8',
      content: BOM + lines.join('\r\n'),
    };
  },

  /** Every calculated value with its unit, formula, criterion snapshot and outcome. */
  async resultsCsv(sessionId: EntityId, actor: ActorContext): Promise<SessionExport> {
    requirePermission(actor, 'report:generate');
    const session = await requireSession(sessionId);
    const tests = await sessionsRepository.listTests(sessionId);
    const results = await resultsRepository.listSessionResults(sessionId);

    const header = [
      'calibrationId',
      'testCode',
      'parameterKey',
      'labelEn',
      'labelAr',
      'category',
      'scopeKey',
      'value',
      'textValue',
      'unit',
      'formula',
      'formulaVersion',
      'criterionCode',
      'criterionRevision',
      'limit',
      'evaluatedValue',
      'outcome',
      'noteEn',
      'noteAr',
      'methodCode',
      'methodVersion',
      'engineVersion',
      'calculatedAt',
    ];
    const lines = [csvRow(header)];
    for (const test of tests) {
      for (const result of results.filter((item) => item.testRecordId === test.id)) {
        const snapshot = result.criterionSnapshot;
        lines.push(
          csvRow([
            session.calibrationId,
            test.testCode,
            result.parameterKey,
            result.label.en,
            result.label.ar,
            result.category,
            result.scopeKey,
            result.value,
            result.textValue,
            result.unit,
            result.formula,
            result.formulaVersion,
            snapshot?.code ?? null,
            snapshot?.revision ?? null,
            limitText(snapshot, 'en'),
            result.evaluatedValue,
            result.outcome,
            result.note?.en ?? null,
            result.note?.ar ?? null,
            result.methodCode,
            result.methodVersion,
            result.engineVersion,
            result.calculatedAt,
          ]),
        );
      }
    }
    return {
      fileName: `${session.calibrationId}-calculated-results.csv`,
      mimeType: 'text/csv;charset=utf-8',
      content: BOM + lines.join('\r\n'),
    };
  },

  /** The stored graph specifications of the session. */
  async graphsJson(sessionId: EntityId, actor: ActorContext): Promise<SessionExport> {
    requirePermission(actor, 'report:generate');
    const session = await requireSession(sessionId);
    const tests = await sessionsRepository.listTests(sessionId);
    const graphs = await resultsRepository.listSessionGraphs(sessionId);
    const content = JSON.stringify(
      {
        format: 'SBDMA-LAB-CALIBRATION-GRAPHS',
        calibrationId: session.calibrationId,
        sessionRevision: session.revision,
        exportedAt: nowIso(),
        graphs: tests.flatMap((test) =>
          graphs
            .filter((graph) => graph.testRecordId === test.id)
            .map((graph) => ({
              testCode: test.testCode,
              graphKey: graph.graphKey,
              title: pickText(graph.title, 'en'),
              titleAr: graph.title.ar,
              spec: graph.spec,
              generatedAt: graph.generatedAt,
              engineVersion: graph.engineVersion,
            })),
        ),
      },
      null,
      2,
    );
    return {
      fileName: `${session.calibrationId}-graphs.json`,
      mimeType: 'application/json;charset=utf-8',
      content,
    };
  },

  /** The approval history: every submission, review and decision. */
  async approvalHistoryCsv(sessionId: EntityId, actor: ActorContext): Promise<SessionExport> {
    requirePermission(actor, 'report:generate');
    const session = await requireSession(sessionId);
    const records = await approvalRepository.listBySession(sessionId);
    const header = [
      'calibrationId',
      'timestamp',
      'action',
      'sessionRevision',
      'actorName',
      'actorRole',
      'previousStatus',
      'newStatus',
      'reason',
      'details',
    ];
    const lines = [csvRow(header)];
    for (const record of records) {
      lines.push(
        csvRow([
          session.calibrationId,
          record.timestamp,
          record.action,
          record.sessionRevision,
          record.actorName,
          record.actorRole,
          record.previousStatus,
          record.newStatus,
          record.reason,
          json(record.details),
        ]),
      );
    }
    return {
      fileName: `${session.calibrationId}-approval-history.csv`,
      mimeType: 'text/csv;charset=utf-8',
      content: BOM + lines.join('\r\n'),
    };
  },
};
