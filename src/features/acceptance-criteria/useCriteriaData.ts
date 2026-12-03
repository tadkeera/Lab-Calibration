import { useLiveQuery } from 'dexie-react-hooks';
import { listAuditEvents } from '@/domain/audit/auditService';
import { criteriaRepository } from '@/domain/criteria/criteriaRepository';
import { methodsService } from '@/domain/methods/methodsService';
import { referenceDocumentsService } from '@/domain/reference-documents/referenceDocumentsService';

/**
 * Reactive data hooks for the acceptance criteria feature.
 * `undefined` means "still loading"; the hooks re-run whenever IndexedDB changes.
 */

export function useCurrentCriteria() {
  return useLiveQuery(() => criteriaRepository.listCurrent(), [], undefined);
}

export function useSupersededCriteria() {
  return useLiveQuery(() => criteriaRepository.listSuperseded(), [], undefined);
}

export function useCriterionRevisions(code: string | undefined) {
  return useLiveQuery(
    () => (code ? criteriaRepository.listRevisions(code) : Promise.resolve([])),
    [code],
    undefined,
  );
}

/** Audit events recorded for any revision of a criterion. */
export function useCriterionAuditEvents(revisionIds: readonly string[]) {
  const key = revisionIds.join('|');
  return useLiveQuery(
    async () => {
      if (revisionIds.length === 0) return [];
      const events = await listAuditEvents({ entity: 'acceptance_criterion' });
      return events.filter((event) => revisionIds.includes(event.entityId));
    },
    [key],
    undefined,
  );
}

export function useReferenceDocuments() {
  return useLiveQuery(() => referenceDocumentsService.list(), [], undefined);
}

export function useCalibrationMethods() {
  return useLiveQuery(() => methodsService.list(), [], undefined);
}
