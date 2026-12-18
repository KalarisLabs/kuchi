// The catalog keeps its initial 24 server-rendered cards, then fetches bounded pages.
import { playVideo } from '../lib/play-video.js';
import { favoriteIds, favButtonsHTML, onFavoritesChange } from '../lib/favorites.js';
import { escapeHTML } from '../lib/format.js';
import { componentPrompt, COMPONENTS_SETUP_PROMPT } from '../lib/component-prompts';
void import('./analytics.mjs').catch(() => null);
const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel);
const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];

interface ComponentSummary {
  name: string; title: string; description: string; category: string; source: string;
  license: string; framework: string; editorCompatible: boolean; poster?: string; video?: string;
  page: string; install: string;
}
const SITE = location.origin;
const results = $('#cmp-results')!;
const search = $<HTMLInputElement>('#cmp-search');
const sidebarSearch = $<HTMLInputElement>('#cmp-sidebar-search');
const count = $('#cmp-count');
const empty = $('#cmp-empty');
const more = $<HTMLButtonElement>('#cmp-more')!;
const error = $('#cmp-error')!;
const license = $<HTMLSelectElement>('#cmp-license')!;
const framework = $<HTMLSelectElement>('#cmp-framework')!;
const editor = $<HTMLInputElement>('#cmp-editor')!;
const scope = results.querySelector('.cmp-card')?.getAttributeNames().filter(name=>name.startsWith('data-astro-cid-')) ?? [];
const held = new Map<string,ComponentSummary>();
let category = 'all';
let offset = 0;
let controller: AbortController | null = null;
let toastTimer: number | undefined;
function toast(message: string) {
  const el = $('#toast'); if (!el) return;
  el.textContent = message; el.classList.add('visible');
  clearTimeout(toastTimer); toastTimer = window.setTimeout(()=>el.classList.remove('visible'),2500);
}
async function copy(text: string, done: string) {
  try { await navigator.clipboard.writeText(text); toast(done); }
  catch { toast('Copy failed. Select the text and copy it manually.'); }
}
function card(item: ComponentSummary) {
  const esc = escapeHTML;
  const li = document.createElement('li');
  li.className = 'cmp-card'; li.id = `cmp-${item.name}`; li.dataset.name = item.name;
  li.innerHTML = `<div class="cmp-card-inner">
    <button type="button" class="cmp-open" data-play="${esc(item.name)}" aria-label="${item.video?'Play':'View'} ${esc(item.title)}">
      <span class="cmp-media">${item.poster?`<img src="${esc(item.poster)}" alt="" loading="lazy" decoding="async" width="640" height="360" data-poster>`:''}
      ${item.video?`<video src="${esc(item.video)}" muted loop playsinline preload="none" data-preview></video>`:''}
      <span class="cmp-media-overlay"><span class="cmp-preview-pill">${item.video?'Play clip':'View source'}</span></span></span>
    </button>
    <div class="cmp-card-bottom"><div class="cmp-meta"><a class="cmp-title" href="${esc(item.page)}">${esc(item.title)}</a><span class="cmp-cat">${esc(item.category)}</span></div>
    <p class="cmp-provenance"><span class="cmp-publisher"><img src="/favicon.svg" width="15" height="15" alt="" decoding="async">Kuchi</span><span aria-hidden="true">·</span> ${esc(item.license)} · ${esc(item.framework)}</p>
    <p class="cmp-desc-snippet">${esc(item.description)}</p><div class="cmp-card-actions"><div class="cmp-actions-left">
    <button type="button" class="cmp-quick-install" data-copy-cmd="${esc(item.install)}">Copy CLI</button>${favButtonsHTML('component',item.name,item.title)}</div>
    <button type="button" class="cmp-details-btn" data-open="${esc(item.name)}">View code ↗</button></div>
    ${item.editorCompatible?`<a href="/editor?component=${encodeURIComponent(item.name)}">Open in editor →</a>`:''}</div></div>`;
  for (const el of [li,...li.querySelectorAll('*')]) for (const attr of scope) el.setAttribute(attr,'');
  li.querySelector('[data-poster]')?.addEventListener('error',e=>(e.target as HTMLElement).classList.add('missing'));
  const media=li.querySelector<HTMLElement>('.cmp-media');
  const video=media?.querySelector('video');
  if(video && matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches) {
    media?.addEventListener('pointerenter',()=>video.play().then(()=>media.classList.add('playing')).catch(()=>{}));
    media?.addEventListener('pointerleave',()=>{video.pause();media.classList.remove('playing');video.currentTime=0;});
  }
  return li;
}
async function load(append=false) {
  controller?.abort();
  const request = new AbortController(); controller=request;
  more.disabled=true; error.hidden=true;
  const params=new URLSearchParams({offset:String(append?offset:0),limit:'24'});
  if(search?.value.trim()) params.set('q',search.value.trim());
  for (const [key,value] of [['license',license.value],['framework',framework.value]]) if(value) params.set(key,value);
  if(editor.checked)params.set('editor','true');
  if(category==='saved'||category==='liked') params.set('names',favoriteIds(category,'component').join(','));
  else if(category!=='all')params.set('category',category);
  try {
    const response=await fetch(`/api/components?${params}`,{signal:request.signal});
    if(!response.ok)throw new Error('Catalog unavailable');
    const page=await response.json();
    if(request.signal.aborted)return;
    if(!append){results.replaceChildren();held.clear();offset=0;}
    const ul=document.createElement('ul');ul.className='cmp-grid';for(const attr of scope)ul.setAttribute(attr,'');
    for(const item of page.items as ComponentSummary[]){held.set(item.name,item);ul.append(card(item));}
    results.append(ul);offset+=page.items.length;
    if(count)count.textContent=`${page.total} components`;
    if(empty)empty.hidden=page.total!==0;
    more.hidden=offset>=page.total;
  }catch(e){if(!request.signal.aborted){error.textContent='Could not load components. Check your connection and try again.';error.hidden=false;}}
  finally {if(controller===request)more.disabled=false;}
}
let searchTimer:number|undefined;
for(const input of [search,sidebarSearch])input?.addEventListener('input',()=>{
  if(search && sidebarSearch){search.value=input.value;sidebarSearch.value=input.value;}
  clearTimeout(searchTimer);searchTimer=window.setTimeout(()=>load(),150);
});
for(const input of [license,framework,editor])input.addEventListener('change',()=>load());
for(const chip of $$('.cmp-chip'))chip.addEventListener('click',()=>{
  category=chip.dataset.cat??'all';for(const other of $$('.cmp-chip'))other.setAttribute('aria-pressed',String(other===chip));load();
});
more.addEventListener('click',()=>load(true));
$('#cmp-reset')?.addEventListener('click',()=>{
  if(search)search.value='';if(sidebarSearch)sidebarSearch.value='';license.value='';framework.value='';editor.checked=false;
  category='all';for(const chip of $$('.cmp-chip'))chip.setAttribute('aria-pressed',String(chip.dataset.cat==='all'));load();
});
onFavoritesChange(()=>{if(category==='saved'||category==='liked')load();});

