/**
 * The backend API as `openapi-fetch` sees it: path → method → request/response.
 *
 * Response shapes come from `src/bindings/` (generated from the Rust views by ts-rs on
 * `cargo test`). When you add an endpoint in `src/controllers/`, add its line here.
 */

import type { Created } from "@/bindings/Created";
import type { ImpersonationResponse } from "@/bindings/ImpersonationResponse";
import type { LoginResponse } from "@/bindings/LoginResponse";
import type { Menu } from "@/bindings/Menu";
import type { MfaEnrollment } from "@/bindings/MfaEnrollment";
import type { ActiveAnnouncement } from "@/bindings/ActiveAnnouncement";
import type { AnnouncementResponse } from "@/bindings/AnnouncementResponse";
import type { ApiKeyResponse } from "@/bindings/ApiKeyResponse";
import type { ApiScope } from "@/bindings/ApiScope";
import type { CreatedApiKey } from "@/bindings/CreatedApiKey";
import type { AuditAction } from "@/bindings/AuditAction";
import type { AuditLogResponse } from "@/bindings/AuditLogResponse";
import type { MediaPath } from "@/bindings/MediaPath";
import type { MediaResponse } from "@/bindings/MediaResponse";
import type { MediaTree } from "@/bindings/MediaTree";
import type { AddressResponse } from "@/bindings/AddressResponse";
import type { ChannelResult } from "@/bindings/ChannelResult";
import type { DeliveryResponse } from "@/bindings/DeliveryResponse";
import type { EventRoutes } from "@/bindings/EventRoutes";
import type { SenderResponse } from "@/bindings/SenderResponse";
import type { MfaStatus } from "@/bindings/MfaStatus";
import type { NotificationFeed } from "@/bindings/NotificationFeed";
import type { Page } from "@/bindings/Page";
import type { PermissionModule } from "@/bindings/PermissionModule";
import type { PermissionSet } from "@/bindings/PermissionSet";
import type { PublicSettings } from "@/bindings/PublicSettings";
import type { Profile } from "@/bindings/Profile";
import type { RecoveryCodes } from "@/bindings/RecoveryCodes";
import type { RoleResponse } from "@/bindings/RoleResponse";
import type { SessionList } from "@/bindings/SessionList";
import type { SettingsPage } from "@/bindings/SettingsPage";
import type { StorageUsage } from "@/bindings/StorageUsage";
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

/** Body of creating or changing a notification sender (an empty secret keeps the stored one). */
type SenderBody = {
  name: string;
  provider: string;
  phoneNumberId: string;
  baseUrl: string;
  username: string;
  deviceId: string;
  secret: string;
  personal: boolean;
  active: boolean;
};

/** Body of creating or changing a notification address. */
type AddressBody = { name: string; senderId: string; target: string; threadId: string | null; active: boolean };

/** Body of creating or changing an announcement. */
type AnnouncementBody = {
  title: string;
  body: string | null;
  level: string;
  display: string;
  roleIds: string[];
  startsAt: string | null;
  endsAt: string | null;
  mediaId: string | null;
  youtubeUrl: string | null;
};

export interface paths {
  // ── auth (src/controllers/auth.rs) ──
  "/api/internal/auth/login": Item<{ post: Op<LoginResponse, { email: string; password: string }> }>;
  "/api/internal/auth/mfa/verify": Item<{ post: Op<LoginResponse, { mfaToken: string; code: string }> }>;
  "/api/internal/auth/forgot": Item<{ post: Op<Empty, { email: string }> }>;
  "/api/internal/auth/reset": Item<{ post: Op<Empty, { token: string; password: string }> }>;
  "/api/internal/auth/accept-invite": Item<{ post: Op<Empty, { token: string; password: string }> }>;
  "/api/internal/auth/refresh-token": Item<{ post: Op<TokenResponse> }>;
  "/api/internal/auth/logout": Item<{ post: Op<Empty> }>;
  "/api/internal/auth/change-password": Item<{
    post: Op<Empty, { currentPassword: string; newPassword: string }>;
  }>;
  "/api/internal/auth/mfa/status": Item<{ get: Op<MfaStatus> }>;
  "/api/internal/auth/mfa/enroll": Item<{ post: Op<MfaEnrollment> }>;
  "/api/internal/auth/mfa/enroll/confirm": Item<{ post: Op<RecoveryCodes, { code: string }> }>;
  "/api/internal/auth/mfa/disable": Item<{ post: Op<Empty, { code: string }> }>;
  "/api/internal/auth/sessions": Item<{ get: Op<SessionList> }>;
  "/api/internal/auth/revoke-session": Item<{ post: Op<Empty, { sessionId: string }> }>;
  "/api/internal/auth/revoke-sessions": Item<{ post: Op<Empty> }>;
  "/api/internal/auth/impersonate": Item<{ post: Op<ImpersonationResponse, { userId: string }> }>;
  "/api/internal/auth/stop-impersonation": Item<{ post: Op<Empty> }>;

