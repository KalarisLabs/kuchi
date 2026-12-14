// Public GitHub inspection only. Skill contents are returned as data and never run.
const LIMITS = { tree: 12 * 1024 * 1024, text: 256 * 1024, skills: 500 };
const identity = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/;
const sha = /^[a-f0-9]{40}$/;
const githubCache = new Map();
let cachedBytes = 0;
const CACHE_BYTES = 6 * 1024 * 1024;

export function parseSkillUrl(value) {
  if (typeof value !== 'string' || value.length > 1500) throw new Error('Enter a public GitHub repository or SKILL.md link.');
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !['github.com', 'raw.githubusercontent.com'].includes(url.hostname)) throw new Error('Use an HTTPS github.com or raw.githubusercontent.com link.');
  const pieces = decodeURIComponent(url.pathname).split('/').filter(Boolean);
  if (/%2f/i.test(url.pathname)) throw new Error('For branch names containing slashes, use a commit SHA in the GitHub link.');
  if (pieces.some(piece => ['.', '..'].includes(piece)) || !identity.test(pieces[0] ?? '') || !identity.test(pieces[1] ?? '')) throw new Error('Invalid GitHub repository path.');
  const repo = pieces.slice(0, 2).join('/').replace(/\.git$/, '');
  if (url.hostname === 'raw.githubusercontent.com') return { repo, ref: pieces[2], path: pieces.slice(3).join('/') };
  if (pieces.length === 2) return { repo, ref: null, path: null };
  if (!['blob', 'tree'].includes(pieces[2]) || !pieces[3]) throw new Error('Link to a repository, skill folder, or SKILL.md file.');
  return { repo, ref: pieces[3], path: pieces.slice(4).join('/') || null };
}

export function skillFrontmatter(markdown, fallback = 'GitHub skill') {
  const frontmatter = markdown.match(/^---\s*\n([\s\S]*?)\n---(?:\n|$)/)?.[1] ?? '';
  const field = key => frontmatter.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'))?.[1]?.replace(/^['"]|['"]$/g, '').trim() ?? '';
  const name = field('name') || fallback;
  let description = field('description');
  if (/^[>|]-?$/.test(description)) description = frontmatter.match(/^description:\s*[>|]-?\s*\n((?:[ \t]+[^\n]*\n?)*)/m)?.[1]?.replace(/\s+/g, ' ').trim() ?? '';
  return { name, description, license: field('license') };
}

export function detectSkillLicense(text, declaration = '') {
  if (/commons clause|non[- ]commercial|business source license|proprietary|may not (?:re)?distribute/i.test(text) ||
      /proprietary|commercial|non[- ]commercial/i.test(declaration)) return null;
  if (text.includes('Permission is hereby granted, free of charge') || declaration === 'MIT') return 'MIT';
  if ((text.includes('Apache License') && text.includes('Version 2.0')) || declaration === 'Apache-2.0') return 'Apache-2.0';
  return null;
}

