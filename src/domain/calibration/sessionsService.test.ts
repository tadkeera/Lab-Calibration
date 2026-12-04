import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/database';
import { calibrationEngine } from '@/domain/calibration/calibrationEngine';
import { dataEntryService } from '@/domain/calibration/dataEntryService';
import { sessionsRepository } from '@/domain/calibration/sessionsRepository';
import { sessionsService } from '@/domain/calibration/sessionsService';
import { TEST_CODES } from '@/domain/calibration/testDefinitions';
import { currentStep } from '@/domain/calibration/workflow';
import { CRITERIA_SEED } from '@/domain/criteria/seed';
import { devicesService } from '@/domain/devices/devicesService';
import { referenceEquipmentService } from '@/domain/reference-equipment/referenceEquipmentService';
import { ConflictError, PermissionDeniedError, ValidationError } from '@/domain/shared/errors';
import { ENGINEER_ID, MANAGER_ID, actorFor, resetDatabase } from '@/test/database';
import { validSessionData } from '@/test/hplcData';

const hplc = {
  name: 'HPLC',
  instrumentType: 'HPLC',
  manufacturer: 'PerkinElmer',
  model: '',
  serialNumber: '',
  idNumber: '',
  sopNumber: 'SOP-HPLC-01',
};

const environment = {
  temperatureC: 22.4,
  relativeHumidityPct: 48,
  ambientPressureHpa: 1008,
  notes: '',
};

async function createDevice(): Promise<string> {
  const engineer = await actorFor(ENGINEER_ID);
  const device = await devicesService.create(hplc, engineer);
  return device.id;
}

