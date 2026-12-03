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

/** Session states in which the calibration is still being worked on. */
export const OPEN_SESSION_STATUSES: readonly SessionStatus[] = ['DRAFT', 'IN_PROGRESS'];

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
  officialDecision: OfficialDecision;
  technicalRemarks: string;
  deviations: string;
  /** Revision of the session record; corrections create a new traceable revision. */
  revision: number;
  supersedesId: EntityId | null;
  lockedAt: ISODateTime | null;
  lockedBy: EntityId | null;
  submittedAt: ISODateTime | null;
  submittedBy: EntityId | null;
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

export interface CalculatedResult {
  id: EntityId;
  sessionId: EntityId;
  testRecordId: EntityId;
  testCode: TestCode;
  parameterKey: string;
  label: LocalizedText;
  /** Numeric result, or `null` when the value is textual only. */
  value: number | null;
  textValue: string | null;
  unit: string;
  /** Human-readable formula, e.g. `Qactual = V / t`. */
  formula: string;
  formulaVersion: string;
  criterionId: EntityId | null;
  /** Immutable copy of the criterion that produced the decision. */
  criterionSnapshot: CriterionSnapshot | null;
  evaluatedValue: number | null;
  outcome: ResultOutcome;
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
  'APPROVE',
  'REJECT',
  'REQUEST_CORRECTION',
  'RESUBMIT',
] as const;
export type ApprovalAction = (typeof APPROVAL_ACTIONS)[number];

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
}
