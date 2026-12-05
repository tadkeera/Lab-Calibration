import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/database';
import { approvalRepository } from '@/domain/calibration/approvalRepository';
import { sessionsRepository } from '@/domain/calibration/sessionsRepository';
import { currentStep } from '@/domain/calibration/workflow';
import { reportRepository } from '@/domain/reports/reportRepository';
import { CERTIFICATE_STEP, recordDigest, reportService } from '@/domain/reports/reportService';
import {
  canGenerateCertificate,
  canGenerateReport,
  certificateNumber,
  documentNumber,
  reportNumber,
} from '@/domain/reports/types';
import type { ActorContext } from '@/domain/identity/types';
import { ConflictError, NotFoundError, PermissionDeniedError } from '@/domain/shared/errors';
import { ENGINEER_ID, MANAGER_ID, actorFor, resetDatabase } from '@/test/database';
import {
  createApprovedSession,
  createCalculatedSession,
  createSessionAtStep4,
} from '@/test/session';

/** A profile that holds no permission at all. */
const noPermission: ActorContext = {
  userId: 'user-guest',
  userName: 'Guest',
  role: 'ENGINEER',
  permissions: [],
};

async function reportEvents(sessionId: string) {
  return db.audit_events
    .where('sessionId')
    .equals(sessionId)
    .filter((event) => event.action === 'GENERATE_REPORT')
    .toArray();
}

