import { z } from 'zod';
import { ValidationError } from '@/domain/shared/errors';
import { REFERENCE_EQUIPMENT_CATEGORIES, type ReferenceEquipmentInput } from './types';

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
  .nullable();

const optionalText = (max: number) => z.string().trim().max(max);

/**
 * Validation schema for reference equipment.
 *
 * A calibration certificate number is required: reference equipment without a
 * traceable certificate cannot support a calibration.
 */
export const referenceEquipmentInputSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    category: z.enum(REFERENCE_EQUIPMENT_CATEGORIES),
    manufacturer: optionalText(120),
    model: optionalText(120),
    serialNumber: optionalText(80),
    idNumber: optionalText(80),
    certificateNumber: z.string().trim().min(1).max(120),
    calibratedBy: optionalText(160),
    calibrationDate: isoDate,
    expiryDate: isoDate,
    uncertainty: optionalText(160),
    notes: optionalText(2000),
  })
  .superRefine((value, ctx) => {
    if (value.calibrationDate && value.expiryDate && value.expiryDate < value.calibrationDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expiryDate'],
        message: 'The expiry date cannot be earlier than the calibration date',
      });
    }
  });

export function parseReferenceEquipmentInput(raw: unknown): ReferenceEquipmentInput {
  const result = referenceEquipmentInputSchema.safeParse(raw);
  if (!result.success) {
    throw new ValidationError(
      'Invalid reference equipment',
      result.error.issues.map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`),
    );
  }
  return result.data;
}
