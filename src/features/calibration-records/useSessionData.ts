import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db/database';
import { sessionsRepository } from '@/domain/calibration/sessionsRepository';
import { criteriaRepository } from '@/domain/criteria/criteriaRepository';
import { devicesRepository } from '@/domain/devices/devicesRepository';
import { methodsService } from '@/domain/methods/methodsService';
import { referenceEquipmentRepository } from '@/domain/reference-equipment/referenceEquipmentRepository';

/**
 * Reactive data hooks for calibration sessions.
 * `undefined` means "still loading"; the hooks re-run whenever IndexedDB changes.
 */

export function useSessions() {
  return useLiveQuery(() => sessionsRepository.list(), [], undefined);
}

/**
 * A session by id: `undefined` while loading, `null` when the id does not exist.
 */
export function useSession(sessionId: string | undefined) {
  return useLiveQuery(
    async () => (sessionId ? ((await sessionsRepository.getById(sessionId)) ?? null) : null),
    [sessionId],
    undefined,
  );
}

export function useSessionTests(sessionId: string | undefined) {
  return useLiveQuery(
    () => (sessionId ? sessionsRepository.listTests(sessionId) : Promise.resolve([])),
    [sessionId],
    undefined,
  );
}

export function useDevicesById() {
  return useLiveQuery(
    async () => {
      const devices = await devicesRepository.list();
      return new Map(devices.map((device) => [device.id, device]));
    },
    [],
    undefined,
  );
}

export function useSessionDevice(deviceId: string | undefined) {
  return useLiveQuery(
    () => (deviceId ? devicesRepository.getById(deviceId) : Promise.resolve(undefined)),
    [deviceId],
    undefined,
  );
}

export function useSessionMethod(methodId: string | undefined) {
  return useLiveQuery(
    () => (methodId ? methodsService.getById(methodId) : Promise.resolve(undefined)),
    [methodId],
    undefined,
  );
}

export function useReferenceEquipment() {
  return useLiveQuery(() => referenceEquipmentRepository.list(), [], undefined);
}

/** Acceptance criteria in force, grouped by test code. */
export function useCurrentCriteriaByTest() {
  return useLiveQuery(
    async () => {
      const criteria = await criteriaRepository.listCurrent();
      const map = new Map<string, typeof criteria>();
      for (const criterion of criteria) {
        const list = map.get(criterion.testCode) ?? [];
        list.push(criterion);
        map.set(criterion.testCode, list);
      }
      return map;
    },
    [],
    undefined,
  );
}

/** Audit events recorded for a session. */
export function useSessionAuditEvents(sessionId: string | undefined) {
  return useLiveQuery(
    async () =>
      sessionId
        ? db.audit_events.where('sessionId').equals(sessionId).toArray()
        : Promise.resolve([]),
    [sessionId],
    undefined,
  );
}
