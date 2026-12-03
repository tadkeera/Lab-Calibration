/**
 * Permission catalogue.
 *
 * Permissions are enforced in the browser against the active local profile. They are
 * an operational safeguard, not a security boundary: a browser-only application
 * cannot provide server-enforced authorization.
 */
export const PERMISSION_MODULES = {
  'device:create': 'devices',
  'device:edit': 'devices',
  'device:archive': 'devices',
  'device:verify-compatibility': 'devices',

  'session:create': 'calibration',
  'session:enter-data': 'calibration',
  'session:calculate': 'calibration',
  'session:submit': 'calibration',

  'session:review': 'approval',
  'session:approve': 'approval',
  'session:reject': 'approval',
  'session:request-correction': 'approval',

  'criteria:configure': 'criteria',
  'criteria:approve': 'criteria',

  'reference-equipment:manage': 'reference-equipment',
  'report:generate': 'reports',
  'audit:view': 'audit',

  'users:manage': 'administration',
  'settings:manage': 'administration',
  'backup:manage': 'administration',
} as const;

export type PermissionCode = keyof typeof PERMISSION_MODULES;

export const ALL_PERMISSIONS = Object.keys(PERMISSION_MODULES) as PermissionCode[];

/**
 * Technical approval permissions.
 *
 * These permissions change the official status of a record: compatibility
 * verification, review, approval, rejection, correction request and criterion
 * approval. They are listed as a named group so that the interface can mark them.
 *
 * By decision of the project owner (2026-12-04) the System Administrator holds every
 * permission, including these.
 */
export const APPROVAL_PERMISSIONS: readonly PermissionCode[] = [
  'device:verify-compatibility',
  'session:review',
  'session:approve',
  'session:reject',
  'session:request-correction',
  'criteria:approve',
];

export const PERMISSION_CODES_BY_ROLE = {
  ENGINEER: [
    'device:create',
    'device:edit',
    'session:create',
    'session:enter-data',
    'session:calculate',
    'session:submit',
    'report:generate',
    'audit:view',
  ],
  MANAGER: [
    'device:archive',
    'device:verify-compatibility',
    'session:review',
    'session:approve',
    'session:reject',
    'session:request-correction',
    'criteria:configure',
    'criteria:approve',
    'reference-equipment:manage',
    'report:generate',
    'audit:view',
  ],
  ADMIN: ALL_PERMISSIONS,
} as const satisfies Record<string, readonly PermissionCode[]>;
