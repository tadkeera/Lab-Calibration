import { SEED_VERSION } from '@/core/config/app';
import { db } from '@/core/db/database';
import { nowIso } from '@/core/services/clock';
import { recordAuditEvent } from '@/domain/audit/auditService';
import { CRITERIA_SEED } from '@/domain/criteria/seed';
import { PERMISSION_SEED, ROLE_SEED, SYSTEM_ACTOR, USER_SEED } from '@/domain/identity/seed';
import { CALIBRATION_METHOD_SEED } from '@/domain/methods/seed';
import { REFERENCE_DOCUMENT_SEED } from '@/domain/reference-documents/seed';
import { SETTINGS_KEYS } from '@/domain/settings/types';

/**
 * Configuration seed.
 *
 * Seeds roles, permissions, local profiles, source documents, methods and the
 * acceptance criteria registry. It never creates laboratory data: there are no
 * devices, sessions, readings or results in the seed.
 *
 * The seed is idempotent and runs once per seed version. Existing records are never
 * overwritten, so a criterion that the laboratory has revised is not reset by a
 * later application start.
 */
let activeSeed: Promise<void> | null = null;

async function runSeed(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.application_settings,
      db.permissions,
      db.roles,
      db.users,
      db.reference_documents,
      db.calibration_methods,
      db.acceptance_criteria,
      db.audit_events,
    ],
    async () => {
      const marker = await db.application_settings.get(SETTINGS_KEYS.seedVersion);
      const appliedVersion =
        marker && typeof marker.value === 'object' && marker.value !== null
          ? ((marker.value as { version?: number }).version ?? 0)
          : 0;
      if (appliedVersion >= SEED_VERSION) return;

      // Reference data: permissions, roles and profiles are put (they are code-owned).
      await db.permissions.bulkPut(PERMISSION_SEED);
      await db.roles.bulkPut(ROLE_SEED);
      await db.users.bulkPut(USER_SEED);

      // Laboratory-owned configuration: only add what is missing.
      for (const document of REFERENCE_DOCUMENT_SEED) {
        if (!(await db.reference_documents.get(document.id))) {
          await db.reference_documents.add(document);
        }
      }
      for (const method of CALIBRATION_METHOD_SEED) {
        if (!(await db.calibration_methods.get(method.id))) {
          await db.calibration_methods.add(method);
        }
      }
      for (const criterion of CRITERIA_SEED) {
        const existing = await db.acceptance_criteria
          .where('code')
          .equals(criterion.code)
          .toArray();
        if (existing.length === 0) {
          await db.acceptance_criteria.add(criterion);
        }
      }

      await db.application_settings.put({
        key: SETTINGS_KEYS.seedVersion,
        value: { version: SEED_VERSION, appliedAt: nowIso() },
        updatedAt: nowIso(),
        updatedBy: SYSTEM_ACTOR.userId,
        updatedByName: SYSTEM_ACTOR.userName,
      });

      await recordAuditEvent(
        {
          action: 'SEED',
          entity: 'system',
          entityId: `seed-v${SEED_VERSION}`,
          newValue: {
            seedVersion: SEED_VERSION,
            permissions: PERMISSION_SEED.length,
            roles: ROLE_SEED.length,
            users: USER_SEED.length,
            referenceDocuments: REFERENCE_DOCUMENT_SEED.length,
            methods: CALIBRATION_METHOD_SEED.length,
            acceptanceCriteria: CRITERIA_SEED.length,
          },
        },
        SYSTEM_ACTOR,
      );
    },
  );
}

export function ensureSeeded(): Promise<void> {
  if (!activeSeed) {
    activeSeed = runSeed().finally(() => {
      activeSeed = null;
    });
  }
  return activeSeed;
}
