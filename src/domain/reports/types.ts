import type { AttachmentMetadata } from '@/domain/attachments/types';
import type {
  ApprovalRecord,
  CalculatedResult,
  CalibrationGraph,
  CalibrationSession,
  CalibrationTestRecord,
  RawReading,
  SessionStatus,
} from '@/domain/calibration/types';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import type { Device } from '@/domain/devices/types';
import type { CalibrationMethod } from '@/domain/methods/types';
import type { ReferenceEquipment } from '@/domain/reference-equipment/types';

/** Documents the application can produce for a calibration. */
export const REPORT_KINDS = ['REPORT', 'CERTIFICATE'] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

/** How a document was produced by the operator. */
export const REPORT_FORMATS = ['PDF', 'PRINT'] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

/** Session states for which a calibration report can be produced. */
export const REPORTABLE_STATUSES: readonly SessionStatus[] = [
  'CALCULATED',
  'SUBMITTED',
  'UNDER_REVIEW',
  'CORRECTION_REQUESTED',
  'APPROVED',
  'REJECTED',
  'SUPERSEDED',
];

/**
 * Session states for which a calibration certificate can be issued: an approved
 * calibration, and an approved calibration that was later superseded by a newer one
 * (its official decision is preserved).
 */
export const CERTIFIED_STATUSES: readonly SessionStatus[] = ['APPROVED', 'SUPERSEDED'];

/** Everything a calibration document is built from. Nothing is computed here. */
export interface ReportData {
  session: CalibrationSession;
  device: Device | null;
  method: CalibrationMethod | null;
  referenceEquipment: ReferenceEquipment[];
  tests: CalibrationTestRecord[];
  readings: RawReading[];
  results: CalculatedResult[];
  graphs: CalibrationGraph[];
  /** The criterion revisions frozen on the session, with their full provenance. */
  criteria: AcceptanceCriterion[];
  approvalRecords: ApprovalRecord[];
  attachments: AttachmentMetadata[];
}

/** Number of the calibration report of a session. */
export function reportNumber(session: CalibrationSession): string {
  return `RPT-${session.calibrationId}`;
}

/**
 * Number of the calibration certificate of a session.
 *
 * The number is derived from the session identifier so that the same approved
 * record always carries the same number, on every workstation.
 */
export function certificateNumber(session: CalibrationSession): string {
  return `CERT-${session.calibrationId}`;
}

/** A report can be produced once the calculation has been run. */
export function canGenerateReport(session: CalibrationSession): boolean {
  return REPORTABLE_STATUSES.includes(session.status);
}

/**
 * A certificate can only be issued for an approved calibration that carries an
 * official decision. A provisional result never produces a certificate.
 */
export function canGenerateCertificate(session: CalibrationSession): boolean {
  return (
    CERTIFIED_STATUSES.includes(session.status) &&
    (session.officialDecision === 'OFFICIAL_PASS' || session.officialDecision === 'OFFICIAL_FAIL')
  );
}

/** Document number of a kind for a session. */
export function documentNumber(session: CalibrationSession, kind: ReportKind): string {
  return kind === 'CERTIFICATE' ? certificateNumber(session) : reportNumber(session);
}
