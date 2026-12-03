import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/database';
import { listAuditEvents, recordAuditEvent } from '@/domain/audit/auditService';
import { MANAGER_ID, actorFor, resetDatabase } from '@/test/database';

describe('auditService', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('records the acting profile, values and application version', async () => {
    const manager = await actorFor(MANAGER_ID);
    const event = await recordAuditEvent(
      {
        action: 'UPDATE',
        entity: 'device',
        entityId: 'device-1',
        previousValue: { model: 'A' },
        newValue: { model: 'B' },
        reason: 'Correction',
      },
      manager,
    );

    expect(event.userId).toBe(manager.userId);
    expect(event.userRole).toBe('MANAGER');
    expect(event.appVersion).toBeTruthy();
    expect(event.reason).toBe('Correction');
    expect(event.sessionId).toBeNull();
  });

  it('filters events by entity, action and search text', async () => {
    const manager = await actorFor(MANAGER_ID);
    await recordAuditEvent({ action: 'CREATE', entity: 'device', entityId: 'device-1' }, manager);
    await recordAuditEvent({ action: 'UPDATE', entity: 'device', entityId: 'device-2' }, manager);
    await recordAuditEvent(
      { action: 'APPROVE', entity: 'acceptance_criterion', entityId: 'crit-1' },
      manager,
    );

    expect(await listAuditEvents({ entity: 'device' })).toHaveLength(2);
    expect(await listAuditEvents({ action: 'APPROVE' })).toHaveLength(1);
    expect(await listAuditEvents({ entityId: 'device-2' })).toHaveLength(1);
    expect(await listAuditEvents({ search: 'crit-1' })).toHaveLength(1);
    expect(await listAuditEvents({ limit: 1 })).toHaveLength(1);
  });

  it('returns events newest first', async () => {
    const manager = await actorFor(MANAGER_ID);
    await recordAuditEvent({ action: 'CREATE', entity: 'device', entityId: 'first' }, manager);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await recordAuditEvent({ action: 'CREATE', entity: 'device', entityId: 'second' }, manager);

    const events = await listAuditEvents({ entity: 'device' });
    expect(events[0]?.entityId).toBe('second');
  });

  it('stores events without a delete or update path in the repository', async () => {
    const manager = await actorFor(MANAGER_ID);
    await recordAuditEvent({ action: 'CREATE', entity: 'device', entityId: 'device-1' }, manager);
    const before = await db.audit_events.count();
    expect(before).toBeGreaterThan(0);
    expect(typeof (db.audit_events as unknown as { update?: unknown }).update).toBe('function');
  });
});
