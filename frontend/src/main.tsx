import { StrictMode } from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
// Generated route tree
import { routeTree } from "./routeTree.gen";
import { DefaultNotFound, DefaultError } from "./components/error-pages";
import { shouldRetryQuery } from "./lib/query-retry";
import { bootstrapAuth } from "./lib/auth";
import "./index.css";

// After a deploy, old chunk hashes 404: reload once to fetch the new build.
window.addEventListener("vite:preloadError", (event) => {
	const last = Number(sessionStorage.getItem("preload-reload-at") ?? 0);
	if (Date.now() - last < 10_000) return;
	event.preventDefault();
	sessionStorage.setItem("preload-reload-at", String(Date.now()));
	window.location.reload();
});

const queryClient: QueryClient = new QueryClient({
	defaultOptions: {
		queries: {
			staleTime: 0,
			refetchOnMount: "always",
			refetchOnWindowFocus: false,
			retry: shouldRetryQuery,
		},
	},
});

// Create a new router instance.
const router = createRouter({
	routeTree,
	context: { queryClient },
	defaultNotFoundComponent: DefaultNotFound,
	defaultErrorComponent: DefaultError,
});

// Register the router instance for type safety
declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}

const rootElement = document.querySelector("#root");

if (!rootElement) {
	throw new Error(
		"Root element not found. Check if it's in your index.html or if the id is correct.",
	);
}

// Silent bootstrap refresh first: the access token lives in memory and a reload wipes it.
await bootstrapAuth();

if (!rootElement.innerHTML) {
	const root = ReactDOM.createRoot(rootElement);
	root.render(
		<StrictMode>
			<QueryClientProvider client={queryClient}>
				<RouterProvider router={router} />
			</QueryClientProvider>
		</StrictMode>,
	);
}
