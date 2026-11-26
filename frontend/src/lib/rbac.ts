/** Central RBAC helper (frontend). */

/** Key of the user's first role, kept for display only (`UserInfo.role`). */
export type RoleType = string

/** A permission key, e.g. `iam.user.read`. */
export type Permission = string

/** Known permission keys — mirror of `PERMISSIONS` in `src/models/roles.rs` (the source of truth). */
export const PERMISSIONS = {
  IAM_USER_READ: 'iam.user.read',
  IAM_USER_CREATE: 'iam.user.create',
  IAM_USER_UPDATE: 'iam.user.update',
  IAM_USER_DELETE: 'iam.user.delete',
  IAM_USER_IMPERSONATE: 'iam.user.impersonate',
  IAM_ROLE_READ: 'iam.role.read',
  IAM_ROLE_CREATE: 'iam.role.create',
  IAM_ROLE_UPDATE: 'iam.role.update',
  IAM_ROLE_DELETE: 'iam.role.delete',
  IAM_ROLE_ASSIGN: 'iam.role.assign',
  IAM_PERMISSION_READ: 'iam.permission.read',
  CORE_SETTING_READ: 'core.setting.read',
  CORE_SETTING_UPDATE: 'core.setting.update',
  CORE_AUDIT_READ: 'core.audit.read',
  CORE_MEDIA_READ: 'core.media.read',
  CORE_MEDIA_CREATE: 'core.media.create',
  CORE_MEDIA_DELETE: 'core.media.delete',
  CORE_ANNOUNCEMENT_READ: 'core.announcement.read',
  CORE_ANNOUNCEMENT_MANAGE: 'core.announcement.manage',
  CORE_APIKEY_MANAGE: 'core.apikey.manage',
} as const

/** True when `held` contains `required`. */
export function hasPermission(held: ReadonlySet<Permission>, required: Permission): boolean {
  return held.has(required)
}

/** True when `held` contains at least one of `required` (empty list ⇒ always true). */
export function hasAnyPermission(
  held: ReadonlySet<Permission>,
  required: readonly Permission[],
): boolean {
  return required.length === 0 || required.some((p) => held.has(p))
}

/** True when `held` contains every one of `required` (empty list ⇒ always true). */
export function hasAllPermissions(
  held: ReadonlySet<Permission>,
  required: readonly Permission[],
): boolean {
  return required.every((p) => held.has(p))
}
