/**
 * IndexedDB integration tests.
 *
 * These tests run against a real IndexedDB implementation (`fake-indexeddb`) through
 * the same Dexie schema the application uses. They verify the stores, the indexes,
 * the seed, the migration log, transactional atomicity and persistence across a
 * close and reopen of the database.
 */
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { APP_VERSION, DB_NAME, DB_SCHEMA_VERSION, SEED_VERSION } from '@/core/config/app';
import { LabCalibrationDatabase, db } from '@/core/db/database';
import { SCHEMA_V1, TABLE_NAMES } from '@/core/db/schema';
import { ensureSeeded } from '@/core/db/seed';
import { CRITERIA_SEED } from '@/domain/criteria/seed';
import {
  MIGRATION_CATALOG,
  ensureMigrationsRecorded,
  listMigrations,
} from '@/domain/migrations/migrationsService';
import { SETTINGS_KEYS } from '@/domain/settings/types';
import type { CalibrationSession, CalibrationTestRecord } from '@/domain/calibration/types';
import { createSessionAtStep4 } from '@/test/session';
import { resetDatabase } from '@/test/database';

function tokens(schema: string): string[] {
  return schema
    .split(',')
    .map((token) => token.trim())
    .filter((token) => token.length > 0);
}

describe('IndexedDB schema', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('opens the application database at the configured schema version', async () => {
    expect(db.name).toBe(DB_NAME);
    expect(db.verno).toBe(DB_SCHEMA_VERSION);
    expect(db.isOpen()).toBe(true);
  });

  it('contains the nineteen normalized stores and nothing else', async () => {
    const names = db.tables.map((table) => table.name).sort();
    expect(names).toEqual([...TABLE_NAMES].sort());
    expect(names).toHaveLength(19);
  });

  it('creates the primary key and every index declared for each store', async () => {
    for (const name of TABLE_NAMES) {
      const declared = tokens(SCHEMA_V1[name]);
      const table = db.table(name);
      expect(table.schema.primKey.name, `${name}: primary key`).toBe(declared[0]);
      const indexes = table.schema.indexes.map((index) => ({
        name: index.name,
        unique: index.unique === true,
        compound: index.compound === true,
      }));
      const expected = declared.slice(1).map((token) => ({
        name: token.startsWith('&') ? token.slice(1) : token,
        unique: token.startsWith('&'),
        compound: token.startsWith('['),
      }));
      expect(indexes, `${name}: indexes`).toEqual(expected);
    }
  });

  it('indexes every child record by the session it belongs to', () => {
    for (const name of [
      'calibration_tests',
      'raw_readings',
      'calculated_results',
      'calibration_graphs',
      'approval_records',
      'audit_events',
    ] as const) {
      expect(tokens(SCHEMA_V1[name]), name).toContain('sessionId');
    }
  });
});

