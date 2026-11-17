/** An error response from the Ripple API, carrying its status and user-facing message. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let handleUnauthorized: () => void = () => {};

/** Called when a non-auth API request comes back 401, i.e. the session ended. */
export function onUnauthorized(handler: () => void): void {
  handleUnauthorized = handler;
}

/** Call the API at `/api${path}` and return its JSON body, throwing ApiError on a non-2xx response. */
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method: init.method ?? "GET",
    headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

  if (!response.ok) {
    // Auth endpoints answer 401 as part of normal flow (wrong password, not signed in yet).
    if (response.status === 401 && !path.startsWith("/auth/")) handleUnauthorized();
    const body = await response.json().catch(() => null);
    throw new ApiError(response.status, body?.error ?? "Something went wrong. Please try again.");
  }

  return response.status === 204 ? (undefined as T) : response.json();
}
