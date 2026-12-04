import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/database';
import { approvalRepository } from '@/domain/calibration/approvalRepository';
import { approvalService } from '@/domain/calibration/approvalService';
import { calibrationEngine } from '@/domain/calibration/calibrationEngine';
import { dataEntryService } from '@/domain/calibration/dataEntryService';
import { sessionsRepository } from '@/domain/calibration/sessionsRepository';
import { sessionsService } from '@/domain/calibration/sessionsService';
import { TEST_CODES } from '@/domain/calibration/testDefinitions';
import { currentStep } from '@/domain/calibration/workflow';
import { criteriaRepository } from '@/domain/criteria/criteriaRepository';
import { criteriaService } from '@/domain/criteria/criteriaService';
import { devicesService } from '@/domain/devices/devicesService';
import { HPLC_METHOD_ID } from '@/domain/methods/seed';
import { ConflictError, PermissionDeniedError, ValidationError } from '@/domain/shared/errors';
import { ENGINEER_ID, MANAGER_ID, actorFor, resetDatabase } from '@/test/database';
import { validSessionData, validTestData } from '@/test/hplcData';
import { createSessionAtStep4, environment } from '@/test/session';

/**
 * Review and approval workflow.
 *
 * The fixtures use the seeded criteria, none of which is approved: a calculated
 * session is therefore pending review until the criteria are approved and the
 * compatibility is verified in the test itself.
 */

const submission = {
  technicalRemarks: 'All nine tests executed; no deviation from the procedure.',
  deviations: '',
  rawDataArchiveLocation: 'Archive cabinet A · shelf 3',
  attachmentReferences: 'Chromatograms CH-01 … CH-09',
  confirmedReview: true,
};

const review = {
  checklist: {
    rawData: true,
    calculations: true,
    graphs: true,
    criteria: true,
    attachments: true,
  },
  overallAssessment: 'Raw data, calculations, graphs and criteria reviewed.',
  openDeviations: '',
  testNotes: { 'HPLC-02': 'Lamp hours checked against the maintenance log' },
};

async function enterAllData(sessionId: string): Promise<void> {
  const engineer = await actorFor(ENGINEER_ID);
  const data = validSessionData();
  for (const code of TEST_CODES) {
    await dataEntryService.saveTestData(sessionId, code, data[code], engineer);
  }
}

/** Session whose nine tests are calculated with the seeded (unapproved) criteria. */
async function createCalculatedSession(): Promise<{ sessionId: string; deviceId: string }> {
  const engineer = await actorFor(ENGINEER_ID);
  const { session, deviceId } = await createSessionAtStep4();
  await enterAllData(session.id);
  await calibrationEngine.run(session.id, engineer);
  return { sessionId: session.id, deviceId };
}

/** Approves every pending criterion and verifies the compatibility of the instrument. */
async function makeOverallPassPossible(deviceId: string): Promise<void> {
  const manager = await actorFor(MANAGER_ID);
  const criteria = await criteriaRepository.listCurrent();
  for (const criterion of criteria) {
    if (criterion.approvalStatus === 'PENDING_TECHNICAL_APPROVAL') {
      await criteriaService.approve(criterion.id, 'Approved for the calibration', manager);
    }
  }
  await devicesService.verifyCompatibility(
    deviceId,
    { methodId: HPLC_METHOD_ID, status: 'VERIFIED', note: 'Method verified for this instrument' },
    manager,
  );
}

async function submitAndReview(sessionId: string): Promise<void> {
  const engineer = await actorFor(ENGINEER_ID);
  const manager = await actorFor(MANAGER_ID);
  await approvalService.submit(sessionId, submission, engineer);
  await approvalService.review(sessionId, review, manager);
}

async function auditActions(sessionId: string): Promise<string[]> {
  const events = await db.audit_events.where('sessionId').equals(sessionId).toArray();
  return events.map((event) => event.action);
}

