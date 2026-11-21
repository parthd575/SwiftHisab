// Cloudflare Pages Function: forwards /v1/* to the API, so the browser stays same-origin (no CORS, no frontend config).
// The API's address is read from KV key `api_origin` (kept current by scripts/tunnel.sh); the API_ORIGIN secret is the fallback.
interface Env { TUNNEL?: { get(key: string, opts?: { cacheTtl?: number }): Promise<string | null> }; API_ORIGIN?: string }

export const onRequest = async ({ request, env }: { request: Request; env: Env }): Promise<Response> => {
  const origin = (await env.TUNNEL?.get('api_origin', { cacheTtl: 30 }).catch(() => null)) || env.API_ORIGIN;
  if (!origin) return new Response('The API address is not configured', { status: 503 });
  const url = new URL(request.url);
  const target = new URL(url.pathname + url.search, origin);
  const headers = new Headers(request.headers);
  headers.delete('host');
  try {
    const upstream = await fetch(target, { method: request.method, headers, body: request.body, redirect: 'manual' });
    return new Response(upstream.body, upstream);
  } catch {
    return new Response('The API is unreachable', { status: 502 });
  }
};
