import { z } from 'zod';
import { db } from '@/core/db/database';
import { nowIso } from '@/core/services/clock';
import { newId } from '@/core/services/id';
import { recordAuditEvent } from '@/domain/audit/auditService';
import type { ActorContext } from '@/domain/identity/types';
import { ConflictError, NotFoundError, ValidationError } from '@/domain/shared/errors';
import { requirePermission } from '@/domain/shared/requirePermission';
import type { EntityId, ISODateTime } from '@/domain/shared/types';
import { TEST_CODES, type TestCode } from './testDefinitions';
import {
  CALCULATION_STEPS,
  REVIEW_CHECKLIST_ITEMS,
  REVIEW_STEPS,
  type ApprovalAction,
  type ApprovalRecord,
  type CalibrationSession,
  type CalibrationTestRecord,
  type SubmissionDetails,
  type TechnicalReview,
} from './types';
import { completeStep, reopenSteps } from './workflow';

/**
 * Review and approval workflow (master prompt, section 22; workflow steps 9 and 10).
 *
 * Calibration Engineer  — submits a calculated calibration for review.
 * Department Manager   — performs the technical review and then approves, rejects or
 *                        requests a correction.
 * System Administrator — holds every permission.
 *
 * Rules that never depend on the caller:
 *
 * - An incomplete calibration is never submitted and never approved.
 * - An official PASS is only issued when the calculation produced an overall PASS:
 *   every mandatory criterion is approved and the instrument compatibility is verified.
 *   An overall PENDING_REVIEW can only be rejected or returned for correction.
 * - A rejection and a correction request require a reason.
 * - An approved record is locked: its data can no longer be edited, recalculated or
 *   cancelled. A correction creates a new session revision and new approval records;
 *   earlier records are never modified.
 * - Approvals are recorded with the active local profile. They are not server-enforced
 *   electronic signatures.
 */

const TRANSACTION_TABLES = [
  db.calibration_sessions,
  db.calibration_tests,
  db.approval_records,
  db.devices,
  db.audit_events,
];

const submissionSchema = z.object({
  technicalRemarks: z.string().trim().max(4000),
  deviations: z.string().trim().max(4000),
  rawDataArchiveLocation: z.string().trim().max(1000),
  attachmentReferences: z.string().trim().max(2000),
  confirmedReview: z.boolean(),
});

const reviewSchema = z.object({
  checklist: z.object({
    rawData: z.boolean(),
    calculations: z.boolean(),
    graphs: z.boolean(),
    criteria: z.boolean(),
    attachments: z.boolean(),
  }),
  overallAssessment: z.string().trim().min(5).max(4000),
  openDeviations: z.string().trim().max(4000).default(''),
  // A note that was not entered is absent, not an empty value.
  testNotes: z.record(z.string(), z.string().trim().max(1000).optional()).default({}),
});

const decisionSchema = z.object({
  reason: z.string().trim().max(2000).default(''),
  confirmed: z.boolean(),
});

