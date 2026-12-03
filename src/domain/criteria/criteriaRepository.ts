import { db } from '@/core/db/database';
import type { TestCode } from '@/domain/calibration/testDefinitions';
import type { AcceptanceCriterion } from './types';

function sortCriteria(criteria: AcceptanceCriterion[]): AcceptanceCriterion[] {
  return criteria.sort((a, b) => {
    if (a.testCode !== b.testCode) return a.testCode.localeCompare(b.testCode);
    if (a.code !== b.code) return a.code.localeCompare(b.code);
    return b.revision - a.revision;
  });
}

export const criteriaRepository = {
  /** Every revision, including superseded ones. */
  async listAll(): Promise<AcceptanceCriterion[]> {
    return sortCriteria(await db.acceptance_criteria.toArray());
  },

  /** Only the revisions that are currently in force. */
  async listCurrent(): Promise<AcceptanceCriterion[]> {
    const all = await db.acceptance_criteria.toArray();
    return sortCriteria(all.filter((criterion) => criterion.supersededById === null));
  },

  /** Superseded revisions, newest first. */
  async listSuperseded(): Promise<AcceptanceCriterion[]> {
    const all = await db.acceptance_criteria.toArray();
    return sortCriteria(all.filter((criterion) => criterion.supersededById !== null));
  },

  getById(id: string): Promise<AcceptanceCriterion | undefined> {
    return db.acceptance_criteria.get(id);
  },

  /** The revision in force for a stable criterion code. */
  async getCurrentByCode(code: string): Promise<AcceptanceCriterion | undefined> {
    const revisions = await db.acceptance_criteria.where('code').equals(code).toArray();
    return revisions.find((criterion) => criterion.supersededById === null);
  },

  /** All revisions of a criterion code, newest revision first. */
  async listRevisions(code: string): Promise<AcceptanceCriterion[]> {
    const revisions = await db.acceptance_criteria.where('code').equals(code).toArray();
    return revisions.sort((a, b) => b.revision - a.revision);
  },

  /** Criteria in force for a test. */
  async listCurrentForTest(testCode: TestCode): Promise<AcceptanceCriterion[]> {
    const current = await this.listCurrent();
    return current.filter((criterion) => criterion.testCode === testCode);
  },

  async countCurrent(): Promise<number> {
    return (await this.listCurrent()).length;
  },
};
