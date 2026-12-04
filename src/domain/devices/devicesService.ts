import { db } from '@/core/db/database';
import { nowIso } from '@/core/services/clock';
import { newId } from '@/core/services/id';
import { recordAuditEvent } from '@/domain/audit/auditService';
import { ACTIVE_SESSION_STATUSES } from '@/domain/calibration/types';
import type { ActorContext } from '@/domain/identity/types';
import type { CalibrationMethod } from '@/domain/methods/types';
import { ConflictError, NotFoundError, ValidationError } from '@/domain/shared/errors';
import { requirePermission } from '@/domain/shared/requirePermission';
import type { EntityId } from '@/domain/shared/types';
import { assessCompatibility } from './compatibility';
import { parseCompatibilityReview, parseDeviceInput } from './devicesSchema';
import type { Device, DeviceInput } from './types';

const TRANSACTION_TABLES = [
  db.devices,
  db.calibration_methods,
  db.calibration_sessions,
  db.audit_events,
];

/** Candidate method for an instrument type: the first method that is not superseded. */
async function findCandidateMethod(instrumentType: string): Promise<CalibrationMethod | undefined> {
  const methods = await db.calibration_methods
    .where('instrumentType')
    .equals(instrumentType)
    .toArray();
  return methods
    .filter((method) => method.status !== 'SUPERSEDED')
    .sort((a, b) => a.code.localeCompare(b.code))[0];
}

async function assertUniqueIdentifiers(input: DeviceInput, excludeId?: EntityId): Promise<void> {
  const issues: string[] = [];
  const devices = await db.devices.toArray();
  for (const device of devices) {
    if (device.id === excludeId) continue;
    if (
      input.serialNumber.length > 0 &&
      device.serialNumber.toLowerCase() === input.serialNumber.toLowerCase()
    ) {
      issues.push('serialNumber: another instrument already uses this serial number');
    }
    if (
      input.idNumber.length > 0 &&
      device.idNumber.toLowerCase() === input.idNumber.toLowerCase()
    ) {
      issues.push('idNumber: another instrument already uses this instrument ID');
    }
  }
  if (issues.length > 0) {
    throw new ValidationError('Duplicate instrument identifier', issues);
  }
}

/**
 * Instrument registry.
 *
 * Instruments are never deleted: archiving keeps every historical calibration record
 * attached to the instrument. Compatibility with a calibration method is assessed
 * automatically and can only be marked as verified by a recorded technical review.
 */
