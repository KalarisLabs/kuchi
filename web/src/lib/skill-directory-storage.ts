export interface SavedSkill {
  id: string;
  name: string;
  title: string;
  summary: string;
  repo: string;
  path: string;
  commit: string;
  license: string;
  markdown: string;
  files: { path: string; url: string }[];
  installCommand: string;
  sourceUrl: string;
  checkedAt: string;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('kuchi-personal-skills', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('skills', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('This browser could not open your skill collection. Export your collection before clearing browser data.'));
    request.onblocked = () => reject(new Error('Close other Kuchi tabs and try again.'));
  });
}

export async function savedSkills(): Promise<SavedSkill[]> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('skills', 'readonly');
    const request = transaction.objectStore('skills').getAll();
    transaction.oncomplete = () => { database.close(); resolve(request.result); };
    transaction.onerror = () => { database.close(); reject(new Error('Your saved skills could not be read.')); };
  });
}

export async function writeSkills(skills: SavedSkill[]): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('skills', 'readwrite');
    for (const skill of skills) transaction.objectStore('skills').put(skill);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(new Error('Your skill collection could not be saved.')); };
    transaction.onabort = transaction.onerror;
  });
}

export async function removeSkill(id: string): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('skills', 'readwrite');
    transaction.objectStore('skills').delete(id);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(new Error('The skill could not be removed.')); };
  });
}

export function validateSavedSkill(value: unknown): SavedSkill {
  if (!value || typeof value !== 'object') throw new Error('The collection contains an invalid skill.');
  const skill = value as Record<string, unknown>;
  const strings = ['id', 'name', 'title', 'summary', 'repo', 'path', 'commit', 'license', 'markdown', 'checkedAt'];
  if (!strings.every(key => typeof skill[key] === 'string') || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}\/[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/.test(String(skill.repo)) || !/^[a-f0-9]{40}$/.test(String(skill.commit)) || !['MIT', 'Apache-2.0'].includes(String(skill.license)) || String(skill.markdown).length > 256 * 1024 || String(skill.path).length > 500 || /(?:^|\/)\.\.(?:\/|$)|[\0\\]/.test(String(skill.path)) || !/(?:^|\/)SKILL\.md$/i.test(String(skill.path))) throw new Error('The collection contains invalid GitHub skill metadata.');
  if (skill.id !== `${skill.repo}/${skill.path}`) throw new Error('The collection contains a mismatched skill identifier.');
  const repo = String(skill.repo);
  const path = String(skill.path);
  const commit = String(skill.commit);
  const name = String(skill.name).slice(0, 100);
  const files = Array.isArray(skill.files) ? skill.files.filter(file => file && typeof file === 'object' && typeof file.path === 'string' && file.path.length < 500 && !/(?:^|\/)\.\.(?:\/|$)|[\0\\]/.test(file.path)).slice(0, 250).map(file => ({ path: String(file.path), url: `https://raw.githubusercontent.com/${repo}/${commit}/${String(file.path).split('/').map(encodeURIComponent).join('/')}` })) : [];
  return { id: String(skill.id), name, title: String(skill.title).slice(0, 200), summary: String(skill.summary).slice(0, 3000), repo, path, commit, license: String(skill.license), markdown: String(skill.markdown), files, checkedAt: String(skill.checkedAt), installCommand: `npx skills add ${repo} --skill ${name.replace(/[^A-Za-z0-9_-]/g, '')}`, sourceUrl: `https://github.com/${repo}/blob/${commit}/${path.split('/').map(encodeURIComponent).join('/')}` };
}
