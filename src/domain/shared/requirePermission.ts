import { PermissionDeniedError } from './errors';
import type { PermissionCode } from './permissions';
import type { ActorContext } from '@/domain/identity/types';

/** Throws when the actor does not hold the permission. */
export function requirePermission(actor: ActorContext, permission: PermissionCode): void {
  if (!actor.permissions.includes(permission)) {
    throw new PermissionDeniedError(permission);
  }
}

/** Returns whether the actor holds the permission. */
export function hasPermission(actor: ActorContext | null, permission: PermissionCode): boolean {
  return Boolean(actor?.permissions.includes(permission));
}
