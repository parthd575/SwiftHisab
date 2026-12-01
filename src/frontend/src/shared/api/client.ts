import { net } from '../offline/state.ts';
import { enqueue } from '../offline/outbox.ts';
import { canQueue } from '../offline/policy.ts';
import { adminSession, clearAdmin, clearSession, session, sessionExpired, setTokens } from '../lib/session.ts';

export class ApiError extends Error {
  status: number; code: string;
  constructor(status: number, code: string, detail: string) { super(detail); this.status = status; this.code = code; }
}

export const BASE = `${(import.meta.env.VITE_API_URL ?? 'https://swifthisab.techguidebro.in').replace(/\/+$/, '')}/v1`;
let refreshing: Promise<boolean> | null = null;

async function raw(method: string, path: string, body: unknown, key?: string): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...((path.startsWith('/admin') ? adminSession.token : session.accessToken) ? { authorization: `Bearer ${path.startsWith('/admin') ? adminSession.token : session.accessToken}` } : {}),
        ...(key ? { 'idempotency-key': key } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    net.online = false;
    throw new ApiError(0, 'offline', 'No connection to the server');
  }
  // Our own edge proxy answers 502/503/504 (plain text) when the API behind it cannot be reached: that is "offline" to the user too.
  if ([502, 503, 504].includes(res.status) && !(res.headers.get('content-type') ?? '').includes('json')) { net.online = false; throw new ApiError(0, 'offline', 'The server is unreachable'); }
  net.online = true;
  return res;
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

/** What a write returns when it was saved on this device to be sent later. */
export const QUEUED = { queued: true } as const;

/**
 * `replay` is set by the sync engine: a replayed write must never be queued again, only succeed or fail.
 * With no connection, a queueable write (see offline/policy.ts) is saved to the outbox and reported as done.
 */
export async function api<T = unknown>(method: string, path: string, opts: { body?: unknown; key?: string; replay?: boolean } = {}): Promise<T> {
  try { return await call<T>(method, path, opts); } catch (e) {
    if (e instanceof ApiError && e.status === 0 && !opts.replay && opts.key && canQueue(method, path)) {
      await enqueue({ key: opts.key, method, path, body: opts.body });
      return QUEUED as unknown as T;
    }
    throw e;
  }
}

async function call<T>(method: string, path: string, opts: { body?: unknown; key?: string }): Promise<T> {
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
