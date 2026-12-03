import { db } from '@/core/db/database';
import { nowIso } from '@/core/services/clock';
import { newId } from '@/core/services/id';
import { recordAuditEvent } from '@/domain/audit/auditService';
import { ConflictError, NotFoundError, ValidationError } from '@/domain/shared/errors';
import { localized } from '@/domain/shared/localized';
import { requirePermission } from '@/domain/shared/requirePermission';
import type { EntityId } from '@/domain/shared/types';
import type { ActorContext } from '@/domain/identity/types';
import type { CalibrationMethod } from '@/domain/methods/types';
import type { ReferenceDocument } from '@/domain/reference-documents/types';
import { parseCriterionInput } from './criteriaSchema';
import { criteriaRepository } from './criteriaRepository';
import type { AcceptanceCriterion, CriterionInput } from './types';

const TRANSACTION_TABLES = [
  db.acceptance_criteria,
  db.reference_documents,
  db.calibration_methods,
  db.audit_events,
];

function emptyToNull(value: string | null): string | null {
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function resolveProvenance(
  input: CriterionInput,
): Promise<{ sourceDocument: ReferenceDocument; method: CalibrationMethod }> {
  const sourceDocument = await db.reference_documents.get(input.sourceDocumentId);
  if (!sourceDocument) {
    throw new ValidationError('Invalid acceptance criterion', [
      'sourceDocumentId: the selected source document does not exist',
    ]);
  }
  const method = await db.calibration_methods.get(input.methodId);
  if (!method) {
    throw new ValidationError('Invalid acceptance criterion', [
      'methodId: the selected calibration method does not exist',
    ]);
  }
  if (input.transcriptionDocumentId) {
    const transcription = await db.reference_documents.get(input.transcriptionDocumentId);
    if (!transcription) {
      throw new ValidationError('Invalid acceptance criterion', [
        'transcriptionDocumentId: the selected transcription document does not exist',
      ]);
    }
  }
  return { sourceDocument, method };
}

type CriterionContent = Omit<
  AcceptanceCriterion,
  | 'id'
  | 'revision'
  | 'supersedesId'
  | 'supersededById'
  | 'effectiveFrom'
  | 'effectiveTo'
  | 'createdAt'
  | 'createdBy'
  | 'createdByName'
>;

function buildCriterion(
  input: CriterionInput,
  sourceDocument: ReferenceDocument,
  method: CalibrationMethod,
): CriterionContent {
  return {
    code: input.code,
    testCode: input.testCode,
    parameterKey: input.parameterKey,
    parameter: localized(input.parameterEn, emptyToNull(input.parameterAr)),
    description: localized(input.descriptionEn, emptyToNull(input.descriptionAr)),
    operator: input.operator,
    evaluationMode: input.evaluationMode,
    limitValue: input.limitValue,
    limitMin: input.limitMin,
    limitMax: input.limitMax,
    unit: input.unit.trim(),
    scope: input.scope,
    criterionClass: input.criterionClass,
    mandatory: input.mandatory,
    sourceDocumentId: sourceDocument.id,
    sourceDocumentCode: sourceDocument.code,
    sourceDocumentTitle: sourceDocument.title,
    sourceRevision: sourceDocument.revision,
    sourcePages: input.sourcePages,
    sourceSection: input.sourceSection,
    sourceQuote: input.sourceQuote,
    transcriptionDocumentId: input.transcriptionDocumentId,
    transcriptionSection: emptyToNull(input.transcriptionSection),
    origin: input.origin,
    methodId: method.id,
    methodCode: method.code,
    methodVersion: method.version,
    ambiguityRefs: input.ambiguityRefs,
    approvalStatus: input.operator === null ? 'NOT_CONFIGURED' : 'PENDING_TECHNICAL_APPROVAL',
    approvedBy: null,
    approvedByName: null,
    approvalDate: null,
    approvalNote: null,
    notes: input.notes,
  };
}

function requireReason(reason: string, field = 'reason'): string {
  const trimmed = reason?.trim() ?? '';
  if (trimmed.length < 5) {
    throw new ValidationError('A reason is required', [
      `${field}: provide a reason of at least 5 characters`,
    ]);
  }
  return trimmed;
}

/**
 * Acceptance criteria management.
 *
 * Every mutation is audited and follows change control:
 * - content changes create a new revision and supersede the previous one;
 * - approval is a separate action on a fixed revision;
 * - nothing is ever deleted.
 */
export const criteriaService = {
  /** Creates a new criterion (revision 1). Requires `criteria:configure`. */
  async create(rawInput: unknown, actor: ActorContext): Promise<AcceptanceCriterion> {
    requirePermission(actor, 'criteria:configure');
    const input = parseCriterionInput(rawInput);

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const existing = await criteriaRepository.getCurrentByCode(input.code);
      if (existing) {
        throw new ConflictError(`A criterion with code ${input.code} already exists.`);
      }
      const { sourceDocument, method } = await resolveProvenance(input);
      const now = nowIso();
      const criterion: AcceptanceCriterion = {
        id: newId(),
        ...buildCriterion(input, sourceDocument, method),
        revision: 1,
        supersedesId: null,
        supersededById: null,
        effectiveFrom: now,
        effectiveTo: null,
        createdAt: now,
        createdBy: actor.userId,
        createdByName: actor.userName,
      };
      await db.acceptance_criteria.add(criterion);
      await recordAuditEvent(
        {
          action: 'CREATE',
          entity: 'acceptance_criterion',
          entityId: criterion.id,
          newValue: criterion,
        },
        actor,
      );
      return criterion;
    });
  },

  /**
   * Creates a new revision of an existing criterion and supersedes the current one.
   * The new revision always starts unapproved. Requires `criteria:configure`.
   */
  async revise(
    id: EntityId,
    rawInput: unknown,
    reason: string,
    actor: ActorContext,
  ): Promise<AcceptanceCriterion> {
    requirePermission(actor, 'criteria:configure');
    const input = parseCriterionInput(rawInput);
    const changeReason = requireReason(reason);

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const current = await criteriaRepository.getById(id);
      if (!current) throw new NotFoundError(`Acceptance criterion not found: ${id}`);
      if (current.supersededById !== null) {
        throw new ConflictError('Only the revision in force can be revised.');
      }
      if (input.code !== current.code) {
        const other = await criteriaRepository.getCurrentByCode(input.code);
        if (other) {
          throw new ConflictError(`A criterion with code ${input.code} already exists.`);
        }
      }
      const { sourceDocument, method } = await resolveProvenance(input);
      const now = nowIso();

      const superseded: AcceptanceCriterion = {
        ...current,
        approvalStatus: 'SUPERSEDED',
        supersededById: null, // replaced below once the new id is known
        effectiveTo: now,
      };
      const revision: AcceptanceCriterion = {
        id: newId(),
        ...buildCriterion(input, sourceDocument, method),
        revision: current.revision + 1,
        supersedesId: current.id,
        supersededById: null,
        effectiveFrom: now,
        effectiveTo: null,
        createdAt: now,
        createdBy: actor.userId,
        createdByName: actor.userName,
      };
      superseded.supersededById = revision.id;

      await db.acceptance_criteria.put(superseded);
      await db.acceptance_criteria.add(revision);
      await recordAuditEvent(
        {
          action: 'UPDATE',
          entity: 'acceptance_criterion',
          entityId: revision.id,
          previousValue: current,
          newValue: revision,
          reason: changeReason,
        },
        actor,
      );
      return revision;
    });
  },

  /** Approves the revision in force. Requires `criteria:approve`. */
  async approve(id: EntityId, note: string, actor: ActorContext): Promise<AcceptanceCriterion> {
    requirePermission(actor, 'criteria:approve');

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const current = await criteriaRepository.getById(id);
      if (!current) throw new NotFoundError(`Acceptance criterion not found: ${id}`);
      if (current.supersededById !== null) {
        throw new ConflictError('A superseded revision cannot be approved.');
      }
      if (current.approvalStatus !== 'PENDING_TECHNICAL_APPROVAL') {
        throw new ConflictError('Only a criterion pending technical approval can be approved.');
      }

      const now = nowIso();
      const approved: AcceptanceCriterion = {
        ...current,
        approvalStatus: 'APPROVED',
        approvedBy: actor.userId,
        approvedByName: actor.userName,
        approvalDate: now,
        approvalNote: note.trim().length > 0 ? note.trim() : null,
      };
      await db.acceptance_criteria.put(approved);
      await recordAuditEvent(
        {
          action: 'APPROVE',
          entity: 'acceptance_criterion',
          entityId: id,
          previousValue: current,
          newValue: approved,
          reason: approved.approvalNote,
        },
        actor,
      );
      return approved;
    });
  },

  /** Withdraws approval from the revision in force. Requires `criteria:approve`. */
  async withdrawApproval(
    id: EntityId,
    reason: string,
    actor: ActorContext,
  ): Promise<AcceptanceCriterion> {
    requirePermission(actor, 'criteria:approve');
    const withdrawalReason = requireReason(reason);

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const current = await criteriaRepository.getById(id);
      if (!current) throw new NotFoundError(`Acceptance criterion not found: ${id}`);
      if (current.approvalStatus !== 'APPROVED') {
        throw new ConflictError('Only an approved criterion can have its approval withdrawn.');
      }

      const withdrawn: AcceptanceCriterion = {
        ...current,
        approvalStatus: 'PENDING_TECHNICAL_APPROVAL',
        approvedBy: null,
        approvedByName: null,
        approvalDate: null,
        approvalNote: null,
      };
      await db.acceptance_criteria.put(withdrawn);
      await recordAuditEvent(
        {
          action: 'WITHDRAW_APPROVAL',
          entity: 'acceptance_criterion',
          entityId: id,
          previousValue: current,
          newValue: withdrawn,
          reason: withdrawalReason,
        },
        actor,
      );
      return withdrawn;
    });
  },
};
