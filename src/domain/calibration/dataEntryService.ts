import { z } from 'zod';
import { db } from '@/core/db/database';
import { nowIso } from '@/core/services/clock';
import { recordAuditEvent } from '@/domain/audit/auditService';
import type { ActorContext } from '@/domain/identity/types';
import { ConflictError, NotFoundError, ValidationError } from '@/domain/shared/errors';
import { requirePermission } from '@/domain/shared/requirePermission';
import type { EntityId } from '@/domain/shared/types';
import { getTestModule } from './engine/registry';
import { boundsViolation, hasAnyData, isEmpty } from './engine/structure';
import type { ReadingValues, TestData, TestInputDefinition } from './engine/types';
import type { TestCode } from './testDefinitions';
import {
  CALCULATION_STEPS,
  EDITABLE_SESSION_STATUSES,
  type CalibrationSession,
  type CalibrationTestRecord,
  type RawReading,
} from './types';
import { reopenSteps } from './workflow';

/**
 * Raw data entry.
 *
 * Readings are stored exactly as entered: a missing value stays missing and is never
 * replaced by zero, and no value is rounded. A draft may be incomplete; completeness
 * is checked when the calibration is run.
 *
 * Changing the data of a test that has already been calculated invalidates that
 * calculation: the derived results and graphs are removed, the session returns to
 * "in progress" and the change is recorded in the audit trail with the previous
 * values of every changed row.
 */

const rawValueSchema = z.union([z.number().finite(), z.string().max(2000), z.null()]);

const saveSchema = z.object({
  inputs: z.record(z.unknown()).default({}),
  readings: z
    .array(
      z.object({
        rowKey: z.string().trim().min(1).max(100),
        values: z.record(rawValueSchema),
      }),
    )
    .max(500),
  remarks: z.string().max(2000).optional(),
});

