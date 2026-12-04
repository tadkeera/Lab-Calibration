import { db } from '@/core/db/database';
import type { EntityId } from '@/domain/shared/types';
import type { ApprovalAction, ApprovalRecord } from './types';

/** Read access to the approval history of calibration sessions. */
export const approvalRepository = {
  /** Records of a session in chronological order. */
  async listBySession(sessionId: EntityId): Promise<ApprovalRecord[]> {
    const records = await db.approval_records.where('sessionId').equals(sessionId).toArray();
    return records.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  },

  /** Most recent record of a session for one action, or `undefined`. */
  async latestByAction(
    sessionId: EntityId,
    action: ApprovalAction,
  ): Promise<ApprovalRecord | undefined> {
    const records = await this.listBySession(sessionId);
    return records.filter((record) => record.action === action).pop();
  },
};
