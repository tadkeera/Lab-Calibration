import type { CalibrationMethod } from '@/domain/methods/types';
import type { CompatibilityStatus, Device } from './types';

/**
 * Instrument compatibility assessment.
 *
 * A calibration method written for one manufacturer's instrument is never assumed to
 * be valid for another. The assessment never returns `VERIFIED`: only a recorded
 * technical review by the department manager can do that.
 */
export const COMPATIBILITY_ISSUES = [
  'METHOD_NOT_ASSIGNED',
  'MANUFACTURER_MISMATCH',
  'MODEL_MISMATCH',
  'METHOD_NOT_APPROVED',
] as const;

export type CompatibilityIssue = (typeof COMPATIBILITY_ISSUES)[number];

export interface CompatibilityAssessment {
  status: Extract<CompatibilityStatus, 'UNVERIFIED' | 'REVIEW_REQUIRED'>;
  issues: CompatibilityIssue[];
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export function assessCompatibility(
  device: Pick<Device, 'manufacturer' | 'model'>,
  method: CalibrationMethod | null | undefined,
): CompatibilityAssessment {
  if (!method) {
    return { status: 'UNVERIFIED', issues: ['METHOD_NOT_ASSIGNED'] };
  }

  const issues: CompatibilityIssue[] = [];
  const manufacturers = method.applicableManufacturers.map(normalize);
  if (manufacturers.length > 0 && !manufacturers.includes(normalize(device.manufacturer))) {
    issues.push('MANUFACTURER_MISMATCH');
  }

  const models = method.applicableModels.map(normalize);
  const model = normalize(device.model);
  // An empty model is "not entered yet", not a mismatch.
  if (models.length > 0 && model.length > 0 && !models.includes(model)) {
    issues.push('MODEL_MISMATCH');
  }

  if (method.status !== 'APPROVED') {
    issues.push('METHOD_NOT_APPROVED');
  }

  return { status: 'REVIEW_REQUIRED', issues };
}
