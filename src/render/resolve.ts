import type { Card, CardElement, Palette, Project, Rarity, RenderMode, Template } from '../model/types';
import { projectDims } from '../model/util';

export interface RenderContext {
  project: Project;
  template: Template;
  card: Card | null;
  palette: Palette | undefined;
  rarity: Rarity | undefined;
  mode: RenderMode;
  /** output px per design px in pixel mode (else 1) */
  pixelScale: number;
  vars: Record<string, string>;
  /** Drawing flat silhouettes for a foil mask: skip shadows, glows and recolouring. */
  maskMode?: boolean;
}

export function findTemplate(p: Project, id: string | undefined): Template | undefined {
  return p.templates.find((t) => t.id === id);
}

export function buildContext(project: Project, template: Template, card: Card | null, mode: RenderMode): RenderContext {
  const paletteId = card?.paletteId || template.paletteId;
  const palette = project.palettes.find((p) => p.id === paletteId) ?? project.palettes[0];
  const rarity = card?.rarityId ? project.rarities.find((r) => r.id === card.rarityId) : undefined;
  const dims = projectDims(project);
  const pixelScale = mode === 'pixel' ? project.pixel.width / dims.W : 1;
  const fronts = project.cards.filter((c) => findTemplate(project, c.templateId)?.kind !== 'back');
  const index = card ? fronts.findIndex((c) => c.id === card.id) : -1;
  const vars: Record<string, string> = {
    rarity: rarity?.name ?? '',
    number: index >= 0 ? String(index + 1) : '',
    total: String(fronts.length),
    set: project.name,
    palette: palette?.name ?? '',
    template: template.name,
  };
  // Template defaults first, then card values
  for (const f of template.dataFields ?? []) vars[f.key] = f.default;
  for (const el of template.elements) {
    if (el.type === 'text' && el.field && !el.field.includes('#')) vars[el.field] = el.text;
  }
  if (card) Object.assign(vars, card.fields);
  return { project, template, card, palette, rarity, mode, pixelScale, vars };
}

/** Geometry with pixel-mode overrides applied and snapped to the output pixel grid. */
export function effectiveBox(el: CardElement, ctx: RenderContext) {
  let { x, y, w, h } = el;
  if (ctx.mode === 'pixel') {
    const o = el.pixel;
    if (o) {
      x = o.x ?? x;
      y = o.y ?? y;
      w = o.w ?? w;
      h = o.h ?? h;
    }
    const s = ctx.pixelScale;
    const x0 = Math.round(x * s);
    const y0 = Math.round(y * s);
    const x1 = Math.round((x + w) * s);
    const y1 = Math.round((y + h) * s);
    x = x0 / s;
    y = y0 / s;
    w = Math.max(1, x1 - x0) / s;
    h = Math.max(1, y1 - y0) / s;
  }
  return { x, y, w, h };
}

export function isElementVisible(el: CardElement, ctx: RenderContext): boolean {
  if (el.hidden) return false;
  if (ctx.mode === 'pixel' && el.pixel?.hidden) return false;
  if (el.showFor && el.showFor.length > 0) {
    if (!ctx.card?.rarityId || !el.showFor.includes(ctx.card.rarityId)) return false;
  }
  if (el.requireField && !fieldsFilled(el.requireField, ctx)) return false;
  return true;
}