  // ── me (src/controllers/me.rs) ──
  "/api/internal/me/permissions": Item<{ get: Op<PermissionSet> }>;
  "/api/internal/me/menu": Item<{ get: Op<Menu> }>;
  "/api/internal/me/profile": Item<{
    get: Op<Profile>;
    patch: Op<Profile, { name: string; displayName: string | null }>;
  }>;
  "/api/internal/me/contacts": Item<{ put: Op<Profile, { whatsappNumber: string; telegramChatId: string }> }>;
  "/api/internal/notifications": Item<{ get: Op<NotificationFeed> }>;
  "/api/internal/announcements": Item<{
    get: Op<AnnouncementResponse[]>;
    post: Op<AnnouncementResponse, AnnouncementBody>;
  }>;
  "/api/internal/announcements/active": Item<{ get: Op<ActiveAnnouncement[]> }>;
  "/api/internal/announcements/read": Item<{ post: Op<Empty, { ids: string[] }> }>;
  "/api/internal/api-keys": Item<{
    get: Op<ApiKeyResponse[]>;
    post: Op<CreatedApiKey, { name: string; scopes: string[]; expiresInDays: number | null }>;
  }>;
  "/api/internal/api-keys/scopes": Item<{ get: Op<ApiScope[]> }>;
  "/api/internal/api-keys/{id}": Item<{ delete: Op<Empty, never, Id> }>;
  "/api/internal/announcements/{id}": Item<{
    put: Op<AnnouncementResponse, AnnouncementBody, Id>;
    delete: Op<Empty, never, Id>;
  }>;
  "/api/internal/notifications/read-all": Item<{ post: Op<Empty> }>;
  "/api/internal/notifications/{id}/read": Item<{ post: Op<Empty, never, Id> }>;
  "/api/internal/me/profile/avatar": Item<{
    put: Op<Profile, { imageBase64: string; contentType: string }>;
    delete: Op<Profile>;
  }>;

  // ── users (src/controllers/users.rs) ──
  "/api/internal/users": Item<{
    get: Op<
      UserList,
      never,
      never,
      { page?: number; pageSize?: number; search?: string; roleId?: string; banned?: boolean; archived?: boolean }
    >;
    post: Op<Created, { email: string; password: string; name?: string }>;
  }>;
  "/api/internal/users/summary": Item<{ get: Op<UserSummary> }>;
  "/api/internal/audit-logs": Item<{
    get: Op<
      Page<AuditLogResponse>,
      never,
      never,
      // `from`/`to`: RFC 3339 instants, `from` inclusive, `to` exclusive.
      { page?: number; pageSize?: number; search?: string; action?: string; from?: string; to?: string }
    >;
  }>;
  "/api/internal/audit-logs/actions": Item<{ get: Op<AuditAction[]> }>;
  "/api/internal/media": Item<{
    get: Op<Page<MediaResponse>, never, never, { page?: number; pageSize?: number; search?: string }>;
    post: Op<MediaResponse, FormData>;
  }>;
  "/api/internal/media/tree": Item<{ get: Op<MediaTree> }>;
  "/api/internal/media/folders": Item<{ post: Op<MediaPath, { parent: string; name: string }> }>;
  "/api/internal/media/rename": Item<{ post: Op<MediaPath, { path: string; name: string }> }>;
  "/api/internal/media/move": Item<{ post: Op<Empty, { paths: string[]; target: string }> }>;
  "/api/internal/media/copy": Item<{ post: Op<Empty, { paths: string[]; target: string }> }>;
  "/api/internal/media/delete": Item<{ post: Op<Empty, { paths: string[] }> }>;
  "/api/internal/users/invite": Item<{
    post: Op<Created, { email: string; name: string; roleIds?: string[] }>;
  }>;
  "/api/internal/users/{id}/resend-invite": Item<{ post: Op<Empty, never, Id> }>;
  "/api/internal/users/{id}": Item<{ delete: Op<Empty, never, Id> }>;
  "/api/internal/users/{userId}/roles": Item<{
    get: Op<UserRoleIds, never, UserId>;
    put: Op<Empty, UserRoleIds, UserId>;
  }>;
  "/api/internal/users/{userId}/permissions": Item<{ get: Op<PermissionSet, never, UserId> }>;
  "/api/internal/users/{id}/activate": Item<{ post: Op<Empty, never, Id> }>;
  "/api/internal/users/{id}/deactivate": Item<{ post: Op<Empty, never, Id> }>;
  "/api/internal/users/{id}/reset-password": Item<{ post: Op<Empty, { newPassword: string }, Id> }>;
  "/api/internal/users/{id}/restore": Item<{ post: Op<Empty, never, Id> }>;
  "/api/internal/users/{id}/purge": Item<{ post: Op<Empty, never, Id> }>;

