import type {
  CreationMetadata,
  EntityId,
  ISODate,
  ISODateTime,
  LocalizedText,
  ModificationMetadata,
} from '@/domain/shared/types';
import type { CriterionSnapshot } from '@/domain/criteria/types';
import type { TestCode } from './testDefinitions';

/**
 * Calibration domain entities.
 *
 * The type definitions are the single source of truth for the IndexedDB schema
 * (see `core/db/schema.ts`). The session shell (creation, instrument and environmental
 * verification, test selection) is implemented in stage 2; data entry, calculation,
 * approval and certificate generation follow in later stages.
 */

export const SESSION_STATUSES = [
  'DRAFT',
  'IN_PROGRESS',
  'CALCULATED',
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'CORRECTION_REQUESTED',
  'SUPERSEDED',
  'CANCELLED',
] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

/** Session states in which the first three workflow steps can still be edited. */
export const OPEN_SESSION_STATUSES: readonly SessionStatus[] = ['DRAFT', 'IN_PROGRESS'];

/**
 * Session states in which the calibration is not closed.
 *
 * A calculated session is still active: it blocks a second session for the same
 * instrument, it can be cancelled, and its raw data can be corrected. Only a
 * cancelled, approved, rejected or superseded session is closed.
 */
export const ACTIVE_SESSION_STATUSES: readonly SessionStatus[] = [
  'DRAFT',
  'IN_PROGRESS',
  'CALCULATED',
  'SUBMITTED',
  'UNDER_REVIEW',
  'CORRECTION_REQUESTED',
];

/**
 * Session states in which raw data may be entered and the engine may be run.
 * A calculated session can be corrected until it is submitted; a session for which
 * a correction was requested can be corrected as well. Every correction invalidates
 * the previous calculation and is recorded in the audit trail.
 */
export const EDITABLE_SESSION_STATUSES: readonly SessionStatus[] = [
  'DRAFT',
  'IN_PROGRESS',
  'CALCULATED',
  'CORRECTION_REQUESTED',
];

/** Workflow steps implemented by the data-entry and calculation stage. */
export const CALCULATION_STEPS: readonly number[] = [4, 5, 6, 7, 8];

/** Workflow steps implemented by the review and approval stage. */
export const REVIEW_STEPS: readonly number[] = [9, 10];

/** Sessions that are, or have been, part of the approval workflow. */
export const APPROVAL_PIPELINE_STATUSES: readonly SessionStatus[] = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'CORRECTION_REQUESTED',
  'APPROVED',
  'REJECTED',
];

export const STEP_STATUSES = ['PENDING', 'COMPLETE'] as const;
export type StepStatus = (typeof STEP_STATUSES)[number];

/** State of one of the eleven workflow steps of a session. */
export interface SessionStepState {
  step: number;
  status: StepStatus;
  completedAt: ISODateTime | null;
  completedBy: EntityId | null;
  completedByName: string | null;
  note: string;
}

export const APPROVAL_STATUSES = [
  'NOT_SUBMITTED',
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CORRECTION_REQUESTED',
] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

/** Overall outcome of a session. `PASS` is only ever provisional until approval. */
export const OVERALL_STATUSES = ['NOT_EVALUATED', 'PASS', 'FAIL', 'PENDING_REVIEW'] as const;
export type OverallStatus = (typeof OVERALL_STATUSES)[number];

/** Whether an overall PASS may be presented as an official decision. */
export const OFFICIAL_DECISIONS = [
  'NONE',
  'PROVISIONAL',
  'OFFICIAL_PASS',
  'OFFICIAL_FAIL',
] as const;
export type OfficialDecision = (typeof OFFICIAL_DECISIONS)[number];

export const TEST_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'CALCULATED', 'REVIEWED'] as const;
export type TestStatus = (typeof TEST_STATUSES)[number];

export const TEST_OUTCOMES = ['NOT_EVALUATED', 'MEETS', 'DOES_NOT_MEET', 'INDETERMINATE'] as const;
export type TestOutcome = (typeof TEST_OUTCOMES)[number];

export const TEST_DECISIONS = ['NOT_EXECUTED', 'PASS', 'FAIL', 'PENDING_REVIEW'] as const;
export type TestDecision = (typeof TEST_DECISIONS)[number];

export const RESULT_OUTCOMES = ['NOT_EVALUATED', 'MEETS', 'DOES_NOT_MEET'] as const;
export type ResultOutcome = (typeof RESULT_OUTCOMES)[number];

export interface EnvironmentalConditions {
  temperatureC: number | null;
  relativeHumidityPct: number | null;
  ambientPressureHpa: number | null;
  notes: string;
}

export interface CalibrationSession extends CreationMetadata, ModificationMetadata {
  id: EntityId;
  /** Human-readable unique identifier, e.g. `CAL-2026-0001`. */
  calibrationId: string;
  deviceId: EntityId;
  calibrationDate: ISODate;
  operatorId: EntityId;
  operatorName: string;
  sopReference: string;
  methodId: EntityId;
  methodCode: string;
  methodVersion: string;
  environmental: EnvironmentalConditions;
  referenceEquipmentIds: EntityId[];
  /** Progress through the eleven workflow steps. */
  workflow: SessionStepState[];
  status: SessionStatus;
  approvalStatus: ApprovalStatus;
  overallStatus: OverallStatus;
  /** Reasons of the overall status, produced by the last calculation run. */
  overallReasons: LocalizedText[];
  officialDecision: OfficialDecision;
  technicalRemarks: string;
  deviations: string;
  /** Where the raw data archive of the session is kept (review form of the reference). */
  rawDataArchiveLocation: string;
  /** References of the graph and chromatogram attachments (review form of the reference). */
  attachmentReferences: string;
  /** Revision of the session record; corrections create a new traceable revision. */
  revision: number;
  supersedesId: EntityId | null;
  lockedAt: ISODateTime | null;
  lockedBy: EntityId | null;
  submittedAt: ISODateTime | null;
  submittedBy: EntityId | null;
  reviewedAt: ISODateTime | null;
  reviewedBy: EntityId | null;
  reviewedByName: string | null;
  approvedAt: ISODateTime | null;
  approvedBy: EntityId | null;
  approvedByName: string | null;
}

