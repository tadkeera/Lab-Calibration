import type { Table } from 'dexie';
import { APP_VERSION, DB_SCHEMA_VERSION } from '@/core/config/app';
import { db } from '@/core/db/database';
import { TABLE_NAMES } from '@/core/db/schema';
import { ensureSeeded } from '@/core/db/seed';
import { nowIso } from '@/core/services/clock';
import { sha256Hex, sha256HexOfText } from '@/core/services/hash';
import { newId } from '@/core/services/id';
import { recordAuditEvent } from '@/domain/audit/auditService';
import { ATTACHMENT_MIME_TYPE } from '@/domain/attachments/attachmentsService';
import type { CalibrationSession, CalibrationTestRecord } from '@/domain/calibration/types';
import type { ActorContext } from '@/domain/identity/types';
import { ensureMigrationsRecorded } from '@/domain/migrations/migrationsService';
import { ConflictError, ValidationError } from '@/domain/shared/errors';
import { requirePermission } from '@/domain/shared/requirePermission';
import { settingsRepository } from '@/domain/settings/settingsRepository';
import { SETTINGS_KEYS } from '@/domain/settings/types';
import {
  PRIMARY_KEYS,
  UNIQUE_KEYS,
  base64ToBytes,
  byteLength,
  canonicalJson,
  decodeAttachments,
  encodeAttachments,
  payloadText,
  validateBackupFile,
} from './backupFile';
import {
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  REPLACE_CONFIRMATION,
  type BackupFile,
  type BackupInspection,
  type BackupIntegrity,
  type BackupRecord,
  type BackupTableComparison,
  type RestoreMode,
  type RestoreSummary,
  type SchemaCompatibility,
} from './types';

/**
 * Backup and restore of the local database (master prompt, section 25).
 *
 * A backup is a JSON file that contains every store of the installation, the binary
 * content of attachments as base64 and a SHA-256 hash of the canonical payload.
 *
 * Rules that never depend on the caller:
 *
 * - A file is validated before anything is written: structure, format version,
 *   schema compatibility, payload hash and the hash of every attachment.
 * - A merge never overwrites a stored record: a record whose primary key already
 *   exists is skipped, and so is a record whose unique key is already used.
 * - A replace erases the local database and is only executed after the operator
 *   typed the confirmation word.
 * - Every backup and every restore is recorded in the audit trail.
 *
 * A backup is not encrypted. It contains laboratory data in plain text and must be
 * stored by the laboratory as a controlled record.
 */

type PlainRecord = Record<string, unknown>;

