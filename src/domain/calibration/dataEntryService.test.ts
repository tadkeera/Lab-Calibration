import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/database';
import { dataEntryService } from '@/domain/calibration/dataEntryService';
import { resultsRepository } from '@/domain/calibration/resultsRepository';
import { sessionsRepository } from '@/domain/calibration/sessionsRepository';
import { sessionsService } from '@/domain/calibration/sessionsService';
import { currentStep } from '@/domain/calibration/workflow';
import { devicesService } from '@/domain/devices/devicesService';
import { ConflictError, PermissionDeniedError, ValidationError } from '@/domain/shared/errors';
import { ENGINEER_ID, MANAGER_ID, actorFor, resetDatabase } from '@/test/database';
import { validTestData } from '@/test/hplcData';
import { createSessionAtStep4, hplc } from '@/test/session';

describe('dataEntryService', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('denies data entry to a profile without the permission', async () => {
    const { session } = await createSessionAtStep4();
    const manager = await actorFor(MANAGER_ID);
    await expect(
      dataEntryService.saveTestData(session.id, 'HPLC-01', validTestData('HPLC-01'), manager),
    ).rejects.toBeInstanceOf(PermissionDeniedError);
  });

  it('refuses data entry before the test selection is confirmed', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const device = await devicesService.create(hplc, engineer);
    const session = await sessionsService.create(device.id, engineer);
    await expect(
      dataEntryService.saveTestData(session.id, 'HPLC-01', validTestData('HPLC-01'), engineer),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('stores the readings exactly as entered', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    const data = validTestData('HPLC-01');
    // A time with more digits than a display would show: it must not be rounded.
    // The decimal string becomes the nearest double once, in the test itself.
    const recordedTime = Number('9.964123456789012');
    data.readings[0] = {
      rowKey: 'S1-R01',
      values: { ...data.readings[0]?.values, timeMin: recordedTime },
    };

    const test = await dataEntryService.saveTestData(session.id, 'HPLC-01', data, engineer);
    expect(test.status).toBe('IN_PROGRESS');
    expect(test.decision).toBe('NOT_EXECUTED');
    expect(test.outcome).toBe('NOT_EVALUATED');
    expect(test.inputs).toEqual({
      collectionVessel: 'Class A 10 mL flask · EQ-1',
      timingMethod: 'Stopwatch',
    });

    const readings = await resultsRepository.listReadings(test.id);
    expect(readings).toHaveLength(30);
    expect(readings.map((reading) => reading.sequence)).toEqual(
      Array.from({ length: 30 }, (_, index) => index + 1),
    );
    const first = readings[0];
    expect(first?.values.timeMin).toBe(recordedTime);
    expect(first?.values.volumeMl).toBe(10);
    expect(first?.values.setFlowMlMin).toBe(1);
    expect(first?.revision).toBe(1);
    expect(first?.createdBy).toBe(engineer.userId);

    const events = await db.audit_events.where('sessionId').equals(session.id).toArray();
    const saved = events.filter((event) => event.entity === 'calibration_test');
    expect(saved).toHaveLength(1);
    expect(saved[0]?.action).toBe('UPDATE');
  });

  it('keeps a missing value missing instead of storing zero', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    const data = validTestData('HPLC-01');
    data.readings[4] = { rowKey: 'S1-R05', values: { ...data.readings[4]?.values, timeMin: null } };

    const test = await dataEntryService.saveTestData(session.id, 'HPLC-01', data, engineer);
    const readings = await resultsRepository.listReadings(test.id);
    expect(readings.find((reading) => reading.rowKey === 'S1-R05')?.values.timeMin).toBeNull();
  });

  it('accepts an empty draft and reports the test as not started', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    const test = await dataEntryService.saveTestData(
      session.id,
      'HPLC-04',
      { inputs: {}, readings: [] },
      engineer,
    );
    expect(test.status).toBe('NOT_STARTED');
    expect(await resultsRepository.listReadings(test.id)).toHaveLength(0);
  });

  it('stores a confirmation only when it is ticked', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    const data = validTestData('HPLC-04');
    data.inputs.conditionsVerified = false;
    const test = await dataEntryService.saveTestData(session.id, 'HPLC-04', data, engineer);
    expect(test.inputs).not.toHaveProperty('conditionsVerified');
  });

  it('rejects rows, columns and fields that are not part of the test', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    const data = validTestData('HPLC-03');

    await expect(
      dataEntryService.saveTestData(
        session.id,
        'HPLC-03',
        { ...data, readings: [...data.readings, { rowKey: 'PT-05', values: {} }] },
        engineer,
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      dataEntryService.saveTestData(
        session.id,
        'HPLC-03',
        {
          ...data,
          readings: data.readings.map((reading) =>
            reading.rowKey === 'PT-01'
              ? { ...reading, values: { ...reading.values, extra: 1 } }
              : reading,
          ),
        },
        engineer,
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      dataEntryService.saveTestData(
        session.id,
        'HPLC-03',
        { ...data, inputs: { ...data.inputs, unknownField: 'x' } },
        engineer,
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects impossible measurements', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    const data = validTestData('HPLC-01');
    data.readings[0] = { rowKey: 'S1-R01', values: { ...data.readings[0]?.values, timeMin: 0 } };

    const error = await dataEntryService
      .saveTestData(session.id, 'HPLC-01', data, engineer)
      .catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(ValidationError);
    expect((error as ValidationError).issues[0]).toContain('S1-R01.timeMin');
    expect(await db.raw_readings.count()).toBe(0);
  });

  it('increments the revision of a changed row and ignores an unchanged save', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    const data = validTestData('HPLC-02');
    const first = await dataEntryService.saveTestData(session.id, 'HPLC-02', data, engineer);

    const unchanged = await dataEntryService.saveTestData(session.id, 'HPLC-02', data, engineer);
    expect(unchanged.updatedAt).toBe(first.updatedAt);

    data.readings[0] = {
      rowKey: 'LAMP-01',
      values: { ...data.readings[0]?.values, accumulatedHours: 700 },
    };
    const changed = await dataEntryService.saveTestData(session.id, 'HPLC-02', data, engineer);
    expect(changed.updatedAt).not.toBe(first.updatedAt);

    const readings = await resultsRepository.listReadings(changed.id);
    expect(readings[0]?.revision).toBe(2);
    expect(readings[0]?.values.accumulatedHours).toBe(700);

    const events = await db.audit_events
      .where('sessionId')
      .equals(session.id)
      .filter((event) => event.entity === 'calibration_test')
      .toArray();
    expect(events).toHaveLength(2);
    // Audit identifiers are random, so the event that carries the previous row values
    // is located by its content rather than by its position.
    const previous = events
      .map(
        (event) =>
          event.previousValue as { rows?: Record<string, { accumulatedHours: number }> } | null,
      )
      .find((value) => value?.rows?.['LAMP-01'] !== undefined);
    expect(previous?.rows?.['LAMP-01']?.accumulatedHours).toBe(620);
  });

  it('removes a row that is no longer part of the payload', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    const data = validTestData('HPLC-04');
    const test = await dataEntryService.saveTestData(session.id, 'HPLC-04', data, engineer);
    expect(await resultsRepository.listReadings(test.id)).toHaveLength(5);

    const withoutLast = { ...data, readings: data.readings.slice(0, 4) };
    await dataEntryService.saveTestData(session.id, 'HPLC-04', withoutLast, engineer);
    const readings = await resultsRepository.listReadings(test.id);
    expect(readings.map((reading) => reading.rowKey)).toEqual([
      'INJ-01',
      'INJ-02',
      'INJ-03',
      'INJ-04',
    ]);
  });

  it('returns the stored data of a test', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    await dataEntryService.saveTestData(session.id, 'HPLC-08', validTestData('HPLC-08'), engineer);

    const stored = await dataEntryService.getTestData(session.id, 'HPLC-08');
    expect(stored?.readings).toHaveLength(2);
    expect(stored?.readings[0]?.values.peakArea).toBe(2500000);
    expect(await dataEntryService.getTestData(session.id, 'HPLC-01')).toEqual({
      inputs: {},
      readings: [],
    });
  });

  it('records the operator remarks on the test', async () => {
    const { session } = await createSessionAtStep4();
    const engineer = await actorFor(ENGINEER_ID);
    const test = await dataEntryService.saveTestData(
      session.id,
      'HPLC-05',
      { ...validTestData('HPLC-05'), remarks: 'Baseline stable before the scan' },
      engineer,
    );
    expect(test.remarks).toBe('Baseline stable before the scan');
    expect((await sessionsRepository.getTest(session.id, 'HPLC-05'))?.remarks).toBe(
      'Baseline stable before the scan',
    );
    expect(currentStep(session.workflow)).toBe(4);
  });
});
