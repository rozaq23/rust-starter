/** Central RBAC helper (frontend). */

/** Key of the user's first role, kept for display only (`UserInfo.role`). */
export type RoleType = string

/** A permission key, `module.group.menu.action`, e.g. `core.iam.users.read`. */
export type Permission = string

/** Known permission keys — mirror of `PERMISSIONS` in `src/models/roles.rs` (the source of truth). */
export const PERMISSIONS = {
  IAM_USER_READ: 'core.iam.users.read',
  IAM_USER_CREATE: 'core.iam.users.create',
  IAM_USER_UPDATE: 'core.iam.users.update',
  IAM_USER_DELETE: 'core.iam.users.delete',
  IAM_USER_IMPERSONATE: 'core.iam.users.impersonate',
  IAM_ROLE_READ: 'core.iam.roles.read',
  IAM_ROLE_CREATE: 'core.iam.roles.create',
  IAM_ROLE_UPDATE: 'core.iam.roles.update',
  IAM_ROLE_DELETE: 'core.iam.roles.delete',
  IAM_ROLE_ASSIGN: 'core.iam.roles.assign',
  IAM_PERMISSION_READ: 'core.iam.permissions.read',
  CORE_MEDIA_READ: 'core.content.media.read',
  CORE_MEDIA_CREATE: 'core.content.media.create',
  CORE_MEDIA_DELETE: 'core.content.media.delete',
  CORE_ANNOUNCEMENT_READ: 'core.content.announcements.read',
  CORE_ANNOUNCEMENT_MANAGE: 'core.content.announcements.manage',
  CORE_APIKEY_MANAGE: 'core.settings.api_keys.manage',
  CORE_AUDIT_READ: 'core.settings.audit_log.read',
  NOTIFY_SENDERS_READ: 'core.notifications.senders.read',
  NOTIFY_SENDERS_UPDATE: 'core.notifications.senders.update',
  NOTIFY_ADDRESSES_READ: 'core.notifications.addresses.read',
  NOTIFY_ADDRESSES_UPDATE: 'core.notifications.addresses.update',
  NOTIFY_ROUTES_READ: 'core.notifications.routes.read',
  NOTIFY_ROUTES_UPDATE: 'core.notifications.routes.update',
  NOTIFY_DELIVERIES_READ: 'core.notifications.deliveries.read',
} as const

/** A settings page's own permission: `core.settings.<section>.<action>` (section = settings group key). */
export const settingsPermission = (section: string, action: 'read' | 'update'): Permission =>
  `core.settings.${section}.${action}`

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
