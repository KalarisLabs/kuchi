import type { APIRoute } from 'astro';
import { components, componentSummary, sourceOf, licenseOf, frameworkOf } from '../../lib/components-catalog';
export const prerender = false;

export const GET: APIRoute = ({url}) => {
  const value = (name: string) => (url.searchParams.get(name) ?? '').slice(0, 180).toLowerCase().trim();
  const query = value('q');
  const source = value('source');
  const category = value('category');
  const license = value('license');
  const framework = value('framework');
  const editor = value('editor');
  const names = url.searchParams.get('names');
  const allowedNames = names === null ? null : new Set(names.slice(0, 32000).split(',').slice(0, 1000));
  const offset = Math.max(0, Math.min(10000, Number(value('offset')) || 0));
  const limit = Math.max(1, Math.min(100, Number(value('limit')) || 24));
  const found = components.filter(item =>
    (!allowedNames || allowedNames.has(item.name)) &&
    (!query || `${item.name} ${item.title} ${item.description} ${item.category}`.toLowerCase().includes(query)) &&
    (!source || sourceOf(item) === source) && (!category || item.category === category) &&
    (!license || licenseOf(item).toLowerCase() === license) && (!framework || frameworkOf(item) === framework) &&
    (editor !== 'true' || Boolean(item.editorCompatible)),
  );
  return new Response(JSON.stringify({items:found.slice(offset,offset+limit).map(componentSummary),total:found.length,offset,limit}), {
    headers: {'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=300, stale-while-revalidate=3600','X-Content-Type-Options':'nosniff'},
  });
};
