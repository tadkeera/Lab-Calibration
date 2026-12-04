import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db/database';
import { sessionsRepository } from '@/domain/calibration/sessionsRepository';
import { ACTIVE_SESSION_STATUSES } from '@/domain/calibration/types';
import { devicesRepository } from '@/domain/devices/devicesRepository';
import { methodsService } from '@/domain/methods/methodsService';

/**
 * Reactive data hooks for the instrument registry.
 * `undefined` means "still loading"; the hooks re-run whenever IndexedDB changes.
 */

export function useDevices() {
  return useLiveQuery(() => devicesRepository.list(), [], undefined);
}

export function useDevice(deviceId: string | null) {
  return useLiveQuery(
    () => (deviceId ? devicesRepository.getById(deviceId) : Promise.resolve(undefined)),
    [deviceId],
    undefined,
  );
}

export function useDeviceSessions(deviceId: string | null) {
  return useLiveQuery(
    () => (deviceId ? sessionsRepository.listByDevice(deviceId) : Promise.resolve([])),
    [deviceId],
    undefined,
  );
}

/** The active session of each instrument, if any. */
export function useOpenSessionsByDevice() {
  return useLiveQuery(
    async () => {
      const sessions = await db.calibration_sessions.toArray();
      const map = new Map<string, string>();
      for (const session of sessions) {
        if (ACTIVE_SESSION_STATUSES.includes(session.status)) {
          map.set(session.deviceId, session.id);
        }
      }
      return map;
    },
    [],
    undefined,
  );
}

export function useCalibrationMethods() {
  return useLiveQuery(() => methodsService.list(), [], undefined);
}
