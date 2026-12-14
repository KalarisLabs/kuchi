// Build-time component catalog. Source and licence provenance travels with every item.
import manifest from '../registry/manifest.json';

export interface RegistryFile { vendored: string; target: string; type: string }
export interface RegistryItem {
  name: string;
  type: string;
  title: string;
  description: string;
  category: string;
  dependencies: string[];
  devDependencies: string[];
  registryDependencies: string[];
  files: RegistryFile[];
  imported?: boolean;
  source?: string;
  sourceRepo?: string;
  sourceRevision?: string;
  sourcePath?: string;
  upstreamName?: string;
  upstreamUrl?: string;
  license?: string;
  framework?: string;
  previewPoster?: string;
  previewVideo?: string;
  editorCompatible?: boolean;
  cssVars?: Record<string, unknown>;
  css?: Record<string, unknown>;
}

export const SITE = 'https://kuchi.kalarislabs.com';
const MEDIA = 'https://kuchi-media.kalarislabs.com/components';
export const items = manifest as RegistryItem[];
const byName = new Map(items.map(item => [item.name, item]));
const noPreview = new Set(['pulsing-border']);
export const components = items.filter(item => item.category !== 'library' && !noPreview.has(item.name));
export const categoryLabels: Record<string, string> = {
  templates: 'Templates', text: 'Text', scenes: 'Scenes', screens: 'Screens',
  'ai-chat': 'AI chat', 'ai-input': 'AI input', code: 'Code & CLI', cards: 'Cards',
  ui: 'UI blocks', captions: 'Captions', cursor: 'Cursor', logos: 'Logos',
  social: 'Social', transitions: 'Transitions', effects: 'Effects', icons: 'Icons',
  backgrounds: 'Backgrounds', html: 'HTML compositions',
};
export const categories = Object.keys(categoryLabels).filter(key => components.some(item => item.category === key));
export const sourceLabels: Record<string,string> = {
  kuchi:'Kuchi', snapcn:'Snapcn', remocn:'Remocn', openmotion:'OpenMotion',
};
export const sourceOf = (item: RegistryItem) => item.source ?? 'kuchi';
export const licenseOf = (item: RegistryItem) => item.license ?? 'MIT';
export const frameworkOf = (item: RegistryItem) => item.framework ?? 'remotion';
export const installCommand = (name: string) => `npx shadcn@latest add ${SITE}/r/${name}.json`;
export const pageUrl = (name: string) => `${SITE}/components/${name}`;
// Imported items only advertise an actual recorded upstream preview. A missing preview
// is represented in the UI rather than making up a URL on Kuchi's media bucket.
export const posterUrl = (name: string): string | undefined => {
  const item = byName.get(name);
  return item?.imported ? item.previewPoster : `${MEDIA}/posters/${name}.webp`;
};
export const videoUrl = (name: string): string | undefined => {
  const item = byName.get(name);
  return item?.imported ? item.previewVideo : `${MEDIA}/${name}.mp4`;
};
export const componentSummary = (item: RegistryItem) => ({
  name:item.name, title:item.title, description:item.description, category:item.category,
  source:sourceOf(item), sourceRepo:item.sourceRepo, sourceRevision:item.sourceRevision,
  upstreamUrl:item.upstreamUrl, license:licenseOf(item), framework:frameworkOf(item),
  editorCompatible: Boolean(item.editorCompatible), poster:posterUrl(item.name), video:videoUrl(item.name),
  page: `/components/${item.name}`, install:installCommand(item.name),
});
