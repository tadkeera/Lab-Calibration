import {
  ALL_PERMISSIONS,
  PERMISSION_CODES_BY_ROLE,
  PERMISSION_MODULES,
  type PermissionCode,
} from '@/domain/shared/permissions';
import { localized } from '@/domain/shared/localized';
import type { ActorContext, Permission, Role, User } from './types';

/** Date on which the configuration seed content was authored. */
export const SEED_AUTHORED_AT = '2026-12-04T00:00:00.000Z';

export const SYSTEM_ACTOR: ActorContext = {
  userId: 'system',
  userName: 'System (configuration seed)',
  role: 'ADMIN',
  permissions: ALL_PERMISSIONS,
};

export const PERMISSION_SEED: Permission[] = ALL_PERMISSIONS.map((code: PermissionCode) => ({
  id: code,
  code,
  module: PERMISSION_MODULES[code],
  createdAt: SEED_AUTHORED_AT,
}));

export const ROLE_SEED: Role[] = [
  {
    id: 'ENGINEER',
    code: 'ENGINEER',
    permissions: [...PERMISSION_CODES_BY_ROLE.ENGINEER],
    isSystem: true,
    createdAt: SEED_AUTHORED_AT,
  },
  {
    id: 'MANAGER',
    code: 'MANAGER',
    permissions: [...PERMISSION_CODES_BY_ROLE.MANAGER],
    isSystem: true,
    createdAt: SEED_AUTHORED_AT,
  },
  {
    id: 'ADMIN',
    code: 'ADMIN',
    permissions: [...PERMISSION_CODES_BY_ROLE.ADMIN],
    isSystem: true,
    createdAt: SEED_AUTHORED_AT,
  },
];

/**
 * Placeholder local profiles. The laboratory administrator is expected to rename
 * them (or add real profiles) from Settings → Users & roles.
 */
export const USER_SEED: User[] = [
  {
    id: 'user-engineer',
    name: localized('Calibration Engineer (local profile)', 'مهندس المعايرة (ملف محلي)'),
    title: localized('Calibration Engineer', 'مهندس المعايرة'),
    roleId: 'ENGINEER',
    active: true,
    isSeedProfile: true,
    createdAt: SEED_AUTHORED_AT,
    createdBy: SYSTEM_ACTOR.userId,
    createdByName: SYSTEM_ACTOR.userName,
  },
  {
    id: 'user-manager',
    name: localized(
      'Calibration Department Manager (local profile)',
      'مدير إدارة المعايرة (ملف محلي)',
    ),
    title: localized('Calibration Department Manager', 'مدير إدارة المعايرة'),
    roleId: 'MANAGER',
    active: true,
    isSeedProfile: true,
    createdAt: SEED_AUTHORED_AT,
    createdBy: SYSTEM_ACTOR.userId,
    createdByName: SYSTEM_ACTOR.userName,
  },
  {
    id: 'user-admin',
    name: localized('System Administrator (local profile)', 'مسؤول النظام (ملف محلي)'),
    title: localized('System Administrator', 'مسؤول النظام'),
    roleId: 'ADMIN',
    active: true,
    isSeedProfile: true,
    createdAt: SEED_AUTHORED_AT,
    createdBy: SYSTEM_ACTOR.userId,
    createdByName: SYSTEM_ACTOR.userName,
  },
];
