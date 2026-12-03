import type { AuditEntity } from '@/domain/audit/types';
import type { CreationMetadata, EntityId } from '@/domain/shared/types';

/**
 * A file stored inside IndexedDB so that the application keeps working offline.
 * The binary payload is stored as an `ArrayBuffer` for cross-browser reliability.
 */
export interface Attachment extends CreationMetadata {
  id: EntityId;
  entity: AuditEntity;
  entityId: EntityId;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  /** SHA-256 of the content, or `null` when the Web Crypto API is unavailable. */
  sha256: string | null;
  data: ArrayBuffer;
}

/** Attachment metadata without the binary payload (for listings). */
export type AttachmentMetadata = Omit<Attachment, 'data'>;
