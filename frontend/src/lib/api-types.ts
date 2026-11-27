/**
 * The backend API as `openapi-fetch` sees it: path → method → request/response.
 *
 * Response shapes come from `src/bindings/` (generated from the Rust views by ts-rs on
 * `cargo test`). When you add an endpoint in `src/controllers/`, add its line here.
 */

import type { Created } from "@/bindings/Created";
import type { Feature } from "@/bindings/Feature";
import type { ImpersonationResponse } from "@/bindings/ImpersonationResponse";
import type { LoginResponse } from "@/bindings/LoginResponse";
import type { Menu } from "@/bindings/Menu";
import type { MfaEnrollment } from "@/bindings/MfaEnrollment";
import type { AnnouncementResponse } from "@/bindings/AnnouncementResponse";
import type { ApiKeyResponse } from "@/bindings/ApiKeyResponse";
import type { CreatedApiKey } from "@/bindings/CreatedApiKey";
import type { AuditAction } from "@/bindings/AuditAction";
import type { AuditLogResponse } from "@/bindings/AuditLogResponse";
import type { MediaResponse } from "@/bindings/MediaResponse";
import type { ChannelResult } from "@/bindings/ChannelResult";
import type { MfaStatus } from "@/bindings/MfaStatus";
import type { NotificationFeed } from "@/bindings/NotificationFeed";
import type { Page } from "@/bindings/Page";
import type { PermissionItem } from "@/bindings/PermissionItem";
import type { PermissionSet } from "@/bindings/PermissionSet";
import type { PublicSettings } from "@/bindings/PublicSettings";
import type { Profile } from "@/bindings/Profile";
import type { RecoveryCodes } from "@/bindings/RecoveryCodes";
import type { RoleResponse } from "@/bindings/RoleResponse";
import type { SessionList } from "@/bindings/SessionList";
import type { SettingsPage } from "@/bindings/SettingsPage";
import type { TokenResponse } from "@/bindings/TokenResponse";
import type { UserInfo } from "@/bindings/UserInfo";
import type { UserList } from "@/bindings/UserList";
import type { UserResponse } from "@/bindings/UserResponse";
import type { UserRoleIds } from "@/bindings/UserRoleIds";
import type { UserSummary } from "@/bindings/UserSummary";

type Empty = Record<string, never>;
type Json<T> = { content: { "application/json": T } };

/** One operation. `P` = path params, `Q` = query params, `B` = JSON body, `R` = 200 response. */
type Op<R, B = never, P = never, Q = never> = {
  parameters: {
    query?: [Q] extends [never] ? never : Q;
    header?: never;
    cookie?: never;
  } & ([P] extends [never] ? { path?: never } : { path: P });
  responses: { 200: { headers: { [name: string]: unknown } } & Json<R> };
} & ([B] extends [never] ? { requestBody?: never } : { requestBody: Json<B> });

type Method = "get" | "put" | "post" | "delete" | "options" | "head" | "patch" | "trace";
type Item<T extends Partial<Record<Method, unknown>>> = {
  parameters: { query?: never; header?: never; path?: never; cookie?: never };
} & { [M in Exclude<Method, keyof T>]?: never } & T;

type Id = { id: string };
type UserId = { userId: string };

/** Body of creating or changing an announcement. */
type AnnouncementBody = {
  title: string;
  body: string | null;
  level: string;
  roleIds: string[];
  startsAt: string | null;
  endsAt: string | null;
};

export interface paths {
  // ── auth (src/controllers/auth.rs) ──
  "/api/auth/login": Item<{ post: Op<LoginResponse, { email: string; password: string }> }>;
  "/api/auth/mfa/verify": Item<{ post: Op<LoginResponse, { mfaToken: string; code: string }> }>;
  "/api/auth/forgot": Item<{ post: Op<Empty, { email: string }> }>;
  "/api/auth/reset": Item<{ post: Op<Empty, { token: string; password: string }> }>;
  "/api/auth/accept-invite": Item<{ post: Op<Empty, { token: string; password: string }> }>;
  "/api/auth/refresh-token": Item<{ post: Op<TokenResponse> }>;
  "/api/auth/logout": Item<{ post: Op<Empty> }>;
  "/api/auth/change-password": Item<{
    post: Op<Empty, { currentPassword: string; newPassword: string }>;
  }>;
  "/api/auth/mfa/status": Item<{ get: Op<MfaStatus> }>;
  "/api/auth/mfa/enroll": Item<{ post: Op<MfaEnrollment> }>;
  "/api/auth/mfa/enroll/confirm": Item<{ post: Op<RecoveryCodes, { code: string }> }>;
  "/api/auth/mfa/disable": Item<{ post: Op<Empty, { code: string }> }>;
  "/api/auth/sessions": Item<{ get: Op<SessionList> }>;
  "/api/auth/revoke-session": Item<{ post: Op<Empty, { sessionId: string }> }>;
  "/api/auth/revoke-sessions": Item<{ post: Op<Empty> }>;
  "/api/auth/impersonate": Item<{ post: Op<ImpersonationResponse, { userId: string }> }>;
  "/api/auth/stop-impersonation": Item<{ post: Op<Empty> }>;

