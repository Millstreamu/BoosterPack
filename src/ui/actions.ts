import type { Draft } from 'immer';
import { blankCard } from '../model/defaults';
import { makeEffect, makeImage, makeShape, makeText } from '../model/factory';
import { builtinTextures } from '../model/placeholderArt';
import { gildedNightPack } from '../model/samples';
import { DEFAULT_LINE } from '../render/shapes';
import type { Asset, Card, CardElement, EffectKind, ElementGroup, Palette, Project, RenderMode, ShapeKind, Template } from '../model/types';
import { loadImage, projectDims, readFileAsDataUrl, uid } from '../model/util';
import { getActiveTemplate, getPreviewCard, useStore } from '../store/store';

const S = () => useStore.getState();

export type Box = { x: number; y: number; w: number; h: number };

export function geomOf(el: CardElement, mode: RenderMode): Box {
  if (mode === 'pixel' && el.pixel) {
    return { x: el.pixel.x ?? el.x, y: el.pixel.y ?? el.y, w: el.pixel.w ?? el.w, h: el.pixel.h ?? el.h };
  }
  return { x: el.x, y: el.y, w: el.w, h: el.h };
}

export function writeGeom(el: Draft<CardElement>, g: Partial<Box>, mode: RenderMode) {
  if (mode === 'pixel') el.pixel = { ...(el.pixel ?? {}), ...g };
  else Object.assign(el, g);
}

export function updateTemplate(templateId: string, fn: (t: Draft<Template>) => void, merge?: string) {
  S().update((p) => {
    const t = p.templates.find((x) => x.id === templateId);
    if (t) fn(t);
  }, merge);
}

export function updateElements(ids: string[], fn: (el: Draft<CardElement>) => void, merge?: string) {
  const t = getActiveTemplate(S());
  if (!t) return;
  updateTemplate(
    t.id,
    (dt) => {
      for (const el of dt.elements) if (ids.includes(el.id)) fn(el);
    },
    merge,
  );
}

export function updateCard(cardId: string, fn: (c: Draft<Card>) => void, merge?: string) {
  S().update((p) => {
    const c = p.cards.find((x) => x.id === cardId);
    if (c) fn(c);
  }, merge);
}

function uniqueFieldKey(t: Template, base: string): string {
  const used = new Set(t.elements.map((e) => ('field' in e ? e.field : undefined)).filter(Boolean));
  if (!used.has(base)) return base;
  let i = 2;
  while (used.has(`${base}${i}`)) i++;
  return `${base}${i}`;
}

export type AddKind =
  | { type: 'text'; field?: boolean }
  | { type: 'image'; field?: boolean }
  | { type: 'shape'; shape: ShapeKind }
  | { type: 'effect'; effect: EffectKind };

export function addElement(kind: AddKind) {
  const s = S();
  const t = getActiveTemplate(s);
  if (!t) return;
  const d = projectDims(s.project);
  const cx = d.W / 2;
  const cy = d.H / 2;
  let el: CardElement;
  if (kind.type === 'text') {
    el = makeText({ x: cx - 250, y: cy - 40, w: 500, h: 80, name: kind.field ? 'Text field' : 'Text', text: kind.field ? 'New field' : 'Text' });
    if (kind.field) el.field = uniqueFieldKey(t, 'field');
  } else if (kind.type === 'image') {
    el = makeImage({ x: cx - 200, y: cy - 150, w: 400, h: 300, name: kind.field ? 'Art field' : 'Image' });
    if (kind.field) el.field = uniqueFieldKey(t, 'art');
  } else if (kind.type === 'shape') {
    const sq = kind.shape !== 'rect' && kind.shape !== 'banner';
    el = makeShape({ x: cx - (sq ? 100 : 200), y: cy - 100, w: sq ? 200 : 400, h: sq ? 200 : 120, shape: kind.shape, name: kind.shape[0].toUpperCase() + kind.shape.slice(1) });
    if (kind.shape === 'line') {
      Object.assign(el, { x: cx - 250, y: cy - 15, w: 500, h: 30, name: 'Divider', fill: { kind: 'none' }, stroke: { kind: 'solid', color: '$frame' }, strokeWidth: 3, line: { ...DEFAULT_LINE } });
    }
    if (kind.shape === 'path') {
      // A flourish to start from; paste your own path data or load an SVG in the inspector.
      el.path = 'M0,60 C20,20 60,0 100,30 C70,22 50,40 58,60 C66,80 92,74 96,56 C100,86 64,104 40,90 C20,80 14,60 30,50 C18,48 8,54 0,60 Z';
      el.name = 'Custom shape';
    }
  } else {
    const full = ['foil', 'vignette', 'grain', 'shine', 'rays'].includes(kind.effect);
    el = makeEffect(kind.effect, full ? { x: 0, y: 0, w: d.W, h: d.H } : { x: cx - 200, y: cy - 200, w: 400, h: 400 });
  }
  updateTemplate(t.id, (dt) => {
    dt.elements.push(el as Draft<CardElement>);
  });
  S().setUI({ editMode: 'template', selectedTemplateId: t.id, selectedElementIds: [el.id] });
}

