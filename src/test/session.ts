import { approvalService } from '@/domain/calibration/approvalService';
import { calibrationEngine } from '@/domain/calibration/calibrationEngine';
import { dataEntryService } from '@/domain/calibration/dataEntryService';
import { sessionsService } from '@/domain/calibration/sessionsService';
import { TEST_CODES } from '@/domain/calibration/testDefinitions';
import type { CalibrationSession } from '@/domain/calibration/types';
import { criteriaRepository } from '@/domain/criteria/criteriaRepository';
import { criteriaService } from '@/domain/criteria/criteriaService';
import { devicesService } from '@/domain/devices/devicesService';
import { HPLC_METHOD_ID } from '@/domain/methods/seed';
import { ENGINEER_ID, MANAGER_ID, actorFor } from './database';
import { validSessionData } from './hplcData';

/** Instrument used by the service tests. */
export const hplc = {
  name: 'HPLC',
  instrumentType: 'HPLC',
  manufacturer: 'PerkinElmer',
  model: '',
  serialNumber: '',
  idNumber: '',
  sopNumber: 'SOP-HPLC-01',
};

export const environment = {
  temperatureC: 22.4,
  relativeHumidityPct: 48,
  ambientPressureHpa: 1008,
  notes: '',
};

/**
 * Creates an instrument and a session whose steps 1–3 are complete, so that raw data
 * can be entered (step 4).
 */
export async function createSessionAtStep4(): Promise<{
  session: CalibrationSession;
  deviceId: string;
}> {
  const engineer = await actorFor(ENGINEER_ID);
  const device = await devicesService.create(hplc, engineer);
  const session = await sessionsService.create(device.id, engineer);
  await sessionsService.completeInstrumentVerification(
    session.id,
    { referenceEquipmentIds: [], note: '' },
    engineer,
  );
  await sessionsService.saveEnvironment(session.id, environment, engineer);
  const confirmed = await sessionsService.confirmTests(session.id, engineer);
  return { session: confirmed, deviceId: device.id };
}

/** Details the engineer records when submitting a calibration. */
export const TEST_SUBMISSION = {
  technicalRemarks: 'All nine tests executed; no deviation from the procedure.',
  deviations: '',
  rawDataArchiveLocation: 'Archive cabinet A · shelf 3',
  attachmentReferences: 'Chromatograms CH-01 … CH-09',
  confirmedReview: true,
};

/** Reason the manager gives when a correction is requested. */
export const TEST_CORRECTION_REASON = 'Approve the mandatory criteria and verify the compatibility';

/** Technical review of the department manager. */
export const TEST_REVIEW = {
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

/** Enters the complete, valid raw data of the nine tests. */
export async function enterAllData(sessionId: string): Promise<void> {
  const engineer = await actorFor(ENGINEER_ID);
  const data = validSessionData();
  for (const code of TEST_CODES) {
    await dataEntryService.saveTestData(sessionId, code, data[code], engineer);
  }
}

/** Session whose nine tests are calculated with the seeded (unapproved) criteria. */
export async function createCalculatedSession(): Promise<{
  sessionId: string;
  deviceId: string;
}> {
  const engineer = await actorFor(ENGINEER_ID);
  const { session, deviceId } = await createSessionAtStep4();
  await enterAllData(session.id);
  await calibrationEngine.run(session.id, engineer);
  return { sessionId: session.id, deviceId };
}

/** Session submitted by the engineer and waiting for the technical review. */
export async function createSubmittedSession(): Promise<{
  sessionId: string;
  deviceId: string;
}> {
  const engineer = await actorFor(ENGINEER_ID);
  const { sessionId, deviceId } = await createCalculatedSession();
  await approvalService.submit(sessionId, TEST_SUBMISSION, engineer);
  return { sessionId, deviceId };
}

/** Session reviewed by the manager, who requested a correction. */
export async function createCorrectionRequestedSession(): Promise<{
  sessionId: string;
  deviceId: string;
}> {
  const manager = await actorFor(MANAGER_ID);
  const { sessionId, deviceId } = await createSubmittedSession();
  await approvalService.review(sessionId, TEST_REVIEW, manager);
  await approvalService.requestCorrection(sessionId, TEST_CORRECTION_REASON, manager);
  return { sessionId, deviceId };
}

/** Approves every pending criterion and verifies the compatibility of the instrument. */
export async function makeOverallPassPossible(deviceId: string): Promise<void> {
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

/**
 * Approved session with an official PASS: the criteria are approved, the
 * compatibility is verified, the calculation is run again and the calibration goes
 * through submission, technical review and approval.
 */
export async function createApprovedSession(): Promise<{
  sessionId: string;
  deviceId: string;
}> {
  const engineer = await actorFor(ENGINEER_ID);
  const manager = await actorFor(MANAGER_ID);
  const { sessionId, deviceId } = await createCalculatedSession();
  await makeOverallPassPossible(deviceId);
  await calibrationEngine.run(sessionId, engineer);
  await approvalService.submit(sessionId, TEST_SUBMISSION, engineer);
  await approvalService.review(sessionId, TEST_REVIEW, manager);
  await approvalService.approve(sessionId, { reason: '', confirmed: true }, manager);
  return { sessionId, deviceId };
}
