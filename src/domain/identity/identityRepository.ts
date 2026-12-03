import { db } from '@/core/db/database';
import type { ActorContext, Permission, Role, RoleCode, User } from './types';

export const identityRepository = {
  listUsers(): Promise<User[]> {
    return db.users.orderBy('createdAt').toArray();
  },

  getUser(id: string): Promise<User | undefined> {
    return db.users.get(id);
  },

  listRoles(): Promise<Role[]> {
    return db.roles.toArray();
  },

  getRole(code: RoleCode): Promise<Role | undefined> {
    return db.roles.get(code);
  },

  listPermissions(): Promise<Permission[]> {
    return db.permissions.toArray();
  },

  /** Resolves a profile into the actor context used by domain services. */
  async getActor(userId: string): Promise<ActorContext | null> {
    const user = await db.users.get(userId);
    if (!user || !user.active) return null;
    const role = await db.roles.get(user.roleId);
    if (!role) return null;
    return {
      userId: user.id,
      userName: user.name.en,
      role: user.roleId,
      permissions: role.permissions,
    };
  },
};
