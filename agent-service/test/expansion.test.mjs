import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Client,InMemoryTransport} from '@modelcontextprotocol/client';
import {createServer} from '../server.mjs';
import {validateProject} from '../../web/src/lib/editor/project.mjs';
import {UPSTREAM_ENTRIES} from '../upstream-skills.generated.mjs';

async function clientFor(callback) {
  const server = createServer(async()=>({videos:[]}),{components:{index:async()=>({components:[{
    name:'text-reveal',title:'Text reveal',description:'Text animation',category:'text',
    dependencies:['remotion'],registry_dependencies:[],files:[],
  }]}),item:async()=>null}});
  const client = new Client({name:'expansion-tests',version:'1'});
  const [a,b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a),client.connect(b)]);
  try {await callback(client);} finally {await client.close();await server.close();}
}

test('editor tool returns a valid portable project and rejects an oversized timeline',async()=>{
  await clientFor(async client=>{
    const result = await client.callTool({name:'kuchi_create_editor_project',arguments:{
      title:'Product launch',preset:'portrait',clips:[{component:'text-reveal',props:{text:'Hello'}}],
    }});
    assert.ok(!result.isError);
    const {project} = result.structuredContent;
    assert.deepEqual(validateProject(project),project);
    assert.equal(project.width,1080);
    assert.equal(result.content.at(-1).resource.mimeType,'application/json');
    const rejected = await client.callTool({name:'kuchi_create_editor_project',arguments:{
      title:'Too long',clips:[{component:'text-reveal',durationInFrames:5400},{component:'text-build'}],
    }});
    assert.equal(rejected.isError,true);
    assert.match(rejected.content[0].text,/three minutes/);
  });
});

test('skills searches cover all required upstream sources and retain provenance',async()=>{
  await clientFor(async client=>{
    for (const source of ['snapcn','remocn','openmotion','motionvideo','launch-motion']) {
      const result = await client.callTool({name:'kuchi_list_skills',arguments:{source,limit:2}});
      assert.ok(result.structuredContent.total>0,source);
      for (const skill of result.structuredContent.skills) {
        assert.match(skill.resource_uri,/^skill:\/\//);
        assert.match(skill.revision,/^[a-f0-9]{40}$/);
        assert.ok(['MIT','Apache-2.0'].includes(skill.license));
      }
    }
  });
});

test('MCP Apps preview returns a readable fallback plus sandbox metadata and a self-contained resource',async()=>{
  await clientFor(async client=>{
    const tool = (await client.listTools()).tools.find(tool=>tool.name==='kuchi_preview_component');
    assert.equal(tool._meta.ui.resourceUri,'ui://kuchi/preview.html');
    const result = await client.callTool({name:tool.name,arguments:{name:'text-reveal'}});
    assert.equal(result.structuredContent.page_url,'https://kuchi.kalarislabs.com/components/text-reveal');
    assert.match(result.structuredContent.video_url,/^https:\/\/kuchi-media.kalarislabs.com\//);
    const resource = (await client.readResource({uri:tool._meta.ui.resourceUri})).contents[0];
    assert.equal(resource.mimeType,'text/html;profile=mcp-app');
    assert.ok(resource._meta.ui.csp.resourceDomains.includes('https://kuchi-media.kalarislabs.com'));
    assert.match(resource.text,/<video|createElement\("video"\)/);
  });
});

test('upstream skill metadata matches source hashes and bounded content manifests',async()=>{
  assert.ok(UPSTREAM_ENTRIES.length>=100);
  assert.equal(new Set(UPSTREAM_ENTRIES.map(entry=>entry.uri)).size,UPSTREAM_ENTRIES.length);
  for (const entry of UPSTREAM_ENTRIES) {
    assert.ok(entry.resources.some(resource=>resource.uri===entry.uri));
    for (const resource of entry.resources) {
      assert.match(resource.digest,/^sha256:[a-f0-9]{64}$/);
      assert.ok(resource.size>=0 && resource.size<=1024*1024);
      assert.ok(!resource.uri.includes('/../'));
      const uri = new URL(resource.uri);
      const bytes = await readFile(new URL('../../agent/skills/'+uri.hostname+uri.pathname,import.meta.url));
      assert.equal(bytes.byteLength,resource.size);
      assert.equal('sha256:'+createHash('sha256').update(bytes).digest('hex'),resource.digest,resource.uri);
    }
  }
});


test('skill search matches separate whitespace-delimited terms',async()=>{
  await clientFor(async client=>{
    const result = await client.callTool({name:'kuchi_list_skills',arguments:{query:'launch   brief',source:'kuchi'}});
    assert.ok(result.structuredContent.skills.some(skill=>skill.name==='kuchi-product-launch-video'));
  });
});

test('resource discovery stays bounded with a large component catalog',async()=>{
  const entries = Array.from({length:1500},(_,i)=>({name:'item-'+i,title:'Item '+i,description:'Component'}));
  const server = createServer(async()=>({videos:[]}),{components:{index:async()=>({components:entries}),item:async()=>null}});
  const client = new Client({name:'discovery-tests',version:'1'});
  const [a,b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a),client.connect(b)]);
  try {
    const {resources} = await client.listResources();
    assert.equal(resources.filter(resource=>resource.uri.startsWith('kuchi://components/')).length,50);
    const result = await client.readResource({uri:'kuchi://components/item-1499'});
    assert.equal(JSON.parse(result.contents[0].text).name,'item-1499');
  } finally {await client.close();await server.close();}
});
