import { describe, expect, it } from 'vitest';
import { TABLE_NAMES } from '@/core/db/schema';
import { MAX_BACKUP_FILE_BYTES, validateBackupFile } from './backupFile';
import { BACKUP_FORMAT } from './types';

/**
 * A backup file is an untrusted file: it is chosen by the operator and can come from
 * anywhere. Only a file that passes every structural check is offered for restore.
 */

function validFile(): Record<string, unknown> {
  return {
    format: BACKUP_FORMAT,
    formatVersion: 1,
    schemaVersion: 2,
    appVersion: '0.6.0',
    exportedAt: '2026-12-04T00:00:00.000Z',
    exportedBy: { userId: 'user-admin', userName: 'System Administrator', role: 'ADMIN' },
    backupType: 'FULL',
    notes: '',
    counts: {},
    integrity: { algorithm: 'SHA-256', payloadSha256: null },
    tables: Object.fromEntries(TABLE_NAMES.map((name) => [name, []])),
  };
}

describe('validateBackupFile', () => {
  it('accepts a file that has every store', () => {
    const result = validateBackupFile(validFile());

    expect(result.issues).toEqual([]);
    expect(result.file).not.toBeNull();
  });

  it('refuses a record that carries its own __proto__ property', () => {
    const file = validFile();
    const tables = file.tables as Record<string, unknown[]>;
    // JSON.parse is the only way to create an object with that property.
    tables.devices = [JSON.parse('{"id":"device-1","__proto__":{"polluted":true}}')];

    const result = validateBackupFile(file);

    expect(result.file).toBeNull();
    expect(result.issues).toEqual(['tables.devices[0]: unsafe property "__proto__"']);
  });

  it('refuses a tables object that carries its own __proto__ property', () => {
    const file = validFile();
    file.tables = JSON.parse(
      JSON.stringify({ ...(file.tables as Record<string, unknown[]>) }).replace(
        '{"devices"',
        '{"__proto__":{"polluted":true},"devices"',
      ),
    );

    const result = validateBackupFile(file);

    expect(result.file).toBeNull();
    expect(result.issues).toContain('tables: unsafe property "__proto__"');
  });

  it('refuses a file object that carries its own __proto__ property', () => {
    const file = JSON.parse(
      `{"__proto__":{"polluted":true},"format":${JSON.stringify(BACKUP_FORMAT)}}`,
    );

    const result = validateBackupFile(file);

    expect(result.file).toBeNull();
    expect(result.issues).toContain('file: unsafe property "__proto__"');
  });

  it('refuses a record without a primary key and an unknown store is reported', () => {
    const file = validFile();
    const tables = file.tables as Record<string, unknown[]>;
    tables.users = [{ userName: 'no identifier' }];
    tables.unknown_store = [];

    const result = validateBackupFile(file);

    expect(result.file).toBeNull();
    expect(result.issues).toEqual(['tables.users[0]: missing primary key "id"']);
    expect(result.warnings).toEqual(['tables.unknown_store: unknown store, ignored']);
  });

  it('limits the size of a file that is read', () => {
    expect(MAX_BACKUP_FILE_BYTES).toBe(256 * 1024 * 1024);
  });
});