async function boundedText(response, maximum) {
  if (response.status >= 300 && response.status < 400) throw new Error('GitHub redirected this URL. Use the repository’s current canonical GitHub URL.');
  if (!response.ok) throw new Error(response.status === 403 || response.status === 429 ? 'GitHub is rate limiting requests. Try again later.' : response.status === 404 ? 'The public repository or file was not found.' : `GitHub returned ${response.status}.`);
  if (Number(response.headers.get('content-length')) > maximum) throw new Error('This GitHub response is too large to inspect.');
  const reader = response.body?.getReader();
  if (!reader) throw new Error('GitHub returned an empty response.');
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximum) throw new Error('This GitHub response is too large to inspect.');
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function inspectGithubSkill(value, selectedPath = null, fetcher = fetch) {
  const parsed = parseSkillUrl(value);
  const request = async (url, limit = LIMITS.text) => {
    const now = Date.now();
    // Reuse repository trees across previews without consuming GitHub's public quota.
    const held = fetcher === fetch ? githubCache.get(url) : null;
    if (held?.expires > now) return held.text;
    if (held) { cachedBytes -= held.size; githubCache.delete(url); }
    const text = await boundedText(await fetcher(url, {
      headers: { 'User-Agent': 'Kuchi-Skill-Inspector/1.0', Accept: 'application/vnd.github+json' },
      redirect: 'manual', signal: AbortSignal.timeout(15000),
    }), limit);
    const size = new TextEncoder().encode(text).byteLength;
    if (fetcher === fetch && size < CACHE_BYTES) {
      while (cachedBytes + size > CACHE_BYTES || githubCache.size >= 30) {
        const key = githubCache.keys().next().value;
        const entry = githubCache.get(key);
        cachedBytes -= entry.size;
        githubCache.delete(key);
      }
      githubCache.set(url, { text, size, expires: now + 10 * 60000 });
      cachedBytes += size;
    }
    return text;
  };
  const repository = JSON.parse(await request(`https://api.github.com/repos/${parsed.repo}`));
  if (repository.private) throw new Error('Choose a public repository.');
  if (typeof repository.full_name === 'string' && repository.full_name.toLowerCase() === parsed.repo.toLowerCase()) parsed.repo = repository.full_name;
  const ref = parsed.ref ?? repository.default_branch;
  if (typeof ref !== 'string' || ref.length > 150) throw new Error('Invalid repository revision.');
  const tree = JSON.parse(await request(`https://api.github.com/repos/${parsed.repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`, LIMITS.tree).catch(error => {
    if (error.message.includes('not found')) throw new Error('The revision was not found. For a branch name containing slashes, use its commit SHA in the GitHub link.');
    throw error;
  }));
  if (tree.truncated || !sha.test(tree.sha ?? '') || !Array.isArray(tree.tree)) throw new Error('The repository is too large to inspect. Link directly to a smaller skills repository.');
  const commit = tree.sha;
  const repositoryId = parsed.repo.toLowerCase();
  const permittedSkill = path => {
    // These repositories explicitly separate public skill code from paid material.
    if (repositoryId === 'motionvideohq/motionvideo.xyz') return ['apps/web/content/skill.md', '.agents/skills/cinematic-shot/SKILL.md'].includes(path);
    if (repositoryId === 'shadcn-labs/snapcn') return /^skills\/[^/]+\/SKILL\.md$/.test(path);
    if (repositoryId === 'abubakrchan/product-launch-motion') return ['SKILL.md', 'legacy/SKILL.md'].includes(path);
    return true;
  };
  const blobs = tree.tree.filter(file => file.type === 'blob' && typeof file.path === 'string');
  const allowedPath = path => typeof path === 'string' && path.length <= 500 && !path.split('/').some(piece => !piece || ['.', '..'].includes(piece)) && !/[\0\\]/.test(path);
  const paths = blobs.map(file => file.path).filter(allowedPath);
  const skills = paths.filter(path => /(?:^|\/)SKILL\.md$/i.test(path) && permittedSkill(path));
  const under = parsed.path && !/SKILL\.md$/i.test(parsed.path) ? parsed.path.replace(/\/$/, '') + '/' : null;
  const candidates = skills.filter(path => !under || path.startsWith(under)).slice(0, LIMITS.skills).map(path => ({ path, name: path.split('/').slice(-2, -1)[0] ?? repository.name }));
  if (parsed.path && /SKILL\.md$/i.test(parsed.path) && !permittedSkill(parsed.path)) throw new Error('This path is outside the repository’s verified public skill collection. Choose one of its redistributable skills.');
  const chosen = selectedPath ?? (/SKILL\.md$/i.test(parsed.path ?? '') ? parsed.path : null);
  const base = { repo: parsed.repo, commit, stars: Number(repository.stargazers_count) || 0, checkedAt: new Date().toISOString(), total: skills.length, candidates };
  if (!chosen) return base;
  if (!permittedSkill(chosen)) throw new Error('This path is outside the repository’s verified public skill collection.');
  if (!allowedPath(chosen) || !skills.includes(chosen) || (under && !chosen.startsWith(under))) throw new Error('Select an available SKILL.md file from this repository.');
  const raw = path => `https://raw.githubusercontent.com/${parsed.repo}/${commit}/${path.split('/').map(encodeURIComponent).join('/')}`;
  const markdown = await request(raw(chosen));
  if (!markdown.startsWith('---')) throw new Error('This file is missing Agent Skills frontmatter.');
  const frontmatter = skillFrontmatter(markdown);
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(frontmatter.name) || !frontmatter.description) throw new Error('The skill needs a valid Agent Skills name and description.');
  const folder = chosen.includes('/') ? chosen.slice(0, chosen.lastIndexOf('/')) : '';
  const ancestors = folder ? folder.split('/').map((_, index, segments) => segments.slice(0, segments.length - index).join('/')) : [];
  const licensePath = [...ancestors, ''].map(ancestor => paths.find(path => new RegExp(`^(LICENSE|LICENCE)(?:\\.(?:txt|md))?$`, 'i').test(ancestor ? path.startsWith(ancestor + '/') ? path.slice(ancestor.length + 1) : '' : path))).find(Boolean);
  const licenseText = licensePath ? await request(raw(licensePath)) : '';
  const license = detectSkillLicense(licenseText, frontmatter.license);
  if (!license) throw new Error('A MIT or Apache-2.0 license could not be verified for this skill.');
  const files = paths.filter(path => folder ? path.startsWith(folder + '/') : /^(SKILL\.md|references\/|LICENSE|NOTICE)/i.test(path)).slice(0, 250).map(path => ({ path, url: raw(path) }));
  return { ...base, skill: {
    id: `${parsed.repo}/${chosen}`, name: frontmatter.name, title: frontmatter.name.replace(/-/g, ' '),
    summary: frontmatter.description, repo: parsed.repo, path: chosen, commit, license,
    licensePath: licensePath ?? chosen, licenseText, markdown, files, category: 'My skills',
    source: parsed.repo.split('/')[0], originalName: frontmatter.name,
    installCommand: `npx skills add ${parsed.repo} --skill ${frontmatter.name.replace(/[^A-Za-z0-9_-]/g, '')}`,
    sourceUrl: `https://github.com/${parsed.repo}/blob/${commit}/${chosen}`,
    checkedAt: base.checkedAt,
  } };
}
