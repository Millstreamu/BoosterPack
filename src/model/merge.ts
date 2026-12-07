/**
 * Copy templates (and optionally their cards) from another project into this one.
 * Everything gets fresh ids; palettes, rarities, slots, images and fonts are matched or added.
 */
import type { Asset, Card, CardElement, Paint, Palette, Project, Template } from './types';
import { uid } from './util';

export interface MergeOptions {
  templateIds: string[];
  includeCards: boolean;
}

export interface MergeResult {
  project: Project;
  summary: string[];
  firstCardId: string | null;
  firstTemplateId: string | null;
}

function paintAssets(p: Paint | undefined, out: Set<string>) {
  if (p && p.kind === 'texture' && p.assetId) out.add(p.assetId);
}

function elementAssets(el: CardElement, out: Set<string>) {
  if (el.type === 'image' && el.assetId) out.add(el.assetId);
  if (el.type === 'image') paintAssets(el.stroke, out);
  if (el.type === 'shape') {
    paintAssets(el.fill, out);
    paintAssets(el.stroke, out);
  }
}

const iconNames = (text: string) => [...text.matchAll(/\[\[([^\]]+?)\]\]/g)].map((m) => m[1].replace(/\s*[*×]\s*[^\]]*$/, '').trim().toLowerCase());

function remapPaint(p: Paint, assets: Map<string, string>): Paint {
  if (p.kind === 'texture' && p.assetId) return { ...p, assetId: assets.get(p.assetId) ?? p.assetId };
  return p;
}

