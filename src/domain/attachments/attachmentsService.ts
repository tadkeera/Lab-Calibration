import { db } from '@/core/db/database';
import { nowIso } from '@/core/services/clock';
import { sha256Hex } from '@/core/services/hash';
import { newId } from '@/core/services/id';
import { recordAuditEvent } from '@/domain/audit/auditService';
import type { AuditEntity } from '@/domain/audit/types';
import type { ActorContext } from '@/domain/identity/types';
import { NotFoundError, ValidationError } from '@/domain/shared/errors';
import type { EntityId } from '@/domain/shared/types';
import type { Attachment, AttachmentMetadata } from './types';

/** Maximum accepted file size (50 MB). */
export const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024;

/** File types accepted as controlled source documents. */
export const ALLOWED_ATTACHMENT_MIME_TYPES = ['application/pdf'] as const;

/**
 * The only type the application ever gives to a stored file.
 *
 * Every blob that is opened or downloaded is created with this type, never with a
 * type read back from storage, so a record that was altered in the browser profile
 * cannot turn a stored file into an HTML document of this origin.
 */
export const ATTACHMENT_MIME_TYPE = 'application/pdf';

/** The first bytes of every PDF document: the characters `%PDF-`. */
const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d] as const;

/**
 * True when the content starts with the PDF signature.
 *
 * The MIME type reported by the browser comes from the file name and the operating
 * system, so it is a first filter only; the content itself decides what is stored.
 */
export function hasPdfSignature(data: ArrayBuffer): boolean {
  if (data.byteLength < PDF_SIGNATURE.length) return false;
  const bytes = new Uint8Array(data, 0, PDF_SIGNATURE.length);
  return PDF_SIGNATURE.every((byte, index) => bytes[index] === byte);
}

export function validateAttachmentFile(file: File): void {
  const issues: string[] = [];
  if (!(ALLOWED_ATTACHMENT_MIME_TYPES as readonly string[]).includes(file.type)) {
    issues.push(`file: only PDF files are accepted (received "${file.type || 'unknown'}")`);
  }
  if (file.size <= 0) {
    issues.push('file: the file is empty');
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    issues.push(`file: the file exceeds the ${MAX_ATTACHMENT_BYTES} byte limit`);
  }
  if (issues.length > 0) {
    throw new ValidationError('Invalid attachment', issues);
  }
}

/** A validated file with its content and integrity hash already computed. */
export interface PreparedAttachment {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string | null;
  data: ArrayBuffer;
}

/**
 * Reads and hashes a file.
 *
 * This must run outside any Dexie transaction: IndexedDB transactions commit as
 * soon as the code awaits a non-database operation such as file reading or hashing.
 */
export async function prepareAttachment(file: File): Promise<PreparedAttachment> {
  validateAttachmentFile(file);
  const data = await file.arrayBuffer();
  if (!hasPdfSignature(data)) {
    throw new ValidationError('Invalid attachment', [
      'file: the content is not a PDF document (the PDF signature is missing)',
    ]);
  }
  const sha256 = await sha256Hex(data);
  return {
    fileName: file.name,
    mimeType: ATTACHMENT_MIME_TYPE,
    sizeBytes: file.size,
    sha256,
    data,
  };
}

function toMetadata(attachment: Attachment): AttachmentMetadata {
  const { data: _data, ...metadata } = attachment;
  return metadata;
}

/**
 * Stores files inside IndexedDB.
 *
 * Writes participate in the caller's transaction when one is open, so a document
 * record and its file are committed together.
 */
export const attachmentsService = {
  async store(
    input: { entity: AuditEntity; entityId: EntityId; prepared: PreparedAttachment },
    actor: ActorContext,
  ): Promise<Attachment> {
    const now = nowIso();
    const attachment: Attachment = {
      id: newId(),
      entity: input.entity,
      entityId: input.entityId,
      fileName: input.prepared.fileName,
      mimeType: input.prepared.mimeType,
      sizeBytes: input.prepared.sizeBytes,
      sha256: input.prepared.sha256,
      data: input.prepared.data,
      createdAt: now,
      createdBy: actor.userId,
      createdByName: actor.userName,
    };
    await db.attachments.add(attachment);
    await recordAuditEvent(
      {
        action: 'ATTACH_FILE',
        entity: 'attachment',
        entityId: attachment.id,
        newValue: toMetadata(attachment),
      },
      actor,
    );
    return attachment;
  },

  /** Metadata only; the binary payload is not loaded. */
  async getMetadata(id: EntityId): Promise<AttachmentMetadata | undefined> {
    const attachment = await db.attachments.get(id);
    return attachment ? toMetadata(attachment) : undefined;
  },

  /** Full record including the binary payload. */
  getContent(id: EntityId): Promise<Attachment | undefined> {
    return db.attachments.get(id);
  },

  async listForEntity(entity: AuditEntity, entityId: EntityId): Promise<AttachmentMetadata[]> {
    const attachments = await db.attachments
      .where('[entity+entityId]')
      .equals([entity, entityId])
      .toArray();
    return attachments.map(toMetadata);
  },

  async remove(id: EntityId, actor: ActorContext): Promise<void> {
    const attachment = await db.attachments.get(id);
    if (!attachment) throw new NotFoundError(`Attachment not found: ${id}`);
    await db.attachments.delete(id);
    await recordAuditEvent(
      {
        action: 'DETACH_FILE',
        entity: 'attachment',
        entityId: id,
        previousValue: toMetadata(attachment),
      },
      actor,
    );
  },
};
