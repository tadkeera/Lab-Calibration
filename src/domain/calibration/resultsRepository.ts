import { db } from '@/core/db/database';
import type { EntityId } from '@/domain/shared/types';
import type { TestCode } from './testDefinitions';
import type { CalculatedResult, CalibrationGraph, RawReading } from './types';

/** Read access to raw readings, calculated results and graphs. */
export const resultsRepository = {
  /** Raw readings of a test in structure order. */
  async listReadings(testRecordId: EntityId): Promise<RawReading[]> {
    const readings = await db.raw_readings.where('testRecordId').equals(testRecordId).toArray();
    return readings.sort((a, b) => a.sequence - b.sequence);
  },

  async listSessionReadings(sessionId: EntityId): Promise<RawReading[]> {
    const readings = await db.raw_readings.where('sessionId').equals(sessionId).toArray();
    return readings.sort((a, b) => a.sequence - b.sequence);
  },

  /** Calculated results of a test, grouped by parameter in calculation order. */
  async listResults(testRecordId: EntityId): Promise<CalculatedResult[]> {
    const results = await db.calculated_results
      .where('testRecordId')
      .equals(testRecordId)
      .toArray();
    return results.sort((a, b) => a.id.localeCompare(b.id));
  },

  async listSessionResults(sessionId: EntityId): Promise<CalculatedResult[]> {
    const results = await db.calculated_results.where('sessionId').equals(sessionId).toArray();
    return results.sort((a, b) => a.id.localeCompare(b.id));
  },

  async listGraphs(testRecordId: EntityId): Promise<CalibrationGraph[]> {
    const graphs = await db.calibration_graphs.where('testRecordId').equals(testRecordId).toArray();
    return graphs.sort((a, b) => a.graphKey.localeCompare(b.graphKey));
  },

  async listSessionGraphs(sessionId: EntityId): Promise<CalibrationGraph[]> {
    const graphs = await db.calibration_graphs.where('sessionId').equals(sessionId).toArray();
    return graphs.sort((a, b) => a.graphKey.localeCompare(b.graphKey));
  },

  async getTestData(
    sessionId: EntityId,
    testCode: TestCode,
  ): Promise<{
    inputs: Record<string, unknown>;
    readings: { rowKey: string; values: Record<string, number | string | null> }[];
  } | null> {
    const test = await db.calibration_tests
      .where('[sessionId+testCode]')
      .equals([sessionId, testCode])
      .first();
    if (!test) return null;
    const readings = await this.listReadings(test.id);
    return {
      inputs: test.inputs,
      readings: readings.map((reading) => ({ rowKey: reading.rowKey, values: reading.values })),
    };
  },
};