export function mergeProjects(target: Project, source: Project, opts: MergeOptions): MergeResult {
  const out: Project = structuredClone(target);
  const summary: string[] = [];

  // Which templates and cards come across (card backs used by imported cards come too).
  const tplIds = new Set(opts.templateIds);
  let cards: Card[] = opts.includeCards ? source.cards.filter((c) => tplIds.has(c.templateId)) : [];
  if (opts.includeCards) {
    const backIds = new Set(cards.map((c) => c.backId ?? source.defaultBackId).filter((id): id is string => !!id && id !== 'none'));
    const backs = source.cards.filter((c) => backIds.has(c.id) && !cards.includes(c));
    for (const b of backs) tplIds.add(b.templateId);
    cards = [...cards, ...backs];
  }
  const templates = source.templates.filter((t) => tplIds.has(t.id));

  // Palette slots: add any the source uses that this project lacks.
  for (const slot of source.paletteSlots) {
    if (!out.paletteSlots.some((s) => s.key === slot.key)) {
      out.paletteSlots.push({ ...slot });
      for (const pal of out.palettes) pal.colors[slot.key] = '#888888';
      summary.push(`Added colour slot “${slot.label}”.`);
    }
  }

  // Palettes used by the imported templates/cards: reuse identical ones, else add.
  const palMap = new Map<string, string>();
  const usedPal = new Set([...templates.map((t) => t.paletteId), ...cards.map((c) => c.paletteId).filter((x): x is string => !!x)]);
  for (const pid of usedPal) {
    const sp = source.palettes.find((p) => p.id === pid);
    if (!sp) continue;
    const same = out.palettes.find((p) => p.name === sp.name && Object.entries(sp.colors).every(([k, v]) => p.colors[k]?.toLowerCase() === v.toLowerCase()));
    if (same) {
      palMap.set(pid, same.id);
      continue;
    }
    const np: Palette = { id: uid('p'), name: out.palettes.some((p) => p.name === sp.name) ? `${sp.name} (imported)` : sp.name, colors: { ...sp.colors } };
    for (const s of out.paletteSlots) if (!(s.key in np.colors)) np.colors[s.key] = '#888888';
    out.palettes.push(np);
    palMap.set(pid, np.id);
    summary.push(`Added palette “${np.name}”.`);
  }

  // Rarities: match by name, add the rest.
  const rarMap = new Map<string, string>();
  for (const r of source.rarities) {
    const same = out.rarities.find((x) => x.id === r.id || x.name.toLowerCase() === r.name.toLowerCase());
    if (same) rarMap.set(r.id, same.id);
    else {
      const nr = { ...r, id: out.rarities.some((x) => x.id === r.id) ? uid('r') : r.id };
      out.rarities.push(nr);
      rarMap.set(r.id, nr.id);
      summary.push(`Added rarity “${r.name}”.`);
    }
  }
  const mapRarities = (ids?: string[]) => ids?.map((id) => rarMap.get(id) ?? id);

  // Images: everything referenced by id, plus inline [[icons]] referenced by name.
  const wanted = new Set<string>();
  const names = new Set<string>();
  for (const t of templates)
    for (const el of t.elements) {
      elementAssets(el, wanted);
      if (el.type === 'text') iconNames(el.text).forEach((n) => names.add(n));
    }
  for (const c of cards) {
    for (const f of Object.values(c.images)) if (f.assetId) wanted.add(f.assetId);
    for (const v of Object.values(c.fields)) iconNames(v).forEach((n) => names.add(n));
  }
  for (const a of source.assets) {
    const base = a.name.toLowerCase().replace(/\.[a-z0-9]+$/, '');
    if (names.has(a.name.toLowerCase()) || names.has(base)) wanted.add(a.id);
  }
  const assetMap = new Map<string, string>();
  let addedAssets = 0;
  let reused = 0;
  for (const id of wanted) {
    const a = source.assets.find((x) => x.id === id);
    if (!a) continue;
    const same = out.assets.find((x) => x.dataUrl === a.dataUrl);
    if (same) {
      assetMap.set(id, same.id);
      reused++;
      continue;
    }
    const na: Asset = { ...a, id: uid('a') };
    out.assets.push(na);
    assetMap.set(id, na.id);
    addedAssets++;
  }
  if (addedAssets) summary.push(`Added ${addedAssets} image${addedAssets === 1 ? '' : 's'}${reused ? ` (${reused} already here)` : ''}.`);

  // Fonts: add families this project doesn't have.
  for (const f of source.fonts) {
    if (!out.fonts.some((x) => x.family === f.family && x.weight === f.weight && x.style === f.style)) {
      out.fonts.push({ ...f, id: uid('f') });
      summary.push(`Added font “${f.family}”.`);
    }
  }

  // Templates with fresh ids.
  const tplMap = new Map<string, string>();
  const newTemplates: Template[] = [];
  for (const t of templates) {
    const nt: Template = structuredClone(t);
    nt.id = uid('t');
    tplMap.set(t.id, nt.id);
    if (out.templates.some((x) => x.name === nt.name)) nt.name = `${nt.name} (imported)`;
    nt.paletteId = palMap.get(t.paletteId) ?? out.palettes[0]?.id ?? t.paletteId;
    const gMap = new Map<string, string>();
    nt.groups = (nt.groups ?? []).map((g) => {
      const id = uid('g');
      gMap.set(g.id, id);
      return { ...g, id };
    });
    nt.elements = nt.elements.map((el) => {
      const e = { ...el, id: uid('e') } as CardElement;
      if (e.group) e.group = gMap.get(e.group);
      e.showFor = mapRarities(e.showFor);
      e.foilFor = mapRarities(e.foilFor);
      if (e.type === 'image') {
        if (e.assetId) e.assetId = assetMap.get(e.assetId) ?? e.assetId;
        e.stroke = remapPaint(e.stroke, assetMap);
      }
      if (e.type === 'shape') {
        e.fill = remapPaint(e.fill, assetMap);
        e.stroke = remapPaint(e.stroke, assetMap);
      }
      return e;
    });
    newTemplates.push(nt);
  }
  out.templates.push(...newTemplates);
  if (newTemplates.length) summary.unshift(`Imported ${newTemplates.length} template${newTemplates.length === 1 ? '' : 's'}.`);

  // Cards with fresh ids.
  const cardMap = new Map<string, string>(cards.map((c) => [c.id, uid('c')]));
  const newCards: Card[] = cards.map((c) => ({
    ...structuredClone(c),
    id: cardMap.get(c.id)!,
    templateId: tplMap.get(c.templateId) ?? c.templateId,
    rarityId: c.rarityId ? (rarMap.get(c.rarityId) ?? null) : null,
    paletteId: c.paletteId ? (palMap.get(c.paletteId) ?? null) : null,
    // keep explicit backs pointing at the imported copies; cards that used the source's default back get it explicitly
    backId: c.backId === 'none' ? 'none' : (cardMap.get(c.backId ?? source.defaultBackId ?? '') ?? null),
    images: Object.fromEntries(Object.entries(c.images).map(([k, f]) => [k, { ...f, assetId: f.assetId ? (assetMap.get(f.assetId) ?? f.assetId) : null }])),
  }));
  out.cards.push(...newCards);
  if (newCards.length) summary.splice(1, 0, `Imported ${newCards.length} card${newCards.length === 1 ? '' : 's'}.`);

  out.updatedAt = Date.now();
  return {
    project: out,
    summary,
    firstCardId: newCards.find((c) => newTemplates.some((t) => t.id === c.templateId && t.kind === 'front'))?.id ?? newCards[0]?.id ?? null,
    firstTemplateId: newTemplates[0]?.id ?? null,
  };
}
