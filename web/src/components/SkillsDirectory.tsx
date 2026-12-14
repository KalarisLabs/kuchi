import { useEffect, useRef, useState } from 'react';
import type { DirectorySkill } from '../lib/skill-directory';
import { savedSkills, writeSkills, removeSkill, validateSavedSkill, type SavedSkill } from '../lib/skill-directory-storage';
import './SkillsDirectory.css';

interface Candidate { name: string; path: string }
interface Inspection { repo: string; commit: string; total: number; candidates: Candidate[]; skill?: SavedSkill }
interface Props { skills: DirectorySkill[] }
const pageFor = (id: string) => id === 'kuchi-product-launch-video' ? '/skills/product-launch-video' : `/skills/${id}`;
const sources = ['All sources', 'kuchi', 'launch-motion', 'snapcn', 'remocn', 'openmotion', 'motionvideo', 'anthropic', 'vercel'];

function download(filename: string, value: string, mime = 'application/json') {
  const url = URL.createObjectURL(new Blob([value], { type: mime }));
  const link = document.createElement('a'); link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function SkillsDirectory({ skills }: Props) {
  const [view, setView] = useState('Featured');
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('All sources');
  const [category, setCategory] = useState('All categories');
  const [license, setLicense] = useState('All licenses');
  const [agent, setAgent] = useState('All agents');
  const [limit, setLimit] = useState(24);
  const [personal, setPersonal] = useState<SavedSkill[]>([]);
  const [url, setUrl] = useState('');
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [path, setPath] = useState('');
  const [preview, setPreview] = useState<SavedSkill | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [storageReady, setStorageReady] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const inspectPanel = useRef<HTMLDetailsElement>(null);

  useEffect(() => { savedSkills().then(items => { setPersonal(items); setStorageReady(true); }).catch(error => setStatus(error.message)); }, []);

  const changeView = (value: string) => { setView(value); setLimit(24); };
  const publicItems = skills.filter(skill =>
    (view !== 'Featured' || skill.featured) &&
    (source === 'All sources' || skill.source === source) &&
    (category === 'All categories' || skill.category === category) &&
    (license === 'All licenses' || skill.license === license) &&
    (agent === 'All agents' || skill.agents.includes(agent)) &&
    `${skill.title} ${skill.summary} ${skill.originalName} ${skill.repo}`.toLowerCase().includes(query.toLowerCase()));
  const privateItems = personal.filter(skill => `${skill.title} ${skill.summary} ${skill.repo}`.toLowerCase().includes(query.toLowerCase()));

  async function inspect(repositoryUrl: string, selectedPath?: string) {
    setBusy(true); setStatus('Inspecting public GitHub files…'); setPreview(null);
    try {
      const response = await fetch('/api/skills/inspect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: repositoryUrl, ...(selectedPath ? { path: selectedPath } : {}) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The GitHub repository could not be inspected.');
      setInspection(data); setPath(selectedPath ?? data.candidates[0]?.path ?? '');
      if (data.skill) {
        const entry = validateSavedSkill(data.skill);
        setPreview(entry);
        const previous = personal.find(item => item.id === entry.id);
        setStatus(previous?.commit === entry.commit ? 'Your saved skill is already at this revision.' : 'Review the instructions and license, then save this revision to My Skills.');
      } else setStatus(data.candidates.length ? `Found ${data.total} skill${data.total === 1 ? '' : 's'}. Select one to preview.` : 'This public repository contains no SKILL.md files.');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'The GitHub repository could not be inspected.'); }
    finally { setBusy(false); }
  }

  async function savePreview() {
    if (!preview) return;
    try {
      await writeSkills([preview]);
      setPersonal(await savedSkills()); setStatus(`${preview.title} saved to My Skills.`);
      setPreview(null); changeView('My Skills');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'The skill could not be saved.'); }
  }

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); setStatus('Install command copied. Run it in your agent’s workspace.'); }
    catch { setStatus('Copy failed. Select the displayed command and copy it manually.'); }
  }

  async function importCollection(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('Choose a collection smaller than 10 MB.');
      const data = JSON.parse(await file.text());
      if (data.version !== 1 || !Array.isArray(data.skills) || data.skills.length > 200) throw new Error('Choose a Kuchi skill collection containing at most 200 skills.');
      const entries = data.skills.map(validateSavedSkill);
      await writeSkills(entries); setPersonal(await savedSkills()); changeView('My Skills'); setStatus(`Imported ${entries.length} skills.`);
    } catch (error) { setStatus(error instanceof Error ? error.message : 'The collection could not be imported.'); }
    if (importInput.current) importInput.current.value = '';
  }

  return <div className="skills-directory">
    <div className="sd-actions">
      <nav aria-label="Skill collections">{['Featured', 'Browse', 'My Skills'].map(label => <button type="button" key={label} aria-pressed={view === label} onClick={() => changeView(label)}>{label}{label === 'My Skills' ? ` (${personal.length})` : ''}</button>)}</nav>
      <button type="button" className="sd-primary" onClick={() => { if (inspectPanel.current) inspectPanel.current.open = true; inspectPanel.current?.scrollIntoView({ block: 'start' }); }}>Add skill from GitHub</button>
    </div>
    <div className="sd-filters">
      <label className="sd-search">Search skills<input type="search" value={query} placeholder="Motion, product launch, captions…" onChange={event => { setQuery(event.target.value); setLimit(24); }} /></label>
      {view !== 'My Skills' && <>
        <label>Source<select aria-label="Source" value={source} onChange={event => { setSource(event.target.value); setLimit(24); }}>{sources.map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Category<select aria-label="Category" value={category} onChange={event => { setCategory(event.target.value); setLimit(24); }}>{['All categories', ...new Set(skills.map(item => item.category))].map(value => <option key={value}>{value}</option>)}</select></label>
        <label>License<select aria-label="License" value={license} onChange={event => { setLicense(event.target.value); setLimit(24); }}>{['All licenses', 'MIT', 'Apache-2.0'].map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Agent<select aria-label="Agent" value={agent} onChange={event => { setAgent(event.target.value); setLimit(24); }}>{['All agents', 'Claude Code', 'Codex', 'Cursor', 'Other agents'].map(value => <option key={value}>{value}</option>)}</select></label>
      </>}
    </div>
    {view === 'My Skills' ? <>
      <div className="sd-personal-actions"><p>Saved in this browser. Installing a skill is a separate action in your agent.</p><button type="button" disabled={!personal.length} onClick={() => download('kuchi-skills.json', JSON.stringify({ version: 1, skills: personal }, null, 2))}>Export collection</button><button type="button" disabled={!storageReady} onClick={() => importInput.current?.click()}>Import collection</button><input hidden ref={importInput} type="file" accept="application/json,.json" onChange={event => void importCollection(event.target.files?.[0])} /></div>
      <p>{privateItems.length} saved skills</p>
      {!privateItems.length && <p className="sd-empty">Add a GitHub skill to build your collection.</p>}
      <ul className="sd-grid">{privateItems.map(skill => <li className="sd-card" key={skill.id}>
        <p className="sd-origin">{skill.repo} · {skill.license}</p><h2>{skill.title}</h2><p className="sd-summary">{skill.summary}</p><code className="sd-command">{skill.installCommand}</code>
        <div className="sd-card-actions"><button type="button" onClick={() => void copy(skill.installCommand)}>Copy install</button><button type="button" onClick={() => download(`${skill.name.replace(/[^a-z0-9_-]/gi, '-')}.md`, skill.markdown, 'text/markdown')}>Download</button><a href={skill.sourceUrl} target="_blank" rel="noopener noreferrer">Source ↗</a></div>
        <details><summary>Read saved instructions</summary><pre className="sd-instructions">{skill.markdown}</pre></details>
        <div className="sd-card-actions"><button type="button" disabled={busy} onClick={() => { setUrl(`https://github.com/${skill.repo}`); if (inspectPanel.current) inspectPanel.current.open = true; void inspect(`https://github.com/${skill.repo}`, skill.path); inspectPanel.current?.scrollIntoView({ block: 'start' }); }}>Check for updates</button><button type="button" onClick={async () => { try { await removeSkill(skill.id); setPersonal(await savedSkills()); setStatus('Skill removed from this browser.'); } catch (error) { setStatus(error instanceof Error ? error.message : 'Removal failed.'); } }}>Remove</button><a href={`https://github.com/KalarisLabs/kuchi/issues/new?title=${encodeURIComponent(`Skill submission: ${skill.name}`)}&body=${encodeURIComponent(`Please review this public skill for Kuchi.\n\nRepository: https://github.com/${skill.repo}\nPath: ${skill.path}\nRevision: ${skill.commit}\nLicense: ${skill.license}\n\nWhy it would help Kuchi users:\n`)}`} target="_blank" rel="noopener noreferrer">Submit to Kuchi ↗</a></div>
      </li>)}</ul>
    </> : <>
      <p className="sd-count">{publicItems.length} skills · reviewed source and license records</p>
      {!publicItems.length && <p className="sd-empty">No skills match these filters. Try Browse or clear your search.</p>}
      <ul className="sd-grid">{publicItems.slice(0, limit).map(skill => <li className="sd-card" key={skill.id}>
        <p className="sd-origin">{skill.source} · {skill.license}</p><h2><a href={pageFor(skill.id)}>{skill.title}</a></h2><p className="sd-summary">{skill.summary}</p><p className="sd-prerequisites">{skill.prerequisites}</p><code className="sd-command">{skill.installCommand}</code>
        <div className="sd-card-actions"><a href={pageFor(skill.id)}>Read skill →</a><button type="button" onClick={() => void copy(skill.installCommand)}>Copy install</button><a href={`https://github.com/${skill.repo}/blob/${skill.commit || 'main'}/${skill.path}`} target="_blank" rel="noopener noreferrer">Source ↗</a></div>
      </li>)}</ul>
      {publicItems.length > limit && <button type="button" className="sd-load" onClick={() => setLimit(value => value + 24)}>Show 24 more</button>}
    </>}
    <details className="sd-inspector" ref={inspectPanel}>
      <summary>Add a skill from GitHub</summary>
      <p>Paste a public repository or SKILL.md link. Review the pinned instructions before saving. Your agent decides whether to install or activate them.</p>
      <form onSubmit={event => { event.preventDefault(); void inspect(url); }}><label>GitHub URL<input type="url" required value={url} onChange={event => { setUrl(event.target.value); setInspection(null); setPreview(null); }} placeholder="https://github.com/owner/repository" /></label><button type="submit" disabled={busy}>{busy ? 'Inspecting…' : 'Find skills'}</button></form>
      {inspection && !preview && inspection.candidates.length > 0 && <div className="sd-selection"><label>Choose a skill<select aria-label="Choose a skill" value={path} onChange={event => setPath(event.target.value)}>{inspection.candidates.map(candidate => <option key={candidate.path} value={candidate.path}>{candidate.name} — {candidate.path}</option>)}</select></label><button type="button" disabled={busy || !path} onClick={() => void inspect(url, path)}>Preview skill</button></div>}
      {preview && <section className="sd-preview" aria-label="Skill review"><h2>{preview.title}</h2><p>{preview.repo} · {preview.license}</p><p>{preview.summary}</p><p className="sd-revision">Revision <code>{preview.commit}</code></p><p>{preview.files.length} supporting file links</p><pre className="sd-instructions">{preview.markdown}</pre><button type="button" className="sd-primary" disabled={!storageReady || busy} onClick={() => void savePreview()}>{personal.some(item => item.id === preview.id) ? 'Save reviewed update' : 'Save to My Skills'}</button></section>}
    </details>
    <p className="sd-status" role="status" aria-live="polite">{status}</p>
  </div>;
}
