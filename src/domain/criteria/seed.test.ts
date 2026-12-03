import { beforeEach, describe, expect, it } from 'vitest';
import { SEED_VERSION } from '@/core/config/app';
import { db } from '@/core/db/database';
import { ensureSeeded } from '@/core/db/seed';
import { nowIso } from '@/core/services/clock';
import { HPLC_TEST_DEFINITIONS, TEST_CODES } from '@/domain/calibration/testDefinitions';
import { criteriaRepository } from '@/domain/criteria/criteriaRepository';
import { CRITERIA_SEED } from '@/domain/criteria/seed';
import { AMBIGUITY_REGISTER } from '@/domain/criteria/ambiguityRegister';
import { SYSTEM_ACTOR } from '@/domain/identity/seed';
import { ALL_PERMISSIONS } from '@/domain/shared/permissions';
import { SETTINGS_KEYS } from '@/domain/settings/types';
import { resetDatabase } from '@/test/database';

/** Simulates an installation that applied an older seed version. */
async function markSeedVersion(version: number): Promise<void> {
  await db.application_settings.put({
    key: SETTINGS_KEYS.seedVersion,
    value: { version, appliedAt: nowIso() },
    updatedAt: nowIso(),
    updatedBy: SYSTEM_ACTOR.userId,
    updatedByName: SYSTEM_ACTOR.userName,
  });
}

async function appliedSeedVersion(): Promise<number> {
  const marker = await db.application_settings.get(SETTINGS_KEYS.seedVersion);
  return (marker?.value as { version: number }).version;
}

