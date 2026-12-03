import { SEED_VERSION } from '@/core/config/app';
import { db } from '@/core/db/database';
import { nowIso } from '@/core/services/clock';
import { recordAuditEvent } from '@/domain/audit/auditService';
import { CRITERIA_SEED } from '@/domain/criteria/seed';
import { PERMISSION_SEED, ROLE_SEED, SYSTEM_ACTOR, USER_SEED } from '@/domain/identity/seed';
import { CALIBRATION_METHOD_SEED } from '@/domain/methods/seed';
import { REFERENCE_DOCUMENT_SEED } from '@/domain/reference-documents/seed';
import { SETTINGS_KEYS } from '@/domain/settings/types';
import type { AcceptanceCriterion } from '@/domain/criteria/types';

/**
 * Configuration seed.
 *
 * Seeds roles, permissions, local profiles, source documents, methods and the
 * acceptance criteria registry. It never creates laboratory data: there are no
 * devices, sessions, readings or results in the seed.
 *
 * The seed is idempotent and runs once per seed version. On a fresh installation it
 * adds the configuration. When the seed version is raised it refreshes only records
 * that the laboratory has not touched: a criterion that was approved or revised, a
 * profile that was edited and a document with an attached file are never reset.
 */
let activeSeed: Promise<void> | null = null;

function isUntouchedSeedCriterion(criterion: AcceptanceCriterion): boolean {
  return (
    criterion.createdBy === SYSTEM_ACTOR.userId &&
    criterion.revision === 1 &&
    criterion.supersededById === null &&
    (criterion.approvalStatus === 'PENDING_TECHNICAL_APPROVAL' ||
      criterion.approvalStatus === 'NOT_CONFIGURED')
  );
}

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
      const upgrading = appliedVersion > 0;
      const now = nowIso();

      // Reference data: permissions and roles are code-owned.
      await db.permissions.bulkPut(PERMISSION_SEED);
      await db.roles.bulkPut(ROLE_SEED);
      // Profiles may have been renamed or deactivated by the laboratory: only add missing ones.
      for (const user of USER_SEED) {
        if (!(await db.users.get(user.id))) {
          await db.users.add(user);
        }
      }

      // Source documents: descriptive fields are refreshed; an attached file is preserved.
      const refreshedDocuments: string[] = [];
      for (const document of REFERENCE_DOCUMENT_SEED) {
        const existing = await db.reference_documents.get(document.id);
        if (!existing) {
          await db.reference_documents.add(document);
        } else if (upgrading) {
          await db.reference_documents.update(document.id, {
            title: document.title,
            titleAr: document.titleAr,
            pageCount: document.pageCount,
            notes: document.notes,
          });
          refreshedDocuments.push(document.code);
        }
      }

      // Methods: only add what is missing.
      for (const method of CALIBRATION_METHOD_SEED) {
        if (!(await db.calibration_methods.get(method.id))) {
          await db.calibration_methods.add(method);
        }
      }

      // Acceptance criteria: add missing ones; on an upgrade, correct untouched seed records.
      const refreshedCriteria: string[] = [];
      for (const criterion of CRITERIA_SEED) {
        const existing = await db.acceptance_criteria.get(criterion.id);
        if (!existing) {
          const byCode = await db.acceptance_criteria
            .where('code')
            .equals(criterion.code)
            .toArray();
          if (byCode.length === 0) {
            await db.acceptance_criteria.add(criterion);
          }
        } else if (upgrading && isUntouchedSeedCriterion(existing)) {
          await db.acceptance_criteria.put({
            ...criterion,
            createdAt: existing.createdAt,
            effectiveFrom: existing.effectiveFrom,
          });
          refreshedCriteria.push(criterion.code);
        }
      }

      await db.application_settings.put({
        key: SETTINGS_KEYS.seedVersion,
        value: { version: SEED_VERSION, appliedAt: now },
        updatedAt: now,
        updatedBy: SYSTEM_ACTOR.userId,
        updatedByName: SYSTEM_ACTOR.userName,
      });

      await recordAuditEvent(
        {
          action: 'SEED',
          entity: 'system',
          entityId: `seed-v${SEED_VERSION}`,
          previousValue: upgrading ? { seedVersion: appliedVersion } : null,
          newValue: {
            seedVersion: SEED_VERSION,
            permissions: PERMISSION_SEED.length,
            roles: ROLE_SEED.length,
            users: USER_SEED.length,
            referenceDocuments: REFERENCE_DOCUMENT_SEED.length,
            methods: CALIBRATION_METHOD_SEED.length,
            acceptanceCriteria: CRITERIA_SEED.length,
            refreshedDocuments,
            refreshedCriteria,
          },
          reason: upgrading ? 'Seed configuration updated to a newer version' : null,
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
