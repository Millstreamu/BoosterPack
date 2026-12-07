/**
 * Keep assets in sync with a folder on disk (Chrome/Edge File System Access API).
 * Files are matched to assets by name, ignoring the extension: "attack.png" updates the asset "attack".
 */
import { del, get, set } from 'idb-keyval';
import { baseName, importImageFiles, isImageFile, replaceAssetFromFiles } from '../ui/actions';
import { useStore } from './store';

/* eslint-disable @typescript-eslint/no-explicit-any */
type DirHandle = any;

export interface FolderState {
  supported: boolean;
  status: 'off' | 'watching' | 'needs-permission';
  folder: string | null;
  matched: number;
  unmatched: string[];
}

const POLL_MS = 2000;
const key = (projectId: string) => `boosterpack:folder:${projectId}`;

class FolderWatcher {
  private handle: DirHandle | null = null;
  private projectId: string | null = null;
  private seen = new Map<string, number>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private scanning = false;
  private listeners = new Set<() => void>();
  state: FolderState = {
    supported: typeof (window as any).showDirectoryPicker === 'function',
    status: 'off',
    folder: null,
    matched: 0,
    unmatched: [],
  };

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  private setState(patch: Partial<FolderState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  /** Re-attach the folder linked to this project, if any. */
  async restore(projectId: string) {
    if (this.projectId === projectId) return;
    this.stop();
    this.projectId = projectId;
    this.handle = null;
    this.setState({ status: 'off', folder: null, matched: 0, unmatched: [] });
    if (!this.state.supported) return;
    const h = (await get(key(projectId))) as DirHandle | undefined;
    if (!h || this.projectId !== projectId) return;
    this.handle = h;
    const perm = await h.queryPermission?.({ mode: 'read' });
    if (perm === 'granted') this.start(false);
    else this.setState({ status: 'needs-permission', folder: h.name });
  }

  async link() {
    const projectId = useStore.getState().project.id;
    const h = await (window as any).showDirectoryPicker({ id: 'boosterpack-assets', mode: 'read' });
    this.stop();
    this.projectId = projectId;
    this.handle = h;
    await set(key(projectId), h);
    this.start(true);
  }

  async reconnect() {
    if (!this.handle) return;
    const perm = await this.handle.requestPermission?.({ mode: 'read' });
    if (perm === 'granted') this.start(true);
  }

  async unlink() {
    this.stop();
    if (this.projectId) await del(key(this.projectId));
    this.handle = null;
    this.setState({ status: 'off', folder: null, matched: 0, unmatched: [] });
  }

  /** Replace every matching asset from the folder right now. */
  syncNow() {
    return this.scan(true);
  }

  async importNew() {
    const files = await this.files();
    const have = new Set(useStore.getState().project.assets.map((a) => a.name.toLowerCase()));
    const fresh = files.filter((f) => !have.has(baseName(f.name).toLowerCase()));
    const added = await importImageFiles(fresh);
    for (const f of fresh) this.seen.set(f.name, f.lastModified);
    await this.scan(false);
    return added.length;
  }

  private start(initialSync: boolean) {
    this.setState({ status: 'watching', folder: this.handle?.name ?? null });
    this.seen.clear();
    this.scan(initialSync);
    this.timer = setInterval(() => {
      if (document.visibilityState === 'visible') this.scan(false);
    }, POLL_MS);
  }

  private stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async files(): Promise<File[]> {
    const out: File[] = [];
    if (!this.handle) return out;
    for await (const entry of this.handle.values()) {
      if (entry.kind !== 'file') continue;
      const f: File = await entry.getFile();
      if (isImageFile(f)) out.push(f);
    }
    return out;
  }

  private async scan(force: boolean) {
    if (!this.handle || this.scanning) return;
    this.scanning = true;
    try {
      const files = await this.files();
      const assets = useStore.getState().project.assets;
      const byName = new Map(assets.map((a) => [a.name.toLowerCase(), a]));
      const changed: { assetId: string; file: File }[] = [];
      const unmatched: string[] = [];
      let matched = 0;
      for (const f of files) {
        const a = byName.get(baseName(f.name).toLowerCase());
        if (!a) {
          unmatched.push(f.name);
          continue;
        }
        matched++;
        const prev = this.seen.get(f.name);
        if (force || (prev !== undefined && f.lastModified > prev)) changed.push({ assetId: a.id, file: f });
        this.seen.set(f.name, f.lastModified);
      }
      this.setState({ matched, unmatched });
      if (changed.length) {
        await replaceAssetFromFiles(changed);
        if (!force || changed.length) {
          const names = changed.map((c) => baseName(c.file.name));
          useStore.getState().showToast(`Updated ${names.length > 3 ? `${names.length} images` : names.join(', ')} from “${this.handle.name}”`);
        }
      }
    } catch (e) {
      // permission revoked or folder moved
      console.warn('Folder watch failed', e);
      this.stop();
      this.setState({ status: 'needs-permission' });
    } finally {
      this.scanning = false;
    }
  }
}

export const folderWatcher = new FolderWatcher();
