import { db } from '@/core/db/database';
import type { EntityId } from '@/domain/shared/types';
import type { ReferenceEquipment } from './types';

function sortEquipment(items: ReferenceEquipment[]): ReferenceEquipment[] {
  return items.sort(
    (a, b) => a.name.localeCompare(b.name) || a.createdAt.localeCompare(b.createdAt),
  );
}

/** Read access to the reference equipment registry. */
export const referenceEquipmentRepository = {
  async list(): Promise<ReferenceEquipment[]> {
    return sortEquipment(await db.reference_equipment.toArray());
  },

  getById(id: EntityId): Promise<ReferenceEquipment | undefined> {
    return db.reference_equipment.get(id);
  },
};
