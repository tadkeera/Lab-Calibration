import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/database';
import { ensureSeeded } from '@/core/db/seed';
import { HPLC_TEST_DEFINITIONS, TEST_CODES } from '@/domain/calibration/testDefinitions';
import { criteriaRepository } from '@/domain/criteria/criteriaRepository';
import { CRITERIA_SEED } from '@/domain/criteria/seed';
import { resetDatabase } from '@/test/database';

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
});