export function deleteSelected() {
  const s = S();
  const ids = s.selectedElementIds;
  if (!ids.length || s.editMode !== 'template') return;
  const t = getActiveTemplate(s);
  if (!t) return;
  updateTemplate(t.id, (dt) => {
    dt.elements = dt.elements.filter((e) => !ids.includes(e.id));
    pruneGroups(dt);
  });
  s.selectElements([]);
}

/** Drop groups that no longer have members. */
function pruneGroups(t: Draft<Template>) {
  if (!t.groups) return;
  const used = new Set(t.elements.map((e) => e.group).filter(Boolean));
  t.groups = t.groups.filter((g) => used.has(g.id));
  for (const e of t.elements) if (e.group && !t.groups.some((g) => g.id === e.group)) delete e.group;
}

/** Put the selected elements in a new group, stacked together at the topmost member's depth. */
export function groupSelected() {
  const s = S();
  const t = getActiveTemplate(s);
  if (!t || s.editMode !== 'template' || s.selectedElementIds.length < 1) return;
  const ids = new Set(s.selectedElementIds);
  const gid = uid('g');
  const n = (t.groups?.length ?? 0) + 1;
  updateTemplate(t.id, (dt) => {
    const members = dt.elements.filter((e) => ids.has(e.id));
    const topIdx = Math.max(...members.map((m) => dt.elements.indexOf(m)));
    const rest = dt.elements.filter((e) => !ids.has(e.id));
    const insertAt = rest.filter((e) => dt.elements.indexOf(e) < topIdx).length;
    for (const m of members) m.group = gid;
    rest.splice(insertAt, 0, ...members);
    dt.elements = rest;
    dt.groups = [...(dt.groups ?? []), { id: gid, name: `Group ${n}`, repeat: null }];
    pruneGroups(dt);
  });
  S().setUI({ selectedGroupId: gid });
}

export function ungroup(groupId?: string | null) {
  const s = S();
  const t = getActiveTemplate(s);
  const gid = groupId ?? s.selectedGroupId;
  if (!t || !gid) return;
  updateTemplate(t.id, (dt) => {
    for (const e of dt.elements) if (e.group === gid) delete e.group;
    dt.groups = (dt.groups ?? []).filter((g) => g.id !== gid);
  });
  S().setUI({ selectedGroupId: null });
}

export function selectGroup(groupId: string) {
  const t = getActiveTemplate(S());
  if (!t) return;
  S().setUI({ selectedElementIds: t.elements.filter((e) => e.group === groupId).map((e) => e.id), selectedGroupId: groupId });
}

/**
 * Make a group's field keys row-aware: the first "1" in each key becomes "#"
 * (ability1Name → ability#Name), so row 2 reads ability2Name and so on.
 */
