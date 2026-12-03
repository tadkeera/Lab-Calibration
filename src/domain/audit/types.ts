import type { RoleCode } from '@/domain/identity/types';
import type { EntityId, ISODateTime } from '@/domain/shared/types';

export const AUDIT_ACTIONS = [
  'CREATE',
  'UPDATE',
  'ARCHIVE',
  'RESTORE',
  'APPROVE',
  'WITHDRAW_APPROVAL',
  'REJECT',
  'REQUEST_CORRECTION',
  'SUBMIT',
  'RESUBMIT',
  'CALCULATE',
  'REVIEW',
  'GENERATE_REPORT',
  'BACKUP',
  'RESTORE_BACKUP',
  'ATTACH_FILE',
  'DETACH_FILE',
  'VERIFY_COMPATIBILITY',
  'CANCEL',
  'SWITCH_PROFILE',
  'SEED',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_ENTITIES = [
  'device',
  'calibration_session',
  'calibration_test',
  'raw_reading',
  'calculated_result',
  'calibration_graph',
  'acceptance_criterion',
  'reference_document',
  'calibration_method',
  'user',
  'role',
  'approval_record',
  'reference_equipment',
  'attachment',
  'application_setting',
  'backup',
  'system',
] as const;
export type AuditEntity = (typeof AUDIT_ENTITIES)[number];

/**
 * An immutable audit record.
 *
 * Audit events are append-only: no update or delete operation exists in the
 * repository. Because the store is local to the browser, these records are
 * tamper-evident at best and must not be presented as a server-protected log.
 */
export interface AuditEvent {
  id: EntityId;
  timestamp: ISODateTime;
  userId: EntityId;
  userName: string;
  userRole: RoleCode;
  action: AuditAction;
  entity: AuditEntity;
  entityId: string;
  previousValue: unknown | null;
  newValue: unknown | null;
  reason: string | null;
  sessionId: EntityId | null;
  deviceId: EntityId | null;
  appVersion: string;
}

export interface AuditEventInput {
  action: AuditAction;
  entity: AuditEntity;
  entityId: string;
  previousValue?: unknown;
  newValue?: unknown;
  reason?: string | null;
  sessionId?: string | null;
  deviceId?: string | null;
}

export interface AuditEventFilter {
  entity?: AuditEntity;
  entityId?: string;
  action?: AuditAction;
  userId?: string;
  from?: string;
  to?: string;
  search?: string;
  limit?: number;
}
