// Refresh reviewed public skill sources. Every imported file is pinned and attributed.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const destination = join(root, 'agent/skills');
const sources = [
  { repo:'AbubakrChan/product-launch-motion', prefix:'launch-motion', match:p=>p==='SKILL.md', featured:true },
  { repo:'shadcn-labs/snapcn', prefix:'snapcn', match:p=>p.startsWith('skills/') && p.endsWith('/SKILL.md') },
  { repo:'Remocn/remocn', prefix:'remocn', match:p=>p.startsWith('plugins/remocn/skills/') && p.endsWith('/SKILL.md') },
  { repo:'nexu-io/openmotion', prefix:'openmotion', match:p=>(p.startsWith('library/skills/') || p.startsWith('skills/')) && p.endsWith('/SKILL.md') },
  { repo:'motionvideohq/motionvideo.xyz', prefix:'motionvideo', match:p=>['apps/web/content/skill.md','.agents/skills/cinematic-shot/SKILL.md'].includes(p), featured:true },
  { repo:'remotion-dev/skills', prefix:'remotion', match:p=>p.startsWith('skills/') && p.endsWith('/SKILL.md') },
  { repo:'anthropics/skills', prefix:'anthropic', match:p=>/^skills\/(algorithmic-art|brand-guidelines|canvas-design|frontend-design|mcp-builder|skill-creator|slack-gif-creator|theme-factory|web-artifacts-builder|webapp-testing)\/SKILL.md$/.test(p) },
  { repo:'vercel-labs/agent-skills', prefix:'vercel', match:p=>/^skills\/(composition-patterns|react-best-practices|react-view-transitions|web-design-guidelines)\/SKILL.md$/.test(p) },
];
const lockPath=join(destination,'sources.lock.json');
const previous=JSON.parse(await readFile(lockPath,'utf8').catch(()=>'{}'));
const refresh=process.argv.includes('--refresh');
const headers={'User-Agent':'KalarisLabs-Kuchi-Skills/1.0','Accept':'application/vnd.github+json'};
if(process.env.GITHUB_TOKEN) headers.Authorization=`Bearer ${process.env.GITHUB_TOKEN}`;
async function fetchText(url, limit=512*1024) {
 const r=await fetch(url,{headers,signal:AbortSignal.timeout(30000),redirect:'error'});
 if(!r.ok)throw new Error(`GitHub returned ${r.status} for ${url}`);
 const text=await r.text(); if(Buffer.byteLength(text)>limit)throw new Error(`Oversized source ${url}`); return text;
}
const field=(text,key)=>text.match(new RegExp(`^${key}:\\s*([^\\n]+)`,'m'))?.[1]?.replace(/^['"]|['"]$/g,'').trim()??'';
const licenseId=text=>/commons clause|non[- ]commercial|proprietary/i.test(text)?null:text.includes('Permission is hereby granted, free of charge')?'MIT':text.includes('Apache License')&&text.includes('Version 2.0')?'Apache-2.0':null;
const lock={},items=[],report=[];
let mitGrant='';
for(const source of sources){
 const ref=!refresh&&previous[source.repo]?.commit?previous[source.repo].commit:'main';
 const tree=JSON.parse(await fetchText(`https://api.github.com/repos/${source.repo}/git/trees/${ref}?recursive=1`,12*1024*1024));
 if(tree.truncated)throw new Error(`Truncated GitHub tree: ${source.repo}`);
 const paths=tree.tree.filter(x=>x.type==='blob').map(x=>x.path);
 const commit=tree.sha;lock[source.repo]={commit};
 const raw=path=>`https://raw.githubusercontent.com/${source.repo}/${commit}/${path.split('/').map(encodeURIComponent).join('/')}`;
 const repositoryLicensePath=paths.find(p=>/^(LICENSE|LICENSE.md|LICENSE.txt)$/i.test(p));
 const repositoryLicense=repositoryLicensePath?await fetchText(raw(repositoryLicensePath)):'';
 if(licenseId(repositoryLicense)==='MIT')mitGrant=repositoryLicense.slice(repositoryLicense.indexOf('Permission is hereby granted'));
 for(const path of paths.filter(source.match).sort()){
  const markdown=await fetchText(raw(path));
  const folder=path==='SKILL.md'?'':path.slice(0,path.lastIndexOf('/'));
  const licensePath=paths.find(p=>p.startsWith(folder+'/')&&/^(LICENSE|LICENSE.txt|LICENSE.md)$/.test(p.slice(folder.length+1)));
  const declared=field(markdown,'license');
  const specificLicense=licensePath?await fetchText(raw(licensePath)):'';
  const license=licenseId(specificLicense||repositoryLicense)||(['MIT','Apache-2.0'].includes(declared)?declared:null);
  if(!license){report.push({repo:source.repo,path,status:'excluded',reason:'No verified MIT or Apache-2.0 grant for this skill.'});continue;}
  const originalName=field(markdown,'name')||folder.split('/').at(-1)||source.prefix;
  const clean=originalName.toLowerCase().replace(/[^a-z0-9-]/g,'-').replace(/-+/g,'-');
  let id=`upstream-${source.prefix}-${clean}`;
  if(id.length>60)id=id.slice(0,51)+'-'+createHash('sha256').update(id).digest('hex').slice(0,8);
  const base=join(destination,id);await mkdir(base,{recursive:true});
  const adapted=markdown.replace(/^name:\s*[^\n]+/m,`name: ${id}`);
  await writeFile(join(base,'SKILL.md'),adapted);
  const noticePaths=paths.filter(p=>/^(NOTICE|NOTICE.md|THIRD_PARTY_NOTICES.md)$/.test(p));
  const files=['SKILL.md'];
  const relativeRoot=folder?folder+'/':'';
  const supporting=paths.filter(p=>p.startsWith(relativeRoot)&&p!==path&&/\.(md|txt|json|js|mjs|ts|tsx|py|sh|css|html)$/i.test(p)&&!/(?:^|\/)(examples|legacy|node_modules|\.git|dist|build)\//.test(p)&&!p.endsWith('/SKILL.md')&&p!==repositoryLicensePath&&p!==licensePath);
  // A root skill only carries its documented references, not unrelated repository files.
  const wanted=path==='apps/web/content/skill.md'?[]:folder?supporting:supporting.filter(p=>p.startsWith('references/'));
  const outcomes=await Promise.all(wanted.map(async p=>{
   const relative=p.slice(relativeRoot.length);
   try{const value=await fetchText(raw(p));const file=join(base,relative);await mkdir(dirname(file),{recursive:true});await writeFile(file,value);return relative;}catch(e){report.push({repo:source.repo,path:p,status:'excluded',reason:e.message});return null;}
  }));
  files.push(...outcomes.filter(Boolean));
  await writeFile(join(base,'LICENSE.txt'),specificLicense||repositoryLicense||(license==='MIT'?`MIT License\n\nDeclared in the original skill frontmatter at ${raw(path)}. Original attribution is preserved in SOURCE.md.\n\n${mitGrant}`:`SPDX-License-Identifier: ${license}\nDeclared in the skill frontmatter at ${raw(path)}\n`));files.push('LICENSE.txt');
  for(const p of noticePaths){const text=await fetchText(raw(p));await writeFile(join(base,p),text);files.push(p);}
  const description=field(markdown,'description');
  const summary=description==='>-'||description==='|'?markdown.match(/^description:\s*[>|]-?\s*\n([\s\S]*?)(?=\n\S|\n---)/m)?.[1].replace(/\s+/g,' ').trim()||originalName:description||originalName;
  const title=originalName.replace(/-/g,' ').replace(/^\w/,x=>x.toUpperCase());
  const body=markdown.replace(/^---\s*\n[\s\S]*?\n---(?:\n|$)/,'');
  const canonical=['---', 'name: '+id, 'description: '+JSON.stringify(summary.slice(0,1024)), 'license: '+license,
    'metadata:', '  original-name: '+JSON.stringify(originalName), '  source: '+JSON.stringify(source.repo),
    '  revision: '+JSON.stringify(commit), '---', '', body].join('\n');
  await writeFile(join(base,'SKILL.md'),canonical);
  const provenance=`# Source\n\nAdapted from ${source.repo}, commit ${commit}.\n\nOriginal skill name: ${originalName}\nSource: https://github.com/${source.repo}/blob/${commit}/${path}\nLicense: ${license}\n\nKuchi namespaces the skill identifier. The upstream instructions retain their original tool and provider requirements.\n`;
  await writeFile(join(base,'SOURCE.md'),provenance+'\n## Upstream frontmatter\n\n```yaml\n'+(markdown.match(/^---\s*\n[\s\S]*?\n---/)?.[0]??'')+'\n```\n');files.push('SOURCE.md');
  items.push({id,name:id,originalName,title,summary,repo:source.repo,source:source.prefix,path,commit,license,licensePath:licensePath||repositoryLicensePath||path,featured:!!source.featured,category:/sound|audio|caption|music/.test(originalName)?'Audio & captions':/code|react|web|frontend|mcp|skill-creator/.test(originalName)?'Development':'Motion & video',agents:['Claude Code','Codex','Cursor','Other agents'],files:files.sort(),installCommand:`npx skills add kalarislabs/kuchi --skill ${id}`,upstreamInstallCommand:`npx skills add ${source.repo} --skill ${originalName}`,prerequisites:source.prefix==='openmotion'?'OpenMotion tools as described by the skill':source.prefix==='launch-motion'?'Node, Playwright, FFmpeg, Python and NumPy':source.prefix==='motionvideo'?'A coding agent; some upstream services have their own access requirements':'A coding agent and the tools described by the skill'});
  report.push({repo:source.repo,path,status:'imported',id,license,files:files.length});
 }
 console.log(`${source.repo}: ${items.filter(i=>i.repo===source.repo).length} skills imported`);
}
await writeFile(lockPath,JSON.stringify(lock,null,2)+'\n');
await writeFile(join(destination,'catalog.json'),JSON.stringify({version:1,items},null,2)+'\n');
await writeFile(join(destination,'import-report.json'),JSON.stringify({version:1,sources:lock,entries:report},null,2)+'\n');
console.log(`${items.length} public skills imported.`);
