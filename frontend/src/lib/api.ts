/** API module exports. */

import createQueryClient from "openapi-react-query";

import { apiClient } from "@/lib/api-client";

export const $api = createQueryClient(apiClient);

// Re-export the raw client (for non-React usage, e.g. auth actions).
export { apiClient } from "@/lib/api-client";

export type { paths } from "@/lib/api-types";
