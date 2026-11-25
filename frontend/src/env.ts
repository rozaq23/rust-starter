import { z } from "zod";

const envSchema = z.object({
// Base URL of apps/api.
    VITE_SERVER_URL: z.string().url().optional(),
    VITE_DEVELOPER_EMAIL: z.string().email().optional(),
// Cloudflare Turnstile public site key.
    VITE_TURNSTILE_SITE_KEY: z.string().optional(),
});

const parsed = envSchema.safeParse({
    VITE_SERVER_URL: import.meta.env.VITE_SERVER_URL,
    VITE_DEVELOPER_EMAIL: import.meta.env.VITE_DEVELOPER_EMAIL,
    VITE_TURNSTILE_SITE_KEY: import.meta.env.VITE_TURNSTILE_SITE_KEY,
});

if (!parsed.success) {
    console.error("❌ Validasi Environment Client Gagal:", parsed.error.flatten().fieldErrors);
}

export const env = parsed.data ?? {
    VITE_SERVER_URL: undefined,
    VITE_DEVELOPER_EMAIL: undefined,
    VITE_TURNSTILE_SITE_KEY: undefined,
};
