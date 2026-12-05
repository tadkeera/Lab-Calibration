import { beforeEach, describe, expect, it } from 'vitest';
import { APP_VERSION, DB_SCHEMA_VERSION } from '@/core/config/app';
import { db } from '@/core/db/database';
import { TABLE_NAMES } from '@/core/db/schema';
import { sha256HexOfText } from '@/core/services/hash';
import { isArrayBuffer } from '@/core/utils/canonicalJson';
import { attachmentsService } from '@/domain/attachments/attachmentsService';
import { backupService } from '@/domain/backup/backupService';
import {
  base64ToBytes,
  bytesToBase64,
  canonicalJson,
  payloadText,
  validateBackupFile,
} from '@/domain/backup/backupFile';
import { BACKUP_FORMAT, REPLACE_CONFIRMATION } from '@/domain/backup/types';
import { sessionsRepository } from '@/domain/calibration/sessionsRepository';
import { devicesService } from '@/domain/devices/devicesService';
import { PermissionDeniedError, ValidationError } from '@/domain/shared/errors';
import { SETTINGS_KEYS } from '@/domain/settings/types';
import { ADMIN_ID, ENGINEER_ID, MANAGER_ID, actorFor, resetDatabase } from '@/test/database';
import { createCalculatedSession, createSessionAtStep4, hplc } from '@/test/session';

/**
 * Backup and restore.
 *
 * Every test starts from a freshly seeded database. A backup is taken, the database
 * is changed, and the restore must bring back exactly what the file contains without
 * ever overwriting a record in merge mode.
 */

async function countAll(): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const name of TABLE_NAMES) {
    counts[name] = await db.table(name).count();
  }
  return counts;
}

/** Re-hashes the payload after a test deliberately changed the content of a file. */
async function reseal(file: Record<string, unknown>): Promise<string> {
  const tables = file.tables as Record<string, unknown[]>;
  const digest = await sha256HexOfText(payloadText(tables));
  file.integrity = { algorithm: 'SHA-256', payloadSha256: digest };
  return JSON.stringify(file);
}

