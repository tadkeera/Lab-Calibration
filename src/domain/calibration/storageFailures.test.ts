/**
 * Failure-path tests: storage quota, damaged backup files and refused restores.
 *
 * A write that fails must never leave a half-written record behind, and a file that
 * cannot be trusted must never be restored. The quota error is simulated by making
 * one IndexedDB operation reject with a `QuotaExceededError`, which is what a
 * browser does when the origin has no space left.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/database';
import { backupService } from '@/domain/backup/backupService';
import { calibrationEngine } from '@/domain/calibration/calibrationEngine';
import { dataEntryService } from '@/domain/calibration/dataEntryService';
import { SETTINGS_KEYS } from '@/domain/settings/types';
import { ValidationError } from '@/domain/shared/errors';
import { ADMIN_ID, ENGINEER_ID, actorFor, resetDatabase } from '@/test/database';
import { validTestData } from '@/test/hplcData';
import { createCalculatedSession, createSessionAtStep4 } from '@/test/session';

function quotaExceeded(): DOMException {
  return new DOMException('The quota has been exceeded.', 'QuotaExceededError');
}

/**
 * Makes one Dexie table operation fail once, with a quota error.
 *
 * Pass the table as the service reaches it: `db.table(name)` for the backup service
 * and `db.<name>` for the other services (Dexie keeps two instances of each table).
 */
function failOnce<T extends object>(target: T, method: keyof T): ReturnType<typeof vi.spyOn> {
  const spy = vi.spyOn(target, method as never);
  spy.mockImplementationOnce(() => Promise.reject(quotaExceeded()) as never);
  return spy;
}

async function tableCounts(): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const table of db.tables) counts[table.name] = await table.count();
  return counts;
}

describe('storage quota', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('leaves no partial raw data when saving a test exceeds the quota', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const { session } = await createSessionAtStep4();
    const testBefore = await db.calibration_tests
      .where('[sessionId+testCode]')
      .equals([session.id, 'HPLC-01'])
      .first();
    const auditBefore = await db.audit_events.count();

    failOnce(db.raw_readings, 'bulkPut');
    await expect(
      dataEntryService.saveTestData(session.id, 'HPLC-01', validTestData('HPLC-01'), engineer),
    ).rejects.toMatchObject({ name: 'QuotaExceededError' });

    expect(await db.raw_readings.count()).toBe(0);
    const testAfter = await db.calibration_tests.get(testBefore?.id ?? '');
    expect(testAfter?.inputs).toEqual(testBefore?.inputs);
    expect(testAfter?.updatedAt).toBe(testBefore?.updatedAt);
    expect(await db.audit_events.count()).toBe(auditBefore);
  });

  it('stays usable after a quota error: the next save succeeds', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const { session } = await createSessionAtStep4();

    failOnce(db.raw_readings, 'bulkPut');
    await expect(
      dataEntryService.saveTestData(session.id, 'HPLC-01', validTestData('HPLC-01'), engineer),
    ).rejects.toMatchObject({ name: 'QuotaExceededError' });

    await dataEntryService.saveTestData(session.id, 'HPLC-01', validTestData('HPLC-01'), engineer);
    expect(await db.raw_readings.where('sessionId').equals(session.id).count()).toBe(30);
  });

  it('leaves the session unchanged when the calculation cannot be stored', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const { session } = await createSessionAtStep4();
    for (const code of ['HPLC-01', 'HPLC-02'] as const) {
      await dataEntryService.saveTestData(session.id, code, validTestData(code), engineer);
    }
    const before = await db.calibration_sessions.get(session.id);
    const auditBefore = await db.audit_events.count();

    failOnce(db.calculated_results, 'bulkAdd');
    await expect(calibrationEngine.run(session.id, engineer)).rejects.toMatchObject({
      name: 'QuotaExceededError',
    });

    const after = await db.calibration_sessions.get(session.id);
    expect(after?.status).toBe(before?.status);
    expect(after?.overallStatus).toBe(before?.overallStatus);
    expect(after?.revision).toBe(before?.revision);
    expect(await db.calculated_results.count()).toBe(0);
    expect(await db.calibration_graphs.count()).toBe(0);
    expect(await db.audit_events.count()).toBe(auditBefore);
  });

  it('records no backup when the backup record cannot be stored', async () => {
    const admin = await actorFor(ADMIN_ID);
    failOnce(db.backup_records, 'add');
    await expect(backupService.exportFull(admin)).rejects.toMatchObject({
      name: 'QuotaExceededError',
    });
    expect(await db.backup_records.count()).toBe(0);
    expect(await db.application_settings.get(SETTINGS_KEYS.lastBackupAt)).toBeUndefined();
    expect(await db.audit_events.where('action').equals('BACKUP').count()).toBe(0);
  });

  it('rolls the whole restore back when the quota is exceeded in the middle of it', async () => {
    const admin = await actorFor(ADMIN_ID);
    const { sessionId, deviceId } = await createCalculatedSession();
    const { json } = await backupService.exportFull(admin);
    // Local changes after the backup: the session and its records are deleted, so a
    // merge has to write them again.
    await db.calibration_sessions.delete(sessionId);
    for (const name of [
      'calibration_tests',
      'raw_readings',
      'calculated_results',
      'calibration_graphs',
      'approval_records',
    ] as const) {
      await db.table(name).where('sessionId').equals(sessionId).delete();
    }
    await db.devices.update(deviceId, { model: 'Renamed locally' });
    const before = await tableCounts();
    expect(before.calibration_sessions).toBe(0);
    expect(before.calibration_tests).toBe(0);
    expect(before.raw_readings).toBe(0);

    // The failure happens after the session and its readings have been written.
    failOnce(db.table('calibration_tests'), 'bulkAdd');
    await expect(backupService.restore(json, { mode: 'MERGE' }, admin)).rejects.toMatchObject({
      name: 'QuotaExceededError',
    });

    expect(await tableCounts()).toEqual(before);
    expect(await db.calibration_sessions.get(sessionId)).toBeUndefined();
    expect((await db.devices.get(deviceId))?.model).toBe('Renamed locally');
    expect(await db.audit_events.where('action').equals('RESTORE_BACKUP').count()).toBe(0);
  });
});

