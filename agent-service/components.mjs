// The copy-paste video components on the website's /components page, read at
// runtime from the shadcn registry the site publishes: /r/registry.json lists
// every component and /r/<name>.json carries one with its source inlined. A
// component added to the site shows up here on the site's next deploy, with no
// change to this Worker.
import {readBounded, cachedLoader, SITE_URL} from './catalog.mjs';

export const REGISTRY_URL = `${SITE_URL}/r/registry.json`;
export const COMPONENTS_PAGE = `${SITE_URL}/components`;
export const registryUrl = name => `${SITE_URL}/r/${name}.json`;
// The same command the components page shows.
export const installCommand = name => `npx shadcn@latest add ${registryUrl(name)}`;
// Shared code other components build on. The CLI installs it with them.
export const LIBRARY = 'library';
const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
const LIMITS = {index:16 * 1024 * 1024, item:4 * 1024 * 1024};
const MAX_ITEMS = 10000;

const strings = value => Array.isArray(value) ? value.filter(v => typeof v === 'string') : [];
// Registry dependencies are listed as full /r/<name>.json URLs; agents get names.
const depName = dep => String(dep).match(/\/r\/([a-z0-9-]+)\.json$/)?.[1] ?? String(dep);

// Reads a registry file, revalidating the copy already held: the site answers
// 304 with no body when it hasn't changed, and that copy is kept as is.
// Returns {value, etag} with value null when `previous` is still current.
async function readJson(fetcher, url, limit, previous = null) {
  const headers = {'User-Agent':'KuchiMCP/1.0', Accept:'application/json'};
  if (previous?.etag) headers['If-None-Match'] = previous.etag;
  const response = await fetcher(url, {headers, cache:'no-store', signal:AbortSignal.timeout(12000)});
  if (response.status === 304 && previous) { await response.body?.cancel().catch(() => {}); return {value:null, etag:previous.etag}; }
  return {value:JSON.parse(await readBounded(response, limit)), etag:response.headers.get('etag')};
}

export async function loadIndex(fetcher = fetch, previous = null) {
  const {value:registry, etag} = await readJson(fetcher, REGISTRY_URL, LIMITS.index, previous);
  if (!registry) return previous;
  const items = registry?.items;
  if (!Array.isArray(items) || !items.length || items.length > MAX_ITEMS) throw new Error('Published component registry schema unavailable');
  if (items.some(i => !NAME.test(i?.name ?? '') || typeof i.title !== 'string' || typeof i.description !== 'string')) throw new Error('Published component registry is invalid');
  return {
    components:items.map(i => ({
      name:i.name, title:i.title, description:i.description,
      category:strings(i.categories)[0] ?? null,
      source:i.meta?.source ?? i.source ?? 'kuchi', source_repo:i.meta?.sourceRepo ?? i.sourceRepo ?? null,
      source_revision:i.meta?.sourceRevision ?? i.sourceRevision ?? null, license:i.meta?.license ?? i.license ?? 'MIT',
      framework:i.meta?.framework ?? i.framework ?? 'remotion', editor_compatible:(i.meta?.editorCompatible ?? i.editorCompatible) === true,
      preview_poster:i.meta?.previewPoster ?? i.previewPoster ?? null, preview_video:i.meta?.previewVideo ?? i.previewVideo ?? null,
      dependencies:strings(i.dependencies),
      registry_dependencies:strings(i.registryDependencies).map(depName),
      files:(Array.isArray(i.files) ? i.files : []).map(f => f?.target ?? f?.path).filter(p => typeof p === 'string')
    })),
    etag, fetchedAt:new Date().toISOString()
  };
}

export async function loadItem(name, fetcher = fetch, previous = null) {
  const {value:item, etag} = await readJson(fetcher, registryUrl(name), LIMITS.item, previous);
  if (!item) return previous;
  if (item?.name !== name || !Array.isArray(item.files) || item.files.some(f => typeof f?.content !== 'string' || typeof (f.target ?? f.path) !== 'string'))
    throw new Error('Published component is invalid');
  return {
    docs:typeof item.docs === 'string' ? item.docs : null,
    dev_dependencies:strings(item.devDependencies),
    files:item.files.map(f => ({path:f.target ?? f.path, type:f.type ?? null, content:f.content})),
    etag
  };
}

