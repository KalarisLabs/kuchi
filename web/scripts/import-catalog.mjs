// Import pinned source snapshots, retaining upstream source and install targets.
// Usage: node web/scripts/import-catalog.mjs /path/to/snapcn /path/to/remocn /path/to/openmotion
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const registry = path.join(web, 'src/registry');
const original = JSON.parse(await readFile(path.join(registry, 'manifest.json'), 'utf8')).filter(i => !i.imported);
const editorSupported = new Set(['text-reveal','text-build','text-swell','text-highlight']);
for (const item of original) item.editorCompatible = editorSupported.has(item.name);
const items = [...original];
const used = new Set(items.map(i => i.name));
const inventory = [];
const sourceInfo = [];

async function json(file) { return JSON.parse(await readFile(file, 'utf8')); }
async function exists(file) { try { await readFile(file); return true; } catch { return false; } }
async function walk(dir) {
  const files = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) files.push(...await walk(p)); else files.push(p);
  }
  return files;
}
const title = s => s.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

async function registrySource(id, repo, folder, artifactFolder, indexFiles) {
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], {cwd:folder, encoding:'utf8'}).trim();
  const license = await readFile(path.join(folder, 'LICENSE'), 'utf8');
  const docs = new Map();
  const documentation = path.join(folder, 'content/docs');
  for (const file of await walk(documentation)) {
    if (!file.endsWith('.mdx')) continue;
    const text = await readFile(file,'utf8');
    const component = text.match(/^component:\s*['"]?([a-z0-9-]+)/m)?.[1] || path.basename(file,'.mdx');
    const group = path.relative(documentation,file).split(path.sep)[0];
    const aliases = {typography:'text',text:'text',captions:'captions',logos:'logos',transitions:'transitions',backgrounds:'backgrounds',effects:'effects',shaders:'backgrounds',screens:'screens',devices:'screens',cursor:'cursor',cursors:'cursor','ai-input':'ai-input','ai-chat':'ai-chat',scenes:'scenes',ui:'ui',icons:'icons',templates:'templates',social:'social',code:'code',cards:'cards',camera:'effects',physics:'effects'};
    docs.set(component,{category:aliases[group] || 'scenes', path:path.relative(folder,file)});
  }
  const upstream = new Map();
  for (const index of indexFiles) {
    for (const item of (await json(path.join(folder, index))).items ?? []) upstream.set(item.name, item);
  }
  const mapping = new Map([...upstream].map(([name]) => [name, used.has(name) ? `${id}-${name}` : name]));
  for (const name of mapping.values()) used.add(name);
  const source = {id, repository:repo, revision, license:'MIT', imported:0, excluded:0};
  sourceInfo.push(source);
  for (const [name, listed] of upstream) {
    const artifact = path.join(folder, artifactFolder, `${name}.json`);
    if (!(await exists(artifact)) || listed.meta?.access === 'pro') {
      inventory.push({source:id, name, status:'excluded', reason:'No redistributable public source artifact'});
      source.excluded++;
      continue;
    }
    const entry = await json(artifact);
    if (entry.meta?.access === 'pro' || !(entry.files?.length) || entry.files.some(f => typeof f.content !== 'string')) {
      inventory.push({source:id, name, status:'excluded', reason:'Pro-only or missing public source'});
      source.excluded++;
      continue;
    }
    const files = [];
    for (let index=0; index<entry.files.length; index++) {
      const f = entry.files[index];
      const target = f.target || f.path;
      if (!target || path.isAbsolute(target) || target.split('/').includes('..')) throw new Error(`Unsafe target ${name}`);
      const vendored = `files/upstream/${id}/${target}`;
      await mkdir(path.dirname(path.join(registry, vendored)), {recursive:true});
      await writeFile(path.join(registry, vendored), f.content);
      files.push({vendored, target, type:f.type || 'registry:file'});
    }
    const main = files.findIndex(file => file.target.endsWith(`/${name}/index.tsx`));
    if (main > 0) files.unshift(...files.splice(main, 1));
    const licensePath = `files/upstream/${id}/LICENSE`;
    await mkdir(path.dirname(path.join(registry, licensePath)), {recursive:true});
    await writeFile(path.join(registry, licensePath), license);
    files.push({vendored:licensePath,target:`licenses/kuchi-${id}-LICENSE.txt`,type:'registry:file'});
    const firstPath = entry.files[0].path || '';
    let category = docs.get(name)?.category || 'scenes';
    if (entry.type === 'registry:lib' || /(?:-ui|-icons)\//.test(firstPath) && !name.startsWith('icon-')) category='library';
    if (name.startsWith('icon-')) category='icons';
    if (/templates/.test(firstPath)) category='templates';
    const deps = (entry.registryDependencies || []).map(dep => {
      const dependencyName = dep.startsWith('@') ? dep.split('/').at(-1) : dep.match(/\/([^/]+)\.json(?:\?.*)?$/)?.[1] || dep;
      return mapping.get(dependencyName) || dep;
    });
    const item = {
      name:mapping.get(name), type:entry.type || listed.type || 'registry:component', title:entry.title || title(name),
      description:entry.description || listed.description || `${title(name)} from ${repo}.`, category,
      dependencies:entry.dependencies || [], devDependencies:entry.devDependencies || [], registryDependencies:deps, files,
      imported:true, source:id, sourceRepo:repo, sourceRevision:revision, sourcePath:firstPath, upstreamName:name,
      upstreamUrl:`https://github.com/${repo}/tree/${revision}/${firstPath}`, license:'MIT', framework:'remotion', editorCompatible:false,
      ...(entry.cssVars ? {cssVars:entry.cssVars} : {}), ...(entry.css ? {css:entry.css} : {}),
    };
    if (id === 'snapcn') {
      const demo = await json(path.join(folder, 'lib/demo-manifest.json'));
      if (demo[name]) {
        item.previewPoster = `https://media.snapcn.dev/demos/posters/${name}.webp?v=${demo[name]}`;
        item.previewVideo = `https://media.snapcn.dev/demos/${name}.mp4?v=${demo[name]}`;
      }
    }
    items.push(item);
    inventory.push({source:id,name,localName:item.name,status:'imported',files:files.length});
    source.imported++;
  }
}

const [snapcn, remocn, openmotion] = process.argv.slice(2);
if (!snapcn || !remocn || !openmotion) throw new Error('Pass paths to the three checked-out upstream source snapshots');
await registrySource('snapcn','shadcn-labs/snapcn',snapcn,'public/r',['registry/snap-cn/registry.json','registry/snap-cn-ui/registry.json','public/r/registry.json']);
await registrySource('remocn','Remocn/remocn',remocn,'registry-artifacts',['registry/remocn/registry.json','registry/remocn-ui/registry.json','registry/remocn-icons/registry.json','registry/remocn-templates/registry.json']);

// OpenMotion's packaged registry has a separate, Apache-covered schema and sources.
// Import through its own adapter below.
const openmotionRevision = execFileSync('git',['rev-parse','HEAD'],{cwd:openmotion,encoding:'utf8'}).trim();
const openRoot = path.join(openmotion, 'library/components/registry');
if (!(await exists(path.join(openRoot,'LICENSE')))) throw new Error('OpenMotion registry license is missing');

const hyperframes = process.env.HYPERFRAMES_SOURCE || '/private/tmp/kuchi-upstream-hyperframes';
const catalog = await json(path.join(openRoot,'catalog.json'));
const actualRevision = execFileSync('git',['rev-parse','HEAD'],{cwd:hyperframes,encoding:'utf8'}).trim();
if (actualRevision !== catalog.revision) throw new Error('HyperFrames source revision does not match OpenMotion');
const openSource = {id:'openmotion',repository:'nexu-io/openmotion',revision:openmotionRevision,registryRevision:catalog.revision,license:'Apache-2.0',imported:0,excluded:0};
sourceInfo.push(openSource);
const textExtensions = new Set(['.html','.md','.js','.ts','.css','.json','.svg','.txt','.glsl','.frag','.vert']);
for (const entry of catalog.items) {
  const name = used.has(entry.name) ? `openmotion-${entry.name}` : entry.name;
  const files = [];
  let reason = '';
  for (const f of entry.files ?? []) {
    if (!textExtensions.has(path.extname(f.path))) { reason = 'Requires bundled media or font assets with separate rights; source-only catalog import'; break; }
    const roots = ['blocks','components'].map(dir=>path.join(hyperframes,'registry',dir,entry.name));
    let local = null;
    for (const folder of roots) if (await exists(path.join(folder,f.path))) { local = path.join(folder,f.path); break; }
    // Prefer OpenMotion's maintained adaptation when one is present.
    const adapted = path.join(openRoot,'blocks',f.path);
    if (await exists(adapted)) local = adapted;
    if (!local) { reason = 'Declared source file missing from pinned registry'; break; }
    const target = f.target || f.path;
    if (path.isAbsolute(target) || target.split('/').includes('..')) throw new Error(`Unsafe OpenMotion target ${entry.name}`);
    const vendored = `files/upstream/openmotion/${entry.name}/${f.path}`;
    files.push({vendored,target,type:'registry:file',local});
  }
  if (reason || !files.length) {
    inventory.push({source:'openmotion',name:entry.name,status:'excluded',reason:reason || 'No source files'});
    openSource.excluded++;
    continue;
  }
  for (const f of files) {
    await mkdir(path.dirname(path.join(registry,f.vendored)),{recursive:true});
    await writeFile(path.join(registry,f.vendored), await readFile(f.local));
    delete f.local;
  }
  const vendoredLicense = 'files/upstream/openmotion/LICENSE';
  await mkdir(path.dirname(path.join(registry,vendoredLicense)),{recursive:true});
  await writeFile(path.join(registry,vendoredLicense),await readFile(path.join(openRoot,'LICENSE')));
  files.push({vendored:vendoredLicense,target:'licenses/kuchi-openmotion-LICENSE.txt',type:'registry:file'});
  const notice = 'files/upstream/openmotion/NOTICE.md';
  await writeFile(path.join(registry,notice),`Imported through OpenMotion ${openmotionRevision}. Registry source from HeyGen HyperFrames ${catalog.revision}. Authorship remains recorded in the original source files. OpenMotion maintains six block adaptations. Original notices in source files are retained.\n`);
  files.push({vendored:notice,target:'licenses/kuchi-openmotion-NOTICE.md',type:'registry:file'});
  items.push({name,type:'registry:component',title:entry.title || title(entry.name),description:entry.description || `${title(entry.name)} HTML motion composition.`,category:'html',dependencies:[],devDependencies:[],registryDependencies:[],files,
    imported:true,source:'openmotion',sourceRepo:'nexu-io/openmotion',sourceRevision:openmotionRevision,sourcePath:`library/components/registry/catalog.json#${entry.name}`,upstreamName:entry.name,
    upstreamUrl:`https://github.com/heygen-com/hyperframes/tree/${catalog.revision}/registry/${entry.type==='hyperframes:snippet'?'components':'blocks'}/${entry.name}`,license:'Apache-2.0',framework:'html',editorCompatible:false});
  used.add(name);openSource.imported++;
  inventory.push({source:'openmotion',name:entry.name,localName:name,status:'imported',files:files.length});
}
await writeFile(path.join(registry,'manifest.json'), JSON.stringify(items,null,2)+'\n');
await writeFile(path.join(web,'docs/component-import-report.json'), JSON.stringify({sources:sourceInfo,inventory},null,2)+'\n');
await writeFile(path.join(web,'docs/component-import-report.md'), `# Component source import\n\nSource snapshots are pinned. Existing Kuchi adaptations retain their source and installation paths. Public registry artifacts from Snapcn and Remocn are imported with their MIT licence. OpenMotion's Apache registry is imported from its recorded HyperFrames revision, using maintained adaptations where present. Components requiring separately licensed media or fonts are listed with a reason in component-import-report.json.\n\n`+sourceInfo.map(s=>`- ${s.repository} at ${s.revision}, ${s.license}. ${s.imported} imported, ${s.excluded} excluded.`).join('\n')+'\n');
console.log(sourceInfo, 'Total', items.length);
