import { codeForStatus, errorMessage } from '../../shared/errors';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string;
  readonly requestId?: string;

  constructor(status: number, code: string, detail = '', requestId?: string) {
    super(errorMessage(code, detail));
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.detail = detail;
    this.requestId = requestId;
  }
}

export interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  signal?: AbortSignal;
  timeoutMs?: number;
}

type TokenRefresher = () => Promise<string | null>;
let tokenRefresher: TokenRefresher | null = null;

/** Registered by AuthProvider so a 401 can refresh the short-lived JWT once. */
export function setTokenRefresher(refresher: TokenRefresher | null): void {
  tokenRefresher = refresher;
}

function baseUrl(): string {
  return (import.meta.env.VITE_API_BASE as string | undefined) ?? '';
}

interface ErrorPayload {
  error?: { code?: string; message?: string; requestId?: string };
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApiError(response.status, 'invalid_response', text.slice(0, 200), response.headers.get('x-request-id') ?? undefined);
  }
}

async function request(path: string, options: ApiOptions, timeoutMs: number): Promise<{ response: Response; payload: unknown }> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = timeoutMs > 0
    ? setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs)
    : null;
  const abort = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  else options.signal?.addEventListener('abort', abort, { once: true });

  try {
    const headers: Record<string, string> = { accept: 'application/json' };
    if (options.body !== undefined) headers['content-type'] = 'application/json';
    if (options.token) headers.authorization = `Bearer ${options.token}`;
    let response: Response;
    try {
      response = await fetch(`${baseUrl()}${path}`, {
        method: options.method ?? 'GET',
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal,
      });
    } catch {
      if (options.signal?.aborted) throw new ApiError(0, 'request_aborted');
      if (timedOut) throw new ApiError(0, 'request_timeout');
      throw new ApiError(0, 'network_unavailable');
    }
    return { response, payload: await readJson(response) };
  } finally {
    if (timer) clearTimeout(timer);
    options.signal?.removeEventListener('abort', abort);
  }
}

function errorFrom(response: Response, payload: unknown): ApiError {
  const body = payload && typeof payload === 'object' ? (payload as ErrorPayload) : null;
  const code = body?.error?.code || codeForStatus(response.status);
  return new ApiError(
    response.status,
    code,
    body?.error?.message ?? response.statusText,
    body?.error?.requestId ?? response.headers.get('x-request-id') ?? undefined,
  );
}

export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 20_000;
  const first = await request(path, options, timeoutMs);
  if (first.response.status === 401 && options.token && tokenRefresher) {
    const refreshed = await tokenRefresher();
    if (refreshed && refreshed !== options.token) {
      const retry = await request(path, { ...options, token: refreshed }, timeoutMs);
      if (!retry.response.ok) throw errorFrom(retry.response, retry.payload);
      return retry.payload as T;
    }
  }
  if (!first.response.ok) throw errorFrom(first.response, first.payload);
  return first.payload as T;
}

export async function uploadFile(token: string, orgId: string, file: File): Promise<{ key: string; url: string }> {
  const response = await fetch(`${baseUrl()}/api/orgs/${orgId}/uploads`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': file.type },
    body: file,
  }).catch(() => {
    throw new ApiError(0, 'network_unavailable');
  });
  const payload = await readJson(response).catch((error) => {
    if (error instanceof ApiError) throw error;
    throw new ApiError(response.status, 'invalid_response');
  });
  if (!response.ok) throw errorFrom(response, payload);
  return payload as { key: string; url: string };
}

export async function downloadFile(token: string, orgId: string, key: string): Promise<{ blob: Blob; filename: string }> {
  const response = await fetch(`${baseUrl()}/api/orgs/${orgId}/files?key=${encodeURIComponent(key)}`, {
    headers: { authorization: `Bearer ${token}` },
  }).catch(() => {
    throw new ApiError(0, 'network_unavailable');
  });
  if (!response.ok) {
    const payload = await readJson(response).catch(() => null);
    throw errorFrom(response, payload);
  }
  const disposition = response.headers.get('content-disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/);
  return { blob: await response.blob(), filename: match?.[1] ?? key.split('/').pop() ?? 'file' };
}