const dialog=$<HTMLDialogElement>('#cmp-dialog')!;
let current='';let trigger:HTMLElement|null=null;let sourceRequest=0;
async function openItem(name:string,from?:HTMLElement){
  current=name;trigger=from??null;const ticket=++sourceRequest;
  const metadata=held.get(name);
  $('#cmp-d-title')!.textContent=metadata?.title??name;
  $('#cmp-d-desc')!.textContent=metadata?.description??'';
  $('#cmp-d-cmd')!.textContent=`npx shadcn@latest add ${SITE}/r/${name}.json`;
  $('#cmp-d-deps')!.textContent='';
  $('#cmp-d-play')!.hidden=!metadata?.video;
  const previous=$('#cmp-d-src')!;
  const area=previous.cloneNode(false) as HTMLElement;area.textContent='Loading…';previous.replaceWith(area);
  if(!dialog.open)dialog.showModal();
  try{
    const response=await fetch(`/r/${encodeURIComponent(name)}.json`);if(!response.ok)throw new Error();
    const item=await response.json();if(ticket!==sourceRequest)return;
    $('#cmp-d-desc')!.textContent=item.description??'';
    $('#cmp-d-deps')!.textContent=(item.dependencies??[]).join(', ');
    const main=item.files?.[0];
    if (String(main?.content ?? '').length > 30000) {
      const pre = document.createElement('pre'); pre.tabIndex = 0;
      pre.style.cssText = 'max-height:520px;overflow:auto;white-space:pre;font-size:12px';
      pre.textContent = main.content;
      area.textContent = ''; area.append(pre);
    } else {
      const {mountSourceCode}=await import('../components/SourceCode');if(ticket!==sourceRequest)return;
      area.textContent='';mountSourceCode(area,{code:main?.content??'',filename:main?.target??name,maxHeight:520});
    }
  }catch{if(ticket===sourceRequest)area.textContent='Could not load source. Try the component detail page.';}
}
function playItem(name:string){
  const item=held.get(name);if(!item?.video){location.href=`/components/${encodeURIComponent(name)}`;return;}
  playVideo({src:item.video,title:item.title,subtitle:item.description,prompt:{label:'Install prompt',hint:'Paste into any agent',text:componentPrompt(name,item.title,item.framework)},command:item.install,
    onCopy:ok=>toast(ok?'Copied':'Copy failed'),action:{label:'View component',href:item.page},favorite:{kind:'component',id:name}});
}
document.addEventListener('click',event=>{
  if(!(event.target instanceof Element))return;
  const copyButton=event.target.closest<HTMLElement>('[data-copy-cmd]');if(copyButton)copy(copyButton.dataset.copyCmd??'','Copied');
  const open=event.target.closest<HTMLElement>('[data-open]');if(open)openItem(open.dataset.open!,open);
  const play=event.target.closest<HTMLElement>('[data-play]');if(play)playItem(play.dataset.play!);
});
$('#cmp-d-close')?.addEventListener('click',()=>dialog.close());
$('#cmp-d-play')?.addEventListener('click',()=>{dialog.close();playItem(current);});
$('#cmp-copy-cmd')?.addEventListener('click',()=>copy($('#cmp-d-cmd')!.textContent??'','Install command copied'));
dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
dialog.addEventListener('close',()=>{sourceRequest++;trigger?.focus();});
const sidebarToggle = $<HTMLButtonElement>('[data-sidebar-toggle]');
const sidebarBody = $('#cmp-sidebar-body');
const sidebar = $('#cmp-sidebar');
sidebarToggle?.addEventListener('click', () => {
  if (!sidebar || !sidebarBody) return;
  const expanded = sidebarToggle.getAttribute('aria-expanded') === 'true';
  sidebarToggle.setAttribute('aria-expanded', String(!expanded));
  sidebarBody.hidden = expanded;
  sidebar.toggleAttribute('data-collapsed', expanded);
  if (!expanded) window.dispatchEvent(new Event('kuchi:cmp-relayout'));
});
$('#cmp-sidebar')?.addEventListener('click',event=>{
  const link=(event.target as Element).closest<HTMLAnchorElement>('a.cmp-sidebar-link');if(!link)return;
  event.preventDefault();location.href=`/components/${encodeURIComponent(link.dataset.name!)}`;
});
for(const link of $$<HTMLAnchorElement>('.cmp-box-cat'))link.addEventListener('click',event=>{
  event.preventDefault();const key=link.hash.replace('#cat-','');$(`.cmp-chip[data-cat="${CSS.escape(key)}"]`)?.click();$('#browser-heading')?.scrollIntoView();
});
async function fromHash(){
  const hash = decodeURIComponent(location.hash.slice(1));
  if (!hash || hash === 'cmp-title' || hash === 'cmp-main' || hash === 'setup' || hash === 'browser-heading') return;
  const name = hash.replace(/^cmp-/, '');
  if(name.startsWith('cat-')){$(`.cmp-chip[data-cat="${CSS.escape(name.slice(4))}"]`)?.click();return;}
  if(/^[a-z0-9-]{1,80}$/.test(name))await openItem(name);
}
load().then(fromHash);window.addEventListener('hashchange',fromHash);
// Hero agent setup tabs (roving tabindex, arrow keys move between tabs).
for (const root of $$('[data-agent-tabs]')) {
  const tabs = $$<HTMLButtonElement>('[role="tab"]', root);
  const select = (tab: HTMLButtonElement, focus = false) => {
    for (const other of tabs) {
      const on = other === tab;
      other.setAttribute('aria-selected', String(on));
      other.tabIndex = on ? 0 : -1;
      const panel = document.getElementById(other.getAttribute('aria-controls') ?? '');
      if (panel) panel.hidden = !on;
    }
    if (focus) tab.focus();
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (step) {
        e.preventDefault();
        select(tabs[(i + step + tabs.length) % tabs.length], true);
      }
    });
  });
}

// The "Any agent" setup prompt in the hero.
$('[data-copy-setup-prompt]')?.addEventListener('click', () =>
  copy(COMPONENTS_SETUP_PROMPT, 'Setup prompt copied. Paste it into your agent.'),
);

// "Saved" in the sidebar box: pick the Saved chip and bring the browser into view.
$('[data-sidebar-saved]')?.addEventListener('click', () => {
  const chip = $<HTMLElement>('.cmp-chip[data-cat="saved"]');
  chip?.click();
  (chip?.closest('section') ?? chip)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
});