/** True when every comma-separated field key has a value (text or image). */
export function fieldsFilled(keys: string, ctx: Pick<RenderContext, 'vars' | 'card'>): boolean {
  for (const raw of keys.split(',')) {
    const k = raw.trim();
    if (!k) continue;
    const v = ctx.vars[k];
    const img = ctx.card?.images[k];
    if ((v === undefined || v.trim() === '') && !img?.assetId) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Repeaters: a group with repeat settings is drawn once per row
// ---------------------------------------------------------------------------

/** Element id → the template element it came from (repeater copies are "id~row"). */
export function sourceId(id: string): string {
  const i = id.indexOf('~');
  return i < 0 ? id : id.slice(0, i);
}

export function rowOf(id: string): number {
  const i = id.indexOf('~');
  return i < 0 ? 0 : Number(id.slice(i + 1)) || 0;
}

const subRow = (s: string, row: number) => s.replace(/#/g, String(row));
const subRowInBraces = (s: string, row: number) => s.replace(/\{[^}]*\}/g, (m) => subRow(m, row));

function rowCopy(el: CardElement, row: number, ox: number, oy: number): CardElement {
  const c = { ...el, id: `${el.id}~${row}`, x: el.x + ox, y: el.y + oy } as CardElement;
  if (el.pixel && (el.pixel.x !== undefined || el.pixel.y !== undefined)) {
    c.pixel = { ...el.pixel, x: el.pixel.x !== undefined ? el.pixel.x + ox : undefined, y: el.pixel.y !== undefined ? el.pixel.y + oy : undefined };
  }
  if ((c.type === 'text' || c.type === 'image') && c.field) c.field = subRow(c.field, row);
  if (c.requireField) c.requireField = subRow(c.requireField, row);
  if (c.type === 'text') c.text = subRowInBraces(c.text, row);
  return c;
}

/** The elements to draw for a card, with repeated groups expanded into rows. */
export function renderElements(t: Template, ctx: Pick<RenderContext, 'vars' | 'card'> | null): CardElement[] {
  const groups = new Map((t.groups ?? []).filter((g) => g.repeat && g.repeat.count >= 1).map((g) => [g.id, g]));
  if (!groups.size) return t.elements;
  const out: CardElement[] = [];
  const done = new Set<string>();
  for (const el of t.elements) {
    const g = el.group ? groups.get(el.group) : undefined;
    if (!g) {
      out.push(el);
      continue;
    }
    if (done.has(g.id)) continue;
    done.add(g.id);
    const rep = g.repeat!;
    const members = t.elements.filter((e) => e.group === g.id);
    let slot = 0;
    for (let row = 1; row <= Math.min(50, Math.round(rep.count)); row++) {
      const need = rep.requireField?.trim();
      if (need && ctx && !fieldsFilled(subRow(need, row), ctx)) {
        if (!rep.collapse) slot++;
        continue;
      }
      for (const m of members) out.push(rowCopy(m, row, slot * rep.dx, slot * rep.dy));
      slot++;
    }
  }
  return out;
}

/** The text a text element displays for this card. */
export function elementText(el: CardElement & { type: 'text' }, ctx: RenderContext): string {
  let raw = el.text;
  if (el.field && ctx.card && el.field in ctx.card.fields) raw = ctx.card.fields[el.field];
  // Substitute {placeholders} ({number:2} pads to 2 digits), but don't let a field substitute itself.
  const out = raw.replace(/\{([\w -]+?)(?::(\d{1,2}))?\}/g, (m, k: string, pad?: string) => {
    if (!(k in ctx.vars) || k === el.field) return m;
    const v = ctx.vars[k];
    return pad && /^\d+$/.test(v) ? v.padStart(Number(pad), '0') : v;
  });
  return el.uppercase ? out.toUpperCase() : out;
}

export function cardTitle(project: Project, card: Card): string {
  const t = findTemplate(project, card.templateId);
  if (!t) return 'Untitled';
  const nameField = t.elements.find((e) => e.type === 'text' && e.field === 'name');
  const firstField = nameField ?? t.elements.find((e) => e.type === 'text' && e.field);
  if (firstField && firstField.type === 'text' && firstField.field) {
    const v = card.fields[firstField.field];
    if (v && v.trim()) return v.replace(/\*|\[\[.*?\]\]/g, '').split('\n')[0];
  }
  return t.kind === 'back' ? `${t.name}` : 'Untitled card';
}

export interface FieldDef {
  key: string;
  label: string;
  kind: 'text' | 'image';
  multiline: boolean;
  rich: boolean;
  defaultText: string;
  y: number;
  x: number;
  /** A data-only field (not drawn by itself). */
  data?: boolean;
}

/** Fields a template exposes to cards, ordered top-to-bottom on the card, then data fields. */
export function templateFields(t: Template): FieldDef[] {
  const map = new Map<string, FieldDef>();
  const reps = new Map((t.groups ?? []).filter((g) => g.repeat && g.repeat.count >= 1).map((g) => [g.id, g.repeat!]));
  for (const el of t.elements) {
    if (!((el.type === 'text' || el.type === 'image') && el.field)) continue;
    const rep = el.group ? reps.get(el.group) : undefined;
    const rows = rep && el.field.includes('#') ? Math.min(50, Math.round(rep.count)) : 0;
    const add = (key: string, label: string, x: number, y: number, row: number) => {
      if (map.has(key)) return;
      map.set(key, {
        key,
        label,
        kind: el.type as 'text' | 'image',
        multiline: el.type === 'text' ? el.multiline : false,
        rich: el.type === 'text' ? el.richText : false,
        defaultText: el.type === 'text' && !row ? el.text : '',
        x,
        y,
      });
    };
    if (rows) for (let r = 1; r <= rows; r++) add(subRow(el.field, r), `${el.name} (row ${r})`, el.x + (r - 1) * rep!.dx, el.y + (r - 1) * rep!.dy, r);
    else add(el.field, el.name, el.x, el.y, 0);
  }
  // Reading order: rows of roughly the same height, then left to right.
  const row = (y: number) => Math.floor(y / 60);
  const visual = [...map.values()].sort((a, b) => row(a.y) - row(b.y) || a.x - b.x);
  const data: FieldDef[] = (t.dataFields ?? [])
    .filter((f) => f.key && !map.has(f.key))
    .map((f, i) => ({ key: f.key, label: f.label || f.key, kind: 'text', multiline: false, rich: false, defaultText: f.default, x: 0, y: 1e6 + i, data: true }));
  return [...visual, ...data];
}
