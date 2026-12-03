import { db } from '@/core/db/database';
import type { EntityId } from '@/domain/shared/types';
import type { TestCode } from './testDefinitions';
import type { CalibrationSession, CalibrationTestRecord } from './types';

/** Read access to calibration sessions and their test records. */
export const sessionsRepository = {
  /** All sessions, newest first. */
  async list(): Promise<CalibrationSession[]> {
    const sessions = await db.calibration_sessions.toArray();
    return sessions.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async listByDevice(deviceId: EntityId): Promise<CalibrationSession[]> {
    const sessions = await db.calibration_sessions.where('deviceId').equals(deviceId).toArray();
    return sessions.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  getById(id: EntityId): Promise<CalibrationSession | undefined> {
    return db.calibration_sessions.get(id);
  },

  getByCalibrationId(calibrationId: string): Promise<CalibrationSession | undefined> {
    return db.calibration_sessions.where('calibrationId').equals(calibrationId).first();
  },

  /** Test records of a session in execution order. */
  async listTests(sessionId: EntityId): Promise<CalibrationTestRecord[]> {
    const tests = await db.calibration_tests.where('sessionId').equals(sessionId).toArray();
    return tests.sort((a, b) => a.sequence - b.sequence);
  },

  async getTest(
    sessionId: EntityId,
    testCode: TestCode,
  ): Promise<CalibrationTestRecord | undefined> {
    return db.calibration_tests.where('[sessionId+testCode]').equals([sessionId, testCode]).first();
  },
};
