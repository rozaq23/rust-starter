/** Auth actions against the Loco backend (`/api/internal/auth/*`, see `src/controllers/auth.rs`). */

import { apiClient, refreshSession } from "@/lib/api-client";
import { ApiClientError } from "@/lib/api-error";
import {
  clearAuth,
  clearImpersonation,
  getImpersonation,
  getToken,
  getUser,
  setImpersonation,
  setToken,
  setUser,
} from "@/lib/token";

import type { LoginResponse } from "@/bindings/LoginResponse";
import type { UserInfo } from "@/bindings/UserInfo";
import type { StoredUser } from "@/lib/token";

const toStored = (user: UserInfo): StoredUser => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
});

/** Restore the session on app load. */
export async function bootstrapAuth(): Promise<void> {
  if (getToken()) return;
  // An active impersonation lives in sessionStorage and survives a reload, so restore it.
  const imp = getImpersonation();
  if (imp) {
    setToken(imp.accessToken);
    setUser(imp.target);
    return;
  }
  await refreshSession();
}

/** Result of a login attempt (or of its 2FA step). */
export type LoginResult =
  | { mfaRequired: false; user: StoredUser }
  | { mfaRequired: true; mfaToken: string };

function finishLogin(data: LoginResponse | undefined): LoginResult {
  if (data?.mfaRequired) {
    return { mfaRequired: true, mfaToken: data.mfaToken ?? "" };
  }
  if (!data?.accessToken || !data.user) {
    throw new ApiClientError({ title: "Login gagal", status: 401 });
  }
  setToken(data.accessToken);
  const user = toStored(data.user);
  setUser(user);
  return { mfaRequired: false, user };
}

export async function login(email: string, password: string): Promise<LoginResult> {
  const { data, error } = await apiClient.POST("/api/internal/auth/login", { body: { email, password } });
  if (error) throw error;
  return finishLogin(data);
}

/** Second login step when 2FA is on: a code from the authenticator app or a recovery code. */
export async function verifyMfa(mfaToken: string, code: string): Promise<LoginResult> {
  const { data, error } = await apiClient.POST("/api/internal/auth/mfa/verify", { body: { mfaToken, code } });
  if (error) throw error;
  return finishLogin(data);
}

/** Development only: sign in as a listed user without a password (`/api/internal/dev/login`). */
export async function devLogin(userId: string): Promise<LoginResult> {
  const { data, error } = await apiClient.POST("/api/internal/dev/login", { body: { userId } });
  if (error) throw error;
  return finishLogin(data);
}

/** Start impersonating another user. */
export async function impersonate(userId: string): Promise<void> {
  const original = getUser();
  if (!original) {
    throw new ApiClientError({ title: "Not signed in", status: 401 });
  }

  const { data, error } = await apiClient.POST("/api/internal/auth/impersonate", { body: { userId } });
  if (error) throw error;
  if (!data) throw new ApiClientError({ title: "Impersonation failed", status: 403 });

  const target = toStored(data.user);
  setImpersonation({
    accessToken: data.accessToken,
    target,
    original,
    expiresAt: Date.now() + data.expiresInSeconds * 1000,
  });
  setToken(data.accessToken);
  setUser(target);
  // A full reload: `bootstrapAuth()` restores the snapshot and a fresh QueryClient refetches.
  globalThis.location.assign("/dashboard");
}

/** End impersonation and return to the original admin account (the refresh cookie still holds it). */
export async function stopImpersonation(): Promise<void> {
  try {
    await apiClient.POST("/api/internal/auth/stop-impersonation", {});
  } catch {
    // best-effort: the token is short-lived anyway
  }
  clearImpersonation();
  clearAuth();
  globalThis.location.assign("/dashboard");
}

export async function logout(): Promise<void> {
  // The refresh token lives in the httpOnly cookie; the server reads and clears it.
  try {
    await apiClient.POST("/api/internal/auth/logout", {});
  } catch {
    // ignore — the session may already be gone
  }
  clearAuth();
}