describe('approvalService', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('allows only the engineer to submit and only the manager to review or decide', async () => {
    const { sessionId } = await createCalculatedSession();
    const engineer = await actorFor(ENGINEER_ID);
    const manager = await actorFor(MANAGER_ID);

    await expect(approvalService.submit(sessionId, submission, manager)).rejects.toBeInstanceOf(
      PermissionDeniedError,
    );
    await expect(approvalService.review(sessionId, review, engineer)).rejects.toBeInstanceOf(
      PermissionDeniedError,
    );
    await expect(
      approvalService.approve(sessionId, { reason: '', confirmed: true }, engineer),
    ).rejects.toBeInstanceOf(PermissionDeniedError);
    await expect(
      approvalService.reject(sessionId, 'Not acceptable', engineer),
    ).rejects.toBeInstanceOf(PermissionDeniedError);
    await expect(
      approvalService.requestCorrection(sessionId, 'Please correct', engineer),
    ).rejects.toBeInstanceOf(PermissionDeniedError);

    // The submission itself must be confirmed by the engineer.
    await expect(
      approvalService.submit(sessionId, { ...submission, confirmedReview: false }, engineer),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('refuses to submit an incomplete calibration', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const { session } = await createSessionAtStep4();

    await expect(approvalService.submit(session.id, submission, engineer)).rejects.toBeInstanceOf(
      ConflictError,
    );

    // One test with data is not a calibration.
    await dataEntryService.saveTestData(session.id, 'HPLC-08', validTestData('HPLC-08'), engineer);
    await expect(approvalService.submit(session.id, submission, engineer)).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect((await sessionsRepository.getById(session.id))?.status).toBe('IN_PROGRESS');
  });

  it('submits a calculated calibration and blocks further changes', async () => {
    const { sessionId, deviceId } = await createCalculatedSession();
    const engineer = await actorFor(ENGINEER_ID);

    const submitted = await approvalService.submit(sessionId, submission, engineer);
    expect(submitted.status).toBe('SUBMITTED');
    expect(submitted.approvalStatus).toBe('PENDING');
    expect(submitted.revision).toBe(1);
    expect(submitted.submittedAt).not.toBeNull();
    expect(submitted.submittedBy).toBe(engineer.userId);
    expect(submitted.rawDataArchiveLocation).toBe(submission.rawDataArchiveLocation);
    expect(submitted.attachmentReferences).toBe(submission.attachmentReferences);
    expect((await db.devices.get(deviceId))?.calibrationStatus).toBe('PENDING_APPROVAL');

    const records = await approvalRepository.listBySession(sessionId);
    expect(records).toHaveLength(1);
    expect(records[0]?.action).toBe('SUBMIT');
    expect(records[0]?.previousStatus).toBe('CALCULATED');
    expect(records[0]?.newStatus).toBe('SUBMITTED');
    expect(records[0]?.details).toMatchObject({
      rawDataArchiveLocation: submission.rawDataArchiveLocation,
    });
    expect(await auditActions(sessionId)).toContain('SUBMIT');

    // Raw data and calculation are frozen while the calibration is submitted.
    await expect(
      dataEntryService.saveTestData(sessionId, 'HPLC-08', validTestData('HPLC-08'), engineer),
    ).rejects.toBeInstanceOf(ConflictError);
    await expect(calibrationEngine.run(sessionId, engineer)).rejects.toBeInstanceOf(ConflictError);
    await expect(approvalService.submit(sessionId, submission, engineer)).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it('requires every review item, an assessment and known test codes', async () => {
    const { sessionId } = await createCalculatedSession();
    const engineer = await actorFor(ENGINEER_ID);
    const manager = await actorFor(MANAGER_ID);
    await approvalService.submit(sessionId, submission, engineer);

    await expect(
      approvalService.review(
        sessionId,
        { ...review, checklist: { ...review.checklist, attachments: false } },
        manager,
      ),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      approvalService.review(sessionId, { ...review, overallAssessment: 'ok' }, manager),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      approvalService.review(sessionId, { ...review, testNotes: { 'HPLC-99': 'x' } }, manager),
    ).rejects.toBeInstanceOf(ValidationError);
    expect((await sessionsRepository.getById(sessionId))?.status).toBe('SUBMITTED');
  });

  it('completes the technical review and reopens it for a correction', async () => {
    const { sessionId, deviceId } = await createCalculatedSession();
    const engineer = await actorFor(ENGINEER_ID);
    const manager = await actorFor(MANAGER_ID);
    await approvalService.submit(sessionId, submission, engineer);

    const reviewed = await approvalService.review(sessionId, review, manager);
    expect(reviewed.status).toBe('UNDER_REVIEW');
    expect(reviewed.reviewedBy).toBe(manager.userId);
    expect(reviewed.reviewedByName).toBe(manager.userName);
    expect(reviewed.workflow.find((state) => state.step === 9)?.status).toBe('COMPLETE');
    expect(currentStep(reviewed.workflow)).toBe(10);
    const reviewedTests = await sessionsRepository.listTests(sessionId);
    expect(reviewedTests.every((test) => test.status === 'REVIEWED')).toBe(true);

    // A correction needs a reason and reopens the review and the decision.
    await expect(
      approvalService.requestCorrection(sessionId, 'no', manager),
    ).rejects.toBeInstanceOf(ValidationError);
    const returned = await approvalService.requestCorrection(
      sessionId,
      'Lamp hours do not match the maintenance log',
      manager,
    );
    expect(returned.status).toBe('CORRECTION_REQUESTED');
    expect(returned.approvalStatus).toBe('CORRECTION_REQUESTED');
    expect(returned.workflow.find((state) => state.step === 9)?.status).toBe('PENDING');
    expect(returned.workflow.find((state) => state.step === 10)?.status).toBe('PENDING');
    expect((await db.devices.get(deviceId))?.calibrationStatus).toBe('IN_PROGRESS');
    const tests = await sessionsRepository.listTests(sessionId);
    expect(tests.every((test) => test.status === 'CALCULATED')).toBe(true);

    // The engineer corrects the raw data and runs the calculation again.
    const lamp = validTestData('HPLC-02');
    await dataEntryService.saveTestData(
      sessionId,
      'HPLC-02',
      {
        ...lamp,
        readings: lamp.readings.map((row) => ({
          ...row,
          values: { ...row.values, accumulatedHours: 625 },
        })),
      },
      engineer,
    );
    expect((await sessionsRepository.getById(sessionId))?.status).toBe('IN_PROGRESS');
    const rerun = await calibrationEngine.run(sessionId, engineer);
    expect(rerun.calculatedCount).toBe(9);
    const corrected = await sessionsRepository.getById(sessionId);
    expect(corrected?.status).toBe('CALCULATED');
    expect(corrected?.approvalStatus).toBe('CORRECTION_REQUESTED');

    // The resubmission is a new traceable revision.
    await expect(approvalService.submit(sessionId, submission, engineer)).rejects.toBeInstanceOf(
      ConflictError,
    );
    const resubmitted = await approvalService.resubmit(sessionId, submission, engineer);
    expect(resubmitted.status).toBe('SUBMITTED');
    expect(resubmitted.approvalStatus).toBe('PENDING');
    expect(resubmitted.revision).toBe(2);

    const records = await approvalRepository.listBySession(sessionId);
    expect(records.map((record) => record.action)).toEqual([
      'SUBMIT',
      'REVIEW',
      'REQUEST_CORRECTION',
      'RESUBMIT',
    ]);
    expect(records.map((record) => record.sessionRevision)).toEqual([1, 1, 1, 2]);
    expect(records[1]?.details).toMatchObject({ overallAssessment: review.overallAssessment });
    expect(records[2]?.reason).toBe('Lamp hours do not match the maintenance log');
    const actions = await auditActions(sessionId);
    for (const action of ['SUBMIT', 'REVIEW', 'REQUEST_CORRECTION', 'RESUBMIT']) {
      expect(actions).toContain(action);
    }
  });

  it('requires the technical review before an approval', async () => {
    const { sessionId } = await createCalculatedSession();
    const engineer = await actorFor(ENGINEER_ID);
    const manager = await actorFor(MANAGER_ID);
    await approvalService.submit(sessionId, submission, engineer);

    await expect(
      approvalService.approve(sessionId, { reason: '', confirmed: true }, manager),
    ).rejects.toBeInstanceOf(ConflictError);
    expect((await sessionsRepository.getById(sessionId))?.status).toBe('SUBMITTED');
  });

  it('never approves a calibration whose overall result is pending review', async () => {
    const { sessionId } = await createCalculatedSession();
    const manager = await actorFor(MANAGER_ID);
    await submitAndReview(sessionId);
    const before = await sessionsRepository.getById(sessionId);
    expect(before?.overallStatus).toBe('PENDING_REVIEW');

    await expect(
      approvalService.approve(sessionId, { reason: 'Looks fine', confirmed: true }, manager),
    ).rejects.toBeInstanceOf(ConflictError);
    expect((await sessionsRepository.getById(sessionId))?.status).toBe('UNDER_REVIEW');
    expect(await approvalRepository.listBySession(sessionId)).toHaveLength(2);

    // The decision itself must be confirmed.
    await expect(
      approvalService.approve(sessionId, { reason: '', confirmed: false }, manager),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('issues an official PASS only after criteria approval and compatibility verification', async () => {
    const { sessionId, deviceId } = await createCalculatedSession();
    const engineer = await actorFor(ENGINEER_ID);
    const manager = await actorFor(MANAGER_ID);

    // The criteria are approved and the compatibility is verified, then the
    // calculation is run again: only then can the overall result be PASS.
    await makeOverallPassPossible(deviceId);
    const rerun = await calibrationEngine.run(sessionId, engineer);
    expect(rerun.overallStatus).toBe('PASS');
    expect(rerun.reasons).toEqual([]);
    const calculated = await sessionsRepository.getById(sessionId);
    expect(calculated?.officialDecision).toBe('PROVISIONAL');

    await submitAndReview(sessionId);
    const approved = await approvalService.approve(
      sessionId,
      { reason: 'Approved for release', confirmed: true },
      manager,
    );
    expect(approved.status).toBe('APPROVED');
    expect(approved.approvalStatus).toBe('APPROVED');
    expect(approved.officialDecision).toBe('OFFICIAL_PASS');
    expect(approved.lockedAt).not.toBeNull();
    expect(approved.lockedBy).toBe(manager.userId);
    expect(approved.approvedByName).toBe(manager.userName);
    expect(approved.workflow.find((state) => state.step === 10)?.status).toBe('COMPLETE');
    expect(currentStep(approved.workflow)).toBe(11);

    const device = await db.devices.get(deviceId);
    expect(device?.calibrationStatus).toBe('CALIBRATED_PASS');
    expect(device?.lastCalibrationDate).toBe(approved.calibrationDate);

    // The approved record is locked against ordinary editing.
    await expect(
      dataEntryService.saveTestData(sessionId, 'HPLC-08', validTestData('HPLC-08'), engineer),
    ).rejects.toBeInstanceOf(ConflictError);
    await expect(calibrationEngine.run(sessionId, engineer)).rejects.toBeInstanceOf(ConflictError);
    await expect(
      sessionsService.cancel(sessionId, 'Changed my mind', engineer),
    ).rejects.toBeInstanceOf(ConflictError);
    await expect(
      approvalService.requestCorrection(sessionId, 'Please correct', manager),
    ).rejects.toBeInstanceOf(ConflictError);
    await expect(approvalService.reject(sessionId, 'Rejected', manager)).rejects.toBeInstanceOf(
      ConflictError,
    );

    const records = await approvalRepository.listBySession(sessionId);
    expect(records.map((record) => record.action)).toEqual(['SUBMIT', 'REVIEW', 'APPROVE']);
    expect(records[2]?.reason).toBe('Approved for release');
    expect(await auditActions(sessionId)).toContain('APPROVE');

    // The instrument is free for the next calibration.
    const next = await sessionsService.create(deviceId, engineer);
    expect(next.status).toBe('DRAFT');
  });

  it('records an official FAIL when a mandatory test fails', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const manager = await actorFor(MANAGER_ID);
    const { session, deviceId } = await createSessionAtStep4();
    const data = validSessionData();
    const lamp = data['HPLC-02'];
    data['HPLC-02'] = {
      ...lamp,
      readings: lamp.readings.map((row) => ({
        ...row,
        values: { ...row.values, accumulatedHours: 1250 },
      })),
    };
    for (const code of TEST_CODES) {
      await dataEntryService.saveTestData(session.id, code, data[code], engineer);
    }
    const run = await calibrationEngine.run(session.id, engineer);
    expect(run.overallStatus).toBe('FAIL');

    await submitAndReview(session.id);
    const approved = await approvalService.approve(
      session.id,
      { reason: 'Failed calibration recorded', confirmed: true },
      manager,
    );
    expect(approved.status).toBe('APPROVED');
    expect(approved.officialDecision).toBe('OFFICIAL_FAIL');
    expect(approved.overallStatus).toBe('FAIL');
    expect((await db.devices.get(deviceId))?.calibrationStatus).toBe('CALIBRATED_FAIL');
  });

  it('rejects a calibration with a reason and frees the instrument', async () => {
    const { sessionId, deviceId } = await createCalculatedSession();
    const engineer = await actorFor(ENGINEER_ID);
    const manager = await actorFor(MANAGER_ID);
    await approvalService.submit(sessionId, submission, engineer);

    await expect(approvalService.reject(sessionId, 'no', manager)).rejects.toBeInstanceOf(
      ValidationError,
    );
    const rejected = await approvalService.reject(
      sessionId,
      'Raw data archive could not be located',
      manager,
    );
    expect(rejected.status).toBe('REJECTED');
    expect(rejected.approvalStatus).toBe('REJECTED');
    expect(rejected.officialDecision).toBe('PROVISIONAL');
    expect((await db.devices.get(deviceId))?.calibrationStatus).toBe('NOT_CALIBRATED');
    expect(await auditActions(sessionId)).toContain('REJECT');

    await expect(
      dataEntryService.saveTestData(sessionId, 'HPLC-08', validTestData('HPLC-08'), engineer),
    ).rejects.toBeInstanceOf(ConflictError);
    const next = await sessionsService.create(deviceId, engineer);
    expect(next.status).toBe('DRAFT');
  });

  it('supersedes the previous approved calibration when a new one is approved', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const manager = await actorFor(MANAGER_ID);
    const first = await createCalculatedSession();
    await makeOverallPassPossible(first.deviceId);
    await calibrationEngine.run(first.sessionId, engineer);
    await submitAndReview(first.sessionId);
    await approvalService.approve(
      first.sessionId,
      { reason: 'First approval', confirmed: true },
      manager,
    );

    // The next calibration of the same instrument.
    const second = await sessionsService.create(first.deviceId, engineer);
    await sessionsService.completeInstrumentVerification(
      second.id,
      { referenceEquipmentIds: [], note: '' },
      engineer,
    );
    await sessionsService.saveEnvironment(second.id, environment, engineer);
    await sessionsService.confirmTests(second.id, engineer);
    await enterAllData(second.id);
    const run = await calibrationEngine.run(second.id, engineer);
    expect(run.overallStatus).toBe('PASS');
    await submitAndReview(second.id);
    const approved = await approvalService.approve(
      second.id,
      { reason: 'Second approval', confirmed: true },
      manager,
    );

    expect(approved.supersedesId).toBe(first.sessionId);
    const superseded = await sessionsRepository.getById(first.sessionId);
    expect(superseded?.status).toBe('SUPERSEDED');
    expect(superseded?.approvalStatus).toBe('APPROVED');
    expect(superseded?.officialDecision).toBe('OFFICIAL_PASS');
  });
});
