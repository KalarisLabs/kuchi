import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSkillUrl, inspectGithubSkill, detectSkillLicense } from '../src/lib/skill-directory-inspect.mjs';
import { readFile } from 'node:fs/promises';

const commit = 'a'.repeat(40);
const markdown = '---\nname: motion-demo\ndescription: Make a motion demo\nlicense: MIT\n---\n# Motion\n';
function github() {
 const seen=[];
 const fetcher=async (url, options) => {
  seen.push([url, options]);
  if(url.endsWith('/repos/example/skills'))return Response.json({private:false,default_branch:'main',stargazers_count:100});
  if(url.includes('/git/trees/'))return Response.json({sha:commit,tree:[{type:'blob',path:'skills/motion/SKILL.md'},{type:'blob',path:'skills/motion/references/timing.md'}]});
  if(url.endsWith('SKILL.md'))return new Response(markdown);
  throw new Error(`Unexpected request ${url}`);
 };
 return { seen, fetcher };
}

test('GitHub inspector rejects external hosts and credential URLs before making a request', async () => {
 for(const input of ['http://github.com/owner/repo','https://github.com.evil.test/owner/repo','https://example.com/SKILL.md','https://secret@github.com/owner/repo','file:///etc/passwd'])assert.throws(()=>parseSkillUrl(input));
 assert.throws(()=>parseSkillUrl('https://github.com/example/skills/tree/feature%2Fvideo/skills'),/commit SHA/);
 assert.deepEqual(parseSkillUrl('https://github.com/example/skills/blob/main/skills/motion/SKILL.md'),{repo:'example/skills',ref:'main',path:'skills/motion/SKILL.md'});
});

test('GitHub inspector pins instructions to a verified revision and only accepts tree-listed paths', async () => {
 const { seen, fetcher }=github();
 const listing=await inspectGithubSkill('https://github.com/example/skills',null,fetcher);
 assert.equal(listing.candidates.length,1);
 assert.equal(listing.commit,commit);
 const inspected=await inspectGithubSkill('https://github.com/example/skills','skills/motion/SKILL.md',fetcher);
 assert.equal(inspected.skill.license,'MIT');
 assert.equal(inspected.skill.markdown,markdown);
 assert.match(inspected.skill.sourceUrl,new RegExp(commit));
 await assert.rejects(inspectGithubSkill('https://github.com/example/skills','../private/SKILL.md',fetcher),/available SKILL/);
 assert.ok(seen.every(([,options])=>options.redirect==='manual'));
});

test('GitHub inspector handles missing licenses and rate limits explicitly', async () => {
 assert.equal(detectSkillLicense('All rights reserved'),null);
 assert.equal(detectSkillLicense('Permission is hereby granted, free of charge. Commons Clause applies.'),null);
 assert.equal(detectSkillLicense('Apache License Version 2.0. Non-commercial use only.'),null);
 assert.equal(detectSkillLicense('Apache License\nVersion 2.0'),'Apache-2.0');
 await assert.rejects(inspectGithubSkill('https://github.com/example/skills',null,async()=>new Response('rate limit',{status:429})),/rate limiting/);
});

test('curated skill directory carries all four source repositories and requested defaults', async () => {
 const catalog=JSON.parse(await readFile(new URL('../../agent/skills/catalog.json',import.meta.url),'utf8'));
 for(const repo of ['shadcn-labs/snapcn','Remocn/remocn','nexu-io/openmotion','motionvideohq/motionvideo.xyz','AbubakrChan/product-launch-motion']) assert.ok(catalog.items.some(item=>item.repo===repo),repo);
 for(const item of catalog.items){
  assert.match(item.id,/^[a-z0-9-]{1,64}$/);
  assert.match(item.commit,/^[a-f0-9]{40}$/);
  assert.ok(['MIT','Apache-2.0'].includes(item.license));
  assert.ok(item.files.includes('SKILL.md')&&item.files.includes('LICENSE.txt'));
 }
});

test('documented paid skill paths cannot inherit a repository-wide MIT label', async () => {
 const fetcher=async url=>url.includes('/git/trees/')
   ? Response.json({sha:commit,tree:[{type:'blob',path:'pro/SKILL.md'}]})
   : Response.json({private:false,default_branch:'main'});
 await assert.rejects(inspectGithubSkill('https://github.com/motionvideohq/motionvideo.xyz/blob/main/pro/SKILL.md',null,fetcher),/verified public/);
});

test('GitHub redirects are rejected without following another host', async () => {
 let requests = 0;
 const fetcher = async () => { requests++; return new Response(null, {status:302,headers:{Location:'https://example.com/private'}}); };
 await assert.rejects(inspectGithubSkill('https://github.com/example/skills',null,fetcher),/redirected/);
 assert.equal(requests,1);
});
