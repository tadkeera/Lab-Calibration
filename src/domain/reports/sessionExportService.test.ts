import { beforeEach, describe, expect, it } from 'vitest';
import { resultsRepository } from '@/domain/calibration/resultsRepository';
import type { CalculatedResult } from '@/domain/calibration/types';
import type { ActorContext } from '@/domain/identity/types';
import { csvCell, sessionExportService } from '@/domain/reports/sessionExportService';
import { NotFoundError, PermissionDeniedError } from '@/domain/shared/errors';
import { ENGINEER_ID, actorFor, resetDatabase } from '@/test/database';
import { createApprovedSession, createCalculatedSession } from '@/test/session';

/**
 * Exports of the data of one session. The files are read from the stored records:
 * a number is written exactly as stored and a text that a spreadsheet would treat as
 * a formula is neutralised.
 */

const noPermission: ActorContext = {
  userId: 'user-guest',
  userName: 'Guest',
  role: 'ENGINEER',
  permissions: [],
};

function lines(content: string): string[] {
  return content.replace(/^\uFEFF/, '').split('\r\n');
}

/** Splits one CSV line into its cells, honouring the quoting applied by `csvCell`. */
function cells(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index]!;
    if (!quoted && character === ',') {
      result.push(current);
      current = '';
    } else if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else {
      current += character;
    }
  }
  result.push(current);
  return result;
}

function parseCsv(content: string): { header: string[]; rows: string[][] } {
  const [header, ...rows] = lines(content);
  return { header: cells(header!), rows: rows.map(cells) };
}

describe('sessionExportService', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('requires the report permission and an existing session', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const { sessionId } = await createCalculatedSession();

    await expect(sessionExportService.readingsCsv(sessionId, noPermission)).rejects.toBeInstanceOf(
      PermissionDeniedError,
    );
    await expect(sessionExportService.resultsCsv(sessionId, noPermission)).rejects.toBeInstanceOf(
      PermissionDeniedError,
    );
    await expect(sessionExportService.graphsJson(sessionId, noPermission)).rejects.toBeInstanceOf(
      PermissionDeniedError,
    );
    await expect(
      sessionExportService.approvalHistoryCsv(sessionId, noPermission),
    ).rejects.toBeInstanceOf(PermissionDeniedError);
    await expect(sessionExportService.readingsCsv('missing', engineer)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('exports every raw reading without rounding', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const { sessionId } = await createCalculatedSession();
    const session = (await resultsRepository.listSessionReadings(sessionId)).length;

    const exported = await sessionExportService.readingsCsv(sessionId, engineer);
    expect(exported.fileName).toMatch(/-raw-readings\.csv$/);
    expect(exported.mimeType).toContain('text/csv');
    expect(exported.content.startsWith('\uFEFF')).toBe(true);

    const { header, rows } = parseCsv(exported.content);
    expect(rows).toHaveLength(session);
    expect(header.slice(0, 4)).toEqual(['calibrationId', 'testCode', 'rowKey', 'sequence']);
    expect(header).toContain('timeMin');
    expect(header).toContain('peakArea');
    // Every line has exactly one cell per column: a value that contains a comma is quoted.
    expect(rows.every((row) => row.length === header.length)).toBe(true);

    // The stored value of a reading appears exactly as stored.
    const readings = await resultsRepository.listSessionReadings(sessionId);
    const sample = readings.find((reading) => reading.testCode === 'HPLC-04')!;
    const row = rows.find(
      (cells) =>
        cells[header.indexOf('testCode')] === sample.testCode &&
        cells[header.indexOf('rowKey')] === sample.rowKey,
    )!;
    expect(row[header.indexOf('peakArea')]).toBe(String(sample.values.peakArea));
  });

  it('exports the calculated results with their criterion snapshot', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const { sessionId } = await createCalculatedSession();
    const results = await resultsRepository.listSessionResults(sessionId);

    const exported = await sessionExportService.resultsCsv(sessionId, engineer);
    const { header, rows } = parseCsv(exported.content);
    expect(rows).toHaveLength(results.length);
    expect(header).toContain('criterionCode');
    expect(header).toContain('limit');
    expect(header).toContain('formula');
    // Every line has exactly one cell per column: a formula that contains a comma is quoted.
    expect(rows.every((row) => row.length === header.length)).toBe(true);

    const column = (name: string) => header.indexOf(name);
    const rowOf = (result: CalculatedResult) =>
      rows.find(
        (cells) =>
          cells[column('testCode')] === result.testCode &&
          cells[column('parameterKey')] === result.parameterKey &&
          cells[column('scopeKey')] === csvCell(result.scopeKey),
      )!;

    const withCriterion = results.find((result) => result.criterionSnapshot !== null)!;
    const row = rowOf(withCriterion);
    expect(row[column('criterionCode')]).toBe(withCriterion.criterionSnapshot?.code);
    expect(row[column('limit')]).not.toBe('');
    expect(row[column('engineVersion')]).toBe(withCriterion.engineVersion);

    // The formula of the Pearson coefficient contains a comma and stays one cell.
    const pearson = results.find(
      (result) => result.testCode === 'HPLC-06' && result.parameterKey === 'PEARSON_R',
    )!;
    expect(pearson.formula).toContain(',');
    const pearsonRow = rowOf(pearson);
    expect(pearsonRow[column('formula')]).toBe(pearson.formula);
    expect(pearsonRow[column('criterionCode')]).toBe('HPLC-06-PEARSON-R');
  });

  it('exports the stored graph specifications as JSON', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const { sessionId } = await createCalculatedSession();
    const graphs = await resultsRepository.listSessionGraphs(sessionId);

    const exported = await sessionExportService.graphsJson(sessionId, engineer);
    expect(exported.fileName).toMatch(/-graphs\.json$/);
    const parsed = JSON.parse(exported.content) as {
      format: string;
      graphs: { testCode: string; graphKey: string; spec: unknown }[];
    };
    expect(parsed.format).toBe('SBDMA-LAB-CALIBRATION-GRAPHS');
    expect(parsed.graphs).toHaveLength(graphs.length);
    expect(parsed.graphs[0]?.spec).toBeDefined();
  });

  it('exports the approval history with its recorded details', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const { sessionId } = await createApprovedSession();

    const exported = await sessionExportService.approvalHistoryCsv(sessionId, engineer);
    const rows = lines(exported.content);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toContain('action');
    expect(rows[1]).toContain('SUBMIT');
    expect(rows[2]).toContain('REVIEW');
    expect(rows[3]).toContain('APPROVE');
    // The details are JSON inside a quoted cell.
    expect(rows[1]).toContain('""rawDataArchiveLocation""');
  });

  it('writes CSV cells that are safe to open in a spreadsheet', () => {
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
    expect(csvCell(1.2345678901234567)).toBe('1.2345678901234567');
    expect(csvCell(Number.NaN)).toBe('');
    expect(csvCell(true)).toBe('TRUE');
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "no"')).toBe('"say ""no"""');
    expect(csvCell('line\nbreak')).toBe('"line\nbreak"');
    // A text that a spreadsheet would evaluate as a formula is neutralised.
    expect(csvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(csvCell('@import')).toBe("'@import");
    expect(csvCell('+1')).toBe("'+1");
    // A negative number is a number, not a formula.
    expect(csvCell(-0.5)).toBe('-0.5');
  });
});
