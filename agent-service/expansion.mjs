import {z} from 'zod';
import {registerAppTool,registerAppResource,RESOURCE_MIME_TYPE} from '@modelcontextprotocol/ext-apps/server';
import {PREVIEW_HTML} from './apps/preview.generated.mjs';
import {upstreamSkills} from './upstream-skills.mjs';
import {findComponent,componentRecord} from './components.mjs';
import {findVideo,record,SITE_URL} from './catalog.mjs';
import {EDITOR_COMPONENTS,createProject,newId,validateProject} from '../web/src/lib/editor/project.mjs';

const URI = 'ui://kuchi/preview.html';
const READ_ONLY = {readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
const MEDIA = ['https://kuchi-media.kalarislabs.com','https://media.snapcn.dev','https://cdn.remocn.dev'];
const answer = value => ({content:[{type:'text',text:JSON.stringify(value,null,2)}],structuredContent:value});
const failure = message => ({isError:true,content:[{type:'text',text:message}]});
const safeMedia = value => {
  try {const url = new URL(value);return MEDIA.includes(url.origin)?url.href:null;} catch {return null;}
};
export function registerExpansion(server,register,load,components,cacheOptions) {
  register('kuchi_list_skills',{
    title:'Find agent skills',description:'Browse reviewed Kuchi and upstream video, design and frontend skills. Reading a skill does not install or activate it.',
    annotations:READ_ONLY,
    inputSchema:z.strictObject({
      query:z.string().max(200).optional(),source:z.string().max(120).optional(),
      license:z.enum(['MIT','Apache-2.0']).optional(),
      limit:z.number().int().min(1).max(20).default(10),offset:z.number().int().min(0).default(0),
    }),
  },async ({query='',source,license,limit,offset})=>{
    const core = [
      {name:'kuchi',title:'Kuchi workflow',summary:'Find, study, plan, build and check a launch video.'},
      {name:'kuchi-product-launch-video',title:'Product launch video',summary:'Make a launch video from the brief to final delivery.'},
      {name:'kuchi-remotion',title:'Remotion build',summary:'Build frame-timed videos in Remotion.'},
      {name:'kuchi-sound',title:'Sound design',summary:'Place sound cues against shot timing.'},
      {name:'kuchi-audio-check',title:'Audio checks',summary:'Check loudness and timing before delivery.'},
    ].map(item=>({...item,source:'kuchi',license:'MIT',repo:'KalarisLabs/kuchi'}));
    const tokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const all = [...core,...upstreamSkills].filter(skill=>
      (!source || [skill.source,skill.repo].includes(source)) &&
      (!license || skill.license===license) &&
      tokens.every(token=>(skill.name+' '+skill.title+' '+skill.summary).toLowerCase().includes(token)));
    const skills = all.slice(offset,offset+limit).map(skill=>({
      name:skill.name,title:skill.title,summary:skill.summary.slice(0,600),
      source:skill.source,repo:skill.repo,license:skill.license,revision:skill.commit??null,
      page_url:SITE_URL+(skill.name==='kuchi-product-launch-video'?'/skills/product-launch-video':'/skills/'+skill.name),
      resource_uri:'skill://'+skill.name+'/SKILL.md',
      install:skill.installCommand??'npx skills add KalarisLabs/kuchi --skill '+skill.name,
    }));
    return answer({total:all.length,count:skills.length,skills,offset,...(offset+skills.length<all.length?{next_offset:offset+skills.length}:{})});
  });

  registerAppResource(server,'Kuchi preview',URI,{title:'Kuchi preview',description:'Sandboxed component and video player',cacheHint:{ttlMs:3600000,cacheScope:'public'}},
    async ()=>({contents:[{uri:URI,mimeType:RESOURCE_MIME_TYPE,text:PREVIEW_HTML,
      _meta:{ui:{csp:{resourceDomains:MEDIA,connectDomains:[]},prefersBorder:true}}}]}));
  const appTool = (name,config,callback) => registerAppTool({registerTool:register},name,{
    ...config,annotations:READ_ONLY,_meta:{ui:{resourceUri:URI}},
  },callback);
  appTool('kuchi_preview_component',{
    title:'Preview a component',description:'Show a Kuchi component preview in clients supporting MCP Apps. Includes source details and an editor link where supported.',
    inputSchema:z.strictObject({name:z.string().trim().min(1).max(150)}),
  },async ({name})=>{
    try {
      const item = findComponent(await components.index(cacheOptions),name);
      if (!item) return failure('No component matches. Use kuchi_list_components.');
      const builtIn = !item.source || item.source==='kuchi';
      const video = safeMedia(item.preview_video) ?? (builtIn?SITE_URL.replace('kuchi.','kuchi-media.')+'/components/'+item.name+'.mp4':null);
      const poster = safeMedia(item.preview_poster) ?? (builtIn?SITE_URL.replace('kuchi.','kuchi-media.')+'/components/posters/'+item.name+'.webp':null);
      return answer({...componentRecord(item),title:item.title,video_url:video,poster_url:poster,
        page_url:SITE_URL+'/components/'+item.name,
        ...(EDITOR_COMPONENTS.some(entry=>entry.name===item.name)?{editor_url:SITE_URL+'/editor?component='+encodeURIComponent(item.name)}:{})});
    } catch { return failure('The component catalog is temporarily unavailable.'); }
  });
  appTool('kuchi_preview_video',{
    title:'Preview a launch video',description:'Show a reference launch video in an MCP App or open its ordinary watch link.',
    inputSchema:z.strictObject({reference:z.string().trim().min(1).max(500)}),
  },async ({reference})=>{
    try {
      const archive = await load(cacheOptions);
      const item = findVideo(archive,reference);
      if (!item) return failure('No reference matches. Use kuchi_search_videos.');
      const video = record(archive,item);
      return answer({title:video.title,description:video.notes?.join(' ')??'',
        video_url:safeMedia(video.video_url),poster_url:safeMedia(video.poster_url),
        page_url:video.page_url,editor_url:SITE_URL+'/editor'});
    } catch { return failure('The video catalog is temporarily unavailable.'); }
  });

  register('kuchi_create_editor_project',{
    title:'Create an editor project',description:'Create a local Kuchi editor project document from supported components. Save the returned JSON and import it at /editor. Uploaded media stays in the browser.',
    annotations:READ_ONLY,inputSchema:z.strictObject({
      title:z.string().trim().min(1).max(200),preset:z.enum(['720p','1080p','portrait']).default('720p'),
      clips:z.array(z.strictObject({
        component:z.enum(EDITOR_COMPONENTS.map(entry=>entry.name)),
        props:z.record(z.string(),z.union([z.string().max(4000),z.number().min(-10000).max(10000),z.boolean()])).default({}),
        durationInFrames:z.number().int().min(1).max(5400).optional(),
        trimBefore:z.number().int().min(0).max(5400).default(0),
        background:z.string().regex(/^#[a-fA-F0-9]{6}$/).default('#151515'),
        font:z.enum(['Inter','Georgia','Courier New']).default('Inter'),
      })).min(1).max(100),
    }),
  },async ({title,preset,clips})=>{
    try {
      const size = {'720p':[1280,720],'1080p':[1920,1080],portrait:[1080,1920]}[preset];
      const project = validateProject({...createProject(),title,width:size[0],height:size[1],clips:clips.map(clip=>{
        const entry = EDITOR_COMPONENTS.find(entry=>entry.name===clip.component);
        return {...clip,id:newId(),props:{...entry.props,...clip.props},durationInFrames:clip.durationInFrames??entry.durationInFrames};
      })});
      const result = answer({project,filename:'kuchi-project.json',editor_url:SITE_URL+'/editor',instructions:'Save the project JSON as kuchi-project.json, then choose Import project in the Kuchi editor.'});
      result.content.push({type:'resource',resource:{uri:'kuchi://editor/projects/'+project.id,mimeType:'application/json',text:JSON.stringify(project,null,2)}});
      return result;
    } catch(error) { return failure(error.message); }
  });
}
