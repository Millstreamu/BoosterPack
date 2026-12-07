import { del, get, set } from 'idb-keyval';
import { migrateProject } from '../model/defaults';
import type { Project } from '../model/types';
import { slugify } from '../model/util';

export interface ProjectMeta {
  id: string;
  name: string;
  updatedAt: number;
  cardCount: number;
}

const INDEX_KEY = 'boosterpack:index';
const LAST_KEY = 'boosterpack:last';

export async function listBrowserProjects(): Promise<ProjectMeta[]> {
  const list = ((await get(INDEX_KEY)) as ProjectMeta[] | undefined) ?? [];
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveToBrowser(p: Project): Promise<void> {
  await set(`boosterpack:project:${p.id}`, p);
  const list = ((await get(INDEX_KEY)) as ProjectMeta[] | undefined) ?? [];
  const meta: ProjectMeta = { id: p.id, name: p.name, updatedAt: p.updatedAt, cardCount: p.cards.length };
  const i = list.findIndex((m) => m.id === p.id);
  if (i >= 0) list[i] = meta;
  else list.push(meta);
  await set(INDEX_KEY, list);
  localStorage.setItem(LAST_KEY, p.id);
}

export async function loadBrowserProject(id: string): Promise<Project | null> {
  const p = (await get(`boosterpack:project:${id}`)) as Project | undefined;
  return p ? migrateProject(p) : null;
}

export async function loadLastProject(): Promise<Project | null> {
  const id = localStorage.getItem(LAST_KEY);
  if (id) {
    const p = await loadBrowserProject(id);
    if (p) return p;
  }
  const list = await listBrowserProjects();
  return list[0] ? loadBrowserProject(list[0].id) : null;
}

export async function deleteBrowserProject(id: string): Promise<void> {
  await del(`boosterpack:project:${id}`);
  const list = ((await get(INDEX_KEY)) as ProjectMeta[] | undefined) ?? [];
  await set(
    INDEX_KEY,
    list.filter((m) => m.id !== id),
  );
}

// ---------------------------------------------------------------------------
// Project files on disk (.boosterpack = JSON with embedded images & fonts)
// ---------------------------------------------------------------------------

type FileHandle = {
  name: string;
  createWritable: () => Promise<{ write: (d: Blob) => Promise<void>; close: () => Promise<void> }>;
  getFile: () => Promise<File>;
};

let currentHandle: FileHandle | null = null;

const FILE_TYPES = [{ description: 'BoosterPack project', accept: { 'application/json': ['.boosterpack'] } }];

function hasFsApi(): boolean {
  return typeof (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker === 'function';
}

export function forgetFileHandle() {
  currentHandle = null;
}

export async function saveProjectFile(p: Project, saveAs = false): Promise<string | null> {
  const blob = new Blob([JSON.stringify(p)], { type: 'application/json' });
  const suggested = `${slugify(p.name)}.boosterpack`;
  if (hasFsApi()) {
    try {
      if (!currentHandle || saveAs) {
        currentHandle = await (window as unknown as { showSaveFilePicker: (o: unknown) => Promise<FileHandle> }).showSaveFilePicker({
          suggestedName: suggested,
          types: FILE_TYPES,
        });
      }
      const w = await currentHandle.createWritable();
      await w.write(blob);
      await w.close();
      return currentHandle.name;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null;
      throw e;
    }
  }
  downloadBlob(blob, suggested);
  return suggested;
}

export async function openProjectFile(): Promise<{ project: Project; name: string } | null> {
  let file: File | null = null;
  if (typeof (window as unknown as { showOpenFilePicker?: unknown }).showOpenFilePicker === 'function') {
    try {
      const [h] = await (window as unknown as { showOpenFilePicker: (o: unknown) => Promise<FileHandle[]> }).showOpenFilePicker({
        types: FILE_TYPES,
      });
      currentHandle = h;
      file = await h.getFile();
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null;
      throw e;
    }
  } else {
    file = await pickFile('.boosterpack,application/json');
    if (!file) return null;
  }
  const text = await file.text();
  const raw = JSON.parse(text) as Project;
  if (!raw || raw.version !== 1 || !Array.isArray(raw.templates)) throw new Error('This is not a BoosterPack project file.');
  return { project: migrateProject(raw), name: file.name };
}

/** Read a .boosterpack without making it the file that Save writes to (for importing parts of it). */
export async function readProjectFile(): Promise<{ project: Project; name: string } | null> {
  const file = await pickFile('.boosterpack,application/json');
  if (!file) return null;
  const raw = JSON.parse(await file.text()) as Project;
  if (!raw || raw.version !== 1 || !Array.isArray(raw.templates)) throw new Error('This is not a BoosterPack project file.');
  return { project: migrateProject(raw), name: file.name };
}

export function pickFile(accept: string, multiple = false): Promise<File | null> {
  return pickFiles(accept, multiple).then((f) => f[0] ?? null);
}

export function pickFiles(accept: string, multiple = true): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.onchange = () => resolve(input.files ? [...input.files] : []);
    input.oncancel = () => resolve([]);
    input.click();
  });
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
