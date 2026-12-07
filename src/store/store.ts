import { produce, type Draft } from 'immer';
import { create } from 'zustand';
import type { Card, CardElement, Project, RenderMode, Template } from '../model/types';

export type LeftTab = 'cards' | 'templates' | 'assets' | 'palettes' | 'rarities' | 'project';

export interface EditorState {
  project: Project;
  past: Project[];
  future: Project[];
  lastMergeKey: string | null;
  lastMergeTime: number;
  /** Unsaved changes since the last save-to-file. */
  dirty: boolean;
  fileName: string | null;

  view: 'design' | 'table';
  editMode: 'card' | 'template';
  selectedCardId: string | null;
  selectedTemplateId: string | null;
  selectedElementIds: string[];
  /** Set when a whole group is selected (its members are in selectedElementIds). */
  selectedGroupId: string | null;
  focusedField: string | null;
  previewMode: RenderMode;
  showFoil: boolean;
  leftTab: LeftTab;
  exportOpen: boolean;
  projectsOpen: boolean;
  /** A project file opened for "Import templates…" (shown in the import dialog). */
  importSource: { project: Project; name: string } | null;
  toast: { text: string; kind: 'info' | 'error' } | null;

  setProject: (p: Project, opts?: { fileName?: string | null }) => void;
  update: (recipe: (d: Draft<Project>) => void, mergeKey?: string) => void;
  undo: () => void;
  redo: () => void;
  setUI: (patch: Partial<EditorState>) => void;
  selectCard: (id: string | null) => void;
  selectTemplate: (id: string | null) => void;
  selectElements: (ids: string[]) => void;
  markSaved: (fileName?: string | null) => void;
  showToast: (text: string, kind?: 'info' | 'error') => void;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useStore = create<EditorState>((set, get) => ({
  project: null as unknown as Project,
  past: [],
  future: [],
  lastMergeKey: null,
  lastMergeTime: 0,
  dirty: false,
  fileName: null,

  view: 'design',
  editMode: 'card',
  selectedCardId: null,
  selectedTemplateId: null,
  selectedElementIds: [],
  selectedGroupId: null,
  focusedField: null,
  previewMode: 'vector',
  showFoil: false,
  leftTab: 'cards',
  exportOpen: false,
  projectsOpen: false,
  importSource: null,
  toast: null,

  setProject: (p, opts) => {
    const firstCard = p.cards.find((c) => p.templates.find((t) => t.id === c.templateId)?.kind !== 'back') ?? p.cards[0] ?? null;
    set({
      project: p,
      past: [],
      future: [],
      lastMergeKey: null,
      dirty: false,
      fileName: opts?.fileName ?? null,
      selectedCardId: firstCard?.id ?? null,
      selectedTemplateId: firstCard?.templateId ?? p.templates[0]?.id ?? null,
      selectedElementIds: [],
      editMode: 'card',
      focusedField: null,
    });
  },

  update: (recipe, mergeKey) => {
    const state = get();
    const changed = produce(state.project, recipe);
    if (changed === state.project) return;
    const next = { ...changed, updatedAt: Date.now() };
    const now = Date.now();
    const merge = !!mergeKey && mergeKey === state.lastMergeKey && now - state.lastMergeTime < 1500;
    set({
      project: next,
      past: merge ? state.past : [...state.past.slice(-99), state.project],
      future: [],
      lastMergeKey: mergeKey ?? null,
      lastMergeTime: now,
      dirty: true,
    });
  },

  undo: () => {
    const { past, project, future } = get();
    if (!past.length) return;
    set({ project: past[past.length - 1], past: past.slice(0, -1), future: [project, ...future], lastMergeKey: null, dirty: true });
  },

  redo: () => {
    const { past, project, future } = get();
    if (!future.length) return;
    set({ project: future[0], past: [...past, project], future: future.slice(1), lastMergeKey: null, dirty: true });
  },

  setUI: (patch) => set(patch),

  selectCard: (id) => {
    const p = get().project;
    const card = p.cards.find((c) => c.id === id);
    set({
      selectedCardId: id,
      selectedTemplateId: card ? card.templateId : get().selectedTemplateId,
      selectedElementIds: get().editMode === 'card' ? [] : get().selectedElementIds,
      focusedField: null,
    });
  },

  selectTemplate: (id) => set({ selectedTemplateId: id, selectedElementIds: [], selectedGroupId: null }),
  selectElements: (ids) => set({ selectedElementIds: ids, selectedGroupId: null }),
  markSaved: (fileName) => set({ dirty: false, fileName: fileName === undefined ? get().fileName : fileName }),
  showToast: (text, kind = 'info') => {
    clearTimeout(toastTimer);
    set({ toast: { text, kind } });
    toastTimer = setTimeout(() => set({ toast: null }), kind === 'error' ? 6000 : 2600);
  },
}));

// ---------------------------------------------------------------------------
// Selectors / helpers
// ---------------------------------------------------------------------------

export function useProject() {
  return useStore((s) => s.project);
}

export function getActiveTemplate(s: EditorState): Template | undefined {
  const p = s.project;
  if (s.editMode === 'card') {
    const card = p.cards.find((c) => c.id === s.selectedCardId);
    if (card) return p.templates.find((t) => t.id === card.templateId);
  }
  return p.templates.find((t) => t.id === s.selectedTemplateId) ?? p.templates[0];
}

/** The card shown on the canvas. In template mode this is a card that uses the template (if any). */
export function getPreviewCard(s: EditorState): Card | null {
  const p = s.project;
  const sel = p.cards.find((c) => c.id === s.selectedCardId) ?? null;
  if (s.editMode === 'card') return sel;
  const t = getActiveTemplate(s);
  if (!t) return null;
  if (sel && sel.templateId === t.id) return sel;
  return p.cards.find((c) => c.templateId === t.id) ?? null;
}

export function findElement(t: Template | undefined, id: string): CardElement | undefined {
  return t?.elements.find((e) => e.id === id);
}

export function isBackCard(p: Project, c: Card) {
  return p.templates.find((t) => t.id === c.templateId)?.kind === 'back';
}
