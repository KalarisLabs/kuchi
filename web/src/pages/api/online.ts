import type { APIRoute } from 'astro';
export const prerender = false;

// Approximate activity per Worker isolate. Page IDs expire without persistent storage.
const active = new Map<string, number>();
export const POST: APIRoute = async ({request, url}) => {
  if (request.headers.get('origin') !== url.origin) return new Response(null, {status:403});
  if (request.headers.get('content-length') !== '36') return new Response(null, {status:400});
  const id = await request.text();
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) return new Response(null, {status:400});
  const now = Date.now();
  for (const [key, expires] of active) {
    if (expires > now) break;
    active.delete(key);
  }
  active.delete(id);
  if (active.size >= 10000) return new Response(null, {status:503});
  active.set(id, now + 90000);
  return Response.json({online:active.size}, {headers:{'Cache-Control':'no-store'}});
};
