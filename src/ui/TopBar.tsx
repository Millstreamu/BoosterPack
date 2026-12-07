import { useEffect, useState } from 'react';
import { createStarterProject } from '../model/defaults';
import { loadProjectFonts } from '../render/fonts';
import { useStore } from '../store/store';
import {
  deleteBrowserProject,
  forgetFileHandle,
  listBrowserProjects,
  loadBrowserProject,
  openProjectFile,
  saveProjectFile,
  saveToBrowser,
  type ProjectMeta,
} from '../store/persistence';
import { Menu, Seg } from './controls';
import { startImport } from './ImportDialog';
import { Icon } from './Icon';

export async function saveFile(saveAs = false) {
  const s = useStore.getState();
  try {
    const name = await saveProjectFile(s.project, saveAs);
    if (name) {
      s.markSaved(name);
      s.showToast(`Saved ${name}`);
    }
  } catch (e) {
    s.showToast(`Could not save: ${(e as Error).message}`, 'error');
  }
}

export async function openFile() {
  const s = useStore.getState();
  try {
    const res = await openProjectFile();
    if (!res) return;
    await loadProjectFonts(res.project.fonts);
    await saveToBrowser(res.project);
    s.setProject(res.project, { fileName: res.name });
    s.showToast(`Opened ${res.name}`);
  } catch (e) {
    s.showToast(`Could not open: ${(e as Error).message}`, 'error');
  }
}

export async function newProject() {
  const s = useStore.getState();
  await saveToBrowser(s.project);
  const p = createStarterProject('Untitled Card Game');
  forgetFileHandle();
  await saveToBrowser(p);
  s.setProject(p);
  s.setUI({ projectsOpen: false, leftTab: 'cards' });
  s.showToast('New project created (with sample cards you can edit or delete)');
}

export function TopBar() {
  const name = useStore((s) => s.project.name);
  const dirty = useStore((s) => s.dirty);
  const fileName = useStore((s) => s.fileName);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const view = useStore((s) => s.view);
  const s = useStore.getState();

  return (
    <div className="topbar">
      <div className="brand">
        <span className="brand-mark" />
        BoosterPack
      </div>
      <Menu
        button={(open, toggle) => (
          <button className={`btn ghost sm${open ? ' active' : ''}`} onClick={toggle}>
            File <Icon name="chevron" size={12} />
          </button>
        )}
      >
        {(close) => (
          <>
            <button onClick={() => (close(), newProject())}>
              <Icon name="plus" size={14} /> New project
            </button>
            <button onClick={() => (close(), openFile())}>
              <Icon name="folder" size={14} /> Open project file… <span className="hint">⌘O</span>
            </button>
            <button onClick={() => (close(), startImport())}>
              <Icon name="upload" size={14} /> Import templates & cards from file…
            </button>
            <hr />
            <button onClick={() => (close(), saveFile())}>
              <Icon name="save" size={14} /> Save <span className="hint">⌘S</span>
            </button>
            <button onClick={() => (close(), saveFile(true))}>
              <Icon name="save" size={14} /> Save as… <span className="hint">⇧⌘S</span>
            </button>
            <hr />
            <button onClick={() => (close(), s.setUI({ projectsOpen: true }))}>
              <Icon name="layers" size={14} /> Projects in this browser…
            </button>
            <button onClick={() => (close(), s.setUI({ exportOpen: true }))}>
              <Icon name="download" size={14} /> Export… <span className="hint">⌘E</span>
            </button>
          </>
        )}
      </Menu>
      <input className="project-name" value={name} onChange={(e) => s.update((d) => void (d.name = e.target.value), 'project-name')} />
      <button className="btn ghost icon" disabled={!canUndo} onClick={s.undo} title="Undo (⌘Z)">
        <Icon name="undo" />
      </button>
      <button className="btn ghost icon" disabled={!canRedo} onClick={s.redo} title="Redo (⇧⌘Z)">
        <Icon name="redo" />
      </button>
      <div className="spacer" />
      <Seg
        value={view}
        onChange={(v) => s.setUI({ view: v })}
        options={[
          { value: 'design', label: <><Icon name="design" size={14} /> Design</>, title: 'Visual editor' },
          { value: 'table', label: <><Icon name="table" size={14} /> Table</>, title: 'Edit many cards at once, import/export CSV' },
        ]}
      />
      <div className="spacer" />
      <span className={`save-state${dirty && fileName ? ' dirty' : ''}`} title="Everything autosaves in this browser. Save writes a .boosterpack file.">
        {fileName ? (dirty ? `${fileName} · unsaved changes` : `${fileName} · saved`) : 'Autosaved in browser'}
      </span>
      <button className="btn" onClick={() => saveFile()} title="Save project file (⌘S)">
        <Icon name="save" size={14} /> Save
      </button>
      <button className="btn primary" onClick={() => s.setUI({ exportOpen: true })}>
        <Icon name="download" size={14} /> Export
      </button>
    </div>
  );
}

export function ProjectsDialog() {
  const project = useStore((s) => s.project);
  const setUI = useStore((s) => s.setUI);
  const [list, setList] = useState<ProjectMeta[] | null>(null);
  const refresh = () => listBrowserProjects().then(setList);
  useEffect(() => {
    saveToBrowser(useStore.getState().project).then(refresh);
  }, []);

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && setUI({ projectsOpen: false })}>
      <div className="modal" style={{ width: 560 }}>
        <div className="modal-head">
          <Icon name="layers" />
          <h2>Projects in this browser</h2>
          <button className="btn ghost icon" onClick={() => setUI({ projectsOpen: false })}>
            <Icon name="x" />
          </button>
        </div>
        <div className="modal-body" style={{ flexDirection: 'column', gap: 4 }}>
          {list?.map((m) => (
            <div key={m.id} className={`list-item${m.id === project.id ? ' on' : ''}`}>
              <Icon name="cards" />
              <div className="grow">
                <div style={{ fontWeight: 600 }}>{m.name}</div>
                <div className="sub">
                  {m.cardCount} cards · edited {new Date(m.updatedAt).toLocaleString()}
                </div>
              </div>
              {m.id === project.id ? (
                <span className="sub">Open</span>
              ) : (
                <>
                  <button
                    className="btn sm"
                    onClick={async () => {
                      const p = await loadBrowserProject(m.id);
                      if (!p) return;
                      await loadProjectFonts(p.fonts);
                      forgetFileHandle();
                      useStore.getState().setProject(p);
                      setUI({ projectsOpen: false });
                    }}
                  >
                    Open
                  </button>
                  <button
                    className="btn ghost sm icon danger"
                    title="Delete from browser"
                    onClick={async () => {
                      if (!confirm(`Delete “${m.name}” from this browser? This can’t be undone (project files you saved are not affected).`)) return;
                      await deleteBrowserProject(m.id);
                      refresh();
                    }}
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
        <div className="modal-foot">
          <span className="help" style={{ flex: 1 }}>
            Projects autosave here. Save a file to back them up.
          </span>
          <button className="btn" onClick={() => (setUI({ projectsOpen: false }), openFile())}>
            <Icon name="folder" size={14} /> Open file…
          </button>
          <button className="btn primary" onClick={newProject}>
            <Icon name="plus" size={14} /> New project
          </button>
        </div>
      </div>
    </div>
  );
}
