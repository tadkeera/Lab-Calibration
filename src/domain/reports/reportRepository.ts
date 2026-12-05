import { db } from '@/core/db/database';
import { attachmentsService } from '@/domain/attachments/attachmentsService';
import { approvalRepository } from '@/domain/calibration/approvalRepository';
import { resultsRepository } from '@/domain/calibration/resultsRepository';
import { sessionsRepository } from '@/domain/calibration/sessionsRepository';
import { NotFoundError } from '@/domain/shared/errors';
import type { EntityId } from '@/domain/shared/types';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import type { ReportData } from './types';

/**
 * Read access to everything a calibration document is built from.
 *
 * Only stored records are returned. The report layer never calculates, decides or
 * fills a missing value.
 */
export const reportRepository = {
  /** Loads the complete record of a session for a report or a certificate. */
  async load(sessionId: EntityId): Promise<ReportData> {
    const session = await sessionsRepository.getById(sessionId);
    if (!session) throw new NotFoundError(`Calibration session not found: ${sessionId}`);

    const tests = await sessionsRepository.listTests(sessionId);
    const [device, method, readings, results, graphs, approvalRecords, attachments] =
      await Promise.all([
        db.devices.get(session.deviceId),
        db.calibration_methods.get(session.methodId),
        resultsRepository.listSessionReadings(sessionId),
        resultsRepository.listSessionResults(sessionId),
        resultsRepository.listSessionGraphs(sessionId),
        approvalRepository.listBySession(sessionId),
        attachmentsService.listForEntity('calibration_session', sessionId),
      ]);

    const equipment = await db.reference_equipment.bulkGet(session.referenceEquipmentIds);
    const referenceEquipment = equipment.filter(
      (item): item is NonNullable<typeof item> => item !== undefined,
    );

    // The revisions frozen on the session, plus any revision a result refers to.
    const criterionIds = new Set<string>(tests.flatMap((test) => test.criteriaIds));
    for (const result of results) {
      if (result.criterionSnapshot) criterionIds.add(result.criterionSnapshot.criterionId);
    }
    const loaded = await db.acceptance_criteria.bulkGet([...criterionIds]);
    const criteria = loaded
      .filter((item): item is AcceptanceCriterion => item !== undefined)
      .sort((a, b) =>
        a.testCode === b.testCode
          ? a.code.localeCompare(b.code)
          : a.testCode.localeCompare(b.testCode),
      );

    return {
      session,
      device: device ?? null,
      method: method ?? null,
      referenceEquipment,
      tests,
      readings,
      results,
      graphs,
      criteria,
      approvalRecords,
      attachments,
    };
  },
};