export function numberGroupFields(groupId: string) {
  const t = getActiveTemplate(S());
  if (!t) return 0;
  let changed = 0;
  const fix = (k: string) => (k.includes('#') ? k : k.replace('1', '#'));
  updateTemplate(t.id, (dt) => {
    for (const e of dt.elements) {
      if (e.group !== groupId) continue;
      if ((e.type === 'text' || e.type === 'image') && e.field && fix(e.field) !== e.field) {
        e.field = fix(e.field);
        changed++;
      }
      if (e.requireField) e.requireField = e.requireField.split(',').map((k) => fix(k.trim())).join(', ');
      if (e.type === 'text') e.text = e.text.replace(/\{([^}]*)\}/g, (m, k: string) => `{${fix(k)}}`);
    }
    const g = dt.groups?.find((x) => x.id === groupId);
    if (g?.repeat?.requireField) g.repeat.requireField = fix(g.repeat.requireField);
  });
  return changed;
}

function cloneElement(el: CardElement, t: Template, offset = 20): CardElement {
  const c = structuredClone(el) as CardElement;
  c.id = uid('e');
  c.x += offset;
  c.y += offset;
  c.name = el.name.endsWith(' copy') ? el.name : `${el.name} copy`;
  if ('field' in c && c.field) c.field = uniqueFieldKey(t, c.field);
  return c;
}

export function duplicateSelected() {
  const s = S();
  const t = getActiveTemplate(s);
  if (!t || !s.selectedElementIds.length) return;
  const newIds: string[] = [];
  const srcGroup = s.selectedGroupId ? t.groups?.find((g) => g.id === s.selectedGroupId) : undefined;
  const newGroup = srcGroup ? { ...structuredClone(srcGroup), id: uid('g'), name: `${srcGroup.name} copy` } : null;
  updateTemplate(t.id, (dt) => {
    if (newGroup) dt.groups = [...(dt.groups ?? []), newGroup];
    for (const id of s.selectedElementIds) {
      const idx = dt.elements.findIndex((e) => e.id === id);
      if (idx < 0) continue;
      const c = cloneElement(t.elements[idx], t);
      if (newGroup) c.group = newGroup.id;
      newIds.push(c.id);
      dt.elements.splice(idx + 1, 0, c as Draft<CardElement>);
    }
  });
  S().setUI({ selectedElementIds: newIds, selectedGroupId: newGroup?.id ?? null });
}

let clipboard: CardElement[] = [];
let clipboardGroups: ElementGroup[] = [];

export function copySelected(): boolean {
  const s = S();
  const t = getActiveTemplate(s);
  if (!t || !s.selectedElementIds.length) return false;
  clipboard = t.elements.filter((e) => s.selectedElementIds.includes(e.id)).map((e) => structuredClone(e));
  const gids = new Set(clipboard.map((e) => e.group).filter(Boolean));
  clipboardGroups = (t.groups ?? []).filter((g) => gids.has(g.id)).map((g) => structuredClone(g));
  return true;
}

export function pasteClipboard(): boolean {
  const s = S();
  const t = getActiveTemplate(s);
  if (!t || !clipboard.length) return false;
  const sameTemplate = clipboard.every((c) => t.elements.some((e) => e.id === c.id));
  const items = clipboard.map((c) => cloneElement(c, t, sameTemplate ? 20 : 0));
  // pasted groups become new groups so they don't merge with the originals
  const remap = new Map(clipboardGroups.map((g) => [g.id, { ...structuredClone(g), id: uid('g') }]));
  for (const it of items) if (it.group) it.group = remap.get(it.group)?.id;
  updateTemplate(t.id, (dt) => {
    dt.elements.push(...(items as Draft<CardElement>[]));
    dt.groups = [...(dt.groups ?? []), ...remap.values()];
    pruneGroups(dt);
  });
  S().setUI({ editMode: 'template', selectedElementIds: items.map((i) => i.id) });
  return true;
}

export function nudgeSelected(dx: number, dy: number) {
  const s = S();
  if (s.editMode !== 'template') return;
  const mode = s.previewMode;
  const t = getActiveTemplate(s);
  updateElements(
    s.selectedElementIds.filter((id) => !t?.elements.find((e) => e.id === id)?.locked),
    (el) => {
      const g = geomOf(el as CardElement, mode);
      writeGeom(el, { x: g.x + dx, y: g.y + dy }, mode);
    },
    'nudge',
  );
}

