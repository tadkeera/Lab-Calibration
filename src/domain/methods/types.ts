import type { CreationMetadata, EntityId, ISODateTime } from '@/domain/shared/types';

export const METHOD_STATUSES = ['DRAFT', 'APPROVED', 'SUPERSEDED'] as const;
export type MethodStatus = (typeof METHOD_STATUSES)[number];

/**
 * A calibration method (the controlled procedure that defines how a test is run).
 *
 * `applicableManufacturers` and `applicableModels` describe the instruments the
 * method was written for. Registering an instrument from another manufacturer raises
 * a compatibility review instead of silently applying the method.
 */
export interface CalibrationMethod extends CreationMetadata {
  id: EntityId;
  code: string;
  title: string;
  titleAr: string | null;
  version: string;
  instrumentType: string;
  applicableManufacturers: string[];
  applicableModels: string[];
  status: MethodStatus;
  sourceDocumentId: EntityId;
  sourcePages: string;
  approvedBy: EntityId | null;
  approvedByName: string | null;
  approvalDate: ISODateTime | null;
  notes: string;
}

export interface CalibrationMethodInput {
  code: string;
  title: string;
  titleAr: string | null;
  version: string;
  instrumentType: string;
  applicableManufacturers: string[];
  applicableModels: string[];
  status: MethodStatus;
  sourceDocumentId: EntityId;
  sourcePages: string;
  notes: string;
}
