import { ApiClientError } from "./api-error";

/**
 * Statuses a repeat cannot improve.
 *
 * Why 502 sits here: docs/code-notes/shipping-kiriminaja.md#client-retry
 */
const NEVER_RETRY = new Set([
  // The client's single-flight refresh owns 401; 403 is final.
  401, 403,
  // Repeating is precisely what earned the rate limit.
  429,
  // A provider refusal answers the same every time.
  422,
  // A provider outage the API already retried and backed off on.
  502, 503, 504,
]);

/** The shared retry policy for every query; mutations are never retried at all. */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiClientError && NEVER_RETRY.has(error.status)) return false;
  return failureCount < 2;
}
