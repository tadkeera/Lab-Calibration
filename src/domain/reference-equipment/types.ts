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
  category: ReferenceEquipmentCategory;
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

export const REFERENCE_EQUIPMENT_CATEGORIES = [
  'THERMOMETER',
  'STOPWATCH',
  'VOLUMETRIC_GLASSWARE',
  'REFERENCE_MATERIAL',
  'BALANCE',
  'OTHER',
] as const;
export type ReferenceEquipmentCategory = (typeof REFERENCE_EQUIPMENT_CATEGORIES)[number];

export interface ReferenceEquipmentInput {
  name: string;
  category: ReferenceEquipmentCategory;
  manufacturer: string;
  model: string;
  serialNumber: string;
  idNumber: string;
  certificateNumber: string;
  calibratedBy: string;
  calibrationDate: ISODate | null;
  expiryDate: ISODate | null;
  uncertainty: string;
  notes: string;
}

/**
 * Status actually in force on a given date.
 *
 * A stored `VALID` record whose certificate has expired is reported as `EXPIRED`
 * without rewriting the stored record.
 */
export function effectiveStatus(
  equipment: Pick<ReferenceEquipment, 'status' | 'expiryDate'>,
  today: string,
): ReferenceEquipmentStatus {
  if (equipment.status === 'OUT_OF_SERVICE') return 'OUT_OF_SERVICE';
  if (equipment.expiryDate !== null && equipment.expiryDate < today) return 'EXPIRED';
  return equipment.status;
}
