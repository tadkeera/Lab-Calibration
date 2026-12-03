import { db } from '@/core/db/database';
import { nowIso } from '@/core/services/clock';
import { newId } from '@/core/services/id';
import { recordAuditEvent } from '@/domain/audit/auditService';
import { attachmentsService, prepareAttachment } from '@/domain/attachments/attachmentsService';
import type { ActorContext } from '@/domain/identity/types';
import { ConflictError, NotFoundError, ValidationError } from '@/domain/shared/errors';
import { requirePermission } from '@/domain/shared/requirePermission';
import type { EntityId } from '@/domain/shared/types';
import type { ReferenceDocument, ReferenceDocumentInput } from './types';

const TRANSACTION_TABLES = [db.reference_documents, db.attachments, db.audit_events];

function validate(input: ReferenceDocumentInput): void {
  const issues: string[] = [];
  if (!/^[A-Z0-9][A-Z0-9-]{2,59}$/.test(input.code)) {
    issues.push('code: use 3–60 uppercase letters, digits or hyphens');
  }
  if (input.title.trim().length < 3) issues.push('title: at least 3 characters are required');
  if (input.revision.trim().length < 1) issues.push('revision: a revision is required');
  if (input.pageCount !== null && (!Number.isInteger(input.pageCount) || input.pageCount < 1)) {
    issues.push('pageCount: must be a positive whole number');
  }
  if (issues.length > 0) throw new ValidationError('Invalid reference document', issues);
}

/** Controlled source documents and their files. */
export const referenceDocumentsService = {
  list(): Promise<ReferenceDocument[]> {
    return db.reference_documents.orderBy('code').toArray();
  },

  getById(id: EntityId): Promise<ReferenceDocument | undefined> {
    return db.reference_documents.get(id);
  },

  /** Registers a new source document. Requires `criteria:configure`. */
  async create(rawInput: ReferenceDocumentInput, actor: ActorContext): Promise<ReferenceDocument> {
    requirePermission(actor, 'criteria:configure');
    validate(rawInput);

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const duplicate = await db.reference_documents.where('code').equals(rawInput.code).first();
      if (duplicate) {
        throw new ConflictError(`A document with code ${rawInput.code} already exists.`);
      }
      const document: ReferenceDocument = {
        id: newId(),
        code: rawInput.code,
        title: rawInput.title.trim(),
        titleAr: rawInput.titleAr?.trim() || null,
        revision: rawInput.revision.trim(),
        language: rawInput.language.trim() || 'en',
        pageCount: rawInput.pageCount,
        issuedDate: rawInput.issuedDate,
        effectiveDate: rawInput.effectiveDate,
        documentStatus: rawInput.documentStatus,
        fileName: null,
        attachmentId: null,
        sha256: null,
        notes: rawInput.notes,
        createdAt: nowIso(),
        createdBy: actor.userId,
        createdByName: actor.userName,
      };
      await db.reference_documents.add(document);
      await recordAuditEvent(
        {
          action: 'CREATE',
          entity: 'reference_document',
          entityId: document.id,
          newValue: document,
        },
        actor,
      );
      return document;
    });
  },

  /**
   * Attaches the document file (PDF). An existing file is replaced; the audit trail
   * keeps both events. Requires `criteria:configure`.
   */
  async attachFile(
    documentId: EntityId,
    file: File,
    actor: ActorContext,
  ): Promise<ReferenceDocument> {
    requirePermission(actor, 'criteria:configure');
    // Reading and hashing the file must happen before the transaction starts.
    const prepared = await prepareAttachment(file);

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const document = await db.reference_documents.get(documentId);
      if (!document) throw new NotFoundError(`Reference document not found: ${documentId}`);

      if (document.attachmentId) {
        await attachmentsService.remove(document.attachmentId, actor);
      }
      const attachment = await attachmentsService.store(
        { entity: 'reference_document', entityId: documentId, prepared },
        actor,
      );
      const updated: ReferenceDocument = {
        ...document,
        fileName: attachment.fileName,
        attachmentId: attachment.id,
        sha256: attachment.sha256,
      };
      await db.reference_documents.put(updated);
      await recordAuditEvent(
        {
          action: 'UPDATE',
          entity: 'reference_document',
          entityId: documentId,
          previousValue: document,
          newValue: updated,
          reason: `File attached: ${attachment.fileName}`,
        },
        actor,
      );
      return updated;
    });
  },

  /** Removes the attached file but keeps the document record. Requires `criteria:configure`. */
  async removeFile(
    documentId: EntityId,
    reason: string,
    actor: ActorContext,
  ): Promise<ReferenceDocument> {
    requirePermission(actor, 'criteria:configure');
    if (reason.trim().length < 5) {
      throw new ValidationError('A reason is required', [
        'reason: provide a reason of at least 5 characters',
      ]);
    }

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const document = await db.reference_documents.get(documentId);
      if (!document) throw new NotFoundError(`Reference document not found: ${documentId}`);
      if (!document.attachmentId) {
        throw new ConflictError('This document has no attached file.');
      }
      await attachmentsService.remove(document.attachmentId, actor);
      const updated: ReferenceDocument = {
        ...document,
        fileName: null,
        attachmentId: null,
        sha256: null,
      };
      await db.reference_documents.put(updated);
      await recordAuditEvent(
        {
          action: 'UPDATE',
          entity: 'reference_document',
          entityId: documentId,
          previousValue: document,
          newValue: updated,
          reason: reason.trim(),
        },
        actor,
      );
      return updated;
    });
  },
};