  // ── me (src/controllers/me.rs) ──
  "/api/me/permissions": Item<{ get: Op<PermissionSet> }>;
  "/api/me/menu": Item<{ get: Op<Menu> }>;
  "/api/me/profile": Item<{
    get: Op<Profile>;
    patch: Op<Profile, { name: string; displayName: string | null }>;
  }>;
  "/api/me/contacts": Item<{ put: Op<Profile, { whatsappNumber: string; telegramChatId: string }> }>;
  "/api/notifications": Item<{ get: Op<NotificationFeed> }>;
  "/api/announcements": Item<{
    get: Op<AnnouncementResponse[]>;
    post: Op<AnnouncementResponse, AnnouncementBody>;
  }>;
  "/api/announcements/active": Item<{ get: Op<AnnouncementResponse[]> }>;
  "/api/api-keys": Item<{
    get: Op<ApiKeyResponse[]>;
    post: Op<CreatedApiKey, { name: string; permissionKeys: string[]; expiresInDays: number | null }>;
  }>;
  "/api/api-keys/{id}": Item<{ delete: Op<Empty, never, Id> }>;
  "/api/announcements/{id}": Item<{
    put: Op<AnnouncementResponse, AnnouncementBody, Id>;
    delete: Op<Empty, never, Id>;
  }>;
  "/api/notifications/read-all": Item<{ post: Op<Empty> }>;
  "/api/notifications/{id}/read": Item<{ post: Op<Empty, never, Id> }>;
  "/api/me/profile/avatar": Item<{
    put: Op<Profile, { imageBase64: string; contentType: string }>;
    delete: Op<Profile>;
  }>;

  // ── users (src/controllers/users.rs) ──
  "/api/users": Item<{
    get: Op<
      UserList,
      never,
      never,
      { page?: number; pageSize?: number; search?: string; roleId?: string; banned?: boolean; archived?: boolean }
    >;
    post: Op<Created, { email: string; password: string; name?: string }>;
  }>;
  "/api/users/summary": Item<{ get: Op<UserSummary> }>;
  "/api/audit-logs": Item<{
    get: Op<
      Page<AuditLogResponse>,
      never,
      never,
      // `from`/`to`: RFC 3339 instants, `from` inclusive, `to` exclusive.
      { page?: number; pageSize?: number; search?: string; action?: string; from?: string; to?: string }
    >;
  }>;
  "/api/audit-logs/actions": Item<{ get: Op<AuditAction[]> }>;
  "/api/media": Item<{
    get: Op<Page<MediaResponse>, never, never, { page?: number; pageSize?: number; search?: string }>;
    post: Op<MediaResponse, FormData>;
  }>;
  "/api/media/{id}": Item<{ delete: Op<Empty, never, Id> }>;
  "/api/users/invite": Item<{
    post: Op<Created, { email: string; name: string; roleIds?: string[] }>;
  }>;
  "/api/users/{id}/resend-invite": Item<{ post: Op<Empty, never, Id> }>;
  "/api/users/{id}": Item<{ delete: Op<Empty, never, Id> }>;
  "/api/users/{userId}/roles": Item<{
    get: Op<UserRoleIds, never, UserId>;
    put: Op<Empty, UserRoleIds, UserId>;
  }>;
  "/api/users/{userId}/permissions": Item<{ get: Op<PermissionSet, never, UserId> }>;
  "/api/users/{id}/activate": Item<{ post: Op<Empty, never, Id> }>;
  "/api/users/{id}/deactivate": Item<{ post: Op<Empty, never, Id> }>;
  "/api/users/{id}/reset-password": Item<{ post: Op<Empty, { newPassword: string }, Id> }>;
  "/api/users/{id}/restore": Item<{ post: Op<Empty, never, Id> }>;
  "/api/users/{id}/purge": Item<{ post: Op<Empty, never, Id> }>;

  // ── roles (src/controllers/roles.rs) ──
  "/api/roles": Item<{
    get: Op<RoleResponse[]>;
    post: Op<
      RoleResponse,
      {
        key: string;
        name: string;
        description?: string;
        groupName?: string;
        permissionKeys: string[];
      }
    >;
  }>;
  "/api/roles/{id}": Item<{
    get: Op<RoleResponse, never, Id>;
    patch: Op<
      RoleResponse,
      {
        name?: string;
        description?: string;
        groupName?: string;
        isActive?: boolean;
        permissionKeys?: string[];
      },
      Id
    >;
    delete: Op<Empty, never, Id>;
  }>;

  // ── settings (src/controllers/settings.rs) ──
  "/api/settings": Item<{
    get: Op<SettingsPage>;
    put: Op<SettingsPage, { values: Record<string, string | number | boolean> }>;
  }>;
  "/api/settings/public": Item<{ get: Op<PublicSettings> }>;
  "/api/settings/email/test": Item<{ post: Op<{ sentTo: string }> }>;
  "/api/settings/storage/test": Item<{ post: Op<{ driver: string }> }>;
  "/api/settings/notifications/test": Item<{ post: Op<ChannelResult[]> }>;

  // ── dev only (src/controllers/dev.rs; absent in production) ──
  "/api/dev/users": Item<{ get: Op<UserInfo[]> }>;
  "/api/dev/login": Item<{ post: Op<LoginResponse, { userId: string }> }>;

  // ── catalogs (src/controllers/permissions.rs) ──
  "/api/permissions": Item<{ get: Op<PermissionItem[]> }>;
  "/api/features": Item<{ get: Op<Feature[]> }>;
  "/api/menu-catalog": Item<{ get: Op<Menu> }>;
}

/** Named shapes, for components that type a row or a form. */
export interface components {
  schemas: {
    UserInfo: UserInfo;
    UserResponseDto: UserResponse;
    RoleResponseDto: RoleResponse;
    PermissionResponseDto: PermissionItem;
  };
}