describe('configuration seed', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('creates exactly the nine HPLC tests in the test catalogue', () => {
    expect(HPLC_TEST_DEFINITIONS).toHaveLength(9);
    expect(HPLC_TEST_DEFINITIONS.map((definition) => definition.code)).toEqual([...TEST_CODES]);
  });

  it('does not contain a Lamp Reference Energy test', () => {
    const names = HPLC_TEST_DEFINITIONS.map((definition) => definition.name.en.toLowerCase());
    expect(names.some((name) => name.includes('reference energy'))).toBe(false);
    expect(CRITERIA_SEED.some((criterion) => (criterion.testCode as string) === 'HPLC-10')).toBe(
      false,
    );
  });

  it('seeds reference data', async () => {
    expect(await db.permissions.count()).toBeGreaterThan(0);
    expect(await db.roles.count()).toBe(3);
    expect(await db.users.count()).toBe(3);
    expect(await db.reference_documents.count()).toBe(2);
    expect(await db.calibration_methods.count()).toBe(1);
  });

  it('seeds no laboratory data', async () => {
    expect(await db.devices.count()).toBe(0);
    expect(await db.calibration_sessions.count()).toBe(0);
    expect(await db.raw_readings.count()).toBe(0);
    expect(await db.calculated_results.count()).toBe(0);
  });

  it('gives every criterion a source document, page, method version and approval status', () => {
    for (const criterion of CRITERIA_SEED) {
      expect(criterion.sourceDocumentId).toBeTruthy();
      expect(criterion.sourceDocumentCode).toBeTruthy();
      expect(criterion.sourcePages.length).toBeGreaterThan(0);
      expect(criterion.sourceQuote.length).toBeGreaterThan(0);
      expect(criterion.methodId).toBeTruthy();
      expect(criterion.methodVersion.length).toBeGreaterThan(0);
      expect(criterion.approvalStatus).not.toBe('APPROVED');
      expect(criterion.revision).toBe(1);
      expect(criterion.supersededById).toBeNull();
    }
  });

  it('ships every criterion unapproved', async () => {
    const current = await criteriaRepository.listCurrent();
    expect(current).toHaveLength(CRITERIA_SEED.length);
    expect(current.every((criterion) => criterion.approvalStatus !== 'APPROVED')).toBe(true);
  });

  it('covers all nine tests with at least one mandatory criterion', async () => {
    const current = await criteriaRepository.listCurrent();
    for (const code of TEST_CODES) {
      const forTest = current.filter((criterion) => criterion.testCode === code);
      expect(forTest.length).toBeGreaterThan(0);
      expect(forTest.some((criterion) => criterion.mandatory)).toBe(true);
    }
  });

  it('uses the user-specified 1000 hour lamp limit', () => {
    const lamp = CRITERIA_SEED.find((criterion) => criterion.code === 'HPLC-02-LAMP-HOURS');
    expect(lamp).toBeDefined();
    expect(lamp?.limitValue).toBe(1000);
    expect(lamp?.operator).toBe('LTE');
    expect(lamp?.origin).toBe('USER_SPECIFIED');
    expect(lamp?.criterionClass).toBe('MAINTENANCE_THRESHOLD');
  });

  it('keeps Pearson r and R² as separate parameters for the linearity tests', () => {
    for (const testCode of ['HPLC-06', 'HPLC-07'] as const) {
      const forTest = CRITERIA_SEED.filter((criterion) => criterion.testCode === testCode);
      const pearson = forTest.find((criterion) => criterion.parameterKey === 'PEARSON_R');
      const rSquared = forTest.find((criterion) => criterion.parameterKey === 'R_SQUARED');
      expect(pearson?.operator).toBe('GTE');
      expect(pearson?.limitValue).toBe(0.99);
      expect(pearson?.mandatory).toBe(true);
      expect(rSquared?.operator).toBeNull();
      expect(rSquared?.approvalStatus).toBe('NOT_CONFIGURED');
      expect(rSquared?.mandatory).toBe(false);
    }
  });

  it('marks the gradient deviation as an unapproved technical interpretation', () => {
    const gradient = CRITERIA_SEED.find(
      (criterion) => criterion.code === 'HPLC-09-COMPOSITION-DEV',
    );
    expect(gradient?.origin).toBe('TECHNICAL_INTERPRETATION');
    expect(gradient?.approvalStatus).toBe('PENDING_TECHNICAL_APPROVAL');
    expect(gradient?.ambiguityRefs).toContain('AMB-01');
  });

  it('cites a single page of the 32-page reference and names its section', () => {
    for (const criterion of CRITERIA_SEED) {
      expect(criterion.sourcePages).toMatch(/^\d{1,2}$/);
      expect(Number(criterion.sourcePages)).toBeGreaterThanOrEqual(1);
      expect(Number(criterion.sourcePages)).toBeLessThanOrEqual(32);
      expect(criterion.sourceSection.length).toBeGreaterThan(0);
      expect(criterion.transcriptionDocumentId).toBe('doc-master-engineering-prompt');
      expect(criterion.transcriptionSection).toMatch(/^§\d+$/);
      expect(criterion.sourceDocumentTitle).toContain('Nine Tests');
    }
  });

  it('quotes the acceptance wording of the reference for every mandatory limit', () => {
    const expected: Record<string, string> = {
      'HPLC-01-FLOW-ABS-DEV': 'absolute flow deviation ≤1.0%',
      'HPLC-02-LAMP-HOURS': 'accumulated operating hours ≤1,000 h',
      'HPLC-03-TEMP-ABS-ERROR': '|Temperature difference| ≤2.0 °C at every test point.',
      'HPLC-04-RT-RSD': 'Retention-time %RSD ≤1.0%; peak-area %RSD ≤2.0%. Both must comply.',
      'HPLC-04-AREA-RSD': 'Retention-time %RSD ≤1.0%; peak-area %RSD ≤2.0%. Both must comply.',
      'HPLC-05-LAMBDA-MAX': 'Observed λmax must be 270–274 nm (272 ±2 nm).',
      'HPLC-06-PEARSON-R': 'Correlation coefficient r ≥0.99',
      'HPLC-07-PEARSON-R': 'Correlation coefficient r ≥0.99.',
      'HPLC-08-CARRYOVER': '%Carryover ≤0.01%.',
      'HPLC-09-COMPOSITION-DEV': 'Set value ±2.0.',
    };
    const mandatory = CRITERIA_SEED.filter((criterion) => criterion.mandatory);
    expect(mandatory.map((criterion) => criterion.code).sort()).toEqual(
      Object.keys(expected).sort(),
    );
    for (const criterion of mandatory) {
      expect(criterion.sourceQuote).toContain(expected[criterion.code]);
    }
  });

  it('closes the ambiguity about the missing reference and keeps the others open', () => {
    const missing = AMBIGUITY_REGISTER.find((entry) => entry.id === 'AMB-13');
    expect(missing?.status).toBe('RESOLVED');
    expect(AMBIGUITY_REGISTER.filter((entry) => entry.status === 'OPEN')).toHaveLength(
      AMBIGUITY_REGISTER.length - 1,
    );
  });

  it('is idempotent', async () => {
    const before = await db.acceptance_criteria.count();
    await ensureSeeded();
    await ensureSeeded();
    expect(await db.acceptance_criteria.count()).toBe(before);
  });

  it('records a seed audit event', async () => {
    const events = await db.audit_events.where('action').equals('SEED').toArray();
    expect(events).toHaveLength(1);
    expect(events[0]?.entity).toBe('system');
  });

  describe('upgrade to a newer seed version', () => {
    it('corrects untouched system criteria and records the upgrade', async () => {
      await db.acceptance_criteria.update('crit-hplc-01-flow-abs-dev-r1', {
        sourcePages: '3–6',
        sourceQuote: 'Wording transcribed before the PDF was supplied',
      });
      await markSeedVersion(SEED_VERSION - 1);

      await ensureSeeded();

      const criterion = await db.acceptance_criteria.get('crit-hplc-01-flow-abs-dev-r1');
      expect(criterion?.sourcePages).toBe('3');
      expect(criterion?.sourceQuote).toContain('absolute flow deviation ≤1.0%');
      expect(criterion?.sourceSection).toBe('ACCEPTANCE CRITERIA');
      expect(await appliedSeedVersion()).toBe(SEED_VERSION);

      const events = await db.audit_events.where('action').equals('SEED').toArray();
      expect(events).toHaveLength(2);
      // Identifiers are random, so the upgrade event is located by its previous value.
      const upgrade = events.find((event) => event.previousValue !== null);
      expect(upgrade?.entityId).toBe(`seed-v${SEED_VERSION}`);
      expect(upgrade?.previousValue).toEqual({ seedVersion: SEED_VERSION - 1 });
      expect((upgrade?.newValue as { refreshedCriteria: string[] }).refreshedCriteria).toContain(
        'HPLC-01-FLOW-ABS-DEV',
      );
    });

    it('refreshes the code-owned roles, including the administrator permissions', async () => {
      await db.roles.update('ADMIN', { permissions: ['users:manage', 'settings:manage'] });
      await markSeedVersion(SEED_VERSION - 1);

      await ensureSeeded();

      const admin = await db.roles.get('ADMIN');
      expect(admin?.permissions).toEqual(ALL_PERMISSIONS);
      expect(admin?.permissions).toContain('criteria:approve');
    });

    it('does not reset a criterion that the laboratory approved', async () => {
      await db.acceptance_criteria.update('crit-hplc-01-flow-abs-dev-r1', {
        approvalStatus: 'APPROVED',
        sourceQuote: 'Wording approved by the laboratory',
      });
      await markSeedVersion(SEED_VERSION - 1);

      await ensureSeeded();

      const criterion = await db.acceptance_criteria.get('crit-hplc-01-flow-abs-dev-r1');
      expect(criterion?.approvalStatus).toBe('APPROVED');
      expect(criterion?.sourceQuote).toBe('Wording approved by the laboratory');
    });

    it('does not reset a profile that the laboratory edited', async () => {
      await db.users.update('user-admin', { name: { en: 'Renamed Administrator', ar: null } });
      await markSeedVersion(SEED_VERSION - 1);

      await ensureSeeded();

      const user = await db.users.get('user-admin');
      expect(user?.name.en).toBe('Renamed Administrator');
    });

    it('preserves a file attached to a source document', async () => {
      await db.reference_documents.update('doc-hplc-9-tests-en-revised', {
        attachmentId: 'attachment-1',
        fileName: 'reference.pdf',
        sha256: 'abc',
      });
      await markSeedVersion(SEED_VERSION - 1);

      await ensureSeeded();

      const document = await db.reference_documents.get('doc-hplc-9-tests-en-revised');
      expect(document?.attachmentId).toBe('attachment-1');
      expect(document?.fileName).toBe('reference.pdf');
      expect(document?.title).toContain('Nine Tests');
    });
  });
});
