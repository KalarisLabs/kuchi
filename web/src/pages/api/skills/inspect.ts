import type { APIRoute } from 'astro';
import { inspectGithubSkill } from '../../../lib/skill-directory-inspect.mjs';

export const prerender = false;
const cache = new Map<string, { expires: number; value: unknown }>();
const attempts = new Map<string, { expires: number; count: number }>();
const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });

export const POST: APIRoute = async ({ request, url }) => {
  if (request.headers.get('origin') && request.headers.get('origin') !== url.origin) return json({ error: 'Use the skill inspector from Kuchi.' }, 403);
  if (!request.headers.get('content-type')?.includes('application/json')) return json({ error: 'Send a JSON request.' }, 415);
  const now = Date.now();
  for (const [key, value] of attempts) if (value.expires < now) attempts.delete(key);
  for (const [key, value] of cache) if (value.expires < now) cache.delete(key);
  const client = request.headers.get('cf-connecting-ip') ?? 'local';
  const attempt = attempts.get(client) ?? { count: 0, expires: now + 60000 };
  attempt.count++;
  if (attempts.size > 1000 || attempt.count > 12) return json({ error: 'Wait a minute before inspecting another skill.' }, 429);
  attempts.set(client, attempt);
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    reader = request.body?.getReader();
    if (!reader) return json({ error: 'Provide a GitHub URL.' }, 400);
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 4096) return json({ error: 'The request is too large.' }, 413);
      chunks.push(value);
    }
    const body = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
    const input = JSON.parse(new TextDecoder().decode(body));
    if (typeof input.url !== 'string' || (input.path !== undefined && typeof input.path !== 'string')) return json({ error: 'Provide a GitHub URL and an optional skill path.' }, 400);
    const key = JSON.stringify([input.url, input.path ?? null]);
    const held = cache.get(key);
    if (held) return json(held.value);
    const value = await inspectGithubSkill(input.url, input.path ?? null);
    if (cache.size >= 100) cache.delete(cache.keys().next().value!);
    cache.set(key, { value, expires: now + 10 * 60000 });
    return json(value);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'The GitHub skill could not be inspected.' }, 400);
  } finally { await reader?.cancel().catch(() => {}); }
};
