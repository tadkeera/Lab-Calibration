import { db } from '@/core/db/database';
import { ensureSeeded } from '@/core/db/seed';
import { identityRepository } from '@/domain/identity/identityRepository';
import type { ActorContext } from '@/domain/identity/types';

/**
 * Empties every table and applies the configuration seed again.
 *
 * The database is not closed: a query that a component started just before the reset
 * finishes normally, instead of failing with `DatabaseClosedError` while the store is
 * being replaced.
 */
export async function resetDatabase(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) {
      await table.clear();
    }
  });
  await ensureSeeded();
}

export async function actorFor(userId: string): Promise<ActorContext> {
  const actor = await identityRepository.getActor(userId);
  if (!actor) throw new Error(`Test actor not found: ${userId}`);
  return actor;
}

export const ENGINEER_ID = 'user-engineer';
export const MANAGER_ID = 'user-manager';
export const ADMIN_ID = 'user-admin';
