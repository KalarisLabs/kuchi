import {App} from '@modelcontextprotocol/ext-apps';
const app = new App({name:'Kuchi previews',version:'1.0.0'}, {});
const root = document.getElementById('preview');
const allowedMedia = new Set(['kuchi-media.kalarislabs.com','media.snapcn.dev','cdn.remocn.dev']);
function safeMedia(value) {
  try { const url = new URL(value); return url.protocol === 'https:' && allowedMedia.has(url.hostname) ? url.href : null; }
  catch { return null; }
}
app.ontoolresult = ({structuredContent: result}) => {
  root.replaceChildren();
  if (!result) return;
  const heading = document.createElement('h2');
  heading.textContent = result.title ?? 'Kuchi preview';
  root.append(heading);
  const media = safeMedia(result.video_url);
  const poster = safeMedia(result.poster_url);
  if (media) {
    const player = document.createElement('video');
    player.src = media; player.controls = true; player.playsInline = true; player.preload = 'none';
    if (poster) player.poster = poster;
    root.append(player);
  } else if (poster) {
    const image = document.createElement('img'); image.src = poster; image.alt = result.title ?? '';
    root.append(image);
  } else {
    const description = document.createElement('p');
    description.textContent = result.description ?? 'Open this component on Kuchi to view its source and compatibility.';
    root.append(description);
  }
  const links = document.createElement('div'); links.className = 'links';
  for (const [label,value] of [['Open on Kuchi',result.page_url],['Open editor',result.editor_url]]) {
    if (!value) continue;
    try {
      const url = new URL(value);
      if (url.origin !== 'https://kuchi.kalarislabs.com') continue;
      const button = document.createElement('button');
      button.textContent = label;
      button.onclick = () => app.openLink({url:url.href}).catch(() => { button.textContent = 'Open link in your host'; });
      links.append(button);
    } catch {}
  }
  root.append(links);
};
app.connect().catch(() => { root.textContent = 'Open the preview using a Kuchi preview tool in your MCP client.'; });
