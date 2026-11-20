import { adminSession, clearAdmin, clearSession, session, sessionExpired, setTokens } from '../lib/session.ts';

export class ApiError extends Error {
  status: number; code: string;
  constructor(status: number, code: string, detail: string) { super(detail); this.status = status; this.code = code; }
}

const BASE = `${import.meta.env.VITE_API_URL ?? ''}/v1`;
let refreshing: Promise<boolean> | null = null;

async function raw(method: string, path: string, body: unknown, key?: string): Promise<Response> {
  try {
    return await fetch(BASE + path, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...((path.startsWith('/admin') ? adminSession.token : session.accessToken) ? { authorization: `Bearer ${path.startsWith('/admin') ? adminSession.token : session.accessToken}` } : {}),
        ...(key ? { 'idempotency-key': key } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'offline', 'No connection to the server');
  }
}

/** Single-flight refresh so a burst of 401s triggers one rotation, not many (rotation reuse = revoked session). */
function refresh(): Promise<boolean> {
  refreshing ??= (async () => {
    if (!session.refreshToken) return false;
    const res = await raw('POST', '/auth/refresh', { refreshToken: session.refreshToken });
    if (!res.ok) return false;
    setTokens(await res.json());
    return true;
  })().finally(() => { refreshing = null; });
  return refreshing;
}

export async function api<T = unknown>(method: string, path: string, opts: { body?: unknown; key?: string } = {}): Promise<T> {
  let res = await raw(method, path, opts.body, opts.key);
  if (res.status === 401 && path.startsWith('/admin') && path !== '/admin/login') { clearAdmin(); throw new ApiError(401, 'session_expired', 'Admin session expired'); }
  if (res.status === 401 && session.refreshToken && !path.startsWith('/auth/')) {
    if (await refresh()) res = await raw(method, path, opts.body, opts.key);
    else { clearSession(); sessionExpired.value = true; throw new ApiError(401, 'session_expired', 'Session expired'); }
  }
  const type = res.headers.get('content-type') ?? '';
  const data = res.status === 204 ? null : type.includes('json') ? await res.json() : await res.text();
  if (!res.ok) throw new ApiError(res.status, data?.code ?? 'error', data?.detail ?? res.statusText);
  return data as T;
}

export const get = <T>(path: string) => api<T>('GET', path);