function parseWith<S extends z.ZodTypeAny>(schema: S, raw: unknown, message: string): z.output<S> {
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

async function getSession(sessionId: EntityId): Promise<CalibrationSession> {
  const session = await db.calibration_sessions.get(sessionId);
  if (!session) throw new NotFoundError(`Calibration session not found: ${sessionId}`);
  return session;
}

async function listTests(sessionId: EntityId): Promise<CalibrationTestRecord[]> {
  const tests = await db.calibration_tests.where('sessionId').equals(sessionId).toArray();
  return tests.sort((a, b) => a.sequence - b.sequence);
}

function isStepComplete(session: CalibrationSession, step: number): boolean {
  return session.workflow.some((state) => state.step === step && state.status === 'COMPLETE');
}

function codesOf(tests: readonly CalibrationTestRecord[]): string {
  return tests.map((test) => test.testCode).join(', ');
}

function assertCompleteCalculation(
  session: CalibrationSession,
  tests: readonly CalibrationTestRecord[],
): void {
  const missingSteps = CALCULATION_STEPS.filter((step) => !isStepComplete(session, step));
  const incomplete = tests.filter((test) => test.status !== 'CALCULATED');
  if (missingSteps.length > 0 || incomplete.length > 0 || tests.length === 0) {
    throw new ConflictError(
      `The calibration is incomplete and cannot be submitted: ${
        incomplete.length > 0
          ? `${codesOf(incomplete)} have not been calculated.`
          : 'run the calculation first.'
      }`,
    );
  }
}

function assertReviewable(session: CalibrationSession): void {
  if (session.status !== 'SUBMITTED' && session.status !== 'UNDER_REVIEW') {
    throw new ConflictError(
      'Only a submitted calibration can be reviewed, rejected or returned for correction.',
    );
  }
}

async function addApprovalRecord(
  session: CalibrationSession,
  action: ApprovalAction,
  actor: ActorContext,
  reason: string | null,
  details: SubmissionDetails | TechnicalReview | null,
  newStatus: CalibrationSession['status'],
  now: ISODateTime,
): Promise<ApprovalRecord> {
  const record: ApprovalRecord = {
    id: newId(),
    sessionId: session.id,
    sessionRevision: session.revision,
    action,
    actorId: actor.userId,
    actorName: actor.userName,
    actorRole: actor.role,
    reason,
    previousStatus: session.status,
    newStatus,
    timestamp: now,
    details,
  };
  await db.approval_records.add(record);
  return record;
}

async function updateDevice(
  session: CalibrationSession,
  actor: ActorContext,
  now: ISODateTime,
  changes: Partial<{
    calibrationStatus: 'NOT_CALIBRATED' | 'IN_PROGRESS' | 'PENDING_APPROVAL';
    lastCalibrationDate: string;
  }>,
): Promise<void> {
  await db.devices.update(session.deviceId, {
    ...changes,
    updatedAt: now,
    updatedBy: actor.userId,
    updatedByName: actor.userName,
  });
}

async function submitInternal(
  sessionId: EntityId,
  rawInput: unknown,
  actor: ActorContext,
  resubmission: boolean,
): Promise<CalibrationSession> {
  const input = parseWith(submissionSchema, rawInput, 'Invalid submission');
  if (!input.confirmedReview) {
    throw new ValidationError('The submission must be confirmed', [
      'confirmedReview: confirm that the calculations and graphs were reviewed',
    ]);
  }

  return db.transaction('rw', TRANSACTION_TABLES, async () => {
    const session = await getSession(sessionId);
    if (session.status !== 'CALCULATED') {
      throw new ConflictError('Only a calculated calibration can be submitted for review.');
    }
    if (resubmission && session.approvalStatus !== 'CORRECTION_REQUESTED') {
      throw new ConflictError('No correction was requested for this calibration.');
    }
    if (!resubmission && session.approvalStatus !== 'NOT_SUBMITTED') {
      throw new ConflictError(
        'This calibration was already submitted. After a correction it must be resubmitted.',
      );
    }
    const tests = await listTests(sessionId);
    assertCompleteCalculation(session, tests);

    const now = nowIso();
    const details: SubmissionDetails = {
      technicalRemarks: input.technicalRemarks,
      deviations: input.deviations,
      rawDataArchiveLocation: input.rawDataArchiveLocation,
      attachmentReferences: input.attachmentReferences,
    };
    const action: ApprovalAction = resubmission ? 'RESUBMIT' : 'SUBMIT';
    const updated: CalibrationSession = {
      ...session,
      status: 'SUBMITTED',
      approvalStatus: 'PENDING',
      // Every correction is a new traceable revision of the session record.
      revision: resubmission ? session.revision + 1 : session.revision,
      technicalRemarks: details.technicalRemarks,
      deviations: details.deviations,
      rawDataArchiveLocation: details.rawDataArchiveLocation,
      attachmentReferences: details.attachmentReferences,
      submittedAt: now,
      submittedBy: actor.userId,
      updatedAt: now,
      updatedBy: actor.userId,
      updatedByName: actor.userName,
    };
    await db.calibration_sessions.put(updated);
    await updateDevice(session, actor, now, { calibrationStatus: 'PENDING_APPROVAL' });

    // The record belongs to the revision the submission creates.
    const record = await addApprovalRecord(
      { ...session, revision: updated.revision },
      action,
      actor,
      resubmission
        ? 'Corrected calibration resubmitted for review'
        : 'Calibration submitted for technical review',
      details,
      'SUBMITTED',
      now,
    );
    await recordAuditEvent(
      {
        action: resubmission ? 'RESUBMIT' : 'SUBMIT',
        entity: 'calibration_session',
        entityId: sessionId,
        sessionId,
        deviceId: session.deviceId,
        previousValue: {
          status: session.status,
          approvalStatus: session.approvalStatus,
          revision: session.revision,
        },
        newValue: {
          status: updated.status,
          approvalStatus: updated.approvalStatus,
          revision: updated.revision,
          overallStatus: updated.overallStatus,
          approvalRecordId: record.id,
        },
        reason: record.reason,
      },
      actor,
    );
    return updated;
  });
}

export const approvalService = {
  /**
   * Submits a calculated calibration for technical review. Requires `session:submit`.
   * The engineer confirms having reviewed the calculations and the graphs.
   */
  async submit(
    sessionId: EntityId,
    rawInput: unknown,
    actor: ActorContext,
  ): Promise<CalibrationSession> {
    requirePermission(actor, 'session:submit');
    return submitInternal(sessionId, rawInput, actor, false);
  },

  /**
   * Resubmits a corrected calibration. Requires `session:submit`. The session receives
   * a new revision; the approval history of the earlier revisions is kept.
   */
  async resubmit(
    sessionId: EntityId,
    rawInput: unknown,
    actor: ActorContext,
  ): Promise<CalibrationSession> {
    requirePermission(actor, 'session:submit');
    return submitInternal(sessionId, rawInput, actor, true);
  },

  /**
   * Step 9 — technical review. Requires `session:review`.
   *
   * The reviewer confirms the raw data, calculations, graphs, acceptance criteria and
   * attachments, records the overall assessment, the open deviations and a deviation
   * or reference for each test. Completing the review does not decide the calibration.
   */
  async review(
    sessionId: EntityId,
    rawInput: unknown,
    actor: ActorContext,
  ): Promise<CalibrationSession> {
    requirePermission(actor, 'session:review');
    const input = parseWith(reviewSchema, rawInput, 'Invalid technical review');
    const unchecked = REVIEW_CHECKLIST_ITEMS.filter((item) => !input.checklist[item]);
    if (unchecked.length > 0) {
      throw new ValidationError('The technical review is incomplete', [
        ...unchecked.map((item) => `checklist.${item}: confirm that this item was reviewed`),
        'overallAssessment: record the overall assessment',
      ]);
    }
    const unknownCodes = Object.keys(input.testNotes).filter(
      (code) => !(TEST_CODES as readonly string[]).includes(code),
    );
    if (unknownCodes.length > 0) {
      throw new ValidationError('Invalid technical review', [
        ...unknownCodes.map((code) => `testNotes.${code}: unknown test`),
      ]);
    }
    const testNotes: Partial<Record<TestCode, string>> = {};
    for (const [code, note] of Object.entries(input.testNotes)) {
      if (note === undefined || note.length === 0) continue;
      testNotes[code as TestCode] = note;
    }
    const details: TechnicalReview = {
      checklist: input.checklist,
      overallAssessment: input.overallAssessment,
      openDeviations: input.openDeviations,
      testNotes,
    };

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const session = await getSession(sessionId);
      if (session.status !== 'SUBMITTED') {
        throw new ConflictError('Only a submitted calibration can be reviewed.');
      }
      const tests = await listTests(sessionId);
      assertCompleteCalculation(session, tests);

      const now = nowIso();
      for (const test of tests) {
        await db.calibration_tests.update(test.id, {
          status: 'REVIEWED',
          updatedAt: now,
          updatedBy: actor.userId,
          updatedByName: actor.userName,
        });
      }
      const updated: CalibrationSession = {
        ...session,
        status: 'UNDER_REVIEW',
        workflow: completeStep(session.workflow, 9, actor, details.overallAssessment),
        reviewedAt: now,
        reviewedBy: actor.userId,
        reviewedByName: actor.userName,
        updatedAt: now,
        updatedBy: actor.userId,
        updatedByName: actor.userName,
      };
      await db.calibration_sessions.put(updated);

      const record = await addApprovalRecord(
        session,
        'REVIEW',
        actor,
        'Technical review completed',
        details,
        'UNDER_REVIEW',
        now,
      );
      await recordAuditEvent(
        {
          action: 'REVIEW',
          entity: 'calibration_session',
          entityId: sessionId,
          sessionId,
          deviceId: session.deviceId,
          previousValue: { status: session.status, workflowStep9: 'PENDING' },
          newValue: {
            status: updated.status,
            workflowStep9: 'COMPLETE',
            reviewedBy: actor.userName,
            checklist: details.checklist,
            overallAssessment: details.overallAssessment,
            openDeviations: details.openDeviations,
            testNotes: details.testNotes,
            approvalRecordId: record.id,
          },
          reason: 'Technical review completed',
        },
        actor,
      );
      return updated;
    });
  },

  /**
   * Step 10 — approves the calibration and records the official decision.
   * Requires `session:approve`.
   *
   * An overall PASS becomes an official PASS; an overall FAIL becomes an official
   * FAIL. An overall PENDING_REVIEW is never approved: the mandatory criteria are
   * not approved or the compatibility is not verified.
   */
  async approve(
    sessionId: EntityId,
    rawInput: unknown,
    actor: ActorContext,
  ): Promise<CalibrationSession> {
    requirePermission(actor, 'session:approve');
    const input = parseWith(decisionSchema, rawInput, 'Invalid approval');
    if (!input.confirmed) {
      throw new ValidationError('The approval must be confirmed', [
        'confirmed: confirm the approval and the notice on electronic signatures',
      ]);
    }
    const note = input.reason.length > 0 ? input.reason : null;

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const session = await getSession(sessionId);
      if (session.status !== 'UNDER_REVIEW' || !isStepComplete(session, 9)) {
        throw new ConflictError(
          'The technical review (step 9) must be complete before the calibration can be approved.',
        );
      }
      const tests = await listTests(sessionId);
      const notReviewed = tests.filter((test) => test.status !== 'REVIEWED');
      if (notReviewed.length > 0) {
        throw new ConflictError(
          `The calibration is incomplete: ${codesOf(notReviewed)} have not been reviewed.`,
        );
      }
      if (session.overallStatus !== 'PASS' && session.overallStatus !== 'FAIL') {
        throw new ConflictError(
          'An official decision cannot be issued: the overall result is pending review. Approve the mandatory acceptance criteria, verify the instrument compatibility and run the calculation again, or reject the calibration.',
        );
      }

      const now = nowIso();
      const officialDecision = session.overallStatus === 'PASS' ? 'OFFICIAL_PASS' : 'OFFICIAL_FAIL';

      // The previous approved calibration of the instrument is superseded, never altered.
      const previous = (
        await db.calibration_sessions.where('deviceId').equals(session.deviceId).toArray()
      ).filter((other) => other.id !== session.id && other.status === 'APPROVED');
      for (const old of previous) {
        const superseded: CalibrationSession = {
          ...old,
          status: 'SUPERSEDED',
          updatedAt: now,
          updatedBy: actor.userId,
          updatedByName: actor.userName,
        };
        await db.calibration_sessions.put(superseded);
        await recordAuditEvent(
          {
            action: 'UPDATE',
            entity: 'calibration_session',
            entityId: old.id,
            sessionId: old.id,
            deviceId: old.deviceId,
            previousValue: { status: old.status },
            newValue: { status: 'SUPERSEDED', supersededBy: session.calibrationId },
            reason: `Superseded by the approved calibration ${session.calibrationId}`,
          },
          actor,
        );
      }

      const updated: CalibrationSession = {
        ...session,
        status: 'APPROVED',
        approvalStatus: 'APPROVED',
        officialDecision,
        workflow: completeStep(session.workflow, 10, actor, note ?? officialDecision),
        lockedAt: now,
        lockedBy: actor.userId,
        approvedAt: now,
        approvedBy: actor.userId,
        approvedByName: actor.userName,
        supersedesId: previous[0]?.id ?? session.supersedesId,
        updatedAt: now,
        updatedBy: actor.userId,
        updatedByName: actor.userName,
      };
      await db.calibration_sessions.put(updated);

      await db.devices.update(session.deviceId, {
        calibrationStatus: session.overallStatus === 'PASS' ? 'CALIBRATED_PASS' : 'CALIBRATED_FAIL',
        lastCalibrationDate: session.calibrationDate,
        updatedAt: now,
        updatedBy: actor.userId,
        updatedByName: actor.userName,
      });

      const record = await addApprovalRecord(
        session,
        'APPROVE',
        actor,
        note,
        null,
        'APPROVED',
        now,
      );
      await recordAuditEvent(
        {
          action: 'APPROVE',
          entity: 'calibration_session',
          entityId: sessionId,
          sessionId,
          deviceId: session.deviceId,
          previousValue: {
            status: session.status,
            approvalStatus: session.approvalStatus,
            officialDecision: session.officialDecision,
          },
          newValue: {
            status: updated.status,
            approvalStatus: updated.approvalStatus,
            officialDecision,
            overallStatus: updated.overallStatus,
            lockedAt: now,
            approvedBy: actor.userName,
            supersedesId: updated.supersedesId,
            approvalRecordId: record.id,
          },
          reason: note,
        },
        actor,
      );
      return updated;
    });
  },

  /**
   * Step 10 — rejects the calibration with a reason. Requires `session:reject`.
   * The record is closed and kept; the instrument has no valid calibration from it.
   */
  async reject(
    sessionId: EntityId,
    reason: string,
    actor: ActorContext,
  ): Promise<CalibrationSession> {
    requirePermission(actor, 'session:reject');
    const trimmed = requireReason(reason);

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const session = await getSession(sessionId);
      assertReviewable(session);
      const now = nowIso();
      const updated: CalibrationSession = {
        ...session,
        status: 'REJECTED',
        approvalStatus: 'REJECTED',
        workflow: completeStep(session.workflow, 10, actor, trimmed),
        updatedAt: now,
        updatedBy: actor.userId,
        updatedByName: actor.userName,
      };
      await db.calibration_sessions.put(updated);
      await updateDevice(session, actor, now, { calibrationStatus: 'NOT_CALIBRATED' });

      const record = await addApprovalRecord(
        session,
        'REJECT',
        actor,
        trimmed,
        null,
        'REJECTED',
        now,
      );
      await recordAuditEvent(
        {
          action: 'REJECT',
          entity: 'calibration_session',
          entityId: sessionId,
          sessionId,
          deviceId: session.deviceId,
          previousValue: { status: session.status, approvalStatus: session.approvalStatus },
          newValue: {
            status: updated.status,
            approvalStatus: updated.approvalStatus,
            approvalRecordId: record.id,
          },
          reason: trimmed,
        },
        actor,
      );
      return updated;
    });
  },

  /**
   * Returns the calibration to the engineer for correction with a reason.
   * Requires `session:request-correction`.
   *
   * Steps 9 and 10 are reopened and the tests are no longer marked as reviewed. The
   * engineer corrects the raw data or runs the calculation again and resubmits; the
   * resubmission creates a new session revision.
   */
  async requestCorrection(
    sessionId: EntityId,
    reason: string,
    actor: ActorContext,
  ): Promise<CalibrationSession> {
    requirePermission(actor, 'session:request-correction');
    const trimmed = requireReason(reason);

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const session = await getSession(sessionId);
      assertReviewable(session);
      const now = nowIso();
      const tests = await listTests(sessionId);
      for (const test of tests) {
        if (test.status !== 'REVIEWED') continue;
        await db.calibration_tests.update(test.id, {
          status: 'CALCULATED',
          updatedAt: now,
          updatedBy: actor.userId,
          updatedByName: actor.userName,
        });
      }

      const updated: CalibrationSession = {
        ...session,
        status: 'CORRECTION_REQUESTED',
        approvalStatus: 'CORRECTION_REQUESTED',
        workflow: reopenSteps(session.workflow, REVIEW_STEPS),
        updatedAt: now,
        updatedBy: actor.userId,
        updatedByName: actor.userName,
      };
      await db.calibration_sessions.put(updated);
      await updateDevice(session, actor, now, { calibrationStatus: 'IN_PROGRESS' });

      const record = await addApprovalRecord(
        session,
        'REQUEST_CORRECTION',
        actor,
        trimmed,
        null,
        'CORRECTION_REQUESTED',
        now,
      );
      await recordAuditEvent(
        {
          action: 'REQUEST_CORRECTION',
          entity: 'calibration_session',
          entityId: sessionId,
          sessionId,
          deviceId: session.deviceId,
          previousValue: { status: session.status, approvalStatus: session.approvalStatus },
          newValue: {
            status: updated.status,
            approvalStatus: updated.approvalStatus,
            reopenedSteps: [...REVIEW_STEPS],
            approvalRecordId: record.id,
          },
          reason: trimmed,
        },
        actor,
      );
      return updated;
    });
  },
};
