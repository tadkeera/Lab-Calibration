import type {
  CreationMetadata,
  EntityId,
  ISODate,
  ModificationMetadata,
} from '@/domain/shared/types';

export const REFERENCE_EQUIPMENT_STATUSES = ['VALID', 'EXPIRED', 'OUT_OF_SERVICE'] as const;
export type ReferenceEquipmentStatus = (typeof REFERENCE_EQUIPMENT_STATUSES)[number];

/** A calibrated reference standard used during calibration (thermometer, timer, vessel…). */
export interface ReferenceEquipment extends CreationMetadata, ModificationMetadata {
  id: EntityId;
  name: string;
  category: string;
  manufacturer: string;
  model: string;
  serialNumber: string;
  idNumber: string;
  certificateNumber: string;
  calibratedBy: string;
  calibrationDate: ISODate | null;
  expiryDate: ISODate | null;
  status: ReferenceEquipmentStatus;
  /** Stated measurement uncertainty, as printed on the certificate. */
  uncertainty: string;
  notes: string;
}