  // ── roles (src/controllers/roles.rs) ──
  "/api/internal/roles": Item<{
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
  "/api/internal/roles/{id}": Item<{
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
  "/api/internal/settings": Item<{
    get: Op<SettingsPage>;
    put: Op<SettingsPage, { values: Record<string, string | number | boolean> }>;
  }>;
  "/api/internal/settings/public": Item<{ get: Op<PublicSettings> }>;
  "/api/internal/settings/email/test": Item<{ post: Op<{ sentTo: string }> }>;
  "/api/internal/settings/storage/test": Item<{ post: Op<{ driver: string }> }>;
  "/api/internal/settings/storage/usage": Item<{ get: Op<StorageUsage> }>;
  "/api/internal/settings/storage/migrate": Item<{ post: Op<{ queued: number }> }>;

  // ── notification pages (src/controllers/notify.rs) ──
  "/api/internal/notify/senders": Item<{ get: Op<SenderResponse[]>; post: Op<SenderResponse, SenderBody> }>;
  "/api/internal/notify/senders/{id}": Item<{
    put: Op<SenderResponse, SenderBody, Id>;
    delete: Op<Empty, never, Id>;
  }>;
  "/api/internal/notify/addresses": Item<{ get: Op<AddressResponse[]>; post: Op<AddressResponse, AddressBody> }>;
  "/api/internal/notify/addresses/{id}": Item<{
    put: Op<AddressResponse, AddressBody, Id>;
    delete: Op<Empty, never, Id>;
  }>;
  "/api/internal/notify/addresses/{id}/test": Item<{ post: Op<ChannelResult, never, Id> }>;
  "/api/internal/notify/events": Item<{ get: Op<EventRoutes[]> }>;
  "/api/internal/notify/events/{key}": Item<{ put: Op<Empty, { addressIds: string[] }, { key: string }> }>;
  "/api/internal/notify/deliveries": Item<{
    get: Op<
      Page<DeliveryResponse>,
      never,
      never,
      {
        page?: number;
        pageSize?: number;
        status?: string;
        channel?: string;
        event?: string;
        from?: string;
        to?: string;
      }
    >;
  }>;

  // ── dev only (src/controllers/dev.rs; absent in production) ──
  "/api/internal/dev/users": Item<{ get: Op<UserInfo[]> }>;
  "/api/internal/dev/login": Item<{ post: Op<LoginResponse, { userId: string }> }>;

  // ── catalogs (src/controllers/permissions.rs) ──
  "/api/internal/permissions": Item<{ get: Op<PermissionModule[]> }>;
}

/** Named shapes, for components that type a row or a form. */
export interface components {
  schemas: {
    UserInfo: UserInfo;
    UserResponseDto: UserResponse;
    RoleResponseDto: RoleResponse;
  };
}
