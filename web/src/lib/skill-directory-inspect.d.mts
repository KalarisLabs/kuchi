import type { SavedSkill } from './skill-directory-storage';
export interface SkillInspection {
  repo: string;
  commit: string;
  stars: number;
  checkedAt: string;
  total: number;
  candidates: { name: string; path: string }[];
  skill?: SavedSkill;
}
export function parseSkillUrl(value: string): { repo: string; ref: string | null; path: string | null };
export function skillFrontmatter(markdown: string, fallback?: string): { name: string; description: string; license: string };
export function detectSkillLicense(text: string, declaration?: string): 'MIT' | 'Apache-2.0' | null;
export function inspectGithubSkill(value: string, selectedPath?: string | null, fetcher?: typeof fetch): Promise<SkillInspection>;
