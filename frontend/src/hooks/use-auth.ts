import { getToken, getUser } from "@/lib/token";

/** useAuth — lightweight auth state derived from the client token store. */
export function useAuth() {
  const user = getUser();
  const isAuthenticated = !!getToken() && !!user;

  return {
    user,
    isAuthenticated,
  };
}
