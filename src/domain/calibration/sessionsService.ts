import { z } from 'zod';
import { db } from '@/core/db/database';
import { nowIso, todayIsoDate } from '@/core/services/clock';
import { newId } from '@/core/services/id';
import { recordAuditEvent } from '@/domain/audit/auditService';
import { criteriaRepository } from '@/domain/criteria/criteriaRepository';
import type { ActorContext } from '@/domain/identity/types';
import { effectiveStatus } from '@/domain/reference-equipment/types';
import { ConflictError, NotFoundError, ValidationError } from '@/domain/shared/errors';
import { requirePermission } from '@/domain/shared/requirePermission';
import type { EntityId } from '@/domain/shared/types';
import { HPLC_TEST_DEFINITIONS } from './testDefinitions';
import {
  ACTIVE_SESSION_STATUSES,
  OPEN_SESSION_STATUSES,
  type CalibrationSession,
  type CalibrationTestRecord,
  type EnvironmentalConditions,
} from './types';
import { completeStep, createInitialWorkflow } from './workflow';

/** Version of the per-test input form definitions created with a session. */
export const INPUT_SCHEMA_VERSION = '1';

const instrumentVerificationSchema = z.object({
  referenceEquipmentIds: z.array(z.string().trim().min(1)).max(50),
  note: z.string().trim().max(2000),
});

/**
 * Environmental conditions.
 *
 * The bounds are sanity checks against typing errors; the reference defines no
 * acceptable environmental ranges (AMB-15).
 */
const environmentalSchema = z.object({
  temperatureC: z.number().finite().min(-50).max(100).nullable(),
  relativeHumidityPct: z.number().finite().min(0).max(100).nullable(),
  ambientPressureHpa: z.number().finite().positive().max(2000).nullable(),
  notes: z.string().trim().max(2000),
});

