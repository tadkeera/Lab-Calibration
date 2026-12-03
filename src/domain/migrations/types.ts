import type { ISODateTime } from '@/domain/shared/types';

/** Record of a schema version that was applied to this database. */
export interface DatabaseMigration {
  version: number;
  name: string;
  description: string;
  appliedAt: ISODateTime;
  appVersion: string;
}
