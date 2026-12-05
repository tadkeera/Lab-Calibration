import { canonicalJson } from '@/core/utils/canonicalJson';
import { db } from '@/core/db/database';
import { nowIso } from '@/core/services/clock';
import { sha256HexOfText } from '@/core/services/hash';
import { recordAuditEvent } from '@/domain/audit/auditService';
import type { CalibrationSession } from '@/domain/calibration/types';
import { completeStep } from '@/domain/calibration/workflow';
import type { ActorContext } from '@/domain/identity/types';
import { ConflictError, NotFoundError } from '@/domain/shared/errors';
import { requirePermission } from '@/domain/shared/requirePermission';
import {
  canGenerateCertificate,
  canGenerateReport,
  documentNumber,
  type ReportData,
  type ReportFormat,
  type ReportKind,
} from './types';

/**
 * Calibration report and calibration certificate (master prompt, section 27).
 *
 * The documents themselves are laid out by the interface from the stored record.
 * This service owns the rules that must not depend on the caller:
 *
 * - a certificate is only issued for an approved calibration that carries an
 *   official decision; a provisional or incomplete calibration never produces one;
 * - every generated document is recorded in the audit trail with the number of the
 *   document, the revision of the session and the digest of the record it was
 *   generated from;
 * - issuing the first certificate completes workflow step 11.
 *
 * An approval recorded with a local profile is not a legally binding electronic
 * signature; the documents state this next to the signature fields.
 */

/** Workflow step completed when a certificate has been issued. */
export const CERTIFICATE_STEP = 11;

/**
 * SHA-256 of the canonical form of the calibration record a document was generated
 * from (session, tests, readings, results, graphs and approval history).
 *
 * The digest identifies the exact record. It is printed on the document and stored
 * with the audit event, so a later change of the database can be detected. It is not
 * a digital signature.
 */
export async function recordDigest(data: ReportData): Promise<string | null> {
  return sha256HexOfText(
    canonicalJson({
      session: data.session,
      tests: data.tests,
      readings: data.readings,
      results: data.results,
      graphs: data.graphs,
      approvalRecords: data.approvalRecords,
    }),
  );
}

export interface ReportGenerationInput {
  sessionId: string;
  kind: ReportKind;
  format: ReportFormat;
  /** Digest of the record the document was generated from. */
  digest: string | null;
  pageCount: number;
}

export const reportService = {
  /**
   * Records that a document was generated for a session.
   *
   * Requires `report:generate`. Called after the document has been produced, so the
   * audit trail never claims a document that does not exist.
   */
  async recordGeneration(
    input: ReportGenerationInput,
    actor: ActorContext,
  ): Promise<CalibrationSession> {
    requirePermission(actor, 'report:generate');
    const session = await db.calibration_sessions.get(input.sessionId);
    if (!session) throw new NotFoundError(`Calibration session not found: ${input.sessionId}`);

    if (input.kind === 'CERTIFICATE' && !canGenerateCertificate(session)) {
      throw new ConflictError(
        'A certificate can only be issued for an approved calibration with an official decision',
      );
    }
    if (input.kind === 'REPORT' && !canGenerateReport(session)) {
      throw new ConflictError('The calibration has not been calculated yet');
    }

    const number = documentNumber(session, input.kind);
    const stepComplete = session.workflow.some(
      (state) => state.step === CERTIFICATE_STEP && state.status === 'COMPLETE',
    );
    const completesStep = input.kind === 'CERTIFICATE' && !stepComplete;
    const updated: CalibrationSession = completesStep
      ? {
          ...session,
          workflow: completeStep(session.workflow, CERTIFICATE_STEP, actor, `${number} issued`),
          updatedAt: nowIso(),
          updatedBy: actor.userId,
          updatedByName: actor.userName,
        }
      : session;

    await db.transaction('rw', [db.calibration_sessions, db.audit_events], async () => {
      if (completesStep) await db.calibration_sessions.put(updated);
      await recordAuditEvent(
        {
          action: 'GENERATE_REPORT',
          entity: 'calibration_session',
          entityId: session.id,
          sessionId: session.id,
          deviceId: session.deviceId,
          newValue: {
            kind: input.kind,
            format: input.format,
            documentNumber: number,
            sessionRevision: session.revision,
            digest: input.digest,
            pageCount: input.pageCount,
          },
        },
        actor,
      );
    });
    return updated;
  },
};