describe('backupService', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('requires the backup permission', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const manager = await actorFor(MANAGER_ID);
    const admin = await actorFor(ADMIN_ID);
    const { json } = await backupService.exportFull(admin);

    await expect(backupService.exportFull(engineer)).rejects.toBeInstanceOf(PermissionDeniedError);
    await expect(backupService.exportFull(manager)).rejects.toBeInstanceOf(PermissionDeniedError);
    await expect(backupService.inspect(json, engineer)).rejects.toBeInstanceOf(
      PermissionDeniedError,
    );
    await expect(backupService.restore(json, { mode: 'MERGE' }, manager)).rejects.toBeInstanceOf(
      PermissionDeniedError,
    );
  });

  it('exports every store with an integrity hash and records the backup', async () => {
    const admin = await actorFor(ADMIN_ID);
    const { sessionId } = await createCalculatedSession();
    const before = await countAll();

    const { file, json, record } = await backupService.exportFull(admin, 'Monthly backup');

    expect(file.format).toBe(BACKUP_FORMAT);
    expect(file.schemaVersion).toBe(DB_SCHEMA_VERSION);
    expect(file.appVersion).toBe(APP_VERSION);
    expect(file.exportedBy.userId).toBe(admin.userId);
    expect(file.notes).toBe('Monthly backup');
    expect(file.counts).toEqual(before);
    for (const name of TABLE_NAMES) {
      expect(file.tables[name]).toHaveLength(before[name]);
    }
    expect(file.integrity.payloadSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(record.sizeBytes).toBe(new TextEncoder().encode(json).byteLength);
    expect(record.sha256).toBe(await sha256HexOfText(json));
    expect(record.entityCounts).toEqual(before);

    // The stored session is present with its readings and results.
    const session = await sessionsRepository.getById(sessionId);
    const exported = file.tables.calibration_sessions?.find(
      (item) => (item as { id: string }).id === sessionId,
    ) as { calibrationId: string };
    expect(exported.calibrationId).toBe(session?.calibrationId);
    expect(file.tables.raw_readings?.length).toBeGreaterThan(0);
    expect(file.tables.calculated_results?.length).toBeGreaterThan(0);

    const stored = await db.backup_records.get(record.id);
    expect(stored?.fileName).toBe(record.fileName);
    const events = await db.audit_events.where('action').equals('BACKUP').toArray();
    expect(events).toHaveLength(1);
    expect(await db.application_settings.get(SETTINGS_KEYS.lastBackupAt)).toBeDefined();
  });

  it('rejects content that is not a backup file', async () => {
    const admin = await actorFor(ADMIN_ID);

    await expect(backupService.inspect('not json', admin)).rejects.toBeInstanceOf(ValidationError);
    await expect(backupService.inspect('{"format":"OTHER"}', admin)).rejects.toBeInstanceOf(
      ValidationError,
    );

    const { json } = await backupService.exportFull(admin);
    const parsed = JSON.parse(json) as Record<string, unknown>;
    const tables = parsed.tables as Record<string, unknown[]>;
    const validDevices = tables.devices;

    // A missing store.
    delete tables.devices;
    await expect(backupService.inspect(JSON.stringify(parsed), admin)).rejects.toBeInstanceOf(
      ValidationError,
    );

    // A record without a primary key.
    tables.devices = [{ name: 'no primary key' }];
    await expect(backupService.inspect(JSON.stringify(parsed), admin)).rejects.toBeInstanceOf(
      ValidationError,
    );

    // An unknown store is reported but does not make the file unusable.
    tables.devices = validDevices;
    tables.extra_store = [];
    const withExtra = JSON.parse(await reseal(parsed)) as Record<string, unknown>;
    const inspection = await backupService.inspect(JSON.stringify(withExtra), admin);
    expect(inspection.warnings.some((warning) => warning.includes('extra_store'))).toBe(true);
    expect(inspection.restorable).toBe(true);
  });

  it('detects a modified payload and refuses to restore it', async () => {
    const admin = await actorFor(ADMIN_ID);
    await createSessionAtStep4();
    const { json } = await backupService.exportFull(admin);
    const parsed = JSON.parse(json) as Record<string, unknown>;
    const devices = parsed.tables as { devices: { name: string }[] };
    const device = devices.devices[0];
    if (device) device.name = 'Tampered';

    const inspection = await backupService.inspect(JSON.stringify(parsed), admin);
    expect(inspection.integrity).toBe('MISMATCH');
    expect(inspection.restorable).toBe(false);
    await expect(
      backupService.restore(JSON.stringify(parsed), { mode: 'MERGE' }, admin),
    ).rejects.toBeInstanceOf(ValidationError);
    expect((await db.devices.toArray())[0]?.name).not.toBe('Tampered');
  });

  it('verifies the hash of every attachment', async () => {
    const admin = await actorFor(ADMIN_ID);
    const { session } = await createSessionAtStep4();
    const sessionId = session.id;
    const content = new TextEncoder().encode('%PDF-1.7 test attachment').buffer;
    await attachmentsService.store(
      {
        entity: 'calibration_session',
        entityId: sessionId,
        prepared: {
          fileName: 'chromatograms.pdf',
          mimeType: 'application/pdf',
          sizeBytes: content.byteLength,
          sha256: await sha256HexOfText('%PDF-1.7 test attachment'),
          data: content,
        },
      },
      admin,
    );
    const { json } = await backupService.exportFull(admin);
    const parsed = JSON.parse(json) as Record<string, unknown>;
    const tables = parsed.tables as { attachments: { dataBase64: string; sizeBytes: number }[] };
    expect(tables.attachments).toHaveLength(1);
    expect(base64ToBytes(tables.attachments[0]?.dataBase64 ?? '').byteLength).toBe(
      content.byteLength,
    );

    // Change the content but keep the stored hash and the payload hash.
    tables.attachments[0]!.dataBase64 = bytesToBase64(new TextEncoder().encode('%PDF-1.7 other'));
    const inspection = await backupService.inspect(JSON.stringify(parsed), admin);
    expect(inspection.issues.some((issue) => issue.includes('does not match its hash'))).toBe(true);
    expect(inspection.restorable).toBe(false);
  });

  it('reports duplicates, changed records and new records', async () => {
    const admin = await actorFor(ADMIN_ID);
    const { deviceId } = await createSessionAtStep4();
    const { json } = await backupService.exportFull(admin);

    // The instrument is renamed locally: same key, different content.
    await db.devices.update(deviceId, { model: 'Changed after the backup' });
    // A new instrument exists only in the database.
    await devicesService.create({ ...hplc, name: 'Second HPLC' }, await actorFor(ENGINEER_ID));

    const inspection = await backupService.inspect(json, admin);
    expect(inspection.integrity).toBe('VERIFIED');
    expect(inspection.schemaCompatibility).toBe('CURRENT');
    expect(inspection.restorable).toBe(true);
    expect(inspection.sessions.count).toBe(1);

    const devices = inspection.comparisons.find((entry) => entry.table === 'devices');
    expect(devices?.inBackup).toBe(1);
    expect(devices?.existing).toBe(2);
    expect(devices?.duplicates).toBe(1);
    expect(devices?.changed).toBe(1);
    expect(devices?.newRecords).toBe(0);

    // The seeded configuration is identical in the file and in the database.
    const criteria = inspection.comparisons.find((entry) => entry.table === 'acceptance_criteria');
    expect(criteria?.duplicates).toBe(criteria?.inBackup);
    expect(criteria?.changed).toBe(0);
    expect(criteria?.newRecords).toBe(0);
  });

  it('merges a backup without overwriting a stored record', async () => {
    const admin = await actorFor(ADMIN_ID);
    const { sessionId, deviceId } = await createCalculatedSession();
    const { json } = await backupService.exportFull(admin);
    const readingsBefore = await db.raw_readings.count();

    // Local changes after the backup: the instrument is renamed and the session is
    // deleted (a session record that is no longer there must come back).
    await db.devices.update(deviceId, { model: 'Renamed locally' });
    await db.calibration_sessions.delete(sessionId);

    const summary = await backupService.restore(json, { mode: 'MERGE' }, admin);

    expect(summary.mode).toBe('MERGE');
    expect(summary.totalWritten).toBeGreaterThan(0);
    expect(summary.totalSkipped).toBeGreaterThan(0);
    // The deleted session and its readings are back.
    expect(await sessionsRepository.getById(sessionId)).toBeDefined();
    expect(await db.raw_readings.count()).toBe(readingsBefore);
    // The local change to the instrument is kept.
    expect((await db.devices.get(deviceId))?.model).toBe('Renamed locally');
    // Stored records are never written twice.
    expect(await db.calibration_sessions.count()).toBe(1);
    const events = await db.audit_events.where('action').equals('RESTORE_BACKUP').toArray();
    expect(events).toHaveLength(1);
  });

  it('skips a record whose unique key is already used by another record', async () => {
    const admin = await actorFor(ADMIN_ID);
    // The first installation issues CAL-2026-0001.
    const first = await createSessionAtStep4();
    const { json } = await backupService.exportFull(admin);

    // A second installation (a fresh database) issues the same identifier again, with
    // another primary key. Restoring the first backup must not replace it.
    await resetDatabase();
    const second = await createSessionAtStep4();
    expect(second.session.calibrationId).toBe(first.session.calibrationId);
    expect(second.session.id).not.toBe(first.session.id);

    const inspection = await backupService.inspect(json, admin);
    const sessions = inspection.comparisons.find((entry) => entry.table === 'calibration_sessions');
    // The session of the file is not new for the merge: its identifier is taken.
    expect(sessions?.newRecords).toBe(0);
    expect(sessions?.uniqueConflicts).toBe(1);
    expect(sessions?.orphans).toBe(0);
    expect(sessions?.duplicates).toBe(0);

    const summary = await backupService.restore(json, { mode: 'MERGE' }, admin);
    const entry = summary.tables.find((item) => item.table === 'calibration_sessions');
    expect(entry?.written).toBe(0);
    expect(entry?.skipped).toBe(1);
    expect(await db.calibration_sessions.count()).toBe(1);
    expect((await sessionsRepository.getById(second.session.id))?.calibrationId).toBe(
      first.session.calibrationId,
    );
  });

  it('never writes the records of a session that cannot be added', async () => {
    const admin = await actorFor(ADMIN_ID);
    // The first installation issues CAL-2026-0001 with the data of the nine tests
    // and one attachment of the session.
    const first = await createCalculatedSession();
    const content = new TextEncoder().encode('%PDF-1.7 raw data').buffer;
    await attachmentsService.store(
      {
        entity: 'calibration_session',
        entityId: first.sessionId,
        prepared: {
          fileName: 'raw-data.pdf',
          mimeType: 'application/pdf',
          sizeBytes: content.byteLength,
          sha256: await sha256HexOfText('%PDF-1.7 raw data'),
          data: content,
        },
      },
      admin,
    );
    const { json } = await backupService.exportFull(admin);
    const childTables = [
      'calibration_tests',
      'raw_readings',
      'calculated_results',
      'calibration_graphs',
    ] as const;
    const countOf = async (name: string, sessionId: string): Promise<number> =>
      db.table(name).where('sessionId').equals(sessionId).count();
    const firstCounts = new Map<string, number>();
    for (const name of childTables) firstCounts.set(name, await countOf(name, first.sessionId));
    expect(firstCounts.get('calibration_tests')).toBe(9);
    expect(firstCounts.get('raw_readings')).toBeGreaterThan(0);
    expect(firstCounts.get('calculated_results')).toBeGreaterThan(0);
    expect(firstCounts.get('calibration_graphs')).toBeGreaterThan(0);

    // A second installation issues the same identifier with another primary key.
    await resetDatabase();
    const second = await createCalculatedSession();
    expect(second.sessionId).not.toBe(first.sessionId);
    const secondCounts = new Map<string, number>();
    for (const name of childTables) secondCounts.set(name, await countOf(name, second.sessionId));

    // The inspection announces the session that cannot be added and its records.
    const inspection = await backupService.inspect(json, admin);
    expect(inspection.restorable).toBe(true);
    expect(inspection.warnings.some((warning) => warning.startsWith('calibration_sessions:'))).toBe(
      true,
    );
    const comparison = (name: string) =>
      inspection.comparisons.find((entry) => entry.table === name);
    expect(comparison('calibration_sessions')).toMatchObject({
      newRecords: 0,
      uniqueConflicts: 1,
      orphans: 0,
    });
    for (const name of childTables) {
      expect(comparison(name)).toMatchObject({
        newRecords: 0,
        orphans: firstCounts.get(name),
      });
    }
    expect(comparison('attachments')).toMatchObject({ newRecords: 0, orphans: 1 });

    const summary = await backupService.restore(json, { mode: 'MERGE' }, admin);
    // The inspection announced exactly what the merge wrote.
    expect(summary.totalWritten).toBe(
      inspection.comparisons.reduce((total, entry) => total + entry.newRecords, 0),
    );
    expect(await db.calibration_sessions.count()).toBe(1);
    for (const name of childTables) {
      expect(await countOf(name, second.sessionId)).toBe(secondCounts.get(name));
      expect(await countOf(name, first.sessionId)).toBe(0);
    }
    // The attachment of the skipped session is not restored either.
    expect(await db.attachments.where('entityId').equals(first.sessionId).count()).toBe(0);
    expect(await db.attachments.where('entityId').equals(second.sessionId).count()).toBe(0);
  });

  it('replaces the database only after the confirmation word', async () => {
    const admin = await actorFor(ADMIN_ID);
    const { sessionId, deviceId } = await createCalculatedSession();
    const { json, file } = await backupService.exportFull(admin);

    // Local changes that the replace must erase.
    await db.devices.update(deviceId, { model: 'Renamed locally' });
    await db.calibration_sessions.delete(sessionId);

    await expect(backupService.restore(json, { mode: 'REPLACE' }, admin)).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(
      backupService.restore(json, { mode: 'REPLACE', confirmation: 'replace' }, admin),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(await sessionsRepository.getById(sessionId)).toBeUndefined();

    const summary = await backupService.restore(
      json,
      { mode: 'REPLACE', confirmation: REPLACE_CONFIRMATION },
      admin,
    );
    expect(summary.totalSkipped).toBe(0);
    expect((await db.devices.get(deviceId))?.model).toBe('');

    // Every record is the record of the file. The restore itself appends one audit
    // event and the migration log is completed afterwards.
    for (const name of TABLE_NAMES) {
      const stored = await db.table(name).toArray();
      const expected = (file.tables[name] ?? []).map((record) => canonicalJson(record)).sort();
      if (name === 'audit_events') {
        expect(stored).toHaveLength(expected.length + 1);
        expect(stored.map((record) => canonicalJson(record)).sort()).toEqual(
          expect.arrayContaining(expected),
        );
      } else if (name === 'database_migrations') {
        expect(stored.length).toBeGreaterThanOrEqual(expected.length);
      } else {
        expect(stored.map((record) => canonicalJson(record)).sort()).toEqual(expected);
      }
    }
    // The restore itself is appended to the restored audit trail.
    const events = await db.audit_events.where('action').equals('RESTORE_BACKUP').toArray();
    expect(events).toHaveLength(1);
    expect(events[0]?.reason).toBe('REPLACE');
    // The backup taken after the file was read is gone with the replaced database.
    expect(await db.backup_records.count()).toBe(0);
  });

  it('refuses a backup of a newer schema and accepts an older one', async () => {
    const admin = await actorFor(ADMIN_ID);
    const { session } = await createSessionAtStep4();
    const sessionId = session.id;
    const { json } = await backupService.exportFull(admin);
    const parsed = JSON.parse(json) as Record<string, unknown>;

    // Newer schema: refused.
    const newer = structuredClone(parsed);
    newer.schemaVersion = DB_SCHEMA_VERSION + 1;
    const newerInspection = await backupService.inspect(JSON.stringify(newer), admin);
    expect(newerInspection.schemaCompatibility).toBe('NEWER');
    expect(newerInspection.restorable).toBe(false);

    // Older schema: the fields added since are missing from the records.
    const older = structuredClone(parsed) as {
      schemaVersion: number;
      tables: {
        calibration_sessions: Record<string, unknown>[];
        calibration_tests: Record<string, unknown>[];
      };
    };
    older.schemaVersion = DB_SCHEMA_VERSION - 1;
    for (const session of older.tables.calibration_sessions) {
      delete session.overallReasons;
      delete session.rawDataArchiveLocation;
      delete session.attachmentReferences;
      delete session.reviewedAt;
      delete session.reviewedBy;
      delete session.reviewedByName;
    }
    for (const test of older.tables.calibration_tests) delete test.reasons;
    const olderJson = await reseal(older as unknown as Record<string, unknown>);

    const inspection = await backupService.inspect(olderJson, admin);
    expect(inspection.schemaCompatibility).toBe('OLDER');
    expect(inspection.restorable).toBe(true);
    expect(inspection.warnings.some((warning) => warning.includes('schemaVersion'))).toBe(true);

    await backupService.restore(
      olderJson,
      { mode: 'REPLACE', confirmation: REPLACE_CONFIRMATION },
      admin,
    );
    const restoredSession = await sessionsRepository.getById(sessionId);
    expect(restoredSession?.overallReasons).toEqual([]);
    expect(restoredSession?.rawDataArchiveLocation).toBe('');
    expect(restoredSession?.reviewedAt).toBeNull();
    const tests = await sessionsRepository.listTests(sessionId);
    expect(tests.every((test) => Array.isArray(test.reasons))).toBe(true);
  });

  it('restores attachments with their binary content', async () => {
    const admin = await actorFor(ADMIN_ID);
    const { session } = await createSessionAtStep4();
    const sessionId = session.id;
    const text = '%PDF-1.7 chromatogram archive';
    const content = new TextEncoder().encode(text).buffer;
    const stored = await attachmentsService.store(
      {
        entity: 'calibration_session',
        entityId: sessionId,
        prepared: {
          fileName: 'archive.pdf',
          mimeType: 'application/pdf',
          sizeBytes: content.byteLength,
          sha256: await sha256HexOfText(text),
          data: content,
        },
      },
      admin,
    );
    const { json } = await backupService.exportFull(admin);
    await db.attachments.clear();

    const summary = await backupService.restore(
      json,
      { mode: 'REPLACE', confirmation: REPLACE_CONFIRMATION },
      admin,
    );
    expect(summary.attachmentsRestored).toBe(1);
    const restored = await db.attachments.get(stored.id);
    expect(isArrayBuffer(restored?.data)).toBe(true);
    expect(new TextDecoder().decode(restored?.data)).toBe(text);
    expect(restored?.sha256).toBe(await sha256HexOfText(text));
  });

  it('validates the structure of a file without touching the database', () => {
    expect(validateBackupFile(null).file).toBeNull();
    expect(validateBackupFile({ format: BACKUP_FORMAT }).issues.length).toBeGreaterThan(0);
    expect(validateBackupFile({ format: 'x', formatVersion: 99 }).issues.join(' ')).toContain(
      'format',
    );
    expect(canonicalJson({ b: 1, a: [2, { d: 4, c: 3 }] })).toBe('{"a":[2,{"c":3,"d":4}],"b":1}');
    expect(() => canonicalJson(new ArrayBuffer(2))).toThrow(TypeError);
    expect(() => base64ToBytes('not base64!')).toThrow(TypeError);
  });
});