function parseWith<T>(schema: z.ZodType<T>, raw: unknown, message: string): T {
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new ValidationError(
      message,
      result.error.issues.map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`),
    );
  }
  return result.data;
}

function requireReason(reason: string): string {
  const trimmed = reason?.trim() ?? '';
  if (trimmed.length < 5) {
    throw new ValidationError('A reason is required', [
      'reason: provide a reason of at least 5 characters',
    ]);
  }
  return trimmed;
}

/** Next free identifier in the form `CAL-YYYY-NNNN`. */
async function nextCalibrationId(): Promise<string> {
  const prefix = `CAL-${new Date().getFullYear()}-`;
  const existing = await db.calibration_sessions
    .where('calibrationId')
    .startsWith(prefix)
    .toArray();
  let sequence =
    existing.reduce(
      (max, session) => Math.max(max, Number(session.calibrationId.slice(prefix.length)) || 0),
      0,
    ) + 1;
  let candidate = `${prefix}${String(sequence).padStart(4, '0')}`;
  while ((await db.calibration_sessions.where('calibrationId').equals(candidate).count()) > 0) {
    sequence += 1;
    candidate = `${prefix}${String(sequence).padStart(4, '0')}`;
  }
  return candidate;
}

async function getOpenSession(id: EntityId): Promise<CalibrationSession> {
  const session = await db.calibration_sessions.get(id);
  if (!session) throw new NotFoundError(`Calibration session not found: ${id}`);
  if (!OPEN_SESSION_STATUSES.includes(session.status)) {
    throw new ConflictError('The session is closed and can no longer be modified.');
  }
  return session;
}

async function getActiveSession(id: EntityId): Promise<CalibrationSession> {
  const session = await db.calibration_sessions.get(id);
  if (!session) throw new NotFoundError(`Calibration session not found: ${id}`);
  if (!ACTIVE_SESSION_STATUSES.includes(session.status)) {
    throw new ConflictError('The session is closed and can no longer be cancelled.');
  }
  return session;
}

function isStepComplete(session: CalibrationSession, step: number): boolean {
  return session.workflow.some((state) => state.step === step && state.status === 'COMPLETE');
}

/**
 * Calibration sessions.
 *
 * A session is created for one instrument and always contains the nine HPLC tests.
 * This service implements the session shell: creation, instrument verification,
 * environmental verification, test selection with frozen acceptance criteria, and
 * cancellation. Data entry and calculation are implemented in `dataEntryService` and
 * `calibrationEngine`; review and approval in `approvalService`; the certificate
 * follows in a later stage.
 */
export const sessionsService = {
  /** Starts a calibration session for an instrument. Requires `session:create`. */
  async create(deviceId: EntityId, actor: ActorContext): Promise<CalibrationSession> {
    requirePermission(actor, 'session:create');

    return db.transaction(
      'rw',
      [
        db.calibration_sessions,
        db.calibration_tests,
        db.devices,
        db.calibration_methods,
        db.audit_events,
      ],
      async () => {
        const device = await db.devices.get(deviceId);
        if (!device) throw new NotFoundError(`Instrument not found: ${deviceId}`);
        if (device.status !== 'ACTIVE') {
          throw new ConflictError('A calibration cannot be started for an archived instrument.');
        }
        if (!device.methodId) {
          throw new ConflictError(
            'The instrument has no calibration method. Record the compatibility review first.',
          );
        }
        const method = await db.calibration_methods.get(device.methodId);
        if (!method) {
          throw new ConflictError(
            'The calibration method assigned to the instrument does not exist.',
          );
        }

        const open = await db.calibration_sessions
          .where('deviceId')
          .equals(deviceId)
          .filter((session) => ACTIVE_SESSION_STATUSES.includes(session.status))
          .count();
        if (open > 0) {
          throw new ConflictError('The instrument already has an active calibration session.');
        }

        const now = nowIso();
        const session: CalibrationSession = {
          id: newId(),
          calibrationId: await nextCalibrationId(),
          deviceId,
          calibrationDate: todayIsoDate(),
          operatorId: actor.userId,
          operatorName: actor.userName,
          sopReference: device.sopNumber,
          methodId: method.id,
          methodCode: method.code,
          methodVersion: method.version,
          environmental: {
            temperatureC: null,
            relativeHumidityPct: null,
            ambientPressureHpa: null,
            notes: '',
          },
          referenceEquipmentIds: [],
          workflow: createInitialWorkflow(),
          status: 'DRAFT',
          approvalStatus: 'NOT_SUBMITTED',
          overallStatus: 'NOT_EVALUATED',
          overallReasons: [],
          officialDecision: 'NONE',
          technicalRemarks: '',
          deviations: '',
          rawDataArchiveLocation: '',
          attachmentReferences: '',
          revision: 1,
          supersedesId: null,
          lockedAt: null,
          lockedBy: null,
          submittedAt: null,
          submittedBy: null,
          reviewedAt: null,
          reviewedBy: null,
          reviewedByName: null,
          approvedAt: null,
          approvedBy: null,
          approvedByName: null,
          createdAt: now,
          createdBy: actor.userId,
          createdByName: actor.userName,
          updatedAt: now,
          updatedBy: actor.userId,
          updatedByName: actor.userName,
        };
        await db.calibration_sessions.add(session);

        const tests: CalibrationTestRecord[] = HPLC_TEST_DEFINITIONS.map((definition) => ({
          id: newId(),
          sessionId: session.id,
          testCode: definition.code,
          sequence: definition.sequence,
          status: 'NOT_STARTED',
          outcome: 'NOT_EVALUATED',
          decision: 'NOT_EXECUTED',
          reasons: [],
          inputSchemaVersion: INPUT_SCHEMA_VERSION,
          inputs: {},
          criteriaIds: [],
          remarks: '',
          executedAt: null,
          executedBy: null,
          executedByName: null,
          engineVersion: null,
          formulaVersion: null,
          createdAt: now,
          createdBy: actor.userId,
          createdByName: actor.userName,
          updatedAt: now,
          updatedBy: actor.userId,
          updatedByName: actor.userName,
        }));
        await db.calibration_tests.bulkAdd(tests);

        await db.devices.update(deviceId, {
          calibrationStatus: 'IN_PROGRESS',
          updatedAt: now,
          updatedBy: actor.userId,
          updatedByName: actor.userName,
        });

        await recordAuditEvent(
          {
            action: 'CREATE',
            entity: 'calibration_session',
            entityId: session.id,
            sessionId: session.id,
            deviceId,
            newValue: { ...session, tests: tests.map((test) => test.testCode) },
          },
          actor,
        );
        return session;
      },
    );
  },

  /**
   * Step 1 — instrument verification.
   *
   * Confirms the instrument identity recorded on the session, the SOP reference and
   * the reference equipment used. Only equipment whose certificate is valid may be
   * selected. Requires `session:enter-data`.
   */
  async completeInstrumentVerification(
    sessionId: EntityId,
    rawInput: unknown,
    actor: ActorContext,
  ): Promise<CalibrationSession> {
    requirePermission(actor, 'session:enter-data');
    const input = parseWith(
      instrumentVerificationSchema,
      rawInput,
      'Invalid instrument verification',
    );

    return db.transaction(
      'rw',
      [db.calibration_sessions, db.reference_equipment, db.audit_events],
      async () => {
        const session = await getOpenSession(sessionId);
        if (session.sopReference.trim().length === 0) {
          throw new ConflictError(
            'The instrument has no SOP number. Enter the approved SOP number on the instrument record before verifying it.',
          );
        }
        const ids = [...new Set(input.referenceEquipmentIds)];
        const issues: string[] = [];
        const today = todayIsoDate();
        for (const id of ids) {
          const equipment = await db.reference_equipment.get(id);
          if (!equipment) {
            issues.push(`referenceEquipmentIds: unknown item ${id}`);
            continue;
          }
          const status = effectiveStatus(equipment, today);
          if (status !== 'VALID') {
            issues.push(
              `referenceEquipmentIds: "${equipment.name}" is ${status.toLowerCase().replace(/_/g, ' ')} and cannot be used`,
            );
          }
        }
        if (issues.length > 0) {
          throw new ValidationError('Invalid reference equipment selection', issues);
        }

        const now = nowIso();
        const updated: CalibrationSession = {
          ...session,
          referenceEquipmentIds: ids,
          workflow: completeStep(session.workflow, 1, actor, input.note),
          status: 'IN_PROGRESS',
          updatedAt: now,
          updatedBy: actor.userId,
          updatedByName: actor.userName,
        };
        await db.calibration_sessions.put(updated);
        await recordAuditEvent(
          {
            action: 'UPDATE',
            entity: 'calibration_session',
            entityId: sessionId,
            sessionId,
            deviceId: session.deviceId,
            previousValue: session,
            newValue: updated,
            reason: 'Step 1 — instrument verification',
          },
          actor,
        );
        return updated;
      },
    );
  },

  /**
   * Step 2 — environmental verification.
   *
   * Temperature and relative humidity must be recorded to complete the step; the
   * reference defines no acceptable ranges (AMB-15). Requires `session:enter-data`.
   */
  async saveEnvironment(
    sessionId: EntityId,
    rawInput: unknown,
    actor: ActorContext,
  ): Promise<CalibrationSession> {
    requirePermission(actor, 'session:enter-data');
    const input: EnvironmentalConditions = parseWith(
      environmentalSchema,
      rawInput,
      'Invalid environmental conditions',
    );
    if (input.temperatureC === null || input.relativeHumidityPct === null) {
      throw new ValidationError('Environmental conditions are incomplete', [
        'temperatureC: record the ambient temperature',
        'relativeHumidityPct: record the relative humidity',
      ]);
    }

    return db.transaction('rw', [db.calibration_sessions, db.audit_events], async () => {
      const session = await getOpenSession(sessionId);
      const now = nowIso();
      const updated: CalibrationSession = {
        ...session,
        environmental: input,
        workflow: completeStep(session.workflow, 2, actor, input.notes),
        status: 'IN_PROGRESS',
        updatedAt: now,
        updatedBy: actor.userId,
        updatedByName: actor.userName,
      };
      await db.calibration_sessions.put(updated);
      await recordAuditEvent(
        {
          action: 'UPDATE',
          entity: 'calibration_session',
          entityId: sessionId,
          sessionId,
          deviceId: session.deviceId,
          previousValue: session,
          newValue: updated,
          reason: 'Step 2 — environmental verification',
        },
        actor,
      );
      return updated;
    });
  },

  /**
   * Step 3 — test selection.
   *
   * All nine tests are part of every session. Confirming the step freezes the
   * acceptance criteria revisions in force at that moment on each test record, so
   * later criterion changes cannot alter what was applied. Requires `session:enter-data`.
   */
  async confirmTests(sessionId: EntityId, actor: ActorContext): Promise<CalibrationSession> {
    requirePermission(actor, 'session:enter-data');

    return db.transaction(
      'rw',
      [db.calibration_sessions, db.calibration_tests, db.acceptance_criteria, db.audit_events],
      async () => {
        const session = await getOpenSession(sessionId);
        if (!isStepComplete(session, 1) || !isStepComplete(session, 2)) {
          throw new ConflictError(
            'Instrument verification and environmental verification must be complete first.',
          );
        }

        const criteria = await criteriaRepository.listCurrent();
        const tests = await db.calibration_tests.where('sessionId').equals(sessionId).toArray();
        const now = nowIso();
        const frozen: Record<string, string[]> = {};

        for (const test of tests) {
          const ids = criteria
            .filter((criterion) => criterion.testCode === test.testCode)
            .map((criterion) => criterion.id);
          frozen[test.testCode] = ids;
          await db.calibration_tests.update(test.id, {
            criteriaIds: ids,
            updatedAt: now,
            updatedBy: actor.userId,
            updatedByName: actor.userName,
          });
        }

        const updated: CalibrationSession = {
          ...session,
          workflow: completeStep(session.workflow, 3, actor),
          status: 'IN_PROGRESS',
          updatedAt: now,
          updatedBy: actor.userId,
          updatedByName: actor.userName,
        };
        await db.calibration_sessions.put(updated);
        await recordAuditEvent(
          {
            action: 'UPDATE',
            entity: 'calibration_session',
            entityId: sessionId,
            sessionId,
            deviceId: session.deviceId,
            previousValue: session,
            newValue: { ...updated, frozenCriteria: frozen },
            reason: 'Step 3 — test selection; acceptance criteria revisions frozen',
          },
          actor,
        );
        return updated;
      },
    );
  },

  /**
   * Cancels an open session with a reason. The record and its data are kept.
   * Requires `session:create`.
   */
  async cancel(
    sessionId: EntityId,
    reason: string,
    actor: ActorContext,
  ): Promise<CalibrationSession> {
    requirePermission(actor, 'session:create');
    const trimmed = requireReason(reason);

    return db.transaction(
      'rw',
      [db.calibration_sessions, db.devices, db.audit_events],
      async () => {
        const session = await getActiveSession(sessionId);
        const now = nowIso();
        const updated: CalibrationSession = {
          ...session,
          status: 'CANCELLED',
          updatedAt: now,
          updatedBy: actor.userId,
          updatedByName: actor.userName,
        };
        await db.calibration_sessions.put(updated);
        await db.devices.update(session.deviceId, {
          calibrationStatus: 'NOT_CALIBRATED',
          updatedAt: now,
          updatedBy: actor.userId,
          updatedByName: actor.userName,
        });
        await recordAuditEvent(
          {
            action: 'CANCEL',
            entity: 'calibration_session',
            entityId: sessionId,
            sessionId,
            deviceId: session.deviceId,
            previousValue: session,
            newValue: updated,
            reason: trimmed,
          },
          actor,
        );
        return updated;
      },
    );
  },
};
