import { toast } from "sonner";

import { logout } from "@/lib/auth";

/** Shared logout behaviour: call the auth `logout()`, toast, then hard-redirect to `/`. */
export function useLogout() {
  return async () => {
    try {
      await logout();
      toast.success("Berhasil logout");
      window.location.href = "/";
    } catch {
      toast.error("Gagal logout");
    }
  };
}
