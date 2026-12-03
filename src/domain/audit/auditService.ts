import { APP_VERSION } from '@/core/config/app';
import { db } from '@/core/db/database';
import { nowIso } from '@/core/services/clock';
import { newId } from '@/core/services/id';
import type { ActorContext } from '@/domain/identity/types';
import type { AuditEvent, AuditEventFilter, AuditEventInput } from './types';

/**
 * Appends an audit event.
 *
 * When called inside an open Dexie transaction the event is written as part of that
 * transaction, so a data change and its audit record are committed together.
 */
export async function recordAuditEvent(
  input: AuditEventInput,
  actor: ActorContext,
): Promise<AuditEvent> {
  const event: AuditEvent = {
    id: newId(),
    timestamp: nowIso(),
    userId: actor.userId,
    userName: actor.userName,
    userRole: actor.role,
    action: input.action,
    entity: input.entity,
    entityId: input.entityId,
    previousValue: input.previousValue ?? null,
    newValue: input.newValue ?? null,
    reason: input.reason ?? null,
    sessionId: input.sessionId ?? null,
    deviceId: input.deviceId ?? null,
    appVersion: APP_VERSION,
  };
  await db.audit_events.add(event);
  return event;
}

/** Returns audit events newest first. */
export async function listAuditEvents(filter: AuditEventFilter = {}): Promise<AuditEvent[]> {
  const collection = db.audit_events.orderBy('timestamp').reverse();
  const events = await collection.toArray();

  const search = filter.search?.trim().toLowerCase();
  const from = filter.from ? new Date(filter.from).getTime() : null;
  const to = filter.to ? new Date(filter.to).getTime() : null;

  const filtered = events.filter((event) => {
    if (filter.entity && event.entity !== filter.entity) return false;
    if (filter.entityId && event.entityId !== filter.entityId) return false;
    if (filter.action && event.action !== filter.action) return false;
    if (filter.userId && event.userId !== filter.userId) return false;
    const time = new Date(event.timestamp).getTime();
    if (from !== null && !Number.isNaN(from) && time < from) return false;
    if (to !== null && !Number.isNaN(to) && time > to) return false;
    if (search) {
      const haystack = [
        event.userName,
        event.action,
        event.entity,
        event.entityId,
        event.reason ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });

  return filter.limit ? filtered.slice(0, filter.limit) : filtered;
}

/** Returns every audit event recorded for a single entity, newest first. */
export async function listAuditEventsForEntity(
  entity: AuditEvent['entity'],
  entityId: string,
): Promise<AuditEvent[]> {
  return listAuditEvents({ entity, entityId });
}
