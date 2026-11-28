import { $api } from "@/lib/api";

/** The current user's avatar URL (served by `GET /api/internal/me/avatar/{key}`), if any. */
export function useAvatarUrl(): string | undefined {
  const profile = $api.useQuery("get", "/api/internal/me/profile");
  return profile.data?.avatarUrl ?? undefined;
}
