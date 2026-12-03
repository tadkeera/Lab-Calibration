import type { Table } from 'dexie';
import type {
  ApprovalRecord,
  CalculatedResult,
  CalibrationGraph,
  CalibrationSession,
  CalibrationTestRecord,
  RawReading,
} from '@/domain/calibration/types';
import type { AcceptanceCriterion } from '@/domain/criteria/types';
import type { Device } from '@/domain/devices/types';
import type { Permission, Role, RoleCode, User } from '@/domain/identity/types';
import type { PermissionCode } from '@/domain/shared/permissions';
import type { AuditEvent } from '@/domain/audit/types';
import type { ReferenceEquipment } from '@/domain/reference-equipment/types';
import type { ReferenceDocument } from '@/domain/reference-documents/types';
import type { CalibrationMethod } from '@/domain/methods/types';
import type { Attachment } from '@/domain/attachments/types';
import type { ApplicationSetting } from '@/domain/settings/types';
import type { DatabaseMigration } from '@/domain/migrations/types';
import type { BackupRecord } from '@/domain/backup/types';

/**
 * IndexedDB schema, version 1.
 *
 * Dexie syntax: the first entry is the primary key, `&` marks a unique index,
 * `[a+b]` a compound index. Only fields that are searched or sorted on are indexed;
 * the complete records (including every raw measurement) are stored as values.
 *
 * Schema changes must be added as a new `version(n)` block in `database.ts` together
 * with an upgrade function, and documented in `docs/database-schema.md`.
 */
export const SCHEMA_V1 = {
  devices:
    'id, name, manufacturer, serialNumber, idNumber, status, calibrationStatus, compatibilityStatus, nextCalibrationDueDate, createdAt',

  calibration_sessions:
    'id, &calibrationId, deviceId, calibrationDate, status, approvalStatus, overallStatus, operatorId, methodId, createdAt, [deviceId+calibrationDate]',

  calibration_tests:
    'id, sessionId, testCode, status, decision, [sessionId+testCode], [sessionId+sequence]',

  raw_readings:
    'id, sessionId, testRecordId, testCode, rowKey, sequence, [testRecordId+rowKey], [sessionId+testCode]',

  calculated_results:
    'id, sessionId, testRecordId, testCode, parameterKey, criterionId, [testRecordId+parameterKey], [sessionId+testCode]',

  calibration_graphs: 'id, sessionId, testRecordId, testCode, graphKey, [testRecordId+graphKey]',

  acceptance_criteria:
    'id, code, testCode, parameterKey, approvalStatus, sourceDocumentId, methodId, origin, revision, supersededById, createdAt, [code+revision], [testCode+approvalStatus]',

  reference_documents: 'id, &code, documentStatus, createdAt',

  calibration_methods: 'id, &code, status, instrumentType, createdAt',

  users: 'id, roleId, active, createdAt',

  roles: 'id, code',

  permissions: 'id, module',

  approval_records: 'id, sessionId, action, actorId, timestamp, [sessionId+timestamp]',

  audit_events:
    'id, timestamp, userId, action, entity, entityId, sessionId, deviceId, [entity+entityId], [sessionId+timestamp]',

  reference_equipment: 'id, name, serialNumber, idNumber, status, expiryDate, createdAt',

  attachments: 'id, entity, entityId, createdAt, [entity+entityId]',

  application_settings: 'key, updatedAt',

  database_migrations: 'version, appliedAt',

  backup_records: 'id, createdAt, createdBy',
} as const;

/** Strongly typed view of every table in the database. */
export interface DatabaseTables {
  devices: Table<Device, string>;
  calibration_sessions: Table<CalibrationSession, string>;
  calibration_tests: Table<CalibrationTestRecord, string>;
  raw_readings: Table<RawReading, string>;
  calculated_results: Table<CalculatedResult, string>;
  calibration_graphs: Table<CalibrationGraph, string>;
  acceptance_criteria: Table<AcceptanceCriterion, string>;
  reference_documents: Table<ReferenceDocument, string>;
  calibration_methods: Table<CalibrationMethod, string>;
  users: Table<User, string>;
  roles: Table<Role, RoleCode>;
  permissions: Table<Permission, PermissionCode>;
  approval_records: Table<ApprovalRecord, string>;
  audit_events: Table<AuditEvent, string>;
  reference_equipment: Table<ReferenceEquipment, string>;
  attachments: Table<Attachment, string>;
  application_settings: Table<ApplicationSetting, string>;
  database_migrations: Table<DatabaseMigration, number>;
  backup_records: Table<BackupRecord, string>;
}

export const TABLE_NAMES = Object.keys(SCHEMA_V1) as (keyof DatabaseTables)[];
