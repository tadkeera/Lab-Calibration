import { APP_VERSION, DB_SCHEMA_VERSION } from '@/core/config/app';
import { db } from '@/core/db/database';
import { nowIso } from '@/core/services/clock';
import type { DatabaseMigration } from './types';

/** Description of each schema version, used for the migration log. */
export const MIGRATION_CATALOG: Record<number, { name: string; description: string }> = {
  1: {
    name: 'Initial schema',
    description:
      'Creates the 19 normalized stores: devices, calibration sessions and tests, raw readings, ' +
      'calculated results, graphs, acceptance criteria, reference documents, methods, users, ' +
      'roles, permissions, approvals, audit events, reference equipment, attachments, settings, ' +
      'migrations and backups.',
  },
  2: {
    name: 'Review and approval fields',
    description:
      'Adds the overall reasons, the raw-data archive location, the attachment references ' +
      'and the reviewer of a session, and the decision reasons of a test. No index changed; ' +
      'existing records received the defaults of the new fields.',
  },
};

/**
 * Records the schema versions that have been applied to this database.
 *
 * Dexie applies schema upgrades itself; this log exists so that the installation can
 * show which schema it runs and when each version was applied.
 */
export async function ensureMigrationsRecorded(): Promise<void> {
  for (let version = 1; version <= DB_SCHEMA_VERSION; version += 1) {
    const existing = await db.database_migrations.get(version);
    if (existing) continue;
    const catalogEntry = MIGRATION_CATALOG[version];
    const migration: DatabaseMigration = {
      version,
      name: catalogEntry?.name ?? `Schema version ${version}`,
      description: catalogEntry?.description ?? '',
      appliedAt: nowIso(),
      appVersion: APP_VERSION,
    };
    await db.database_migrations.put(migration);
  }
}

export function listMigrations(): Promise<DatabaseMigration[]> {
  return db.database_migrations.orderBy('version').toArray();
}
