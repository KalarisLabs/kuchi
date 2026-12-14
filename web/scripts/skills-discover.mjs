// Produces a reviewable candidate report. Importing candidates is a separate reviewed step.
import { writeFile } from 'node:fs/promises';
import catalog from '../../agent/skills/catalog.json' with { type: 'json' };
const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'Kuchi-Skill-Discovery/1.0' };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
const query = 'topic:agent-skills stars:>50 archived:false';
const request = await fetch(`https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=30`, { headers, signal: AbortSignal.timeout(20000), redirect: 'error' });
if (!request.ok) throw new Error(`GitHub discovery returned ${request.status}. Retry after its rate-limit reset.`);
const data = await request.json();
const known = new Set(catalog.items.map(item => item.repo.toLowerCase()));
const relevant = /motion|video|animation|design|frontend|creative|skill/i;
const report = {
  version: 1, checkedAt: new Date().toISOString(), query,
  candidates: data.items.filter(item => relevant.test(`${item.name} ${item.description ?? ''}`)).map(item => ({
    repo: item.full_name, description: item.description, stars: item.stargazers_count,
    updatedAt: item.updated_at, repositoryLicense: item.license?.spdx_id ?? null,
    status: known.has(item.full_name.toLowerCase()) ? 'already-reviewed' : 'needs-review',
    nextStep: 'Inspect SKILL.md, nested licenses and supporting media before adding a pinned source to skills-import.mjs.',
  })),
};
const output = process.argv[2];
if (output) await writeFile(output, JSON.stringify(report, null, 2) + '\n');
else console.log(JSON.stringify(report, null, 2));