function tableOf(name: string): Table<PlainRecord, string | number> {
  return db.table(name) as Table<PlainRecord, string | number>;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function keyOf(name: string, record: PlainRecord): string {
  return String(record[PRIMARY_KEYS[name] as string]);
}

/** Stores whose records belong to a calibration session and cannot exist without it. */
const SESSION_CHILD_TABLES: readonly string[] = [
  'calibration_tests',
  'raw_readings',
  'calculated_results',
  'calibration_graphs',
  'approval_records',
];

/**
 * Identifier of the calibration session a record belongs to, or `null` when the
 * record does not belong to a session.
 *
 * Audit events are not included: they are historical records and may legitimately
 * refer to a session that no longer exists.
 */
function parentSessionId(name: string, record: PlainRecord): string | null {
  if (SESSION_CHILD_TABLES.includes(name)) {
    return typeof record.sessionId === 'string' ? record.sessionId : null;
  }
  if (name === 'attachments' && record.entity === 'calibration_session') {
    return typeof record.entityId === 'string' ? record.entityId : null;
  }
  return null;
}

/**
 * Sessions that exist after a merge: the stored ones and the ones the file adds.
 *
 * A session of the file is added when its primary key is free and its calibration
 * identifier is not used yet. A session whose calibration identifier is already
 * used is skipped, and so are the records that belong to it: a merge never writes
 * a record without its session.
 */
function mergeableSessionIds(
  existing: readonly PlainRecord[],
  records: readonly PlainRecord[],
): Set<string> {
  const kept = new Set(existing.map((record) => keyOf('calibration_sessions', record)));
  const usedIdentifiers = new Set(
    existing
      .map((record) => record.calibrationId)
      .filter((value) => value !== undefined && value !== null)
      .map((value) => String(value)),
  );
  for (const record of records) {
    const id = keyOf('calibration_sessions', record);
    if (kept.has(id)) continue;
    const identifier = record.calibrationId;
    if (identifier !== undefined && identifier !== null) {
      const text = String(identifier);
      if (usedIdentifiers.has(text)) continue;
      usedIdentifiers.add(text);
    }
    kept.add(id);
  }
  return kept;
}

/** What a merge does with the records of one store. */
interface MergePlan {
  /** Records the merge adds, in the order of the file. */
  additions: PlainRecord[];
  /** Records whose primary key already exists (they are never overwritten). */
  duplicates: number;
  /** Duplicates whose content differs from the stored record. */
  changed: number;
  /** Records skipped because a unique key is already used by another record. */
  uniqueConflicts: number;
  /** Records skipped because the session they belong to is not added. */
  orphans: number;
}

/**
 * Decides what a merge does with the records of one store.
 *
 * A merge adds the records that are missing and never overwrites a stored record:
 * a record whose primary key exists is skipped, and so is a record whose unique key
 * is already used. A record that belongs to a calibration session is only added
 * when its session is added.
 *
 * The inspection and the restore use the same plan, so that the numbers shown
 * before a restore are the numbers the restore produces.
 */
function planMerge(
  name: string,
  records: readonly PlainRecord[],
  existing: readonly PlainRecord[],
  sessionIds: ReadonlySet<string>,
): MergePlan {
  const existingByKey = new Map(
    existing.map((record) => [keyOf(name, record), canonicalJson(comparable(name, record))]),
  );
  const uniqueKeys = UNIQUE_KEYS[name] ?? [];
  const usedValues = uniqueKeys.map(
    (uniqueKey) =>
      new Set(
        existing
          .map((record) => record[uniqueKey])
          .filter((value) => value !== undefined && value !== null)
          .map((value) => String(value)),
      ),
  );
  const added = new Set<string>();
  const plan: MergePlan = {
    additions: [],
    duplicates: 0,
    changed: 0,
    uniqueConflicts: 0,
    orphans: 0,
  };
  for (const record of records) {
    const id = keyOf(name, record);
    const current = existingByKey.get(id);
    if (current !== undefined || added.has(id)) {
      plan.duplicates += 1;
      if (current !== undefined && current !== canonicalJson(comparable(name, record))) {
        plan.changed += 1;
      }
      continue;
    }
    const parent = parentSessionId(name, record);
    if (parent !== null && !sessionIds.has(parent)) {
      plan.orphans += 1;
      continue;
    }
    const conflicts = uniqueKeys.some((uniqueKey, index) => {
      const value = record[uniqueKey];
      if (value === undefined || value === null) return false;
      const text = String(value);
      const used = usedValues[index] as Set<string>;
      const taken = used.has(text);
      used.add(text);
      return taken;
    });
    if (conflicts) {
      plan.uniqueConflicts += 1;
      continue;
    }
    added.add(id);
    plan.additions.push(record);
  }
  return plan;
}

/** The form of a record that is compared with a backup record. */
function comparable(name: string, record: PlainRecord): unknown {
  return name === 'attachments' ? encodeAttachments([record])[0] : record;
}

/** Every store of the database, with attachments encoded for JSON. */
async function readTables(): Promise<Record<string, unknown[]>> {
  const tables: Record<string, unknown[]> = {};
  for (const name of TABLE_NAMES) {
    const records = await tableOf(name).toArray();
    tables[name] = name === 'attachments' ? encodeAttachments(records) : records;
  }
  return tables;
}

/**
 * Prepares the records of a backup for writing.
 *
 * Attachments are decoded and records of an older schema receive the defaults of the
 * fields that were added after the backup was taken, exactly as the schema upgrade
 * does for records that are already stored.
 */
function prepareRecords(name: string, records: readonly unknown[]): PlainRecord[] {
  const decoded = name === 'attachments' ? decodeAttachments(records) : records;
  return decoded.map((record) => {
    const plain = { ...(record as PlainRecord) };
    if (name === 'calibration_sessions') {
      const session = plain as unknown as CalibrationSession;
      session.overallReasons ??= [];
      session.rawDataArchiveLocation ??= '';
      session.attachmentReferences ??= '';
      session.reviewedAt ??= null;
      session.reviewedBy ??= null;
      session.reviewedByName ??= null;
    }
    if (name === 'calibration_tests') {
      (plain as unknown as CalibrationTestRecord).reasons ??= [];
    }
    return plain;
  });
}

function fileStamp(iso: string): string {
  return iso.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
}

export interface BackupExport {
  file: BackupFile;
  json: string;
  record: BackupRecord;
}

export const backupService = {
  /**
   * Exports every store of the database.
   *
   * Requires `backup:manage`. The returned JSON is the file the operator saves; the
   * export is recorded in `backup_records` and in the audit trail.
   */
  async exportFull(actor: ActorContext, notes = ''): Promise<BackupExport> {
    requirePermission(actor, 'backup:manage');
    const trimmedNotes = notes.trim().slice(0, 1000);
    const tables = await readTables();
    const counts = Object.fromEntries(
      Object.entries(tables).map(([name, records]) => [name, records.length]),
    );
    const payloadSha256 = await sha256HexOfText(payloadText(tables));
    const exportedAt = nowIso();
    const file: BackupFile = {
      format: BACKUP_FORMAT,
      formatVersion: BACKUP_FORMAT_VERSION,
      schemaVersion: DB_SCHEMA_VERSION,
      appVersion: APP_VERSION,
      exportedAt,
      exportedBy: { userId: actor.userId, userName: actor.userName, role: actor.role },
      backupType: 'FULL',
      notes: trimmedNotes,
      counts,
      integrity: { algorithm: 'SHA-256', payloadSha256 },
      tables,
    };
    const json = JSON.stringify(file);
    const record: BackupRecord = {
      id: newId(),
      createdAt: exportedAt,
      createdBy: actor.userId,
      createdByName: actor.userName,
      fileName: `sbdma-backup-${fileStamp(exportedAt)}.json`,
      sizeBytes: byteLength(json),
      sha256: await sha256HexOfText(json),
      schemaVersion: DB_SCHEMA_VERSION,
      backupType: 'FULL',
      entityCounts: counts,
      notes: trimmedNotes,
    };

    await db.transaction(
      'rw',
      [db.backup_records, db.audit_events, db.application_settings],
      async () => {
        await db.backup_records.add(record);
        await settingsRepository.set(SETTINGS_KEYS.lastBackupAt, record.createdAt, actor);
        await recordAuditEvent(
          {
            action: 'BACKUP',
            entity: 'backup',
            entityId: record.id,
            newValue: {
              fileName: record.fileName,
              sizeBytes: record.sizeBytes,
              sha256: record.sha256,
              schemaVersion: record.schemaVersion,
              backupType: record.backupType,
              entityCounts: record.entityCounts,
            },
            reason: trimmedNotes || null,
          },
          actor,
        );
      },
    );

    return { file, json, record };
  },

  /**
   * Validates a backup file and compares it with the current database.
   *
   * Requires `backup:manage`. Nothing is written: the result is what the interface
   * shows before a restore is confirmed.
   */
  async inspect(raw: string, actor: ActorContext): Promise<BackupInspection> {
    requirePermission(actor, 'backup:manage');

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new ValidationError('The file is not a valid backup', [
        'file: the content is not valid JSON',
      ]);
    }
    const validation = validateBackupFile(parsed);
    if (!validation.file) {
      throw new ValidationError('The file is not a valid backup', validation.issues);
    }
    const file = validation.file;
    const issues = [...validation.issues];
    const warnings = [...validation.warnings];

    // ---- Integrity of the payload ------------------------------------------
    const payloadSha256 = await sha256HexOfText(payloadText(file.tables));
    let integrity: BackupIntegrity = 'NOT_AVAILABLE';
    if (typeof file.integrity.payloadSha256 === 'string') {
      integrity = payloadSha256 === file.integrity.payloadSha256 ? 'VERIFIED' : 'MISMATCH';
      if (integrity === 'MISMATCH') {
        issues.push('integrity: the content does not match the hash stored in the file');
      }
    } else {
      warnings.push('integrity: the file carries no payload hash, its content cannot be verified');
    }

    // ---- Attachments ---------------------------------------------------------
    let attachmentBytes = 0;
    const attachments = file.tables.attachments ?? [];
    for (const [index, record] of attachments.entries()) {
      const plain = record as PlainRecord;
      let bytes: Uint8Array;
      try {
        bytes = base64ToBytes(plain.dataBase64 as string);
      } catch {
        issues.push(`tables.attachments[${index}]: invalid attachment content`);
        continue;
      }
      attachmentBytes += bytes.byteLength;
      if (typeof plain.sizeBytes === 'number' && plain.sizeBytes !== bytes.byteLength) {
        issues.push(`tables.attachments[${index}]: the size does not match the content`);
      }
      if (typeof plain.sha256 === 'string') {
        const actual = await sha256Hex(toArrayBuffer(bytes));
        if (actual !== plain.sha256) {
          issues.push(`tables.attachments[${index}]: the content does not match its hash`);
        }
      }
    }

    // ---- Schema compatibility -----------------------------------------------
    const schemaCompatibility: SchemaCompatibility =
      file.schemaVersion === DB_SCHEMA_VERSION
        ? 'CURRENT'
        : file.schemaVersion < DB_SCHEMA_VERSION
          ? 'OLDER'
          : 'NEWER';
    if (schemaCompatibility === 'NEWER') {
      issues.push(
        `schemaVersion: the backup was taken from a newer database (${file.schemaVersion} > ${DB_SCHEMA_VERSION})`,
      );
    }
    if (schemaCompatibility === 'OLDER') {
      warnings.push(
        `schemaVersion: the backup was taken from schema ${file.schemaVersion}; records receive the defaults of the fields added since`,
      );
    }

    // ---- Comparison with the current database --------------------------------
    // Every store is classified exactly as a merge would treat it.
    const comparisons: BackupTableComparison[] = [];
    let totalRecords = 0;
    let orphanRecords = 0;
    const sessionIds = mergeableSessionIds(
      await tableOf('calibration_sessions').toArray(),
      (file.tables.calibration_sessions ?? []) as PlainRecord[],
    );
    for (const name of TABLE_NAMES) {
      const records = (file.tables[name] ?? []) as PlainRecord[];
      const existing = await tableOf(name).toArray();
      const plan = planMerge(name, records, existing, sessionIds);
      totalRecords += records.length;
      orphanRecords += plan.orphans;
      comparisons.push({
        table: name,
        inBackup: records.length,
        existing: existing.length,
        duplicates: plan.duplicates,
        changed: plan.changed,
        newRecords: plan.additions.length,
        uniqueConflicts: plan.uniqueConflicts,
        orphans: plan.orphans,
      });
    }

    if (orphanRecords > 0) {
      warnings.push(
        `calibration_sessions: ${orphanRecords} record(s) belong to sessions that cannot be added because their calibration identifier is already used; they are skipped with their session`,
      );
    }

    // ---- Sessions ------------------------------------------------------------
    const sessions = (file.tables.calibration_sessions ?? []) as CalibrationSession[];
    const dates = sessions
      .map((session) => session.calibrationDate)
      .filter((date): date is string => typeof date === 'string')
      .sort();

    return {
      file,
      integrity,
      payloadSha256,
      schemaCompatibility,
      issues,
      warnings,
      comparisons,
      totals: { records: totalRecords, attachments: attachments.length, attachmentBytes },
      sessions: { count: sessions.length, from: dates[0] ?? null, to: dates.at(-1) ?? null },
      restorable: issues.length === 0 && integrity !== 'MISMATCH',
    };
  },

  /**
   * Restores a backup file.
   *
   * Requires `backup:manage`. `MERGE` adds the records that are missing and never
   * overwrites a stored record. `REPLACE` erases the local database first and is
   * only executed when the confirmation word was typed.
   */
  async restore(
    raw: string,
    options: { mode: RestoreMode; confirmation?: string },
    actor: ActorContext,
  ): Promise<RestoreSummary> {
    requirePermission(actor, 'backup:manage');
    const inspection = await this.inspect(raw, actor);
    if (!inspection.restorable) {
      throw new ValidationError('The backup cannot be restored', inspection.issues);
    }
    if (options.mode === 'REPLACE' && options.confirmation !== REPLACE_CONFIRMATION) {
      throw new ValidationError('A confirmation is required', [
        `confirmation: type "${REPLACE_CONFIRMATION}" to confirm the replacement of the local database`,
      ]);
    }

    const file = inspection.file;
    const prepared = Object.fromEntries(
      TABLE_NAMES.map((name) => [name, prepareRecords(name, file.tables[name] ?? [])]),
    ) as Record<string, PlainRecord[]>;
    const summary: RestoreSummary = {
      mode: options.mode,
      restoredAt: nowIso(),
      tables: [],
      totalWritten: 0,
      totalSkipped: 0,
      attachmentsRestored: 0,
    };

    await db.transaction('rw', db.tables, async () => {
      /** Sessions that exist after a merge; `null` in replace mode. */
      let sessionIds: Set<string> | null = null;
      if (options.mode === 'MERGE') {
        sessionIds = mergeableSessionIds(
          await tableOf('calibration_sessions').toArray(),
          prepared.calibration_sessions ?? [],
        );
      }
      for (const name of TABLE_NAMES) {
        const table = tableOf(name);
        const records = prepared[name] as PlainRecord[];
        let written = 0;

        if (options.mode === 'REPLACE' || sessionIds === null) {
          await table.clear();
          if (records.length > 0) await table.bulkPut(records);
          written = records.length;
        } else {
          const plan = planMerge(name, records, await table.toArray(), sessionIds);
          if (plan.additions.length > 0) await table.bulkAdd(plan.additions);
          written = plan.additions.length;
        }

        if (name === 'attachments') summary.attachmentsRestored = written;
        summary.tables.push({
          table: name,
          inBackup: records.length,
          written,
          skipped: records.length - written,
        });
      }
      summary.totalWritten = summary.tables.reduce((total, entry) => total + entry.written, 0);
      summary.totalSkipped = summary.tables.reduce((total, entry) => total + entry.skipped, 0);

      await recordAuditEvent(
        {
          action: 'RESTORE_BACKUP',
          entity: 'backup',
          entityId: file.exportedAt,
          newValue: summary,
          reason: options.mode,
        },
        actor,
      );
    });

    // Configuration that the backup does not carry (or carries in an older state) is
    // completed by the seed and the migration log.
    await ensureSeeded();
    await ensureMigrationsRecorded();
    return summary;
  },

  /** Backups exported by this installation, newest first. */
  async listRecords(): Promise<BackupRecord[]> {
    return db.backup_records.orderBy('createdAt').reverse().toArray();
  },

  /** Content of one attachment, for an individual download. */
  async exportAttachment(
    id: string,
    actor: ActorContext,
  ): Promise<{ fileName: string; mimeType: string; data: ArrayBuffer }> {
    requirePermission(actor, 'backup:manage');
    const attachment = await db.attachments.get(id);
    if (!attachment) throw new ConflictError(`Attachment not found: ${id}`);
    return { fileName: attachment.fileName, mimeType: ATTACHMENT_MIME_TYPE, data: attachment.data };
  },
};
