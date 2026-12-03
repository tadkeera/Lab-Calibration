import type {
  CreationMetadata,
  EntityId,
  ISODate,
  ISODateTime,
  ModificationMetadata,
} from '@/domain/shared/types';

export const DEVICE_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type DeviceStatus = (typeof DEVICE_STATUSES)[number];

export const CALIBRATION_STATUSES = [
  'NOT_CALIBRATED',
  'IN_PROGRESS',
  'PENDING_APPROVAL',
  'CALIBRATED_PASS',
  'CALIBRATED_FAIL',
  'OVERDUE',
] as const;
export type CalibrationStatus = (typeof CALIBRATION_STATUSES)[number];

/**
 * Instrument compatibility state.
 *
 * A method derived from one manufacturer's instrument is not assumed to be valid for
 * another. Official approval is blocked until the status is `VERIFIED`.
 */
export const COMPATIBILITY_STATUSES = [
  'UNVERIFIED',
  'REVIEW_REQUIRED',
  'VERIFIED',
  'NOT_COMPATIBLE',
] as const;
export type CompatibilityStatus = (typeof COMPATIBILITY_STATUSES)[number];

export interface Device extends CreationMetadata, ModificationMetadata {
  id: EntityId;
  name: string;
  instrumentType: string;
  manufacturer: string;
  model: string;
  serialNumber: string;
  idNumber: string;
  sopNumber: string;

  status: DeviceStatus;
  calibrationStatus: CalibrationStatus;

  compatibilityStatus: CompatibilityStatus;
  compatibilityNote: string;
  compatibilityVerifiedBy: EntityId | null;
  compatibilityVerifiedByName: string | null;
  compatibilityVerifiedAt: ISODateTime | null;
  methodId: EntityId | null;

  lastCalibrationDate: ISODate | null;
  nextCalibrationDueDate: ISODate | null;

  archivedAt: ISODateTime | null;
  archivedBy: EntityId | null;
  archiveReason: string | null;
}

/** Initial instrument configuration required by the specification. */
export const DEFAULT_DEVICE_NAME = 'HPLC';
export const DEFAULT_DEVICE_MANUFACTURER = 'PerkinElmer';

/**
 * Fields of the add/edit device form.
 *
 * Only the name, the instrument type and the manufacturer are required. The model,
 * serial number, instrument ID and SOP number remain empty until an authorized user
 * enters them.
 */
export interface DeviceInput {
  name: string;
  instrumentType: string;
  manufacturer: string;
  model: string;
  serialNumber: string;
  idNumber: string;
  sopNumber: string;
}