describe('IndexedDB seed', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('stores the configuration and never creates laboratory data', async () => {
    expect(await db.users.count()).toBe(3);
    expect(await db.roles.count()).toBe(3);
    expect(await db.permissions.count()).toBe(20);
    expect(await db.acceptance_criteria.count()).toBe(CRITERIA_SEED.length);
    expect(await db.reference_documents.count()).toBeGreaterThan(0);
    expect(await db.calibration_methods.count()).toBeGreaterThan(0);

    expect(await db.devices.count()).toBe(0);
    expect(await db.calibration_sessions.count()).toBe(0);
    expect(await db.calibration_tests.count()).toBe(0);
    expect(await db.raw_readings.count()).toBe(0);
    expect(await db.calculated_results.count()).toBe(0);
    expect(await db.calibration_graphs.count()).toBe(0);
    expect(await db.approval_records.count()).toBe(0);
  });

  it('records the applied seed version', async () => {
    const marker = await db.application_settings.get(SETTINGS_KEYS.seedVersion);
    expect(marker?.value).toMatchObject({ version: SEED_VERSION });
  });

  it('is idempotent, even when it is started several times at once', async () => {
    const before = {
      users: await db.users.count(),
      criteria: await db.acceptance_criteria.count(),
      audit: await db.audit_events.where('action').equals('SEED').count(),
    };
    await Promise.all([ensureSeeded(), ensureSeeded(), ensureSeeded()]);
    await ensureSeeded();
    expect(await db.users.count()).toBe(before.users);
    expect(await db.acceptance_criteria.count()).toBe(before.criteria);
    expect(await db.audit_events.where('action').equals('SEED').count()).toBe(before.audit);
  });

  it('does not reset a criterion the laboratory has approved', async () => {
    const criterion = await db.acceptance_criteria.get(CRITERIA_SEED[0]?.id ?? '');
    expect(criterion).toBeDefined();
    await db.acceptance_criteria.update(criterion?.id ?? '', {
      approvalStatus: 'APPROVED',
      revision: 2,
    });
    await ensureSeeded();
    const stored = await db.acceptance_criteria.get(criterion?.id ?? '');
    expect(stored?.approvalStatus).toBe('APPROVED');
    expect(stored?.revision).toBe(2);
  });
});

describe('IndexedDB migration log', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('records every schema version once, with the application version', async () => {
    await ensureMigrationsRecorded();
    await ensureMigrationsRecorded();
    const migrations = await listMigrations();
    expect(migrations.map((migration) => migration.version)).toEqual(
      Array.from({ length: DB_SCHEMA_VERSION }, (_value, index) => index + 1),
    );
    for (const migration of migrations) {
      expect(migration.name).toBe(MIGRATION_CATALOG[migration.version]?.name);
      expect(migration.appVersion).toBe(APP_VERSION);
      expect(migration.appliedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }
  });
});

describe('IndexedDB persistence', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('reads records back through the compound indexes', async () => {
    const { session } = await createSessionAtStep4();
    const tests = await db.calibration_tests
      .where('[sessionId+testCode]')
      .equals([session.id, 'HPLC-01'])
      .toArray();
    expect(tests).toHaveLength(1);
    const ordered = await db.calibration_tests
      .where('[sessionId+sequence]')
      .between([session.id, Dexie.minKey], [session.id, Dexie.maxKey])
      .toArray();
    expect(ordered.map((test) => test.sequence)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);

    const events = await db.audit_events
      .where('[sessionId+timestamp]')
      .between([session.id, Dexie.minKey], [session.id, Dexie.maxKey])
      .toArray();
    expect(events.length).toBeGreaterThan(0);
  });

  it('keeps the calibration identifier unique', async () => {
    const { session } = await createSessionAtStep4();
    const duplicate = { ...session, id: 'session-duplicate' };
    await expect(db.calibration_sessions.add(duplicate)).rejects.toMatchObject({
      name: 'ConstraintError',
    });
    expect(await db.calibration_sessions.count()).toBe(1);
  });

  it('commits a multi-table write atomically', async () => {
    const { session } = await createSessionAtStep4();
    const testsBefore = await db.calibration_tests.count();
    const eventsBefore = await db.audit_events.count();

    await expect(
      db.transaction('rw', [db.calibration_sessions, db.calibration_tests], async () => {
        await db.calibration_sessions.update(session.id, { technicalRemarks: 'partial' });
        await db.calibration_tests.where('sessionId').equals(session.id).delete();
        throw new Error('simulated failure in the middle of the transaction');
      }),
    ).rejects.toThrow('simulated failure');

    const stored = await db.calibration_sessions.get(session.id);
    expect(stored?.technicalRemarks).toBe('');
    expect(await db.calibration_tests.count()).toBe(testsBefore);
    expect(await db.audit_events.count()).toBe(eventsBefore);
  });

  it('rolls back the whole transaction when a constraint fails', async () => {
    const { session } = await createSessionAtStep4();
    await expect(
      db.transaction('rw', [db.calibration_sessions, db.audit_events], async () => {
        await db.audit_events.add({
          id: 'event-inside-transaction',
          timestamp: new Date().toISOString(),
          userId: 'user-engineer',
          userName: 'Calibration Engineer',
          userRole: 'ENGINEER',
          action: 'UPDATE',
          entity: 'system',
          entityId: 'test',
          sessionId: null,
          deviceId: null,
          previousValue: null,
          newValue: null,
          reason: null,
          appVersion: APP_VERSION,
        });
        await db.calibration_sessions.add({ ...session, id: 'session-duplicate' });
      }),
    ).rejects.toMatchObject({ name: 'ConstraintError' });
    expect(await db.audit_events.get('event-inside-transaction')).toBeUndefined();
    expect(await db.calibration_sessions.count()).toBe(1);
  });

  it('keeps the data when the database is closed and opened again', async () => {
    const { session, deviceId } = await createSessionAtStep4();
    db.close();
    expect(db.isOpen()).toBe(false);
    await db.open();
    expect(db.isOpen()).toBe(true);

    const stored = await db.calibration_sessions.get(session.id);
    expect(stored?.calibrationId).toBe(session.calibrationId);
    expect(await db.devices.get(deviceId)).toBeDefined();
    expect(await db.calibration_tests.where('sessionId').equals(session.id).count()).toBe(9);
  });
});

