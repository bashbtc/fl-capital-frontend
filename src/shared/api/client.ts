export class ApiError extends Error {
  readonly status: number;
  readonly errorCode?: string;

  constructor(status: number, errorCode?: string) {
    super('API request failed');
    this.status = status;
    this.errorCode = errorCode;
  }
}

const baseUrl = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/$/, '');

export async function apiRequest<T>(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: unknown } = {},
): Promise<T> {
  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    credentials: 'include',
    headers:
      options.body === undefined
        ? undefined
        : { 'Content-Type': 'application/json' },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  if (!response.ok) {
    let errorCode: string | undefined;
    if (response.headers.get('content-type')?.includes('application/json')) {
      try {
        const data: unknown = await response.json();
        if (
          data &&
          typeof data === 'object' &&
          'errorCode' in data &&
          typeof data.errorCode === 'string'
        ) {
          errorCode = data.errorCode;
        }
      } catch {
        // A malformed error body must not hide the HTTP status.
      }
    }
    throw new ApiError(response.status, errorCode);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
