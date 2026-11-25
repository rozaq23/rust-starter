import type { RoleType } from "@/lib/rbac";

/** Client-side token store, held IN MEMORY; a reload restores it from the refresh cookie. */

export interface StoredUser {
  id: string;
  email: string;
  name: string;
  role: RoleType | null;
}

/** Active impersonation snapshot (T9.34). */
export interface ImpersonationSnapshot {
  /** The short-lived impersonation access token acting AS the target. */
  accessToken: string;
  /** The user being impersonated. */
  target: StoredUser;
  /** The real admin, so the banner can label "return to <original>". */
  original: StoredUser;
  /** Epoch ms when the impersonation token expires (client-side guard). */
  expiresAt: number;
}

const IMPERSONATION_KEY = "app.impersonation";

let accessToken: string | null = null;
let currentUser: StoredUser | null = null;

export function getToken(): string | null {
  return accessToken;
}

export function setToken(token: string): void {
  accessToken = token;
}

export function removeToken(): void {
  accessToken = null;
}

export function getUser(): StoredUser | null {
  return currentUser;
}

export function setUser(user: StoredUser): void {
  currentUser = user;
}

export function removeUser(): void {
  currentUser = null;
}

/** Persist the active impersonation snapshot (T9.34). */
export function setImpersonation(snapshot: ImpersonationSnapshot): void {
  try {
    sessionStorage.setItem(IMPERSONATION_KEY, JSON.stringify(snapshot));
  } catch {
    // sessionStorage unavailable (private mode / SSR) — impersonation just won't survive reload.
  }
}

/** The active impersonation snapshot, or null if none / expired (a stale entry is cleared). */
export function getImpersonation(): ImpersonationSnapshot | null {
  try {
    const raw = sessionStorage.getItem(IMPERSONATION_KEY);
    if (!raw) return null;
    const snap = JSON.parse(raw) as ImpersonationSnapshot;
    if (!snap?.accessToken || snap.expiresAt <= Date.now()) {
      clearImpersonation();
      return null;
    }
    return snap;
  } catch {
    return null;
  }
}

export function isImpersonating(): boolean {
  return getImpersonation() !== null;
}

export function clearImpersonation(): void {
  try {
    sessionStorage.removeItem(IMPERSONATION_KEY);
  } catch {
    // ignore
  }
}

/** Clears the client-held auth state: token, user snapshot and any impersonation. */
export function clearAuth(): void {
  removeToken();
  removeUser();
  clearImpersonation();
}
