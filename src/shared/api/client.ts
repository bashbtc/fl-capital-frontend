// Unknown codes from another API revision must still receive a safe UI fallback.
export interface ApiFieldIssue {
  readonly field: string;
  readonly code: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly errorCode?: string;
  readonly issues: readonly ApiFieldIssue[];
  constructor(
    status: number,
    errorCode?: string,
    issues: readonly ApiFieldIssue[] = [],
  ) {
    super('Не удалось выполнить запрос к серверу.');
    this.name = 'ApiError';
    this.status = status;
    this.errorCode = errorCode;
    this.issues = Object.freeze(
      issues.map((issue) =>
        Object.freeze({ field: issue.field, code: issue.code }),
      ),
    );
  }
}

const baseUrl = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/$/, '');

let impersonationContext: string | undefined;
export function setImpersonationContext(value: string | undefined): void {
  impersonationContext = value;
}
export function getImpersonationContext(): string | undefined {
  return impersonationContext;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    signal?: AbortSignal;
    responseType?: 'json' | 'text' | 'blob';
  } = {},
): Promise<T> {
  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    credentials: 'include',
    ...(options.signal ? { signal: options.signal } : {}),
    headers: {
      ...(options.body === undefined || options.body instanceof FormData
        ? {}
        : { 'Content-Type': 'application/json' }),
      ...(impersonationContext &&
      ![
        '/auth/me',
        '/auth/refresh',
        '/auth/sign-in',
        '/auth/sign-out',
      ].includes(path)
        ? { 'X-Impersonation-Context': impersonationContext }
        : {}),
    },
    body:
      options.body instanceof FormData
        ? options.body
        : options.body === undefined
          ? undefined
          : JSON.stringify(options.body),
  });

  if (!response.ok) {
    let errorCode: string | undefined;
    let issues: ApiFieldIssue[] = [];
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
        if (
          data &&
          typeof data === 'object' &&
          'issues' in data &&
          Array.isArray(data.issues)
        ) {
          issues = data.issues
            .filter(
              (item): item is ApiFieldIssue =>
                !!item &&
                typeof item === 'object' &&
                typeof item.field === 'string' &&
                item.field.length <= 200 &&
                typeof item.code === 'string' &&
                item.code.length <= 64,
            )
            .map(({ field, code }) => ({ field, code }));
        }
      } catch {
        // A malformed error body must not hide the HTTP status.
      }
    }
    throw new ApiError(response.status, errorCode, issues);
  }

  if (response.status === 204) return undefined as T;
  if (options.responseType === 'text') return (await response.text()) as T;
  if (options.responseType === 'blob') return (await response.blob()) as T;
  return (await response.json()) as T;
}
