import { useEffect, useState } from 'react';
import { createStarterProject, migrateProject } from './model/defaults';
import { loadBuiltinFonts, loadProjectFonts } from './render/fonts';
import { clearMeasureCache } from './render/textLayout';
import { folderWatcher } from './store/folderWatch';
import { loadBrowserProject, loadLastProject, saveToBrowser } from './store/persistence';
import { getActiveTemplate, getPreviewCard, useStore } from './store/store';
import { copySelected, deleteSelected, duplicateCard, duplicateSelected, groupSelected, nudgeSelected, pasteClipboard, ungroup } from './ui/actions';
import { Canvas } from './ui/Canvas';
import { CardInspector } from './ui/CardInspector';
import { ExportDialog } from './ui/ExportDialog';
import { ImportDialog } from './ui/ImportDialog';
import { LeftPanel } from './ui/LeftPanel';
import { TableView } from './ui/TableView';
import { TemplateInspector } from './ui/TemplateInspector';
import { openFile, ProjectsDialog, saveFile, TopBar } from './ui/TopBar';

function useBoot() {
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      await loadBuiltinFonts();
      let p = null;
      const recovery = new URLSearchParams(window.location.search).get('recovery') === '1';
      try {
        const requested = new URLSearchParams(window.location.search).get('project')
          ?? (new URLSearchParams(window.location.search).get('example') === 'rogue' ? 'equipment-trial/rogue' : null);
        if (recovery) {
          p = createStarterProject('Recovery workspace');
        } else if (requested) {
          if (!/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(requested)) throw new Error('Invalid shared project path');
          const response = await fetch(new URL('./examples/' + requested + '.boosterpack', window.location.href), { cache: 'no-cache' });
          if (!response.ok) throw new Error('Could not fetch shared project');
          const raw = await response.json();
          if (raw.version !== 1 || !Array.isArray(raw.templates) || !Array.isArray(raw.cards) || typeof raw.id !== 'string') throw new Error('Invalid shared project');
          // Keep existing local edits; shared revisions use distinct project IDs.
          p = await loadBrowserProject(raw.id) ?? migrateProject(raw);
        } else {
          p = await loadLastProject();
        }
      } catch (e) {
        console.warn('Could not load requested project', e);
        try { p = await loadLastProject(); } catch { /* use starter project */ }
        useStore.getState().showToast('Could not open requested project; opened local workspace instead.', 'error');
      }
      if (!p) p = createStarterProject();
      await loadProjectFonts(p.fonts);
      clearMeasureCache();
      useStore.getState().setProject(p);
      setReady(true);
    })().catch((error) => {
      console.error('BoosterPack startup failed', error);
      setBootError(error instanceof Error ? error.message : String(error));
    });
  }, []);
  if (bootError) throw new Error(bootError);
  return ready;
}

function useAutosave() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = useStore.getState().project;
    const unsub = useStore.subscribe((s) => {
      if (s.project === last) return;
      last = s.project;
      clearTimeout(timer);
      timer = setTimeout(() => {
        saveToBrowser(useStore.getState().project).catch((e) => {
          console.error(e);
          useStore.getState().showToast('Autosave failed — save a project file to be safe.', 'error');
        });
      }, 700);
    });
    return () => {
      unsub();
      clearTimeout(timer);
    };
  }, []);
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useStore.getState();
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      const typing = !!(e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable="true"]');
      if (mod && k === 's') {
        e.preventDefault();
        saveFile(e.shiftKey);
        return;
      }
      if (mod && k === 'o') {
        e.preventDefault();
        openFile();
        return;
      }
      if (mod && k === 'e') {
        e.preventDefault();
        s.setUI({ exportOpen: true });
        return;
      }
      if (typing || s.exportOpen || s.projectsOpen || s.importSource) return;
      if (mod && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
        return;
      }
      if (mod && k === 'y') {
        e.preventDefault();
        s.redo();
        return;
      }
      if (s.view !== 'design') return;
      if (mod && k === 'd') {
        e.preventDefault();
        if (s.editMode === 'template') duplicateSelected();
        else if (s.selectedCardId) duplicateCard(s.selectedCardId);
        return;
      }
      if (mod && k === 'c' && s.editMode === 'template') {
        if (copySelected()) e.preventDefault();
        return;
      }
      if (mod && k === 'v' && s.editMode === 'template') {
        if (pasteClipboard()) e.preventDefault();
        return;
      }
      if (mod && k === 'g' && s.editMode === 'template') {
        e.preventDefault();
        if (e.shiftKey) ungroup();
        else groupSelected();
        return;
      }
      if (mod && k === 'a' && s.editMode === 'template') {
        e.preventDefault();
        const t = getActiveTemplate(s);
        if (t) s.selectElements(t.elements.filter((x) => !x.locked && !x.hidden).map((x) => x.id));
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && s.editMode === 'template') {
        e.preventDefault();
        deleteSelected();
        return;
      }
      if (e.key === 'Escape') {
        s.setUI({ selectedElementIds: [], selectedGroupId: null, focusedField: null });
        return;
      }
      if (e.key.startsWith('Arrow') && s.editMode === 'template' && s.selectedElementIds.length) {
        e.preventDefault();
        const d = e.shiftKey ? 10 : 1;
        nudgeSelected(e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0, e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0);
        return;
      }
      if (!mod && (k === '1' || k === '2' || k === '3')) {
        s.setUI({ previewMode: k === '1' ? 'print' : k === '2' ? 'vector' : 'pixel' });
        return;
      }
      if (!mod && k === 't') {
        s.setUI({ editMode: s.editMode === 'card' ? 'template' : 'card', selectedElementIds: [], focusedField: null });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

function RightPanel() {
  const s = useStore();
  const template = getActiveTemplate(s);
  const card = getPreviewCard(s);
  if (!template) return <div className="right" />;
  return (
    <div className="right">
      {s.editMode === 'card' ? (
        card ? (
          <CardInspector card={card} template={template} />
        ) : (
          <div className="empty">No card selected. Create one from the Cards tab.</div>
        )
      ) : (
        <TemplateInspector template={template} />
      )}
    </div>
  );
}

export default function App() {
  const ready = useBoot();
  useAutosave();
  useShortcuts();
  const view = useStore((s) => s.view);
  const exportOpen = useStore((s) => s.exportOpen);
  const projectsOpen = useStore((s) => s.projectsOpen);
  const importOpen = useStore((s) => !!s.importSource);
  const toast = useStore((s) => s.toast);
  const fonts = useStore((s) => s.project?.fonts);
  const projectId = useStore((s) => s.project?.id);

  useEffect(() => {
    if (projectId) folderWatcher.restore(projectId);
  }, [projectId]);

  useEffect(() => {
    if (fonts?.length) loadProjectFonts(fonts).then(clearMeasureCache);
  }, [fonts]);

  if (!ready) return <div className="loading">Loading fonts…</div>;

  return (
    <div className="app">
      <TopBar />
      <div className="main">
        <LeftPanel />
        <div className="center">{view === 'design' ? <Canvas /> : <TableView />}</div>
        {view === 'design' && <RightPanel />}
      </div>
      {exportOpen && <ExportDialog />}
      {projectsOpen && <ProjectsDialog />}
      {importOpen && <ImportDialog />}
      {toast && <div className={`toast ${toast.kind === 'error' ? 'error' : ''}`}>{toast.text}</div>}
    </div>
  );
}
