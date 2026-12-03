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
