import { newId, type Project } from "./project.mjs";
export interface LocalAsset {
  id: string;
  name: string;
  type: string;
  blob: Blob;
}
const DB_NAME = "kuchi-editor-v1";
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("projects", { keyPath: "id" });
      request.result.createObjectStore("assets", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(
        new Error(
          "Close another editor tab to finish opening project storage.",
        ),
      );
  });
}
async function transaction<T>(
  store: string,
  mode: IDBTransactionMode,
  work: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = work(tx.objectStore(store));
    tx.oncomplete = () => {
      db.close();
      resolve(request.result);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error ?? new Error("Storage operation cancelled."));
    };
  });
}
export const saveProject = (project: Project) =>
  transaction("projects", "readwrite", (store) =>
    store.put({ ...project, savedAt: Date.now() }),
  );
export const listProjects = () =>
  transaction<(Project & { savedAt?: number })[]>(
    "projects",
    "readonly",
    (store) => store.getAll(),
  );
export const saveAsset = (asset: LocalAsset) =>
  transaction("assets", "readwrite", (store) => store.put(asset));
export const getAsset = (id: string) =>
  transaction<LocalAsset | undefined>("assets", "readonly", (store) =>
    store.get(id),
  );
export async function projectAssets(project: Project) {
  const ids = new Set<string>();
  if (project.audio) ids.add(project.audio.assetId);
  for (const clip of project.clips)
    if (
      clip.component === "kuchi-image-slide" &&
      typeof clip.props.assetId === "string" &&
      clip.props.assetId
    )
      ids.add(clip.props.assetId);
  const entries = await Promise.all([...ids].map(getAsset));
  return entries.filter((asset): asset is LocalAsset => Boolean(asset));
}
export async function portableProject(project: Project) {
  const assets = await projectAssets(project);
  const files = await Promise.all(
    assets.map(async (asset) => {
      const bytes = new Uint8Array(await asset.blob.arrayBuffer());
      let binary = "";
      for (let index = 0; index < bytes.length; index += 32768)
        binary += String.fromCharCode(...bytes.subarray(index, index + 32768));
      return {
        id: asset.id,
        name: asset.name,
        type: asset.type,
        data: btoa(binary),
      };
    }),
  );
  return { ...project, assets: files };
}
export async function importAssets(value: unknown) {
  const entries = (value as { assets?: unknown })?.assets;
  if (entries === undefined) return new Map<string, string>();
  if (!Array.isArray(entries) || entries.length > 100)
    throw new Error("Invalid project media collection.");
  const prepared: LocalAsset[] = [];
  const imported = new Map<string, string>();
  for (const entry of entries) {
    if (
      !entry ||
      typeof entry.id !== "string" ||
      entry.id.length > 100 ||
      typeof entry.name !== "string" ||
      entry.name.length > 200 ||
      typeof entry.type !== "string" ||
      !/^(image\/(png|jpeg|webp|gif)|audio\/(mpeg|mp3|wav|x-wav|ogg|mp4|aac|webm|flac))$/.test(
        entry.type,
      ) ||
      typeof entry.data !== "string" ||
      entry.data.length > 70_000_000
    )
      throw new Error("Invalid or unsupported media in this project.");
    const binary = atob(entry.data);
    const data = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    if (imported.has(entry.id)) throw new Error("Duplicate project media ID.");
    const id = newId();
    imported.set(entry.id, id);
    prepared.push({
      id,
      name: entry.name,
      type: entry.type,
      blob: new Blob([data], { type: entry.type }),
    });
  }
  for (const asset of prepared) await saveAsset(asset);
  return imported;
}
