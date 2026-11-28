/** Typed HTTP client for the Loco backend (SPA, client-only). */

import createClient from "openapi-fetch";

import { ApiClientError, bodylessMessage } from "@/lib/api-error";
import { clearImpersonation, getToken, getUser, setToken, setUser, clearAuth } from "@/lib/token";

import type { FieldError } from "@/lib/api-error";
import type { TokenResponse } from "@/bindings/TokenResponse";
import type { paths } from "@/lib/api-types";

/** Same origin: Loco serves this SPA, and Vite proxies `/api` in dev. */
export const apiClient = createClient<paths>({
  baseUrl: "",
  // Send/receive cookies (the httpOnly refresh_token cookie rides along).
  credentials: "include",
  // Delegate to globalThis.fetch at call time so tests can intercept.
  fetch: (...args) => globalThis.fetch(...args),
});

/** Attach the Bearer access token to every request. */
apiClient.use({
  onRequest: ({ request }) => {
    const token = getToken();
    if (token) request.headers.set("Authorization", `Bearer ${token}`);
    return request;
  },
});

/** Module-level refresh promise — collapses concurrent 401s into one refresh call. */
let refreshPromise: Promise<boolean> | null = null;

async function doRefresh(): Promise<boolean> {
  try {
    // No body: the refresh token is read from the httpOnly cookie (credentials: include).
    const res = await globalThis.fetch("/api/internal/auth/refresh-token", {
      method: "POST",
      credentials: "include",
    });
    if (!res.ok) return false;

    const data = (await res.json()) as TokenResponse;
    // Another account signed in on this browser: retrying would act in its name, so log out instead.
    const actingUser = getUser();
    if (actingUser && data.user.id !== actingUser.id) return false;
    // A cookie refresh always resolves to the ORIGINAL account, never an impersonation.
    clearImpersonation();
    setToken(data.accessToken);
    setUser({ id: data.user.id, email: data.user.email, name: data.user.name, role: data.user.role });
    return true;
  } catch {
    return false;
  }
}

/** Single-flight refresh: a burst of 401s must trigger exactly one refresh. */
export function refreshSession(): Promise<boolean> {
  refreshPromise ??= doRefresh().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

/** Map a Loco error body (`{error, description, errors}`) to an ApiClientError. */
function toApiError(data: unknown, status: number): ApiClientError {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const fieldErrors = fieldErrorsOf(d.errors);
  const msg =
    (typeof d.description === "string" ? d.description : undefined) ??
    fieldErrors[0]?.message ??
    (typeof d.error === "string" ? d.error : undefined) ??
    bodylessMessage(status);

  return new ApiClientError({
    title: msg,
    detail: msg,
    status,
    code: typeof d.error === "string" ? d.error : undefined,
    errors: fieldErrors,
  });
}

/** Loco validation errors: `{ field: [{ code, message }] }`. */
function fieldErrorsOf(errors: unknown): FieldError[] {
  if (!errors || typeof errors !== "object") return [];
  return Object.entries(errors as Record<string, unknown>).flatMap(([field, list]) =>
    Array.isArray(list)
      ? list.map((e: { code?: string; message?: string }) => ({
          field,
          code: e.code ?? "invalid",
          message: e.message ?? `${field} tidak valid`,
        }))
      : [],
  );
}

/** Handle 401 → single-flight refresh + retry once; otherwise map error bodies. */
apiClient.use({
  onResponse: async ({ request, response }) => {
    // A 401 from a request that carried no Bearer (login, refresh) is not a stale token.
    const hadBearerToken = request.headers.has("Authorization");

    if (response.status !== 401 || !hadBearerToken) {
      if (!response.ok) {
        const data: unknown = await response
          .clone()
          .json()
          .catch(() => null);
        const error = toApiError(data, response.status);
        // The 2FA policy now covers this user (e.g. an admin just turned it on).
        if (error.code === "mfa_required" && globalThis.location?.pathname !== "/account/security") {
          globalThis.location.assign("/account/security");
        }
        throw error;
      }
      return response;
    }

    // Collapse concurrent 401s into one refresh.
    const refreshed = await refreshSession();

    if (!refreshed) {
      clearAuth();
      if (globalThis.window !== undefined) {
        globalThis.location.href = "/";
      }
      throw new ApiClientError({ title: "Sesi berakhir. Silakan masuk lagi.", status: 401 });
    }

    // Retry the original request with the new token (cookies still ride along).
    const newToken = getToken();
    const retryRequest = new Request(request, { credentials: "include" });
    if (newToken) retryRequest.headers.set("Authorization", `Bearer ${newToken}`);

    const retryResponse = await globalThis.fetch(retryRequest);
    if (!retryResponse.ok) {
      const data: unknown = await retryResponse
        .clone()
        .json()
        .catch(() => null);
      throw toApiError(data, retryResponse.status);
    }
    return retryResponse;
  },
});

/** Wrap network errors (connection refused, timeout, …) into ApiClientError. */
apiClient.use({
  onError: ({ error }) => {
    if (error instanceof ApiClientError) return error;
    return new ApiClientError({
      title: error instanceof Error ? error.message : "Network error",
      status: 0,
    });
  },
});
