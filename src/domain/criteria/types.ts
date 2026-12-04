import type { TestCode } from '@/domain/calibration/testDefinitions';
import type { CreationMetadata, EntityId, ISODateTime, LocalizedText } from '@/domain/shared/types';

/** Comparison applied to the evaluated value. */
export const COMPARISON_OPERATORS = ['LTE', 'GTE', 'LT', 'GT', 'BETWEEN'] as const;
export type ComparisonOperator = (typeof COMPARISON_OPERATORS)[number];

/** How the value compared against the limit is derived from the measurement. */
export const EVALUATION_MODES = ['DIRECT', 'ABSOLUTE_DEVIATION', 'PERCENTAGE_DEVIATION'] as const;
export type EvaluationMode = (typeof EVALUATION_MODES)[number];

/** Where the requirement comes from. */
export const CRITERION_ORIGINS = [
  'SOURCE_DOCUMENT',
  'USER_SPECIFIED',
  'TECHNICAL_INTERPRETATION',
  'PENDING_DECISION',
] as const;
export type CriterionOrigin = (typeof CRITERION_ORIGINS)[number];

/**
 * Approval state of a criterion.
 *
 * - `APPROVED`: formally approved by the laboratory; may support an official decision.
 * - `PENDING_TECHNICAL_APPROVAL`: usable for a provisional result only.
 * - `NOT_CONFIGURED`: no limit defined; the parameter is reported for information.
 * - `SUPERSEDED`: replaced by a newer revision; kept for traceability.
 */
export const CRITERION_APPROVAL_STATUSES = [
  'APPROVED',
  'PENDING_TECHNICAL_APPROVAL',
  'NOT_CONFIGURED',
  'SUPERSEDED',
] as const;
export type CriterionApprovalStatus = (typeof CRITERION_APPROVAL_STATUSES)[number];

export const CRITERION_SCOPES = ['EACH_READING', 'EACH_SETPOINT', 'TEST_OVERALL'] as const;
export type CriterionScope = (typeof CRITERION_SCOPES)[number];

export const CRITERION_CLASSES = [
  'MEASUREMENT_TOLERANCE',
  'MAINTENANCE_THRESHOLD',
  'METHOD_VALIDATION',
] as const;
export type CriterionClass = (typeof CRITERION_CLASSES)[number];

/**
 * An acceptance criterion revision.
 *
 * Criteria are append-only. Editing a criterion never mutates the stored record: a
 * new revision is created and the previous one becomes `SUPERSEDED`. Every
 * calculated result stores a snapshot of the exact revision that produced its
 * decision, so a result can always be traced back to its source document, page,
 * method version and approval state.
 */
export interface AcceptanceCriterion extends CreationMetadata {
  id: EntityId;
  /** Stable code across revisions, e.g. `HPLC-01-FLOW-ABS-DEV`. */
  code: string;
  testCode: TestCode;
  /** Machine key of the calculated parameter, e.g. `FLOW_ABS_DEV_PCT`. */
  parameterKey: string;
  parameter: LocalizedText;
  description: LocalizedText;

  operator: ComparisonOperator | null;
  evaluationMode: EvaluationMode;
  limitValue: number | null;
  limitMin: number | null;
  limitMax: number | null;
  unit: string;
  scope: CriterionScope;
  criterionClass: CriterionClass;
  /** Whether the criterion is required for the test decision. */
  mandatory: boolean;

  // ---- Provenance ---------------------------------------------------------
  sourceDocumentId: EntityId;
  sourceDocumentCode: string;
  sourceDocumentTitle: string;
  sourceRevision: string;
  sourcePages: string;
  sourceSection: string;
  /** Verbatim text that states the requirement. */
  sourceQuote: string;
  /** Document in which the source requirement was transcribed, when applicable. */
  transcriptionDocumentId: EntityId | null;
  transcriptionSection: string | null;
  origin: CriterionOrigin;
  methodId: EntityId;
  methodCode: string;
  methodVersion: string;
  /** Identifiers of related entries in the ambiguity register (e.g. `AMB-01`). */
  ambiguityRefs: string[];

  // ---- Lifecycle ----------------------------------------------------------
  revision: number;
  supersedesId: EntityId | null;
  supersededById: EntityId | null;
  effectiveFrom: ISODateTime;
  effectiveTo: ISODateTime | null;

  // ---- Approval -----------------------------------------------------------
  approvalStatus: CriterionApprovalStatus;
  approvedBy: EntityId | null;
  approvedByName: string | null;
  approvalDate: ISODateTime | null;
  approvalNote: string | null;

  notes: string;
}

/**
 * Immutable copy of the criterion applied to a result.
 * Stored with every calculated result so later criterion changes cannot rewrite history.
 */
export interface CriterionSnapshot {
  criterionId: EntityId;
  code: string;
  revision: number;
  parameter: LocalizedText;
  operator: ComparisonOperator | null;
  evaluationMode: EvaluationMode;
  limitValue: number | null;
  limitMin: number | null;
  limitMax: number | null;
  unit: string;
  scope: CriterionScope;
  /** Whether the criterion is required for the test decision. */
  mandatory: boolean;
  criterionClass: CriterionClass;
  sourceDocumentCode: string;
  sourceDocumentTitle: string;
  sourceRevision: string;
  sourcePages: string;
  sourceSection: string;
  methodCode: string;
  methodVersion: string;
  origin: CriterionOrigin;
  approvalStatus: CriterionApprovalStatus;
  approvedByName: string | null;
  approvalDate: ISODateTime | null;
  snapshotAt: ISODateTime;
}

/** Value object accepted by the criteria service when creating or revising a criterion. */
export interface CriterionInput {
  code: string;
  testCode: TestCode;
  parameterKey: string;
  parameterEn: string;
  parameterAr: string | null;
  descriptionEn: string;
  descriptionAr: string | null;
  operator: ComparisonOperator | null;
  evaluationMode: EvaluationMode;
  limitValue: number | null;
  limitMin: number | null;
  limitMax: number | null;
  unit: string;
  scope: CriterionScope;
  criterionClass: CriterionClass;
  mandatory: boolean;
  sourceDocumentId: EntityId;
  sourcePages: string;
  sourceSection: string;
  sourceQuote: string;
  transcriptionDocumentId: EntityId | null;
  transcriptionSection: string | null;
  origin: CriterionOrigin;
  methodId: EntityId;
  ambiguityRefs: string[];
  notes: string;
}
