import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/database';
import { criteriaRepository } from '@/domain/criteria/criteriaRepository';
import { criteriaService } from '@/domain/criteria/criteriaService';
import {
  CRITERION_SCHEMA_MATCHES_INTERFACE,
  parseCriterionInput,
} from '@/domain/criteria/criteriaSchema';
import type { CriterionInput } from '@/domain/criteria/types';
import { ConflictError, PermissionDeniedError, ValidationError } from '@/domain/shared/errors';
import { ADMIN_ID, ENGINEER_ID, MANAGER_ID, actorFor, resetDatabase } from '@/test/database';

function baseInput(overrides: Partial<CriterionInput> = {}): CriterionInput {
  return {
    code: 'HPLC-01-FLOW-MEAN',
    testCode: 'HPLC-01',
    parameterKey: 'FLOW_MEAN',
    parameterEn: 'Mean Flow',
    parameterAr: 'متوسط التدفق',
    descriptionEn: 'Mean of the ten actual flow readings at a setpoint.',
    descriptionAr: null,
    operator: 'GTE',
    evaluationMode: 'DIRECT',
    limitValue: 0.99,
    limitMin: null,
    limitMax: null,
    unit: 'mL/min',
    scope: 'EACH_SETPOINT',
    criterionClass: 'MEASUREMENT_TOLERANCE',
    mandatory: true,
    sourceDocumentId: 'doc-hplc-9-tests-en-revised',
    sourcePages: '3–6',
    sourceSection: '§10',
    sourceQuote: 'Mean = Σxi / n.',
    transcriptionDocumentId: 'doc-master-engineering-prompt',
    transcriptionSection: '§10',
    origin: 'SOURCE_DOCUMENT',
    methodId: 'method-hplc-calibration',
    ambiguityRefs: [],
    notes: '',
    ...overrides,
  };
}