describe('backup failures', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('rejects a file that is not JSON, a truncated file and binary content', async () => {
    const admin = await actorFor(ADMIN_ID);
    const { json } = await backupService.exportFull(admin);
    const samples = [
      'not a backup at all',
      json.slice(0, Math.floor(json.length / 2)),
      '\u0000\u0001\u0002\u0003',
      '',
    ];
    for (const sample of samples) {
      await expect(backupService.inspect(sample, admin)).rejects.toBeInstanceOf(ValidationError);
    }
  });

  it('rejects a JSON document that is not a backup', async () => {
    const admin = await actorFor(ADMIN_ID);
    await expect(backupService.inspect('{"hello":"world"}', admin)).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(backupService.inspect('[]', admin)).rejects.toBeInstanceOf(ValidationError);
    await expect(backupService.inspect('null', admin)).rejects.toBeInstanceOf(ValidationError);
  });

  it('never restores a file whose content does not match its hash', async () => {
    const admin = await actorFor(ADMIN_ID);
    await createCalculatedSession();
    const { json } = await backupService.exportFull(admin);
    const tampered = JSON.parse(json) as {
      tables: Record<string, Record<string, unknown>[]>;
    };
    const first = tampered.tables.calibration_sessions[0];
    expect(first).toBeDefined();
    if (first) first.status = 'APPROVED';
    const before = await tableCounts();

    const inspection = await backupService.inspect(JSON.stringify(tampered), admin);
    expect(inspection.integrity).toBe('MISMATCH');
    expect(inspection.restorable).toBe(false);
    await expect(
      backupService.restore(JSON.stringify(tampered), { mode: 'MERGE' }, admin),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(await tableCounts()).toEqual(before);
  });

  it('does not replace the database without the confirmation word', async () => {
    const admin = await actorFor(ADMIN_ID);
    const { json } = await backupService.exportFull(admin);
    const before = await tableCounts();
    for (const confirmation of [undefined, '', 'replace', 'REPLACED']) {
      await expect(
        backupService.restore(json, { mode: 'REPLACE', confirmation }, admin),
      ).rejects.toBeInstanceOf(ValidationError);
    }
    expect(await tableCounts()).toEqual(before);
  });

  it('refuses a record that carries a "__proto__" key and never changes a prototype', async () => {
    const admin = await actorFor(ADMIN_ID);
    await createSessionAtStep4();
    const { json } = await backupService.exportFull(admin);
    const before = await tableCounts();
    const file = JSON.parse(json) as Record<string, unknown>;
    const tables = file.tables as Record<string, Record<string, unknown>[]>;
    const record = tables.devices[0];
    expect(record).toBeDefined();
    if (!record) return;
    // A record that carries the key in its own properties (as JSON.parse produces).
    // The application never writes such a record, so the file is not a backup of this
    // application and is refused instead of being stored.
    Object.defineProperty(record, '__proto__', {
      value: { polluted: true },
      enumerable: true,
      writable: true,
      configurable: true,
    });
    file.integrity = { algorithm: 'SHA-256' };

    await expect(backupService.inspect(JSON.stringify(file), admin)).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(
      backupService.restore(JSON.stringify(file), { mode: 'MERGE' }, admin),
    ).rejects.toBeInstanceOf(ValidationError);

    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.prototype).not.toHaveProperty('polluted');
    expect(await tableCounts()).toEqual(before);
  });
});
