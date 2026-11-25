/** RFC 9457 Problem Details — the backend's error shape. */

export interface FieldError {
  field?: string;
  code: string;
  message: string;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code?: string;
  /** Human-readable message for this specific occurrence (detail ?? title) */
  readonly userMessage: string;
  /** Field-level errors, present only for validation failures */
  readonly errors: FieldError[];

  constructor(raw: {
    title: string;
    status: number;
    code?: string;
    detail?: string;
    errors?: FieldError[];
  }) {
    const userMessage = raw.detail ?? raw.title;
    super(userMessage);
    this.name = "ApiClientError";
    this.status = raw.status;
    this.code = raw.code;
    this.userMessage = userMessage;
    this.errors = raw.errors ?? [];
  }
}

/** User-facing message for a failed response whose body carried nothing usable. */
export function bodylessMessage(status: number): string {
  if (status === 0 || status === 502 || status === 503 || status === 504) {
    return "Server tidak dapat dihubungi. Coba lagi sebentar lagi.";
  }
  return `Permintaan gagal (kode ${status}).`;
}
