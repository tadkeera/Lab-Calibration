import type { CreationMetadata, EntityId, ISODate } from '@/domain/shared/types';

export const DOCUMENT_STATUSES = ['WORKING_TEMPLATE', 'APPROVED', 'DRAFT', 'SUPERSEDED'] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

/**
 * A controlled source document.
 *
 * `attachmentId` records whether the file itself is held by the application. A
 * criterion may cite a document whose file has not been supplied; the UI makes that
 * gap visible instead of hiding it.
 */
export interface ReferenceDocument extends CreationMetadata {
  id: EntityId;
  code: string;
  title: string;
  titleAr: string | null;
  revision: string;
  language: string;
  pageCount: number | null;
  issuedDate: ISODate | null;
  effectiveDate: ISODate | null;
  documentStatus: DocumentStatus;
  fileName: string | null;
  /** Attachment holding the file, when uploaded. */
  attachmentId: EntityId | null;
  /** SHA-256 of the uploaded file, or `null` when it could not be computed. */
  sha256: string | null;
  notes: string;
}

export interface ReferenceDocumentInput {
  code: string;
  title: string;
  titleAr: string | null;
  revision: string;
  language: string;
  pageCount: number | null;
  issuedDate: ISODate | null;
  effectiveDate: ISODate | null;
  documentStatus: DocumentStatus;
  notes: string;
}