export function reorderElement(id: string, dir: 'up' | 'down' | 'top' | 'bottom' | number) {
  const t = getActiveTemplate(S());
  if (!t) return;
  updateTemplate(t.id, (dt) => {
    const i = dt.elements.findIndex((e) => e.id === id);
    if (i < 0) return;
    const [el] = dt.elements.splice(i, 1);
    let j: number;
    if (typeof dir === 'number') j = dir > i ? dir - 1 : dir;
    else if (dir === 'up') j = Math.min(dt.elements.length, i + 1);
    else if (dir === 'down') j = Math.max(0, i - 1);
    else if (dir === 'top') j = dt.elements.length;
    else j = 0;
    dt.elements.splice(j, 0, el);
  });
}

// ---------------------------------------------------------------------------
// Cards & templates
// ---------------------------------------------------------------------------

export function addCard(templateId?: string) {
  const s = S();
  const t = templateId ? s.project.templates.find((x) => x.id === templateId) : getActiveTemplate(s);
  const tpl = t?.kind === 'back' ? s.project.templates.find((x) => x.kind === 'front') ?? t : t;
  if (!tpl) return;
  const current = s.project.cards.find((c) => c.id === s.selectedCardId);
  const card = blankCard(tpl.id, tpl.kind === 'back' ? null : current?.rarityId ?? s.project.rarities[0]?.id ?? null);
  if (current && current.templateId === tpl.id) card.paletteId = current.paletteId;
  card.fields = {};
  s.update((p) => {
    p.cards.push(card as Draft<Card>);
  });
  S().setUI({ selectedCardId: card.id, selectedTemplateId: tpl.id, editMode: 'card', selectedElementIds: [], focusedField: 'name', view: S().view });
}

export function duplicateCard(id: string) {
  const s = S();
  const c = s.project.cards.find((x) => x.id === id);
  if (!c) return;
  const copy: Card = { ...structuredClone(c), id: uid('c') };
  if (copy.fields.name) copy.fields.name = `${copy.fields.name} (copy)`;
  s.update((p) => {
    const i = p.cards.findIndex((x) => x.id === id);
    p.cards.splice(i + 1, 0, copy as Draft<Card>);
  });
  S().selectCard(copy.id);
}

export function deleteCard(id: string) {
  const s = S();
  const idx = s.project.cards.findIndex((x) => x.id === id);
  s.update((p) => {
    p.cards = p.cards.filter((c) => c.id !== id);
    if (p.defaultBackId === id) p.defaultBackId = null;
    for (const c of p.cards) if (c.backId === id) c.backId = null;
  });
  const cards = S().project.cards;
  const next = cards[Math.min(idx, cards.length - 1)];
  S().selectCard(next?.id ?? null);
}

export function addTemplate(kind: 'front' | 'back', from?: Template) {
  const s = S();
  const pal = s.project.palettes[0]?.id ?? '';
  const t: Template = from
    ? { ...structuredClone(from), id: uid('t'), name: `${from.name} copy` }
    : {
        id: uid('t'),
        name: kind === 'back' ? 'New Back' : 'New Template',
        kind,
        paletteId: pal,
        elements: [
          makeShape({ name: 'Background (bleed)', x: -40, y: -40, w: projectDims(s.project).W + 80, h: projectDims(s.project).H + 80, fill: { kind: 'solid', color: '$primary' } }),
        ],
      };
  if (from) for (const el of t.elements) el.id = uid('e');
  s.update((p) => {
    p.templates.push(t as Draft<Template>);
  });
  S().setUI({ selectedTemplateId: t.id, editMode: 'template', selectedElementIds: [] });
  return t;
}

/** Add the Gilded Night sample (palette, art, templates and example cards) to the open project. */
export function addGildedSample() {
  const s = S();
  const pack = gildedNightPack(s.project);
  s.update((p) => {
    p.palettes.push(pack.palette as Draft<Palette>);
    p.assets.push(...(pack.assets as Draft<Asset>[]));
    p.templates.push(...(pack.templates as Draft<Template>[]));
    p.cards.push(...(pack.cards as Draft<Card>[]));
  });
  S().setUI({ selectedCardId: pack.cards[0].id, selectedTemplateId: pack.templates[0].id, editMode: 'card', selectedElementIds: [] });
  S().showToast('Added the Gilded Night sample: 2 templates, 3 cards and a back');
}

