import { db } from '@/core/db/database';
import { nowIso } from '@/core/services/clock';
import { newId } from '@/core/services/id';
import { recordAuditEvent } from '@/domain/audit/auditService';
import { localized } from '@/domain/shared/localized';
import { ConflictError, NotFoundError, ValidationError } from '@/domain/shared/errors';
import { requirePermission } from '@/domain/shared/requirePermission';
import type { EntityId } from '@/domain/shared/types';
import { identityRepository } from './identityRepository';
import type { ActorContext, User, UserInput } from './types';

const userInputSchema = {
  validate(input: UserInput): void {
    const issues: string[] = [];
    if (!input.nameEn || input.nameEn.trim().length < 2) {
      issues.push('nameEn: at least 2 characters are required');
    }
    if (input.nameEn && input.nameEn.length > 120) {
      issues.push('nameEn: at most 120 characters are allowed');
    }
    if (input.nameAr && input.nameAr.length > 120) {
      issues.push('nameAr: at most 120 characters are allowed');
    }
    if (!['ENGINEER', 'MANAGER', 'ADMIN'].includes(input.roleId)) {
      issues.push('roleId: unknown role');
    }
    if (issues.length > 0) {
      throw new ValidationError('Invalid user profile', issues);
    }
  },
};

export const identityService = {
  /** Creates a local profile. Requires `users:manage`. */
  async createUser(input: UserInput, actor: ActorContext): Promise<User> {
    requirePermission(actor, 'users:manage');
    userInputSchema.validate(input);

    return db.transaction('rw', [db.users, db.audit_events], async () => {
      const now = nowIso();
      const user: User = {
        id: newId(),
        name: localized(input.nameEn.trim(), input.nameAr?.trim() || null),
        title:
          input.titleEn && input.titleEn.trim().length > 0
            ? localized(input.titleEn.trim(), input.titleAr?.trim() || null)
            : null,
        roleId: input.roleId,
        active: input.active,
        isSeedProfile: false,
        createdAt: now,
        createdBy: actor.userId,
        createdByName: actor.userName,
        updatedAt: now,
        updatedBy: actor.userId,
        updatedByName: actor.userName,
      };
      await db.users.add(user);
      await recordAuditEvent(
        { action: 'CREATE', entity: 'user', entityId: user.id, newValue: user },
        actor,
      );
      return user;
    });
  },

  /** Updates a local profile. Requires `users:manage`. */
  async updateUser(id: EntityId, input: UserInput, actor: ActorContext): Promise<User> {
    requirePermission(actor, 'users:manage');
    userInputSchema.validate(input);

    return db.transaction('rw', [db.users, db.audit_events], async () => {
      const existing = await identityRepository.getUser(id);
      if (!existing) throw new NotFoundError(`User profile not found: ${id}`);

      // The application must always keep at least one active administrator.
      if (existing.roleId === 'ADMIN' && (input.roleId !== 'ADMIN' || !input.active)) {
        const activeAdmins = (await db.users.where('roleId').equals('ADMIN').toArray()).filter(
          (candidate) => candidate.active && candidate.id !== id,
        );
        if (activeAdmins.length === 0) {
          throw new ConflictError('The last active administrator profile cannot be changed.');
        }
      }

      const now = nowIso();
      const updated: User = {
        ...existing,
        name: localized(input.nameEn.trim(), input.nameAr?.trim() || null),
        title:
          input.titleEn && input.titleEn.trim().length > 0
            ? localized(input.titleEn.trim(), input.titleAr?.trim() || null)
            : null,
        roleId: input.roleId,
        active: input.active,
        updatedAt: now,
        updatedBy: actor.userId,
        updatedByName: actor.userName,
      };
      await db.users.put(updated);
      await recordAuditEvent(
        {
          action: 'UPDATE',
          entity: 'user',
          entityId: id,
          previousValue: existing,
          newValue: updated,
        },
        actor,
      );
      return updated;
    });
  },
};
