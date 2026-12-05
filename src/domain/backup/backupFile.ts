import { TABLE_NAMES } from '@/core/db/schema';
import { base64ToBytes, bytesToBase64, isBase64, textToBytes } from '@/core/utils/base64';
import { canonicalJson, isArrayBuffer } from '@/core/utils/canonicalJson';
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, type BackupFile } from './types';

/**
 * Largest backup file the application reads (256 MB).
 *
 * A backup is read as one string and parsed as one object. Beyond this size the
 * browser tab would run out of memory before the file could be checked, so the file
 * is refused instead of being read.
 */
export const MAX_BACKUP_FILE_BYTES = 256 * 1024 * 1024;

/**
 * Reading and writing the content of a backup file.
 *
 * Nothing in this module touches the database: it converts between stored records
 * and the JSON structure of a backup, and checks the structure of a file that was
 * handed to the application.
 */

/** Primary key of every store. */
export const PRIMARY_KEYS: Record<string, string> = {
  ...Object.fromEntries(TABLE_NAMES.map((name) => [name, 'id'])),
  application_settings: 'key',
  database_migrations: 'version',
};

/** Unique secondary indexes that can reject a record during a merge. */
export const UNIQUE_KEYS: Record<string, string[]> = {
  calibration_sessions: ['calibrationId'],
  reference_documents: ['code'],
  calibration_methods: ['code'],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * True when an object carries its own `__proto__` property.
 *
 * Only `JSON.parse` produces such an object. A property with that name is refused
 * because code that copies it with `Object.assign` would replace the prototype of
 * the target object.
 */
function hasUnsafeProperty(value: object): boolean {
  return Object.prototype.hasOwnProperty.call(value, '__proto__');
}

/** Replaces the binary content of every attachment with its base64 text. */
export function encodeAttachments(records: readonly unknown[]): unknown[] {
  return records.map((record) => {
    if (!isRecord(record)) return record;
    const { data, ...rest } = record;
    if (!isArrayBuffer(data)) return record;
    return { ...rest, dataBase64: bytesToBase64(new Uint8Array(data)) };
  });
}

/** Restores the binary content of every attachment of a backup. */
export function decodeAttachments(records: readonly unknown[]): unknown[] {
  return records.map((record) => {
    if (!isRecord(record) || typeof record.dataBase64 !== 'string') return record;
    const { dataBase64, ...rest } = record;
    const bytes = base64ToBytes(dataBase64);
    const data = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(data).set(bytes);
    return { ...rest, data };
  });
}

/** Text whose SHA-256 is stored in the file: the canonical form of every table. */
export { base64ToBytes, bytesToBase64, canonicalJson, textToBytes };

export function payloadText(tables: Record<string, unknown[]>): string {
  return canonicalJson(tables);
}

/** Number of bytes of a string once it is encoded as UTF-8. */
export function byteLength(text: string): number {
  return textToBytes(text).byteLength;
}

export interface BackupValidation {
  file: BackupFile | null;
  issues: string[];
  warnings: string[];
}

/**
 * Checks the structure of a parsed backup file.
 *
 * A file that fails this check is never offered for restoration. The checks are
 * deliberately strict about what a record is (an object with a primary key), so a
 * damaged file cannot inject arbitrary values into the database.
 */
export function validateBackupFile(value: unknown): BackupValidation {
  const issues: string[] = [];
  const warnings: string[] = [];

  if (!isRecord(value)) {
    return { file: null, issues: ['file: the content is not a backup object'], warnings };
  }
  if (hasUnsafeProperty(value)) {
    issues.push('file: unsafe property "__proto__"');
  }
  if (value.format !== BACKUP_FORMAT) {
    issues.push(`format: expected "${BACKUP_FORMAT}"`);
  }
  if (typeof value.formatVersion !== 'number' || !Number.isInteger(value.formatVersion)) {
    issues.push('formatVersion: missing or not an integer');
  } else if (value.formatVersion > BACKUP_FORMAT_VERSION) {
    issues.push(
      `formatVersion: the file was written by a newer application (${value.formatVersion} > ${BACKUP_FORMAT_VERSION})`,
    );
  }
  if (typeof value.schemaVersion !== 'number' || !Number.isInteger(value.schemaVersion)) {
    issues.push('schemaVersion: missing or not an integer');
  }
  if (typeof value.exportedAt !== 'string') issues.push('exportedAt: missing');
  if (!isRecord(value.integrity)) issues.push('integrity: missing');
  if (!isRecord(value.tables)) {
    issues.push('tables: missing');
  } else {
    if (hasUnsafeProperty(value.tables)) {
      issues.push('tables: unsafe property "__proto__"');
    }
    for (const name of Object.keys(value.tables)) {
      if (!TABLE_NAMES.includes(name as (typeof TABLE_NAMES)[number])) {
        warnings.push(`tables.${name}: unknown store, ignored`);
      }
    }
    for (const name of TABLE_NAMES) {
      const records = (value.tables as Record<string, unknown>)[name];
      if (records === undefined) {
        issues.push(`tables.${name}: missing`);
        continue;
      }
      if (!Array.isArray(records)) {
        issues.push(`tables.${name}: not an array`);
        continue;
      }
      const key = PRIMARY_KEYS[name] as string;
      records.forEach((record, index) => {
        if (!isRecord(record)) {
          issues.push(`tables.${name}[${index}]: not a record`);
          return;
        }
        if (hasUnsafeProperty(record)) {
          issues.push(`tables.${name}[${index}]: unsafe property "__proto__"`);
          return;
        }
        const id = record[key];
        if (typeof id !== 'string' && typeof id !== 'number') {
          issues.push(`tables.${name}[${index}]: missing primary key "${key}"`);
        }
        if (name === 'attachments') {
          if (typeof record.dataBase64 !== 'string' || !isBase64(record.dataBase64)) {
            issues.push(`tables.attachments[${index}]: invalid attachment content`);
          }
        }
      });
    }
  }

  if (issues.length > 0) return { file: null, issues, warnings };
  return { file: value as unknown as BackupFile, issues, warnings };
}