export interface CalibrationTestRecord extends CreationMetadata, ModificationMetadata {
  id: EntityId;
  sessionId: EntityId;
  testCode: TestCode;
  sequence: number;
  status: TestStatus;
  outcome: TestOutcome;
  decision: TestDecision;
  /** Explanation of a FAIL or PENDING_REVIEW decision, produced by the engine. */
  reasons: LocalizedText[];
  /** Version of the input form definition used to capture the readings. */
  inputSchemaVersion: string;
  /** Non-measurement inputs of the test (identifiers, dates, remarks). */
  inputs: Record<string, unknown>;
  /** Identifiers of the acceptance criteria revisions applied to this test. */
  criteriaIds: EntityId[];
  remarks: string;
  executedAt: ISODateTime | null;
  executedBy: EntityId | null;
  executedByName: string | null;
  /** Calculation engine version recorded at execution time. */
  engineVersion: string | null;
  /** Version of the per-test formula set. */
  formulaVersion: string | null;
}

export type RawReadingValue = number | string | null;

/**
 * One raw measurement row exactly as entered by the operator.
 * Raw readings are never rounded, replaced or recalculated in place.
 */
export interface RawReading extends CreationMetadata, ModificationMetadata {
  id: EntityId;
  sessionId: EntityId;
  testRecordId: EntityId;
  testCode: TestCode;
  /** Stable row key inside the test, e.g. `S1-R01` or `INJ-03`. */
  rowKey: string;
  sequence: number;
  values: Record<string, RawReadingValue>;
  revision: number;
}

/**
 * Group of a calculated value, so that the results dashboard can separate
 * measurements, statistics, regression parameters and residuals.
 */
export const RESULT_CATEGORIES = ['MEASUREMENT', 'STATISTIC', 'REGRESSION', 'RESIDUAL'] as const;
export type ResultCategory = (typeof RESULT_CATEGORIES)[number];

export interface CalculatedResult {
  /** Deterministic identifier: `<testRecordId>::<parameterKey>::<scopeKey>`. */
  id: EntityId;
  sessionId: EntityId;
  testRecordId: EntityId;
  testCode: TestCode;
  parameterKey: string;
  label: LocalizedText;
  category: ResultCategory;
  /** Reading or setpoint the value belongs to; `null` for test-level values. */
  scopeKey: string | null;
  scopeLabel: LocalizedText | null;
  /** Numeric result, or `null` when the value is textual only. */
  value: number | null;
  textValue: string | null;
  unit: string;
  /** Human-readable formula, e.g. `Qactual = V / t`. */
  formula: string;
  formulaVersion: string;
  /** Method revision in force when the value was calculated. */
  methodId: EntityId;
  methodCode: string;
  methodVersion: string;
  criterionId: EntityId | null;
  /** Immutable copy of the criterion that produced the decision. */
  criterionSnapshot: CriterionSnapshot | null;
  evaluatedValue: number | null;
  outcome: ResultOutcome;
  /** Explanation shown when a value could not be evaluated against a limit. */
  note: LocalizedText | null;
  calculatedAt: ISODateTime;
  engineVersion: string;
}

export interface CalibrationGraph {
  id: EntityId;
  sessionId: EntityId;
  testRecordId: EntityId;
  testCode: TestCode;
  graphKey: string;
  title: LocalizedText;
  /** Serialized chart specification built from actual readings only. */
  spec: unknown;
  generatedAt: ISODateTime;
  engineVersion: string;
}

export const APPROVAL_ACTIONS = [
  'SUBMIT',
  'REVIEW',
  'APPROVE',
  'REJECT',
  'REQUEST_CORRECTION',
  'RESUBMIT',
] as const;
export type ApprovalAction = (typeof APPROVAL_ACTIONS)[number];

/** Items the reviewer confirms to have examined (master prompt, section 22). */
export const REVIEW_CHECKLIST_ITEMS = [
  'rawData',
  'calculations',
  'graphs',
  'criteria',
  'attachments',
] as const;
export type ReviewChecklistItem = (typeof REVIEW_CHECKLIST_ITEMS)[number];
export type ReviewChecklist = Record<ReviewChecklistItem, boolean>;

/**
 * Technical review of step 9, following the consolidated review form of the
 * reference (page 32): per-test deviation or reference, overall assessment entry and
 * open deviations or investigations.
 */
export interface TechnicalReview {
  checklist: ReviewChecklist;
  overallAssessment: string;
  openDeviations: string;
  testNotes: Partial<Record<TestCode, string>>;
}

/** Information recorded by the engineer when the calibration is submitted. */
export interface SubmissionDetails {
  technicalRemarks: string;
  deviations: string;
  rawDataArchiveLocation: string;
  attachmentReferences: string;
}

/**
 * One immutable entry of the approval history of a session. Records are only ever
 * added; a correction creates a new session revision and new records.
 */
export interface ApprovalRecord {
  id: EntityId;
  sessionId: EntityId;
  sessionRevision: number;
  action: ApprovalAction;
  actorId: EntityId;
  actorName: string;
  actorRole: string;
  reason: string | null;
  previousStatus: SessionStatus;
  newStatus: SessionStatus;
  timestamp: ISODateTime;
  /** Structured content of a submission or of a technical review. */
  details: SubmissionDetails | TechnicalReview | null;
}
