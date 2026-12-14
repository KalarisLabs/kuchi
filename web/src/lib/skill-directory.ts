import upstreamCatalog from '../../../agent/skills/catalog.json';
import { skills as coreSkills, skillCommand } from './skills';

export interface DirectorySkill {
  id: string;
  name: string;
  originalName: string;
  title: string;
  summary: string;
  source: string;
  repo: string;
  path: string;
  commit: string;
  license: string;
  featured: boolean;
  category: string;
  agents: string[];
  files: string[];
  installCommand: string;
  prerequisites: string;
  sourceUrl?: string;
  markdown?: string;
  checkedAt?: string;
}

export const directorySkills: DirectorySkill[] = [
  ...coreSkills.map(skill => ({
    id: skill.name, name: skill.name, originalName: skill.name,
    title: skill.title, summary: skill.summary, source: 'kuchi',
    repo: 'KalarisLabs/kuchi', path: skill.name === 'kuchi' ? 'agent/SKILL.md' : `agent/skills/${skill.name}/SKILL.md`,
    commit: '', license: 'MIT', featured: true, category: 'Kuchi workflow',
    agents: ['Claude Code', 'Codex', 'Cursor', 'Other agents'],
    files: ['SKILL.md'], installCommand: skillCommand(skill.name),
    prerequisites: skill.name === 'kuchi-remotion' ? 'A Remotion project' : 'A connected coding agent',
  })),
  ...upstreamCatalog.items,
];

export const skillPage = (skill: Pick<DirectorySkill, 'id'>) => skill.id === 'kuchi-product-launch-video' ? '/skills/product-launch-video' : `/skills/${skill.id}`;
export const skillContent = (skill: Pick<DirectorySkill, 'id'>, file = 'SKILL.md') => `/skills/content/${encodeURIComponent(skill.id)}/${file.split('/').map(encodeURIComponent).join('/')}`;
export const skillSource = (skill: DirectorySkill) => skill.sourceUrl ?? `https://github.com/${skill.repo}/blob/${skill.commit || 'main'}/${skill.path}`;

// Loaded by prerendered pages only. The directory island receives metadata, never this corpus.
const upstreamFiles = import.meta.glob('../../../agent/skills/upstream-*/**/*', { query: '?raw', import: 'default' });
const coreFiles = import.meta.glob('../../../agent/{SKILL.md,skills/kuchi-*/**/*.md}', { query: '?raw', import: 'default' });
export async function readSkillFile(id: string, file: string): Promise<string | null> {
  const skill = directorySkills.find(item => item.id === id);
  if (!skill || !skill.files.includes(file)) return null;
  const path = skill.source === 'kuchi' ? `../../../${id === 'kuchi' ? 'agent/SKILL.md' : `agent/skills/${id}/${file}`}` : `../../../agent/skills/${id}/${file}`;
  const load = upstreamFiles[path] ?? coreFiles[path];
  return load ? String(await load()) : null;
}
