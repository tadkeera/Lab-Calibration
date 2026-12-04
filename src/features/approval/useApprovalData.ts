import { useLiveQuery } from 'dexie-react-hooks';
import { approvalRepository } from '@/domain/calibration/approvalRepository';
import { sessionsRepository } from '@/domain/calibration/sessionsRepository';
import { APPROVAL_PIPELINE_STATUSES, type CalibrationSession } from '@/domain/calibration/types';

/**
 * Reactive hooks of the review and approval workflow.
 * `undefined` means "still loading"; the hooks re-run whenever IndexedDB changes.
 */

/** Approval history of a session in chronological order. */
export function useApprovalRecords(sessionId: string | undefined) {
  return useLiveQuery(
    () => (sessionId ? approvalRepository.listBySession(sessionId) : Promise.resolve([])),
    [sessionId],
    undefined,
  );
}

/** Sessions that are, or have been, part of the approval workflow. */
export function useApprovalQueue(): CalibrationSession[] | undefined {
  return useLiveQuery(
    async () => {
      const sessions = await sessionsRepository.list();
      return sessions.filter((session) => APPROVAL_PIPELINE_STATUSES.includes(session.status));
    },
    [],
    undefined,
  );
}