// The index and each component are cached with the catalog's policy: fresh for
// a minute, then served while a background revalidation runs. Revalidating an
// unchanged file costs a 304 with no body. Only names in the index are ever
// fetched, so the cache stays bounded. `options` carries the request's waitUntil.
export function componentRegistry({fetcher = (...args) => fetch(...args), now = Date.now} = {}) {
  const index = cachedLoader(previous => loadIndex(fetcher, previous), now);
  const items = new Map();
  const inFlight = new Map();
  const byteBudget = 8 * 1024 * 1024;
  function trim() {
    let bytes = [...items.values()].reduce((sum,entry)=>sum+entry.bytes,0);
    for (const [name,entry] of items) {
      if (items.size <= 12 && bytes <= byteBudget) break;
      items.delete(name);
      bytes -= entry.bytes;
    }
  }
  return {
    index,
    item:(name, options) => {
      if (inFlight.has(name)) return inFlight.get(name);
      let entry = items.get(name);
      if (entry) items.delete(name);
      else entry = {load:cachedLoader(previous => loadItem(name, fetcher, previous), now),bytes:0};
      items.set(name,entry);
      trim();
      const operation = Promise.resolve().then(()=>entry.load(options)).then(result=>{
        entry.bytes = 2 * ((result.docs?.length ?? 0) + result.files.reduce((sum,file)=>sum+file.content.length,0));
        trim();
        return result;
      }).finally(()=>inFlight.delete(name));
      inFlight.set(name,operation);
      return operation;
    },
  };
}