export const devicesService = {
  /** Registers an instrument. Requires `device:create`. */
  async create(rawInput: unknown, actor: ActorContext): Promise<Device> {
    requirePermission(actor, 'device:create');
    const input = parseDeviceInput(rawInput);

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      await assertUniqueIdentifiers(input);
      const method = await findCandidateMethod(input.instrumentType);
      const assessment = assessCompatibility(input, method);
      const now = nowIso();
      const device: Device = {
        id: newId(),
        ...input,
        status: 'ACTIVE',
        calibrationStatus: 'NOT_CALIBRATED',
        compatibilityStatus: assessment.status,
        compatibilityNote: '',
        compatibilityVerifiedBy: null,
        compatibilityVerifiedByName: null,
        compatibilityVerifiedAt: null,
        methodId: method?.id ?? null,
        lastCalibrationDate: null,
        nextCalibrationDueDate: null,
        archivedAt: null,
        archivedBy: null,
        archiveReason: null,
        createdAt: now,
        createdBy: actor.userId,
        createdByName: actor.userName,
        updatedAt: now,
        updatedBy: actor.userId,
        updatedByName: actor.userName,
      };
      await db.devices.add(device);
      await recordAuditEvent(
        {
          action: 'CREATE',
          entity: 'device',
          entityId: device.id,
          deviceId: device.id,
          newValue: device,
        },
        actor,
      );
      return device;
    });
  },

  /** Edits an instrument. Requires `device:edit`. */
  async update(id: EntityId, rawInput: unknown, actor: ActorContext): Promise<Device> {
    requirePermission(actor, 'device:edit');
    const input = parseDeviceInput(rawInput);

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const current = await db.devices.get(id);
      if (!current) throw new NotFoundError(`Instrument not found: ${id}`);
      if (current.status === 'ARCHIVED') {
        throw new ConflictError('An archived instrument cannot be edited.');
      }
      await assertUniqueIdentifiers(input, id);

      const now = nowIso();
      let updated: Device = {
        ...current,
        ...input,
        updatedAt: now,
        updatedBy: actor.userId,
        updatedByName: actor.userName,
      };

      // A change of manufacturer, model or instrument type invalidates a previous
      // compatibility review: the instrument is assessed again from scratch.
      const compatibilityChanged =
        current.manufacturer !== input.manufacturer ||
        current.model !== input.model ||
        current.instrumentType !== input.instrumentType;
      if (compatibilityChanged) {
        const method = await findCandidateMethod(input.instrumentType);
        const assessment = assessCompatibility(input, method);
        updated = {
          ...updated,
          methodId: method?.id ?? null,
          compatibilityStatus: assessment.status,
          compatibilityNote: '',
          compatibilityVerifiedBy: null,
          compatibilityVerifiedByName: null,
          compatibilityVerifiedAt: null,
        };
      }

      await db.devices.put(updated);
      await recordAuditEvent(
        {
          action: 'UPDATE',
          entity: 'device',
          entityId: id,
          deviceId: id,
          previousValue: current,
          newValue: updated,
          reason: compatibilityChanged
            ? 'Instrument identity changed; compatibility reassessed'
            : null,
        },
        actor,
      );
      return updated;
    });
  },

  /**
   * Archives an instrument with a reason. Requires `device:archive`.
   * Historical calibration records are never removed.
   */
  async archive(id: EntityId, reason: string, actor: ActorContext): Promise<Device> {
    requirePermission(actor, 'device:archive');
    const trimmed = reason?.trim() ?? '';
    if (trimmed.length < 5) {
      throw new ValidationError('A reason is required', [
        'reason: provide a reason of at least 5 characters',
      ]);
    }

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const current = await db.devices.get(id);
      if (!current) throw new NotFoundError(`Instrument not found: ${id}`);
      if (current.status === 'ARCHIVED') {
        throw new ConflictError('The instrument is already archived.');
      }
      const openSessions = await db.calibration_sessions
        .where('deviceId')
        .equals(id)
        .filter((session) => ACTIVE_SESSION_STATUSES.includes(session.status))
        .count();
      if (openSessions > 0) {
        throw new ConflictError(
          'The instrument has an open calibration session. Cancel the session before archiving.',
        );
      }

      const now = nowIso();
      const archived: Device = {
        ...current,
        status: 'ARCHIVED',
        archivedAt: now,
        archivedBy: actor.userId,
        archiveReason: trimmed,
        updatedAt: now,
        updatedBy: actor.userId,
        updatedByName: actor.userName,
      };
      await db.devices.put(archived);
      await recordAuditEvent(
        {
          action: 'ARCHIVE',
          entity: 'device',
          entityId: id,
          deviceId: id,
          previousValue: current,
          newValue: archived,
          reason: trimmed,
        },
        actor,
      );
      return archived;
    });
  },

  /**
   * Records the technical compatibility review of an instrument and a method.
   * Requires `device:verify-compatibility`. Official approval of a calibration is
   * blocked until the status is `VERIFIED`.
   */
  async verifyCompatibility(
    id: EntityId,
    rawReview: unknown,
    actor: ActorContext,
  ): Promise<Device> {
    requirePermission(actor, 'device:verify-compatibility');
    const review = parseCompatibilityReview(rawReview);

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const current = await db.devices.get(id);
      if (!current) throw new NotFoundError(`Instrument not found: ${id}`);
      if (current.status === 'ARCHIVED') {
        throw new ConflictError('An archived instrument cannot be reviewed.');
      }
      const method = await db.calibration_methods.get(review.methodId);
      if (!method) {
        throw new ValidationError('Invalid compatibility review', [
          'methodId: the selected calibration method does not exist',
        ]);
      }

      const now = nowIso();
      const updated: Device = {
        ...current,
        methodId: method.id,
        compatibilityStatus: review.status,
        compatibilityNote: review.note,
        compatibilityVerifiedBy: actor.userId,
        compatibilityVerifiedByName: actor.userName,
        compatibilityVerifiedAt: now,
        updatedAt: now,
        updatedBy: actor.userId,
        updatedByName: actor.userName,
      };
      await db.devices.put(updated);
      await recordAuditEvent(
        {
          action: 'VERIFY_COMPATIBILITY',
          entity: 'device',
          entityId: id,
          deviceId: id,
          previousValue: current,
          newValue: updated,
          reason: review.note,
        },
        actor,
      );
      return updated;
    });
  },
};
