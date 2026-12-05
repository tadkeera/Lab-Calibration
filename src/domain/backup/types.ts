import type { EntityId, ISODateTime } from '@/domain/shared/types';

export const BACKUP_TYPES = ['FULL', 'PARTIAL'] as const;
export type BackupType = (typeof BACKUP_TYPES)[number];

/** Metadata of a backup that was exported by this installation. */
export interface BackupRecord {
  id: EntityId;
  createdAt: ISODateTime;
  createdBy: EntityId;
  createdByName: string;
  fileName: string;
  sizeBytes: number;
  sha256: string | null;
  schemaVersion: number;
  backupType: BackupType;
  entityCounts: Record<string, number>;
  notes: string;
}

/** Marker written at the top of every backup file. */
export const BACKUP_FORMAT = 'SBDMA-LAB-CALIBRATION-BACKUP' as const;

/**
 * Version of the backup file layout.
 *
 * - Version 1: every store as an array of records; attachments carry their content
 *   as base64; SHA-256 of the canonical payload.
 */
export const BACKUP_FORMAT_VERSION = 1;

/** How a restore writes the records of a backup file into the database. */
export const RESTORE_MODES = ['MERGE', 'REPLACE'] as const;
export type RestoreMode = (typeof RESTORE_MODES)[number];

/** Word the operator must type to confirm a destructive replace. */
export const REPLACE_CONFIRMATION = 'REPLACE';

/** Result of the integrity check of a backup file. */
export const BACKUP_INTEGRITY = ['VERIFIED', 'MISMATCH', 'NOT_AVAILABLE'] as const;
export type BackupIntegrity = (typeof BACKUP_INTEGRITY)[number];

/** Compatibility of the schema version of a backup with the running application. */
export const SCHEMA_COMPATIBILITY = ['CURRENT', 'OLDER', 'NEWER'] as const;
export type SchemaCompatibility = (typeof SCHEMA_COMPATIBILITY)[number];

/**
 * A backup file.
 *
 * `tables` holds the records of every store exactly as they are stored. The binary
 * content of an attachment is written as base64 (`dataBase64`) because JSON cannot
 * carry an `ArrayBuffer`.
 */
export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  /** Dexie schema version of the database the backup was taken from. */
  schemaVersion: number;
  appVersion: string;
  exportedAt: ISODateTime;
  exportedBy: { userId: string; userName: string; role: string };
  backupType: BackupType;
  notes: string;
  counts: Record<string, number>;
  integrity: { algorithm: 'SHA-256'; payloadSha256: string | null };
  tables: Record<string, unknown[]>;
}

/** Comparison of one store of the backup with the current database. */
export interface BackupTableComparison {
  table: string;
  inBackup: number;
  existing: number;
  /** Records whose primary key already exists (they are never overwritten). */
  duplicates: number;
  /** Duplicates whose content differs from the stored record. */
  changed: number;
  /** Records that would be added. */
  newRecords: number;
  /** Records skipped because a unique index is already used by another record. */
  uniqueConflicts: number;
  /** Records skipped because the calibration session they belong to is not added. */
  orphans: number;
}

/** Everything the interface shows before a restore is confirmed. */
export interface BackupInspection {
  file: BackupFile;
  integrity: BackupIntegrity;
  /** `null` when the Web Crypto API is unavailable. */
  payloadSha256: string | null;
  schemaCompatibility: SchemaCompatibility;
  /** Problems that make the file unusable. */
  issues: string[];
  /** Points the operator should read but that do not block a restore. */
  warnings: string[];
  comparisons: BackupTableComparison[];
  totals: { records: number; attachments: number; attachmentBytes: number };
  sessions: { count: number; from: string | null; to: string | null };
  /** `true` when the file can be restored. */
  restorable: boolean;
}

/** Outcome of one restore. */
export interface RestoreSummary {
  mode: RestoreMode;
  restoredAt: ISODateTime;
  tables: { table: string; inBackup: number; written: number; skipped: number }[];
  totalWritten: number;
  totalSkipped: number;
  attachmentsRestored: number;
}