describe('sessionsService', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('denies session creation to the department manager', async () => {
    const manager = await actorFor(MANAGER_ID);
    const deviceId = await createDevice();
    await expect(sessionsService.create(deviceId, manager)).rejects.toBeInstanceOf(
      PermissionDeniedError,
    );
  });

  it('creates a session with the nine tests and an eleven-step workflow', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const deviceId = await createDevice();
    const session = await sessionsService.create(deviceId, engineer);

    expect(session.calibrationId).toMatch(/^CAL-\d{4}-\d{4}$/);
    expect(session.status).toBe('DRAFT');
    expect(session.approvalStatus).toBe('NOT_SUBMITTED');
    expect(session.overallStatus).toBe('NOT_EVALUATED');
    expect(session.officialDecision).toBe('NONE');
    expect(session.operatorId).toBe(engineer.userId);
    expect(session.sopReference).toBe('SOP-HPLC-01');
    expect(session.methodCode).toBe('HPLC-CAL-9T');
    expect(session.workflow).toHaveLength(11);
    expect(session.workflow.every((state) => state.status === 'PENDING')).toBe(true);
    expect(currentStep(session.workflow)).toBe(1);

    const tests = await sessionsRepository.listTests(session.id);
    expect(tests.map((test) => test.testCode)).toEqual([...TEST_CODES]);
    expect(tests.every((test) => test.status === 'NOT_STARTED')).toBe(true);
    expect(tests.every((test) => test.decision === 'NOT_EXECUTED')).toBe(true);
    expect(tests.every((test) => test.criteriaIds.length === 0)).toBe(true);

    const device = await db.devices.get(deviceId);
    expect(device?.calibrationStatus).toBe('IN_PROGRESS');

    const events = await db.audit_events.where('sessionId').equals(session.id).toArray();
    expect(events).toHaveLength(1);
    expect(events[0]?.action).toBe('CREATE');
  });

  it('allows only one open session per instrument', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const deviceId = await createDevice();
    await sessionsService.create(deviceId, engineer);
    await expect(sessionsService.create(deviceId, engineer)).rejects.toBeInstanceOf(ConflictError);
  });

  it('refuses to start a calibration for an archived instrument', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const manager = await actorFor(MANAGER_ID);
    const deviceId = await createDevice();
    await devicesService.archive(deviceId, 'Instrument decommissioned', manager);
    await expect(sessionsService.create(deviceId, engineer)).rejects.toBeInstanceOf(ConflictError);
  });

  it('requires an SOP number on the instrument before step 1 can be completed', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const deviceId = await createDevice();
    await devicesService.update(deviceId, { ...hplc, sopNumber: '' }, engineer);
    const session = await sessionsService.create(deviceId, engineer);

    await expect(
      sessionsService.completeInstrumentVerification(
        session.id,
        { referenceEquipmentIds: [], note: '' },
        engineer,
      ),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('completes instrument verification only with valid reference equipment', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const manager = await actorFor(MANAGER_ID);
    const deviceId = await createDevice();
    const session = await sessionsService.create(deviceId, engineer);

    const expired = await referenceEquipmentService.create(
      {
        name: 'Expired thermometer',
        category: 'THERMOMETER',
        manufacturer: '',
        model: '',
        serialNumber: '',
        idNumber: '',
        certificateNumber: 'CERT-OLD',
        calibratedBy: '',
        calibrationDate: '2019-01-01',
        expiryDate: '2020-01-01',
        uncertainty: '',
        notes: '',
      },
      manager,
    );
    await expect(
      sessionsService.completeInstrumentVerification(
        session.id,
        { referenceEquipmentIds: [expired.id], note: '' },
        engineer,
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    const valid = await referenceEquipmentService.create(
      {
        name: 'Reference thermometer',
        category: 'THERMOMETER',
        manufacturer: '',
        model: '',
        serialNumber: '',
        idNumber: '',
        certificateNumber: 'CERT-NEW',
        calibratedBy: '',
        calibrationDate: '2026-01-01',
        expiryDate: '2027-01-01',
        uncertainty: '',
        notes: '',
      },
      manager,
    );
    const updated = await sessionsService.completeInstrumentVerification(
      session.id,
      { referenceEquipmentIds: [valid.id, valid.id], note: 'Thermometer positioned in the oven' },
      engineer,
    );
    expect(updated.referenceEquipmentIds).toEqual([valid.id]);
    expect(updated.status).toBe('IN_PROGRESS');
    expect(updated.workflow[0]?.status).toBe('COMPLETE');
    expect(updated.workflow[0]?.completedBy).toBe(engineer.userId);
    expect(currentStep(updated.workflow)).toBe(2);
  });

  it('requires temperature and relative humidity for environmental verification', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const deviceId = await createDevice();
    const session = await sessionsService.create(deviceId, engineer);

    await expect(
      sessionsService.saveEnvironment(
        session.id,
        { ...environment, relativeHumidityPct: null },
        engineer,
      ),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      sessionsService.saveEnvironment(
        session.id,
        { ...environment, relativeHumidityPct: 140 },
        engineer,
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    const updated = await sessionsService.saveEnvironment(session.id, environment, engineer);
    expect(updated.environmental.temperatureC).toBe(22.4);
    expect(updated.workflow[1]?.status).toBe('COMPLETE');
  });

  it('freezes the acceptance criteria revisions when the tests are confirmed', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const deviceId = await createDevice();
    const session = await sessionsService.create(deviceId, engineer);

    await expect(sessionsService.confirmTests(session.id, engineer)).rejects.toBeInstanceOf(
      ConflictError,
    );
    await sessionsService.completeInstrumentVerification(
      session.id,
      { referenceEquipmentIds: [], note: '' },
      engineer,
    );
    await sessionsService.saveEnvironment(session.id, environment, engineer);
    const updated = await sessionsService.confirmTests(session.id, engineer);

    expect(updated.workflow[2]?.status).toBe('COMPLETE');
    expect(currentStep(updated.workflow)).toBe(4);

    const tests = await sessionsRepository.listTests(session.id);
    const frozenIds = tests.flatMap((test) => test.criteriaIds);
    expect(frozenIds).toHaveLength(CRITERIA_SEED.length);
    expect(new Set(frozenIds).size).toBe(CRITERIA_SEED.length);
    for (const test of tests) {
      const expected = CRITERIA_SEED.filter((criterion) => criterion.testCode === test.testCode);
      expect(test.criteriaIds.sort()).toEqual(expected.map((criterion) => criterion.id).sort());
    }
  });

  it('cancels an open session with a reason and frees the instrument', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const deviceId = await createDevice();
    const first = await sessionsService.create(deviceId, engineer);

    await expect(sessionsService.cancel(first.id, 'no', engineer)).rejects.toBeInstanceOf(
      ValidationError,
    );
    const cancelled = await sessionsService.cancel(
      first.id,
      'Pump failure during the test',
      engineer,
    );
    expect(cancelled.status).toBe('CANCELLED');
    expect((await db.devices.get(deviceId))?.calibrationStatus).toBe('NOT_CALIBRATED');

    const second = await sessionsService.create(deviceId, engineer);
    expect(second.calibrationId).not.toBe(first.calibrationId);
    expect(second.calibrationId.endsWith('-0002')).toBe(true);

    await sessionsService.cancel(second.id, 'Second attempt abandoned', engineer);
    await expect(
      sessionsService.completeInstrumentVerification(
        second.id,
        { referenceEquipmentIds: [], note: '' },
        engineer,
      ),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('keeps a calculated session active: it blocks a second session and can be cancelled', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const deviceId = await createDevice();
    const session = await sessionsService.create(deviceId, engineer);
    await sessionsService.completeInstrumentVerification(
      session.id,
      { referenceEquipmentIds: [], note: '' },
      engineer,
    );
    await sessionsService.saveEnvironment(session.id, environment, engineer);
    await sessionsService.confirmTests(session.id, engineer);
    const data = validSessionData();
    for (const code of TEST_CODES) {
      await dataEntryService.saveTestData(session.id, code, data[code], engineer);
    }
    await calibrationEngine.run(session.id, engineer);
    expect((await sessionsRepository.getById(session.id))?.status).toBe('CALCULATED');

    // The calibration is not finished: the instrument cannot receive a second session
    // and cannot be archived.
    await expect(sessionsService.create(deviceId, engineer)).rejects.toBeInstanceOf(ConflictError);
    await expect(
      devicesService.archive(deviceId, 'Instrument decommissioned', await actorFor(MANAGER_ID)),
    ).rejects.toBeInstanceOf(ConflictError);

    // Steps 1 to 3 are frozen once the session is calculated.
    await expect(
      sessionsService.saveEnvironment(session.id, environment, engineer),
    ).rejects.toBeInstanceOf(ConflictError);

    const cancelled = await sessionsService.cancel(
      session.id,
      'Pump failure during the test',
      engineer,
    );
    expect(cancelled.status).toBe('CANCELLED');
    await expect(
      sessionsService.cancel(session.id, 'Second attempt', engineer),
    ).rejects.toBeInstanceOf(ConflictError);
    const next = await sessionsService.create(deviceId, engineer);
    expect(next.calibrationId.endsWith('-0002')).toBe(true);
  });
});
