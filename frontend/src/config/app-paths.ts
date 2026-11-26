/** Route path constants — components must not hard-code a raw path string. */

export const APP_PATHS = {
  LOGIN: '/',
  DASHBOARD: '/dashboard',
  USERS: '/core/users',
  ROLES: '/core/roles',
  PERMISSIONS: '/core/permissions',
  SETTINGS: '/core/settings',
  ACCOUNT: '/account',
  SETTINGS_PROFILE: '/account/profile',
  SETTINGS_SECURITY: '/account/security',
} as const
