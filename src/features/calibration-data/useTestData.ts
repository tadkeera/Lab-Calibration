import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db/database';
import { resultsRepository } from '@/domain/calibration/resultsRepository';
import type { CalibrationTestRecord } from '@/domain/calibration/types';
import type { AcceptanceCriterion } from '@/domain/criteria/types';

/**
 * Reactive hooks for raw readings, calculated results, graphs and the acceptance
 * criteria frozen on the test records. `undefined` means "still loading".
 */

export function useSessionReadings(sessionId: string | undefined) {
  return useLiveQuery(
    () => (sessionId ? resultsRepository.listSessionReadings(sessionId) : Promise.resolve([])),
    [sessionId],
    undefined,
  );
}

export function useSessionResults(sessionId: string | undefined) {
  return useLiveQuery(
    () => (sessionId ? resultsRepository.listSessionResults(sessionId) : Promise.resolve([])),
    [sessionId],
    undefined,
  );
}

export function useSessionGraphs(sessionId: string | undefined) {
  return useLiveQuery(
    () => (sessionId ? resultsRepository.listSessionGraphs(sessionId) : Promise.resolve([])),
    [sessionId],
    undefined,
  );
}

/**
 * Criteria applied to each test of a session, by test code.
 *
 * The revisions frozen at test selection are used, so a later change of the criteria
 * registry cannot alter what this session is evaluated against. When a test has no
 * frozen criteria yet, the criteria in force are shown for information.
 */
export function useFrozenCriteria(tests: CalibrationTestRecord[] | undefined) {
  const key = (tests ?? []).map((test) => `${test.id}:${test.criteriaIds.join(',')}`).join('|');
  return useLiveQuery(
    async () => {
      const map = new Map<string, AcceptanceCriterion[]>();
      if (!tests || tests.length === 0) return map;
      const current = await db.acceptance_criteria.toArray();
      for (const test of tests) {
        const frozen = current.filter((criterion) => test.criteriaIds.includes(criterion.id));
        map.set(
          test.testCode,
          frozen.length > 0
            ? frozen
            : current.filter(
                (criterion) =>
                  criterion.testCode === test.testCode && criterion.supersededById === null,
              ),
        );
      }
      return map;
    },
    [key],
    undefined,
  );
}