const words = text => String(text ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

// The agent-facing shape of one component in a listing.
export function componentRecord(c) {
  return {
    name:c.name, title:c.title, description:c.description, category:c.category,
    registry_url:registryUrl(c.name), install:installCommand(c.name),
    source:c.source ?? 'kuchi', source_repo:c.source_repo ?? null,
    source_revision:c.source_revision ?? null, license:c.license ?? 'MIT',
    framework:c.framework ?? 'remotion', editor_compatible:c.editor_compatible === true,
    preview_poster:c.preview_poster ?? null, preview_video:c.preview_video ?? null,
    dependencies:c.dependencies, registry_dependencies:c.registry_dependencies, files:c.files,
    page_url:c.category === LIBRARY ? COMPONENTS_PAGE : `${COMPONENTS_PAGE}#cmp-${c.name}`
  };
}

export function categories(index) {
  const counts = index.components.reduce((n, c) => (c.category && (n[c.category] = (n[c.category] ?? 0) + 1), n), {});
  return Object.entries(counts).map(([value, components]) => ({value, components})).sort((a, b) => b.components - a.components || a.value.localeCompare(b.value));
}

// Keywords rank by where they match (name and title count most); a category
// filters. Shared library code is left out unless asked for by category.
export function listComponents(index, args = {}) {
  const tokens = words(args.query);
  const category = args.category?.trim().toLowerCase();
  const rows = index.components
    .filter(c => category ? c.category === category : c.category !== LIBRARY)
    .filter(c => !args.source || c.source === args.source)
    .filter(c => !args.license || (c.license ?? 'MIT') === args.license)
    .filter(c => !args.framework || (c.framework ?? 'remotion') === args.framework)
    .filter(c => args.editor_compatible === undefined || (c.editor_compatible === true) === args.editor_compatible)
    .map((c, order) => {
      const head = new Set(words(`${c.name} ${c.title}`));
      const body = `${c.description} ${c.category ?? ''} ${c.dependencies.join(' ')}`.toLowerCase();
      const score = tokens.reduce((n, t) => n + ([...head].some(w => w.startsWith(t)) ? 3 : body.includes(t) ? 1 : 0), 0);
      return {c, score, order};
    })
    .filter(r => !tokens.length || r.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order);
  const offset = args.offset ?? 0;
  const limit = args.limit ?? 20;
  const components = rows.slice(offset, offset + limit).map(r => componentRecord(r.c));
  const next = offset + components.length;
  return {total:rows.length, count:components.length, offset, components, has_more:rows.length > next,
    ...(rows.length > next ? {next_offset:next} : {}), categories:categories(index), registry_url:REGISTRY_URL, page_url:COMPONENTS_PAGE};
}

// Accepts a name ("text-reveal"), its registry URL or a components-page link.
export function findComponent(index, reference) {
  const ref = String(reference).trim().toLowerCase().replace(/[?].*$/, '').replace(/\/$/, '');
  const name = ref.match(/\/r\/([a-z0-9-]+)\.json$/)?.[1] ?? ref.match(/#cmp-([a-z0-9-]+)$/)?.[1] ?? ref.match(/\/components\/([a-z0-9-]+)$/)?.[1] ?? ref;
  return index.components.find(c => c.name === name) ?? null;
}

// Ready-made components that rebuild each kind of shot, best fit first. The
// plan names these per shot, filtered to what the live registry holds, so an
// agent starts from Kuchi's library instead of writing a shot from scratch.
// A test keeps every name in the published registry.
export const SHOT_COMPONENTS = {
  title_card:['text-reveal', 'soft-blur-in', 'focus-blur-resolve', 'centered-word-build', 'full-bleed-type'],
  kinetic_type:['word-flip', 'text-swap', 'punch-lines', 'kinetic-morph-text', 'zoom-words', 'word-stream'],
  logo:['logo-assemble', 'logo-construct', 'logo-drift', 'logo-flicker', 'block-wordmark'],
  ui_screen:['screenshot-tour', 'screen-recording', 'capture-reveal', 'cursor-track'],
  ui_closeup:['click-type', 'button-press', 'cursor', 'ui-callout', 'menu-pick', 'toggle-on'],
  device:['laptop-frame', 'phone-frame', 'phone-stack', 'device-morph', 'phone-scroll'],
  chart:['animated-bar-chart', 'animated-line-chart', 'growth-line', 'rolling-number', 'chart-morph'],
  character:['logo-drift', 'paper-sticker'],
  product_render:['polaroid', 'orbit-gallery', 'card-fan'],
  live_action:['reel-collage', 'grid-montage', 'reel'],
  collage:['grid-montage', 'reel-collage', 'moodboard-reveal', 'card-fan', 'orbit-gallery'],
  abstract:['orb-swarm', 'dot-bloom', 'border-beam', 'pulsing-border'],
  end_card:['url-bar-cta', 'cut-lockup', 'gather-lockup', 'bloom-lockup'],
  blank:[]
};
// Reference styles that point to more specific components for product-UI shots.
export const STYLE_COMPONENTS = {
  'Terminal':['terminal-simulator', 'terminal-session', 'claude-code'],
  'Cursor demo':['cursor', 'click-type', 'cursor-track'],
  'Charts':['animated-line-chart', 'animated-bar-chart'],
  'Data graphics':['rolling-number', 'growth-line'],
  'Device motion':['phone-frame', 'laptop-frame', 'device-morph']
};
const UI_SHOTS = new Set(['ui_screen', 'ui_closeup', 'device']);

// Up to `count` component names for one shot. `available` is the set of names
// in the live registry, or null when it couldn't be read (the list is then
// used as is: the names are kept in step with the registry by a test).
export function componentsForShot(kind, styles = [], available = null, count = 3) {
  if (!kind) return [];
  const styled = UI_SHOTS.has(kind) ? styles.flatMap(s => STYLE_COMPONENTS[s] ?? []) : [];
  return [...new Set([...styled, ...(SHOT_COMPONENTS[kind] ?? [])])].filter(n => !available || available.has(n)).slice(0, count);
}

export const USAGE = [
  'Install with the command, or copy each file to its path, which is relative to the project root the shadcn aliases point at (src/ when imports use @/).',
  'Install the npm dependencies, and every registry dependency the same way: the command does both.',
  'Read the props at the top of the main file before using it, and pass the user\'s own text, colors and assets.'
];

// One component with its source. A file longer than `limit` characters comes
// in parts split on line breaks; `part` picks one.
export function componentDetail(c, item, {file = 1, part = 1, limit}) {
  const files = item.files.map((f, i) => ({index:i + 1, path:f.path, type:f.type, characters:f.content.length}));
  const chosen = item.files[file - 1];
  const parts = chosen ? splitLines(chosen.content, limit) : [];
  return {
    ...componentRecord(c),
    dev_dependencies:item.dev_dependencies,
    usage:[...(item.docs ? [item.docs] : []), ...USAGE],
    file_count:files.length, files,
    ...(chosen ? {file:{index:file, path:chosen.path, part:Math.min(part, parts.length), parts:parts.length, content:parts[part - 1] ?? null}} : {})
  };
}

export function splitLines(content, limit) {
  if (content.length <= limit) return [content];
  const parts = [];
  let current = '';
  for (const line of content.split(/(?<=\n)/)) {
    if (current && current.length + line.length > limit) { parts.push(current); current = ''; }
    // A single line longer than the limit is cut where it must be.
    for (let rest = line; rest.length; rest = rest.slice(limit)) {
      if (rest.length > limit) { parts.push(rest.slice(0, limit)); continue; }
      current += rest; break;
    }
  }
  if (current) parts.push(current);
  return parts;
}