describe('criteriaService', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('keeps the validation schema aligned with the domain interface', () => {
    expect(CRITERION_SCHEMA_MATCHES_INTERFACE).toBe(true);
  });

  describe('create', () => {
    it('denies a profile without criteria:configure', async () => {
      const engineer = await actorFor(ENGINEER_ID);
      await expect(criteriaService.create(baseInput(), engineer)).rejects.toBeInstanceOf(
        PermissionDeniedError,
      );
    });

    it('creates revision 1 in pending state and records an audit event', async () => {
      const manager = await actorFor(MANAGER_ID);
      const created = await criteriaService.create(baseInput(), manager);

      expect(created.revision).toBe(1);
      expect(created.supersedesId).toBeNull();
      expect(created.supersededById).toBeNull();
      expect(created.approvalStatus).toBe('PENDING_TECHNICAL_APPROVAL');
      expect(created.sourceDocumentCode).toBe('HPLC-9-TESTS-EN-REVISED');
      expect(created.sourceRevision).toBe('REVISED');
      expect(created.methodVersion).toBe('1.0-DRAFT');
      expect(created.createdBy).toBe(manager.userId);

      const events = await db.audit_events.where('entityId').equals(created.id).toArray();
      expect(events).toHaveLength(1);
      expect(events[0]?.action).toBe('CREATE');
    });

    it('rejects a duplicate code', async () => {
      const manager = await actorFor(MANAGER_ID);
      await criteriaService.create(baseInput(), manager);
      await expect(criteriaService.create(baseInput(), manager)).rejects.toBeInstanceOf(
        ConflictError,
      );
    });

    it('stores a criterion without a limit as NOT_CONFIGURED', async () => {
      const admin = await actorFor(ADMIN_ID);
      const created = await criteriaService.create(
        baseInput({ operator: null, limitValue: null, mandatory: false }),
        admin,
      );
      expect(created.approvalStatus).toBe('NOT_CONFIGURED');
    });

    it('rejects an unknown source document', async () => {
      const manager = await actorFor(MANAGER_ID);
      await expect(
        criteriaService.create(baseInput({ sourceDocumentId: 'missing' }), manager),
      ).rejects.toBeInstanceOf(ValidationError);
    });
  });

  describe('revise', () => {
    it('creates a new revision and supersedes the previous one', async () => {
      const manager = await actorFor(MANAGER_ID);
      const original = await criteriaService.create(baseInput(), manager);
      const revision = await criteriaService.revise(
        original.id,
        baseInput({ limitValue: 0.995, descriptionEn: 'Updated description of the mean flow.' }),
        'Approved SOP defines a tighter limit',
        manager,
      );

      expect(revision.revision).toBe(2);
      expect(revision.supersedesId).toBe(original.id);
      expect(revision.limitValue).toBe(0.995);
      expect(revision.approvalStatus).toBe('PENDING_TECHNICAL_APPROVAL');

      const superseded = await criteriaRepository.getById(original.id);
      expect(superseded?.approvalStatus).toBe('SUPERSEDED');
      expect(superseded?.supersededById).toBe(revision.id);
      expect(superseded?.effectiveTo).not.toBeNull();
      expect(superseded?.limitValue).toBe(0.99);

      const revisions = await criteriaRepository.listRevisions(original.code);
      expect(revisions.map((entry) => entry.revision)).toEqual([2, 1]);
    });

    it('requires a reason', async () => {
      const manager = await actorFor(MANAGER_ID);
      const original = await criteriaService.create(baseInput(), manager);
      await expect(
        criteriaService.revise(original.id, baseInput({ limitValue: 1 }), '', manager),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it('cannot revise a superseded revision', async () => {
      const manager = await actorFor(MANAGER_ID);
      const original = await criteriaService.create(baseInput(), manager);
      await criteriaService.revise(
        original.id,
        baseInput({ limitValue: 1 }),
        'First change',
        manager,
      );
      await expect(
        criteriaService.revise(original.id, baseInput({ limitValue: 2 }), 'Second change', manager),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('records previous and new values in the audit trail', async () => {
      const manager = await actorFor(MANAGER_ID);
      const original = await criteriaService.create(baseInput(), manager);
      const revision = await criteriaService.revise(
        original.id,
        baseInput({ limitValue: 0.98 }),
        'Correction after review',
        manager,
      );
      const events = await db.audit_events.where('entityId').equals(revision.id).toArray();
      expect(events).toHaveLength(1);
      expect(events[0]?.action).toBe('UPDATE');
      expect(events[0]?.reason).toBe('Correction after review');
      expect((events[0]?.previousValue as { id: string }).id).toBe(original.id);
      expect((events[0]?.newValue as { id: string }).id).toBe(revision.id);
    });
  });

  describe('approval', () => {
    it('denies a profile without criteria:approve', async () => {
      const manager = await actorFor(MANAGER_ID);
      const engineer = await actorFor(ENGINEER_ID);
      const criterion = await criteriaService.create(baseInput(), manager);
      await expect(criteriaService.approve(criterion.id, '', engineer)).rejects.toBeInstanceOf(
        PermissionDeniedError,
      );
    });

    it('allows the administrator to approve (owner decision of 2026-12-04)', async () => {
      const manager = await actorFor(MANAGER_ID);
      const admin = await actorFor(ADMIN_ID);
      const criterion = await criteriaService.create(baseInput(), manager);
      const approved = await criteriaService.approve(criterion.id, 'Reviewed', admin);
      expect(approved.approvalStatus).toBe('APPROVED');
      expect(approved.approvedBy).toBe(ADMIN_ID);
    });

    it('approves a pending criterion with approver and date', async () => {
      const manager = await actorFor(MANAGER_ID);
      const criterion = await criteriaService.create(baseInput(), manager);
      const approved = await criteriaService.approve(
        criterion.id,
        'Approved by QA meeting 12',
        manager,
      );

      expect(approved.approvalStatus).toBe('APPROVED');
      expect(approved.approvedBy).toBe(manager.userId);
      expect(approved.approvedByName).toBe(manager.userName);
      expect(approved.approvalDate).not.toBeNull();
      expect(approved.approvalNote).toBe('Approved by QA meeting 12');
    });

    it('withdraws approval and requires a reason', async () => {
      const manager = await actorFor(MANAGER_ID);
      const criterion = await criteriaService.create(baseInput(), manager);
      await criteriaService.approve(criterion.id, '', manager);

      await expect(
        criteriaService.withdrawApproval(criterion.id, 'no', manager),
      ).rejects.toBeInstanceOf(ValidationError);
      const withdrawn = await criteriaService.withdrawApproval(
        criterion.id,
        'Limit under re-evaluation',
        manager,
      );
      expect(withdrawn.approvalStatus).toBe('PENDING_TECHNICAL_APPROVAL');
      expect(withdrawn.approvedBy).toBeNull();
    });

    it('cannot approve a superseded revision', async () => {
      const manager = await actorFor(MANAGER_ID);
      const original = await criteriaService.create(baseInput(), manager);
      await criteriaService.revise(original.id, baseInput({ limitValue: 1 }), 'Change', manager);
      await expect(criteriaService.approve(original.id, '', manager)).rejects.toBeInstanceOf(
        ConflictError,
      );
    });

    it('cannot approve a criterion that is not configured', async () => {
      const manager = await actorFor(MANAGER_ID);
      const criterion = await criteriaService.create(
        baseInput({ operator: null, limitValue: null, mandatory: false }),
        manager,
      );
      await expect(criteriaService.approve(criterion.id, '', manager)).rejects.toBeInstanceOf(
        ConflictError,
      );
    });
  });

  describe('validation', () => {
    it('requires both limits for a between criterion', () => {
      expect(() =>
        parseCriterionInput(baseInput({ operator: 'BETWEEN', limitValue: null, limitMin: 1 })),
      ).toThrow(ValidationError);
    });

    it('requires the lower limit to be smaller than the upper limit', () => {
      expect(() =>
        parseCriterionInput(
          baseInput({ operator: 'BETWEEN', limitValue: null, limitMin: 5, limitMax: 5 }),
        ),
      ).toThrow(ValidationError);
    });

    it('rejects a mandatory criterion without a limit', () => {
      expect(() =>
        parseCriterionInput(baseInput({ operator: null, limitValue: null, mandatory: true })),
      ).toThrow(ValidationError);
    });

    it('rejects a limit without an operator', () => {
      expect(() => parseCriterionInput(baseInput({ operator: null }))).toThrow(ValidationError);
    });

    it('accepts a fully defined criterion', () => {
      expect(() => parseCriterionInput(baseInput())).not.toThrow();
    });
  });
});
