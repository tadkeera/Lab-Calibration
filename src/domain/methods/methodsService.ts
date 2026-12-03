import { db } from '@/core/db/database';
import { nowIso } from '@/core/services/clock';
import { newId } from '@/core/services/id';
import { recordAuditEvent } from '@/domain/audit/auditService';
import type { ActorContext } from '@/domain/identity/types';
import { ConflictError, NotFoundError, ValidationError } from '@/domain/shared/errors';
import { requirePermission } from '@/domain/shared/requirePermission';
import type { EntityId } from '@/domain/shared/types';
import type { CalibrationMethod, CalibrationMethodInput } from './types';

const TRANSACTION_TABLES = [db.calibration_methods, db.reference_documents, db.audit_events];

function validate(input: CalibrationMethodInput): void {
  const issues: string[] = [];
  if (!/^[A-Z0-9][A-Z0-9-]{2,59}$/.test(input.code)) {
    issues.push('code: use 3–60 uppercase letters, digits or hyphens');
  }
  if (input.title.trim().length < 3) issues.push('title: at least 3 characters are required');
  if (input.version.trim().length < 1) issues.push('version: a version is required');
  if (input.instrumentType.trim().length < 2) {
    issues.push('instrumentType: an instrument type is required');
  }
  if (input.applicableManufacturers.length === 0) {
    issues.push('applicableManufacturers: at least one manufacturer is required');
  }
  if (issues.length > 0) throw new ValidationError('Invalid calibration method', issues);
}

/** Calibration methods (controlled procedures). */
export const methodsService = {
  list(): Promise<CalibrationMethod[]> {
    return db.calibration_methods.orderBy('code').toArray();
  },

  getById(id: EntityId): Promise<CalibrationMethod | undefined> {
    return db.calibration_methods.get(id);
  },

  /** Registers a method. Requires `criteria:configure`. */
  async create(rawInput: CalibrationMethodInput, actor: ActorContext): Promise<CalibrationMethod> {
    requirePermission(actor, 'criteria:configure');
    validate(rawInput);

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const duplicate = await db.calibration_methods.where('code').equals(rawInput.code).first();
      if (duplicate) {
        throw new ConflictError(`A method with code ${rawInput.code} already exists.`);
      }
      const sourceDocument = await db.reference_documents.get(rawInput.sourceDocumentId);
      if (!sourceDocument) {
        throw new ValidationError('Invalid calibration method', [
          'sourceDocumentId: the selected source document does not exist',
        ]);
      }
      const method: CalibrationMethod = {
        id: newId(),
        code: rawInput.code,
        title: rawInput.title.trim(),
        titleAr: rawInput.titleAr?.trim() || null,
        version: rawInput.version.trim(),
        instrumentType: rawInput.instrumentType.trim(),
        applicableManufacturers: rawInput.applicableManufacturers.map((value) => value.trim()),
        applicableModels: rawInput.applicableModels.map((value) => value.trim()),
        status: rawInput.status,
        sourceDocumentId: sourceDocument.id,
        sourcePages: rawInput.sourcePages.trim(),
        approvedBy: null,
        approvedByName: null,
        approvalDate: null,
        notes: rawInput.notes,
        createdAt: nowIso(),
        createdBy: actor.userId,
        createdByName: actor.userName,
      };
      await db.calibration_methods.add(method);
      await recordAuditEvent(
        { action: 'CREATE', entity: 'calibration_method', entityId: method.id, newValue: method },
        actor,
      );
      return method;
    });
  },

  /** Approves a draft method. Requires `criteria:approve`. */
  async approve(id: EntityId, note: string, actor: ActorContext): Promise<CalibrationMethod> {
    requirePermission(actor, 'criteria:approve');

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const method = await db.calibration_methods.get(id);
      if (!method) throw new NotFoundError(`Calibration method not found: ${id}`);
      if (method.status !== 'DRAFT') {
        throw new ConflictError('Only a draft method can be approved.');
      }
      const approved: CalibrationMethod = {
        ...method,
        status: 'APPROVED',
        approvedBy: actor.userId,
        approvedByName: actor.userName,
        approvalDate: nowIso(),
        notes:
          note.trim().length > 0
            ? `${method.notes}\nApproval note: ${note.trim()}`.trim()
            : method.notes,
      };
      await db.calibration_methods.put(approved);
      await recordAuditEvent(
        {
          action: 'APPROVE',
          entity: 'calibration_method',
          entityId: id,
          previousValue: method,
          newValue: approved,
          reason: note.trim() || null,
        },
        actor,
      );
      return approved;
    });
  },
};