export function deleteTemplate(id: string): string | null {
  const s = S();
  const used = s.project.cards.filter((c) => c.templateId === id).length;
  if (used) return `${used} card${used > 1 ? 's use' : ' uses'} this template. Move or delete them first.`;
  if (s.project.templates.length <= 1) return 'A project needs at least one template.';
  s.update((p) => {
    p.templates = p.templates.filter((t) => t.id !== id);
  });
  const t = S().project.templates[0];
  S().setUI({ selectedTemplateId: t?.id ?? null, selectedElementIds: [] });
  return null;
}

// ---------------------------------------------------------------------------
// Assets
// ---------------------------------------------------------------------------

const MAX_ASSET_SIDE = 4096;

/** Read image files into project assets (downscaling anything huge to keep projects light). */
/** Read an image file (downscaling anything huge to keep projects light). */
export async function readImageFile(f: File): Promise<{ dataUrl: string; width: number; height: number }> {
  let dataUrl = await readFileAsDataUrl(f);
  const img = await loadImage(dataUrl);
  let w = img.naturalWidth || 512;
  let h = img.naturalHeight || 512;
  if (f.type !== 'image/svg+xml' && Math.max(w, h) > MAX_ASSET_SIDE) {
    const k = MAX_ASSET_SIDE / Math.max(w, h);
    const c = document.createElement('canvas');
    c.width = Math.round(w * k);
    c.height = Math.round(h * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    dataUrl = c.toDataURL(f.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.92);
    w = c.width;
    h = c.height;
  }
  return { dataUrl, width: w, height: h };
}

export const isImageFile = (f: File) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(f.name);
export const baseName = (name: string) => name.replace(/\.[a-z0-9]+$/i, '');

export async function importImageFiles(files: File[]): Promise<Asset[]> {
  const out: Asset[] = [];
  for (const f of files) {
    if (!isImageFile(f)) continue;
    out.push({ id: uid('a'), name: baseName(f.name), ...(await readImageFile(f)) });
  }
  if (out.length) {
    S().update((p) => {
      p.assets.push(...(out as Draft<Asset>[]));
    });
  }
  return out;
}

/** Add the built-in paper, canvas and slate textures (skipping any already in the project). Returns the paper's id. */
export function addBuiltinTextures(): string | null {
  const have = new Map(S().project.assets.map((a) => [a.name, a.id]));
  const fresh = builtinTextures()
    .filter((t) => !have.has(t.name))
    .map((t) => ({ id: uid('a'), ...t }));
  if (fresh.length) S().update((p) => void p.assets.push(...(fresh as Draft<Asset>[])));
  return have.get('Paper texture') ?? fresh.find((t) => t.name === 'Paper texture')?.id ?? null;
}

/** Swap an asset's picture for a new file, keeping its id (and so every card that uses it). */
export async function replaceAssetFromFiles(pairs: { assetId: string; file: File }[]): Promise<number> {
  const loaded: { assetId: string; data: { dataUrl: string; width: number; height: number } }[] = [];
  for (const { assetId, file } of pairs) if (isImageFile(file)) loaded.push({ assetId, data: await readImageFile(file) });
  if (!loaded.length) return 0;
  S().update((p) => {
    for (const { assetId, data } of loaded) {
      const a = p.assets.find((x) => x.id === assetId);
      if (a && a.dataUrl !== data.dataUrl) Object.assign(a, data);
    }
  });
  return loaded.length;
}

export function assetUsage(p: Project, assetId: string): number {
  let n = 0;
  for (const c of p.cards) for (const f of Object.values(c.images)) if (f.assetId === assetId) n++;
  for (const t of p.templates) for (const e of t.elements) if (e.type === 'image' && e.assetId === assetId) n++;
  return n;
}

export function previewCardFor() {
  return getPreviewCard(S());
}
