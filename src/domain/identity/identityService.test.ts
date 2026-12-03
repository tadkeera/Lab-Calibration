import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/database';
import { identityRepository } from '@/domain/identity/identityRepository';
import { identityService } from '@/domain/identity/identityService';
import type { UserInput } from '@/domain/identity/types';
import { ConflictError, PermissionDeniedError } from '@/domain/shared/errors';
import { ALL_PERMISSIONS } from '@/domain/shared/permissions';
import { ADMIN_ID, ENGINEER_ID, MANAGER_ID, actorFor, resetDatabase } from '@/test/database';

const newUser: UserInput = {
  nameEn: 'Amal Saleh',
  nameAr: 'أمل صالح',
  titleEn: 'Calibration Engineer',
  titleAr: 'مهندسة معايرة',
  roleId: 'ENGINEER',
  active: true,
};

describe('identityService', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('seeds three local profiles that are not authenticated accounts', async () => {
    const users = await identityRepository.listUsers();
    expect(users).toHaveLength(3);
    expect(users.every((user) => user.isSeedProfile)).toBe(true);
  });

  it('resolves an actor with the permissions of its role', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    expect(engineer.role).toBe('ENGINEER');
    expect(engineer.permissions).toContain('session:enter-data');
    expect(engineer.permissions).not.toContain('criteria:approve');

    const manager = await actorFor(MANAGER_ID);
    expect(manager.permissions).toContain('criteria:approve');
    expect(manager.permissions).not.toContain('users:manage');

    // Owner decision of 2026-12-04: the administrator holds every permission.
    const admin = await actorFor(ADMIN_ID);
    expect(admin.permissions).toEqual(ALL_PERMISSIONS);
    expect(admin.permissions).toContain('criteria:approve');
    expect(admin.permissions).toContain('session:approve');
    expect(admin.permissions).toContain('device:verify-compatibility');
  });

  it('denies user management to non-administrators', async () => {
    const manager = await actorFor(MANAGER_ID);
    await expect(identityService.createUser(newUser, manager)).rejects.toBeInstanceOf(
      PermissionDeniedError,
    );
  });

  it('creates and updates a profile with audit events', async () => {
    const admin = await actorFor(ADMIN_ID);
    const created = await identityService.createUser(newUser, admin);
    expect(created.name).toEqual({ en: 'Amal Saleh', ar: 'أمل صالح' });
    expect(created.isSeedProfile).toBe(false);

    const updated = await identityService.updateUser(
      created.id,
      { ...newUser, titleEn: 'Senior Calibration Engineer', active: false },
      admin,
    );
    expect(updated.title?.en).toBe('Senior Calibration Engineer');
    expect(updated.active).toBe(false);

    const events = await db.audit_events.where('entityId').equals(created.id).toArray();
    expect(events.map((event) => event.action).sort()).toEqual(['CREATE', 'UPDATE']);
  });

  it('protects the last active administrator', async () => {
    const admin = await actorFor(ADMIN_ID);
    await expect(
      identityService.updateUser(ADMIN_ID, { ...newUser, roleId: 'ADMIN', active: false }, admin),
    ).rejects.toBeInstanceOf(ConflictError);
  });
});
