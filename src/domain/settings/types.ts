import type { EntityId, ISODateTime } from '@/domain/shared/types';

export const SETTINGS_KEYS = {
  seedVersion: 'seed.version',
  lastBackupAt: 'backup.lastAt',
} as const;

/** A key/value application setting. */
export interface ApplicationSetting {
  key: string;
  value: unknown;
  updatedAt: ISODateTime;
  updatedBy: EntityId;
  updatedByName: string;
}
