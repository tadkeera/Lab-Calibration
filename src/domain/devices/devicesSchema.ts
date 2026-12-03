import { z } from 'zod';
import { ValidationError } from '@/domain/shared/errors';
import type { DeviceInput } from './types';

const optionalText = (max: number) => z.string().trim().max(max);

/**
 * Validation schema for registering or editing an instrument.
 *
 * Only the name, the instrument type and the manufacturer are required. The model,
 * serial number, instrument ID and SOP number stay empty until an authorized user
 * enters them; an empty value is stored as an empty string, never as a placeholder.
 */
export const deviceInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  instrumentType: z.string().trim().min(1).max(60),
  manufacturer: z.string().trim().min(1).max(120),
  model: optionalText(120),
  serialNumber: optionalText(80),
  idNumber: optionalText(80),
  sopNumber: optionalText(80),
});

export function parseDeviceInput(raw: unknown): DeviceInput {
  const result = deviceInputSchema.safeParse(raw);
  if (!result.success) {
    throw new ValidationError(
      'Invalid instrument',
      result.error.issues.map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`),
    );
  }
  return result.data;
}

export const compatibilityReviewSchema = z.object({
  status: z.enum(['VERIFIED', 'NOT_COMPATIBLE', 'REVIEW_REQUIRED']),
  methodId: z.string().trim().min(1),
  note: z.string().trim().min(5).max(2000),
});

export type CompatibilityReview = z.infer<typeof compatibilityReviewSchema>;

export function parseCompatibilityReview(raw: unknown): CompatibilityReview {
  const result = compatibilityReviewSchema.safeParse(raw);
  if (!result.success) {
    throw new ValidationError(
      'Invalid compatibility review',
      result.error.issues.map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`),
    );
  }
  return result.data;
}
