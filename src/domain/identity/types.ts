import type { PermissionCode } from '@/domain/shared/permissions';
import type {
  CreationMetadata,
  EntityId,
  ISODateTime,
  LocalizedText,
  ModificationMetadata,
} from '@/domain/shared/types';

export const ROLE_CODES = ['ENGINEER', 'MANAGER', 'ADMIN'] as const;
export type RoleCode = (typeof ROLE_CODES)[number];

export interface Role {
  id: RoleCode;
  code: RoleCode;
  permissions: PermissionCode[];
  isSystem: boolean;
  createdAt: ISODateTime;
}

export interface Permission {
  id: PermissionCode;
  code: PermissionCode;
  module: string;
  createdAt: ISODateTime;
}

/**
 * A local user profile.
 *
 * Profiles identify who performs an action inside this browser installation. They are
 * not accounts: there is no authentication and no server-side enforcement.
 */
export interface User extends CreationMetadata, Partial<ModificationMetadata> {
  id: EntityId;
  name: LocalizedText;
  title: LocalizedText | null;
  roleId: RoleCode;
  active: boolean;
  isSeedProfile: boolean;
}

/** The profile that performs an action, resolved with its role and permissions. */
export interface ActorContext {
  userId: EntityId;
  userName: string;
  role: RoleCode;
  permissions: readonly PermissionCode[];
}

export interface UserInput {
  nameEn: string;
  nameAr: string | null;
  titleEn: string | null;
  titleAr: string | null;
  roleId: RoleCode;
  active: boolean;
}
