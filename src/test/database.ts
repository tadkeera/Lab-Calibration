import { db } from '@/core/db/database';
import { ensureSeeded } from '@/core/db/seed';
import { identityRepository } from '@/domain/identity/identityRepository';
import type { ActorContext } from '@/domain/identity/types';

/** Deletes the database and recreates it with the configuration seed. */
export async function resetDatabase(): Promise<void> {
  db.close();
  await db.delete();
  await db.open();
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
