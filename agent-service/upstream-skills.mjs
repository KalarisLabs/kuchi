import {SkillsExtension, skillEntry} from '@modelcontextprotocol/server/ext/skills';
import {UPSTREAM_ENTRIES} from './upstream-skills.generated.mjs';
import {readBounded, SITE_URL} from './catalog.mjs';
import catalog from '../agent/skills/catalog.json' with {type:'json'};

export const upstreamSkills = catalog.items;
const byName = new Map(upstreamSkills.map(item => [item.name,item]));
const resources = new Map(UPSTREAM_ENTRIES.flatMap(skill => skill.resources.map(resource => [resource.uri,resource])));
const cached = new Map();
export function skillMetadata(name) { return byName.get(name); }
export async function readUpstreamSkill(name,file='SKILL.md',fetcher=fetch) {
  const item = byName.get(name);
  if (!item || !item.files.includes(file)) return null;
  const uri = 'skill://' + name + '/' + file;
  const resource = resources.get(uri);
  if (!resource) return null;
  if (cached.has(uri)) return cached.get(uri);
  const path = [name,...file.split('/')].map(encodeURIComponent).join('/');
  const response = await fetcher(SITE_URL + '/skills/content/' + path,{signal:AbortSignal.timeout(12000),redirect:'error'});
  if (!response.ok) throw new Error('Skill file unavailable.');
  const text = await readBounded(response,Math.min(resource.size + 4,1024*1024));
  const bytes = new TextEncoder().encode(text);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  const digest = 'sha256:' + [...hash].map(value => value.toString(16).padStart(2,'0')).join('');
  if (digest !== resource.digest || bytes.length !== resource.size) throw new Error('Skill revision mismatch. Deploy matching website and MCP versions.');
  if (cached.size >= 32) cached.delete(cached.keys().next().value);
  cached.set(uri,text);
  return text;
}

export async function combinedSkillCatalog(coreFiles) {
  const coreEntries = await Promise.all(Object.entries(coreFiles).map(([name,files]) => skillEntry(name,files)));
  const entries = [...coreEntries,...UPSTREAM_ENTRIES].sort((a,b)=>a.uri.localeCompare(b.uri));
  const coreContent = new Map(Object.entries(coreFiles).flatMap(([name,files]) => Object.entries(files).map(([path,text])=>['skill://'+name+'/'+path,text])));
  return new SkillsExtension({cacheHint:{ttlMs:3600000,cacheScope:'public'},source:{
    async list({cursor}) {
      const start = cursor === undefined ? 0 : Number(cursor);
      if (!Number.isSafeInteger(start) || start < 0) throw new Error('Invalid skill cursor.');
      return {skills:entries.slice(start,start+20),...(start+20<entries.length?{nextCursor:String(start+20)}:{})};
    },
    async get(uri) { return entries.find(entry=>entry.uri===uri); },
    async read(uri) {
      if (coreContent.has(uri)) return {text:coreContent.get(uri),mimeType:'text/markdown'};
      if (!resources.has(uri)) return undefined;
      const url = new URL(uri);
      const text = await readUpstreamSkill(url.hostname,decodeURIComponent(url.pathname.slice(1)));
      return text === null ? undefined : {text,mimeType:uri.endsWith('.md')?'text/markdown':'text/plain'};
    },
    async listResources() {
      // A bounded index of the core resources. The full catalog is paged by skills/list.
      return coreEntries.map(entry=>({uri:entry.uri,name:entry.frontmatter.name,title:entry.frontmatter.name,mimeType:'text/markdown'}));
    },
  }});
}
