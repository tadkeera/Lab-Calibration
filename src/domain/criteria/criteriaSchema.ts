import { z } from 'zod';
import { TEST_CODES } from '@/domain/calibration/testDefinitions';
import { ValidationError } from '@/domain/shared/errors';
import type { CriterionInput } from './types';
import {
  COMPARISON_OPERATORS,
  CRITERION_CLASSES,
  CRITERION_ORIGINS,
  CRITERION_SCOPES,
  EVALUATION_MODES,
} from './types';

const nullableNumber = z.number().finite().nullable();

/**
 * Validation schema for creating or revising an acceptance criterion.
 *
 * The rules enforce the non-negotiable constraint that a limit is either fully
 * defined (operator + value(s)) or explicitly not configured (no operator, no limit).
 */
export const criterionInputSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3)
      .max(60)
      .regex(/^[A-Z0-9][A-Z0-9-]*$/, 'Use uppercase letters, digits and hyphens'),
    testCode: z.enum(TEST_CODES),
    parameterKey: z
      .string()
      .trim()
      .min(2)
      .max(60)
      .regex(/^[A-Z][A-Z0-9_]*$/, 'Use uppercase letters, digits and underscores'),
    parameterEn: z.string().trim().min(3).max(160),
    parameterAr: z.string().trim().max(160).nullable(),
    descriptionEn: z.string().trim().min(5).max(1000),
    descriptionAr: z.string().trim().max(1000).nullable(),
    operator: z.enum(COMPARISON_OPERATORS).nullable(),
    evaluationMode: z.enum(EVALUATION_MODES),
    limitValue: nullableNumber,
    limitMin: nullableNumber,
    limitMax: nullableNumber,
    unit: z.string().trim().max(40),
    scope: z.enum(CRITERION_SCOPES),
    criterionClass: z.enum(CRITERION_CLASSES),
    mandatory: z.boolean(),
    sourceDocumentId: z.string().trim().min(1),
    sourcePages: z.string().trim().min(1).max(40),
    sourceSection: z.string().trim().max(80),
    sourceQuote: z.string().trim().min(5).max(1500),
    transcriptionDocumentId: z.string().trim().min(1).nullable(),
    transcriptionSection: z.string().trim().max(80).nullable(),
    origin: z.enum(CRITERION_ORIGINS),
    methodId: z.string().trim().min(1),
    ambiguityRefs: z.array(z.string().trim().min(1).max(20)).max(20),
    notes: z.string().trim().max(2000),
  })
  .superRefine((value, ctx) => {
    if (value.operator === 'BETWEEN') {
      if (value.limitMin === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['limitMin'],
          message: 'A lower limit is required for a "between" criterion',
        });
      }
      if (value.limitMax === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['limitMax'],
          message: 'An upper limit is required for a "between" criterion',
        });
      }
      if (value.limitMin !== null && value.limitMax !== null && value.limitMin >= value.limitMax) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['limitMax'],
          message: 'The upper limit must be greater than the lower limit',
        });
      }
      if (value.limitValue !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['limitValue'],
          message: 'A single limit value must be empty for a "between" criterion',
        });
      }
    } else if (value.operator !== null) {
      if (value.limitValue === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['limitValue'],
          message: 'A limit value is required',
        });
      }
      if (value.limitMin !== null || value.limitMax !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['limitValue'],
          message: 'Range limits must be empty unless the operator is "between"',
        });
      }
    } else {
      if (value.limitValue !== null || value.limitMin !== null || value.limitMax !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['operator'],
          message: 'Select an operator to define a limit, or leave all limits empty',
        });
      }
      if (value.mandatory) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['mandatory'],
          message: 'A criterion without a limit cannot be mandatory',
        });
      }
    }
  });

type SchemaOutput = z.infer<typeof criterionInputSchema>;

/**
 * Compile-time guarantee that the schema and the domain interface stay in sync.
 * Referenced by the unit tests.
 */
export const CRITERION_SCHEMA_MATCHES_INTERFACE: SchemaOutput extends CriterionInput
  ? true
  : never = true;

/** Validates raw input and converts schema issues into a domain validation error. */
export function parseCriterionInput(input: unknown): CriterionInput {
  const result = criterionInputSchema.safeParse(input);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => {
      const path = issue.path.join('.');
      return path.length > 0 ? `${path}: ${issue.message}` : issue.message;
    });
    throw new ValidationError('Invalid acceptance criterion', issues);
  }
  return result.data;
}