describe('IndexedDB upgrade from schema version 1 to version 2', () => {
  const databaseName = 'SBDMA-LabCalibration-upgrade-test';

  it('adds the review fields with their defaults and leaves every laboratory value untouched', async () => {
    await resetDatabase();
    const { session } = await createSessionAtStep4();
    const [test] = await db.calibration_tests
      .where('[sessionId+testCode]')
      .equals([session.id, 'HPLC-01'])
      .toArray();
    expect(test).toBeDefined();

    // A database created by version 1 of the application.
    const legacy = new Dexie(databaseName);
    legacy.version(1).stores(SCHEMA_V1);
    await legacy.open();
    const legacySession = { ...session } as Record<string, unknown>;
    for (const key of [
      'overallReasons',
      'rawDataArchiveLocation',
      'attachmentReferences',
      'reviewedAt',
      'reviewedBy',
      'reviewedByName',
    ]) {
      delete legacySession[key];
    }
    const legacyTest = { ...(test as CalibrationTestRecord) } as Record<string, unknown>;
    delete legacyTest.reasons;
    await legacy.table('calibration_sessions').add(legacySession);
    await legacy.table('calibration_tests').add(legacyTest);
    legacy.close();

    const upgraded = new LabCalibrationDatabase(databaseName);
    await upgraded.open();
    try {
      expect(upgraded.verno).toBe(2);
      const storedSession = (await upgraded.calibration_sessions.get(session.id)) as
        CalibrationSession | undefined;
      expect(storedSession?.overallReasons).toEqual([]);
      expect(storedSession?.rawDataArchiveLocation).toBe('');
      expect(storedSession?.attachmentReferences).toBe('');
      expect(storedSession?.reviewedAt).toBeNull();
      expect(storedSession?.reviewedBy).toBeNull();
      expect(storedSession?.reviewedByName).toBeNull();
      // Laboratory values are identical.
      expect(storedSession?.calibrationId).toBe(session.calibrationId);
      expect(storedSession?.environmental).toEqual(session.environmental);
      expect(storedSession?.workflow).toEqual(session.workflow);
      expect(storedSession?.revision).toBe(session.revision);

      const storedTest = await upgraded.calibration_tests.get((test as CalibrationTestRecord).id);
      expect(storedTest?.reasons).toEqual([]);
      expect(storedTest?.testCode).toBe('HPLC-01');
    } finally {
      upgraded.close();
      await upgraded.delete();
    }
  });
});
