import { db } from '@/core/db/database';
import { nowIso, todayIsoDate } from '@/core/services/clock';
import { newId } from '@/core/services/id';
import { recordAuditEvent } from '@/domain/audit/auditService';
import type { ActorContext } from '@/domain/identity/types';
import { ConflictError, NotFoundError, ValidationError } from '@/domain/shared/errors';
import { requirePermission } from '@/domain/shared/requirePermission';
import type { EntityId } from '@/domain/shared/types';
import { parseReferenceEquipmentInput } from './referenceEquipmentSchema';
import { effectiveStatus, type ReferenceEquipment, type ReferenceEquipmentInput } from './types';

const TRANSACTION_TABLES = [db.reference_equipment, db.audit_events];

function requireReason(reason: string): string {
  const trimmed = reason?.trim() ?? '';
  if (trimmed.length < 5) {
    throw new ValidationError('A reason is required', [
      'reason: provide a reason of at least 5 characters',
    ]);
  }
  return trimmed;
}

async function assertUniqueCertificate(
  input: ReferenceEquipmentInput,
  excludeId?: EntityId,
): Promise<void> {
  const items = await db.reference_equipment.toArray();
  const duplicate = items.find(
    (item) =>
      item.id !== excludeId &&
      item.certificateNumber.toLowerCase() === input.certificateNumber.toLowerCase(),
  );
  if (duplicate) {
    throw new ValidationError('Duplicate certificate number', [
      'certificateNumber: another item already uses this certificate number',
    ]);
  }
}

/**
 * Reference equipment registry (thermometers, timers, volumetric glassware,
 * certified reference materials).
 *
 * Equipment is never deleted. It is taken out of service with a reason and can be
 * returned to service; an expired certificate is reported as expired.
 */
export const referenceEquipmentService = {
  /** Requires `reference-equipment:manage`. */
  async create(rawInput: unknown, actor: ActorContext): Promise<ReferenceEquipment> {
    requirePermission(actor, 'reference-equipment:manage');
    const input = parseReferenceEquipmentInput(rawInput);

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      await assertUniqueCertificate(input);
      const now = nowIso();
      const equipment: ReferenceEquipment = {
        id: newId(),
        ...input,
        status: effectiveStatus({ status: 'VALID', expiryDate: input.expiryDate }, todayIsoDate()),
        createdAt: now,
        createdBy: actor.userId,
        createdByName: actor.userName,
        updatedAt: now,
        updatedBy: actor.userId,
        updatedByName: actor.userName,
      };
      await db.reference_equipment.add(equipment);
      await recordAuditEvent(
        {
          action: 'CREATE',
          entity: 'reference_equipment',
          entityId: equipment.id,
          newValue: equipment,
        },
        actor,
      );
      return equipment;
    });
  },

  /** Requires `reference-equipment:manage`. */
  async update(id: EntityId, rawInput: unknown, actor: ActorContext): Promise<ReferenceEquipment> {
    requirePermission(actor, 'reference-equipment:manage');
    const input = parseReferenceEquipmentInput(rawInput);

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const current = await db.reference_equipment.get(id);
      if (!current) throw new NotFoundError(`Reference equipment not found: ${id}`);
      await assertUniqueCertificate(input, id);
      const now = nowIso();
      const updated: ReferenceEquipment = {
        ...current,
        ...input,
        // Out of service is a manual state and is not changed by editing the record.
        status:
          current.status === 'OUT_OF_SERVICE'
            ? 'OUT_OF_SERVICE'
            : effectiveStatus({ status: 'VALID', expiryDate: input.expiryDate }, todayIsoDate()),
        updatedAt: now,
        updatedBy: actor.userId,
        updatedByName: actor.userName,
      };
      await db.reference_equipment.put(updated);
      await recordAuditEvent(
        {
          action: 'UPDATE',
          entity: 'reference_equipment',
          entityId: id,
          previousValue: current,
          newValue: updated,
        },
        actor,
      );
      return updated;
    });
  },

  /** Takes an item out of service. Requires `reference-equipment:manage`. */
  async takeOutOfService(
    id: EntityId,
    reason: string,
    actor: ActorContext,
  ): Promise<ReferenceEquipment> {
    requirePermission(actor, 'reference-equipment:manage');
    const trimmed = requireReason(reason);

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const current = await db.reference_equipment.get(id);
      if (!current) throw new NotFoundError(`Reference equipment not found: ${id}`);
      if (current.status === 'OUT_OF_SERVICE') {
        throw new ConflictError('The item is already out of service.');
      }
      const now = nowIso();
      const updated: ReferenceEquipment = {
        ...current,
        status: 'OUT_OF_SERVICE',
        updatedAt: now,
        updatedBy: actor.userId,
        updatedByName: actor.userName,
      };
      await db.reference_equipment.put(updated);
      await recordAuditEvent(
        {
          action: 'UPDATE',
          entity: 'reference_equipment',
          entityId: id,
          previousValue: current,
          newValue: updated,
          reason: trimmed,
        },
        actor,
      );
      return updated;
    });
  },

  /** Returns an item to service. Requires `reference-equipment:manage`. */
  async returnToService(
    id: EntityId,
    reason: string,
    actor: ActorContext,
  ): Promise<ReferenceEquipment> {
    requirePermission(actor, 'reference-equipment:manage');
    const trimmed = requireReason(reason);

    return db.transaction('rw', TRANSACTION_TABLES, async () => {
      const current = await db.reference_equipment.get(id);
      if (!current) throw new NotFoundError(`Reference equipment not found: ${id}`);
      if (current.status !== 'OUT_OF_SERVICE') {
        throw new ConflictError('The item is not out of service.');
      }
      const now = nowIso();
      const updated: ReferenceEquipment = {
        ...current,
        status: effectiveStatus(
          { status: 'VALID', expiryDate: current.expiryDate },
          todayIsoDate(),
        ),
        updatedAt: now,
        updatedBy: actor.userId,
        updatedByName: actor.userName,
      };
      await db.reference_equipment.put(updated);
      await recordAuditEvent(
        {
          action: 'UPDATE',
          entity: 'reference_equipment',
          entityId: id,
          previousValue: current,
          newValue: updated,
          reason: trimmed,
        },
        actor,
      );
      return updated;
    });
  },
};