export type SaveTestDataInput = z.input<typeof saveSchema>;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parse(raw: unknown): z.infer<typeof saveSchema> {
  const result = saveSchema.safeParse(raw);
  if (!result.success) {
    throw new ValidationError(
      'Invalid test data',
      result.error.issues.map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`),
    );
  }
  return result.data;
}

function labelEn(text: { en: string; ar: string | null }): string {
  return text.en;
}

function normalizeInputs(
  input: TestInputDefinition,
  raw: Record<string, unknown>,
  issues: string[],
): Record<string, unknown> {
  const normalized: Record<string, unknown> = {};

  for (const key of Object.keys(raw)) {
    if (!input.fields.some((field) => field.key === key)) {
      issues.push(`inputs.${key}: this field is not part of the test`);
    }
  }

  for (const field of input.fields) {
    const value = raw[field.key];
    const name = `inputs.${field.key} (${labelEn(field.label)})`;
    if (isEmpty(value)) continue;

    switch (field.type) {
      case 'boolean': {
        if (typeof value !== 'boolean') {
          issues.push(`${name}: enter yes or no`);
          continue;
        }
        // Only an explicit confirmation is stored; "not confirmed" is the absence of the value.
        if (value) normalized[field.key] = true;
        break;
      }
      case 'number': {
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          issues.push(`${name}: enter a valid number`);
          continue;
        }
        if (boundsViolation(value, field)) {
          issues.push(`${name}: the value is outside the plausible range`);
          continue;
        }
        normalized[field.key] = value;
        break;
      }
      case 'date': {
        if (typeof value !== 'string' || !DATE_PATTERN.test(value)) {
          issues.push(`${name}: enter a date in the format YYYY-MM-DD`);
          continue;
        }
        normalized[field.key] = value;
        break;
      }
      case 'text':
      case 'textarea': {
        if (typeof value !== 'string') {
          issues.push(`${name}: enter text`);
          continue;
        }
        const trimmed = value.trim();
        if (trimmed.length > 0) normalized[field.key] = trimmed;
        break;
      }
    }
  }
  return normalized;
}

function normalizeReadings(
  input: TestInputDefinition,
  raw: z.infer<typeof saveSchema>['readings'],
  issues: string[],
): Map<string, ReadingValues> {
  const knownRows = new Map(input.rows.map((row) => [row.rowKey, row]));
  const readings = new Map<string, ReadingValues>();

  for (const reading of raw) {
    const row = knownRows.get(reading.rowKey);
    if (!row) {
      issues.push(`readings.${reading.rowKey}: this row is not part of the measurement structure`);
      continue;
    }
    if (readings.has(reading.rowKey)) {
      issues.push(`readings.${reading.rowKey}: the row is present more than once`);
      continue;
    }

    const values: ReadingValues = {};
    for (const column of input.columns) {
      const value = reading.values[column.key];
      if (!column.editable) {
        values[column.key] = row.fixed[column.key] ?? null;
        continue;
      }
      if (isEmpty(value)) {
        values[column.key] = null;
        continue;
      }
      if (column.kind === 'number') {
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          issues.push(
            `readings.${reading.rowKey}.${column.key} (${labelEn(row.label)} · ${labelEn(column.label)}): enter a valid number`,
          );
          continue;
        }
        if (boundsViolation(value, column)) {
          issues.push(
            `readings.${reading.rowKey}.${column.key} (${labelEn(row.label)} · ${labelEn(column.label)}): the value is outside the plausible range`,
          );
          continue;
        }
        values[column.key] = value;
        continue;
      }
      if (typeof value !== 'string') {
        issues.push(
          `readings.${reading.rowKey}.${column.key} (${labelEn(row.label)} · ${labelEn(column.label)}): enter text`,
        );
        continue;
      }
      values[column.key] = value;
    }

    for (const key of Object.keys(reading.values)) {
      if (!input.columns.some((column) => column.key === key)) {
        issues.push(`readings.${reading.rowKey}.${key}: this column is not part of the test`);
      }
    }
    readings.set(reading.rowKey, values);
  }
  return readings;
}

function sameValues(a: ReadingValues, b: ReadingValues): boolean {
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  return keys.every((key) => (a[key] ?? null) === (b[key] ?? null));
}

function sameInputs(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  return keys.every((key) => JSON.stringify(a[key] ?? null) === JSON.stringify(b[key] ?? null));
}

async function getEditableSession(sessionId: EntityId): Promise<CalibrationSession> {
  const session = await db.calibration_sessions.get(sessionId);
  if (!session) throw new NotFoundError(`Calibration session not found: ${sessionId}`);
  if (!EDITABLE_SESSION_STATUSES.includes(session.status)) {
    throw new ConflictError('The session is closed and its data can no longer be modified.');
  }
  return session;
}

export const dataEntryService = {
  /**
   * Saves the raw data of one test. The payload is the complete set of rows of the
   * test; a row that is not part of the payload is removed. Incomplete drafts are
   * accepted. Requires `session:enter-data`.
   */
  async saveTestData(
    sessionId: EntityId,
    testCode: TestCode,
    rawPayload: unknown,
    actor: ActorContext,
  ): Promise<CalibrationTestRecord> {
    requirePermission(actor, 'session:enter-data');
    const payload = parse(rawPayload);

    return db.transaction(
      'rw',
      [
        db.calibration_sessions,
        db.calibration_tests,
        db.raw_readings,
        db.calculated_results,
        db.calibration_graphs,
        db.audit_events,
      ],
      async () => {
        const session = await getEditableSession(sessionId);
        if (!session.workflow.some((state) => state.step === 3 && state.status === 'COMPLETE')) {
          throw new ConflictError('Confirm the test selection (step 3) before entering raw data.');
        }
        const test = await db.calibration_tests
          .where('[sessionId+testCode]')
          .equals([sessionId, testCode])
          .first();
        if (!test) {
          throw new NotFoundError(`Test ${testCode} is not part of session ${sessionId}.`);
        }

        const module = getTestModule(testCode);
        const issues: string[] = [];
        const inputs = normalizeInputs(module.input, payload.inputs, issues);
        const readings = normalizeReadings(module.input, payload.readings, issues);
        if (issues.length > 0) {
          throw new ValidationError('Invalid test data', issues);
        }

        const now = nowIso();
        const existing = await db.raw_readings.where('testRecordId').equals(test.id).toArray();
        const existingByKey = new Map(existing.map((reading) => [reading.rowKey, reading]));

        const previousRows: Record<string, ReadingValues> = {};
        const changedRows: string[] = [];
        const removedRows: string[] = [];
        const toPut: RawReading[] = [];
        const kept = new Set<string>();

        for (const row of module.input.rows) {
          const values = readings.get(row.rowKey);
          if (!values) continue;
          kept.add(row.rowKey);
          const before = existingByKey.get(row.rowKey);
          if (before && sameValues(before.values, values)) continue;
          if (before) {
            previousRows[row.rowKey] = before.values;
            changedRows.push(row.rowKey);
          }
          toPut.push({
            id: before?.id ?? `${test.id}::${row.rowKey}`,
            sessionId,
            testRecordId: test.id,
            testCode,
            rowKey: row.rowKey,
            sequence: row.sequence,
            values,
            revision: before ? before.revision + 1 : 1,
            createdAt: before?.createdAt ?? now,
            createdBy: before?.createdBy ?? actor.userId,
            createdByName: before?.createdByName ?? actor.userName,
            updatedAt: now,
            updatedBy: actor.userId,
            updatedByName: actor.userName,
          });
        }

        const toDelete = existing.filter((reading) => !kept.has(reading.rowKey));
        for (const reading of toDelete) {
          previousRows[reading.rowKey] = reading.values;
          removedRows.push(reading.rowKey);
        }

        const remarks = payload.remarks ?? test.remarks;
        const changed =
          toPut.length > 0 ||
          toDelete.length > 0 ||
          !sameInputs(test.inputs, inputs) ||
          remarks !== test.remarks;
        if (!changed) return test;

        if (toPut.length > 0) await db.raw_readings.bulkPut(toPut);
        if (toDelete.length > 0) {
          await db.raw_readings.bulkDelete(toDelete.map((reading) => reading.id));
        }

        // A change of raw data invalidates every result derived from the previous data.
        const hadResults =
          test.status === 'CALCULATED' ||
          (await db.calculated_results.where('testRecordId').equals(test.id).count()) > 0;
        if (hadResults) {
          await db.calculated_results.where('testRecordId').equals(test.id).delete();
          await db.calibration_graphs.where('testRecordId').equals(test.id).delete();
        }

        const data: TestData = {
          inputs,
          readings: [...readings.entries()].map(([rowKey, values]) => ({ rowKey, values })),
        };
        const updated: CalibrationTestRecord = {
          ...test,
          status: hasAnyData(data, module.input) ? 'IN_PROGRESS' : 'NOT_STARTED',
          outcome: 'NOT_EVALUATED',
          decision: 'NOT_EXECUTED',
          reasons: [],
          inputs,
          remarks,
          executedAt: null,
          executedBy: null,
          executedByName: null,
          engineVersion: null,
          formulaVersion: null,
          updatedAt: now,
          updatedBy: actor.userId,
          updatedByName: actor.userName,
        };
        await db.calibration_tests.put(updated);

        const updatedSession: CalibrationSession = {
          ...session,
          status: 'IN_PROGRESS',
          overallStatus: 'NOT_EVALUATED',
          officialDecision: 'NONE',
          workflow: reopenSteps(session.workflow, CALCULATION_STEPS),
          updatedAt: now,
          updatedBy: actor.userId,
          updatedByName: actor.userName,
        };
        await db.calibration_sessions.put(updatedSession);

        await recordAuditEvent(
          {
            action: 'UPDATE',
            entity: 'calibration_test',
            entityId: test.id,
            sessionId,
            deviceId: session.deviceId,
            previousValue: { test, rows: previousRows },
            newValue: { test: updated, changedRows, removedRows },
            reason: hadResults
              ? 'Raw data changed; the previous calculation was invalidated'
              : 'Raw data saved',
          },
          actor,
        );
        return updated;
      },
    );
  },

  /** Raw data of one test, or `null` when the test is not part of the session. */
  async getTestData(sessionId: EntityId, testCode: TestCode): Promise<TestData | null> {
    const test = await db.calibration_tests
      .where('[sessionId+testCode]')
      .equals([sessionId, testCode])
      .first();
    if (!test) return null;
    const readings = await db.raw_readings.where('testRecordId').equals(test.id).toArray();
    return {
      inputs: test.inputs,
      readings: readings
        .sort((a, b) => a.sequence - b.sequence)
        .map((reading) => ({ rowKey: reading.rowKey, values: reading.values })),
    };
  },
};
