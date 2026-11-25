import { $api } from "@/lib/api";

/** The current user's avatar URL (served by `GET /api/me/avatar/{key}`), if any. */
export function useAvatarUrl(): string | undefined {
  const profile = $api.useQuery("get", "/api/me/profile");
  return profile.data?.avatarUrl ?? undefined;
}