describe('reportService', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('numbers the documents from the session identifier', async () => {
    const { session } = await createSessionAtStep4();
    expect(reportNumber(session)).toBe(`RPT-${session.calibrationId}`);
    expect(certificateNumber(session)).toBe(`CERT-${session.calibrationId}`);
    expect(documentNumber(session, 'CERTIFICATE')).toBe(certificateNumber(session));
  });

  it('allows a report only after the calculation and a certificate only after approval', async () => {
    const { session } = await createSessionAtStep4();
    expect(canGenerateReport(session)).toBe(false);
    expect(canGenerateCertificate(session)).toBe(false);

    const { sessionId } = await createCalculatedSession();
    const calculated = await sessionsRepository.getById(sessionId);
    expect(calculated).toBeDefined();
    expect(canGenerateReport(calculated!)).toBe(true);
    // A provisional result never produces a certificate.
    expect(canGenerateCertificate(calculated!)).toBe(false);

    const approved = await createApprovedSession();
    const sessionApproved = await sessionsRepository.getById(approved.sessionId);
    expect(sessionApproved?.officialDecision).toBe('OFFICIAL_PASS');
    expect(canGenerateReport(sessionApproved!)).toBe(true);
    expect(canGenerateCertificate(sessionApproved!)).toBe(true);
  });

  it('requires the report permission', async () => {
    const { sessionId } = await createCalculatedSession();
    await expect(
      reportService.recordGeneration(
        { sessionId, kind: 'REPORT', format: 'PDF', digest: null, pageCount: 3 },
        noPermission,
      ),
    ).rejects.toBeInstanceOf(PermissionDeniedError);
    expect(await reportEvents(sessionId)).toHaveLength(0);
  });

  it('refuses a certificate for a calibration that is not approved', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const { sessionId } = await createCalculatedSession();

    await expect(
      reportService.recordGeneration(
        { sessionId, kind: 'CERTIFICATE', format: 'PDF', digest: 'abc', pageCount: 12 },
        engineer,
      ),
    ).rejects.toBeInstanceOf(ConflictError);
    const session = await sessionsRepository.getById(sessionId);
    expect(session?.workflow.find((state) => state.step === CERTIFICATE_STEP)?.status).toBe(
      'PENDING',
    );
    expect(await reportEvents(sessionId)).toHaveLength(0);
  });

  it('refuses a report before the calculation and for an unknown session', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const { session } = await createSessionAtStep4();

    await expect(
      reportService.recordGeneration(
        { sessionId: session.id, kind: 'REPORT', format: 'PDF', digest: null, pageCount: 1 },
        engineer,
      ),
    ).rejects.toBeInstanceOf(ConflictError);
    await expect(
      reportService.recordGeneration(
        { sessionId: 'missing', kind: 'REPORT', format: 'PDF', digest: null, pageCount: 1 },
        engineer,
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('records a report without completing the certificate step', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const { sessionId } = await createCalculatedSession();

    const updated = await reportService.recordGeneration(
      { sessionId, kind: 'REPORT', format: 'PRINT', digest: 'a'.repeat(64), pageCount: 41 },
      engineer,
    );
    expect(updated.workflow.find((state) => state.step === CERTIFICATE_STEP)?.status).toBe(
      'PENDING',
    );

    const events = await reportEvents(sessionId);
    expect(events).toHaveLength(1);
    expect(events[0]?.newValue).toMatchObject({
      kind: 'REPORT',
      format: 'PRINT',
      documentNumber: `RPT-${updated.calibrationId}`,
      sessionRevision: 1,
      digest: 'a'.repeat(64),
      pageCount: 41,
    });
  });

  it('issues a certificate for an approved calibration and completes step 11 once', async () => {
    const manager = await actorFor(MANAGER_ID);
    const { sessionId } = await createApprovedSession();
    const before = await sessionsRepository.getById(sessionId);
    expect(before?.workflow.find((state) => state.step === CERTIFICATE_STEP)?.status).toBe(
      'PENDING',
    );

    const issued = await reportService.recordGeneration(
      { sessionId, kind: 'CERTIFICATE', format: 'PDF', digest: 'b'.repeat(64), pageCount: 12 },
      manager,
    );
    const step = issued.workflow.find((state) => state.step === CERTIFICATE_STEP);
    expect(step?.status).toBe('COMPLETE');
    expect(step?.completedBy).toBe(manager.userId);
    expect(step?.completedByName).toBe(manager.userName);
    expect(step?.note).toContain(`CERT-${issued.calibrationId}`);
    expect(currentStep(issued.workflow)).toBe(12);
    // The approved record is otherwise untouched.
    expect(issued.status).toBe('APPROVED');
    expect(issued.officialDecision).toBe('OFFICIAL_PASS');
    expect(issued.approvedAt).toBe(before?.approvedAt);
    expect(issued.revision).toBe(before?.revision);

    // A second issue is recorded but does not complete the step again.
    const again = await reportService.recordGeneration(
      { sessionId, kind: 'CERTIFICATE', format: 'PRINT', digest: 'b'.repeat(64), pageCount: 12 },
      manager,
    );
    expect(again.workflow.find((state) => state.step === CERTIFICATE_STEP)?.completedAt).toBe(
      step?.completedAt,
    );
    expect(await reportEvents(sessionId)).toHaveLength(2);
  });

  it('loads the complete stored record of a session', async () => {
    const { sessionId, deviceId } = await createApprovedSession();
    const data = await reportRepository.load(sessionId);

    expect(data.session.id).toBe(sessionId);
    expect(data.device?.id).toBe(deviceId);
    expect(data.method?.id).toBe(data.session.methodId);
    expect(data.tests).toHaveLength(9);
    expect(data.tests.map((test) => test.sequence)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(data.readings.length).toBeGreaterThan(0);
    expect(data.results.length).toBeGreaterThan(0);
    expect(data.graphs.length).toBeGreaterThan(0);
    // Every frozen criterion revision is loaded with its provenance.
    const frozen = new Set(data.tests.flatMap((test) => test.criteriaIds));
    expect(data.criteria.length).toBe(frozen.size);
    expect(data.criteria.every((criterion) => frozen.has(criterion.id))).toBe(true);
    expect(data.approvalRecords.map((record) => record.action)).toEqual([
      'SUBMIT',
      'REVIEW',
      'APPROVE',
    ]);
    expect(data.approvalRecords).toEqual(await approvalRepository.listBySession(sessionId));
    expect(data.attachments).toEqual([]);

    await expect(reportRepository.load('missing')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('produces a digest that identifies the exact record', async () => {
    const { sessionId } = await createApprovedSession();
    const data = await reportRepository.load(sessionId);
    const digest = await recordDigest(data);

    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(await recordDigest(await reportRepository.load(sessionId))).toBe(digest);

    // A different reading, or a different approval record, changes the digest.
    const reading = data.readings[0]!;
    const changedReading = {
      ...data,
      readings: [{ ...reading, values: { ...reading.values } }, ...data.readings.slice(1)],
    };
    const firstKey = Object.keys(reading.values)[0] as string;
    (changedReading.readings[0]!.values as Record<string, unknown>)[firstKey] = 0;
    expect(await recordDigest(changedReading)).not.toBe(digest);

    const changedHistory = { ...data, approvalRecords: data.approvalRecords.slice(0, 2) };
    expect(await recordDigest(changedHistory)).not.toBe(digest);
  });
});
