import { db } from '@/core/db/database';
import type { EntityId } from '@/domain/shared/types';
import type { Device } from './types';

function sortDevices(devices: Device[]): Device[] {
  return devices.sort(
    (a, b) => a.name.localeCompare(b.name) || a.createdAt.localeCompare(b.createdAt),
  );
}

/** Read access to the instrument registry. */
export const devicesRepository = {
  async list(): Promise<Device[]> {
    return sortDevices(await db.devices.toArray());
  },

  async listActive(): Promise<Device[]> {
    return sortDevices(await db.devices.where('status').equals('ACTIVE').toArray());
  },

  async listArchived(): Promise<Device[]> {
    return sortDevices(await db.devices.where('status').equals('ARCHIVED').toArray());
  },

  getById(id: EntityId): Promise<Device | undefined> {
    return db.devices.get(id);
  },
};
