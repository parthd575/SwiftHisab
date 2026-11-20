// Cloudflare Pages Function: forwards /v1/* to the API origin, so the browser stays same-origin
// (no CORS, no frontend config). Set API_ORIGIN with `wrangler pages secret put API_ORIGIN`.
interface Env { API_ORIGIN?: string }

export const onRequest = async ({ request, env }: { request: Request; env: Env }): Promise<Response> => {
  if (!env.API_ORIGIN) return new Response('API_ORIGIN is not configured', { status: 503 });
  const url = new URL(request.url);
  const target = new URL(url.pathname + url.search, env.API_ORIGIN);
  const headers = new Headers(request.headers);
  headers.delete('host');
  const upstream = await fetch(target, { method: request.method, headers, body: request.body, redirect: 'manual' });
  return new Response(upstream.body, upstream);
};
