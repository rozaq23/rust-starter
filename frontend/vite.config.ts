import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { tanstackRouter } from "@tanstack/router-plugin/vite";

export default defineConfig(({ mode }) => {
	// The backend reads its port from `PORT` (config/development.yaml), so the proxy reads it too.
	const env = loadEnv(mode, "..", "");
	const backend = `http://localhost:${env.PORT || "5150"}`;

	return {
		plugins: [
			// Must come before '@vitejs/plugin-react'.
			tanstackRouter({
				target: "react",
				autoCodeSplitting: true,
			}),
			react(),
			tailwindcss(),
		],
		resolve: {
			alias: {
				"@": path.resolve(import.meta.dirname, "./src"),
			},
		},
		build: { outDir: "dist" },
		server: {
			port: 5173,
			// Never drift to 5174 when 5173 is taken: fail loudly instead of hiding a second Vite.
			strictPort: true,
			// Same origin in dev: `/api` and `/files` go to Loco, so the refresh cookie works as in
			// production.
			proxy: { "/api": backend, "/files": backend },
		},
	};
});
