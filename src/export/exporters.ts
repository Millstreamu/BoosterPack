import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import type { Card, Project, RenderMode } from '../model/types';
import { cardDims, slugify } from '../model/util';
import { cardHasFoil, type FoilStyle } from '../render/foil';
import { canvasToBlob, cardSvgString, foilMaskSvgString, outputSize, rasterizeCard, rasterizeFoilMask, templateFor, upscale } from '../render/rasterize';
import { cardTitle, findTemplate, templateFields } from '../render/resolve';
import { withPngDpi } from './png';

export type Progress = (done: number, total: number, label?: string) => void;

const tick = () => new Promise((r) => setTimeout(r, 0));

function fileBase(project: Project, card: Card, index: number) {
  return `${String(index + 1).padStart(3, '0')}-${slugify(cardTitle(project, card))}`;
}

export function backFor(project: Project, card: Card): Card | null {
  if (card.backId === 'none') return null;
  const id = card.backId ?? project.defaultBackId;
  return project.cards.find((c) => c.id === id) ?? null;
}

async function renderCanvas(project: Project, card: Card, mode: RenderMode, opts: { dpi?: number; width?: number; scale?: number } = {}) {
  const canvas = await rasterizeCard(project, card, templateFor(project, card), mode, opts);
  return mode === 'pixel' && opts.scale && opts.scale > 1 ? upscale(canvas, opts.scale) : canvas;
}

async function renderMask(project: Project, card: Card, mode: RenderMode, style: FoilStyle, opts: { dpi?: number; width?: number; scale?: number } = {}) {
  const canvas = await rasterizeFoilMask(project, card, templateFor(project, card), mode, style, opts);
  return mode === 'pixel' && opts.scale && opts.scale > 1 ? upscale(canvas, opts.scale) : canvas;
}

// ---------------------------------------------------------------------------
// Print
// ---------------------------------------------------------------------------

const PAGES: Record<string, [number, number]> = { a4: [210, 297], letter: [215.9, 279.4], a3: [297, 420] };

export interface PrintOptions {
  dpi: number;
  page: 'a4' | 'letter' | 'a3';
  marginMm: number;
  gapMm: number;
  cropMarks: boolean;
  includeBleed: boolean;
  imageFormat: 'jpeg' | 'png';
  jpegQuality: number;
  backs: boolean;
  useCopies: boolean;
  foilMask: boolean;
  foilPolarity: 'black' | 'white';
}

function cropCanvas(src: HTMLCanvasElement, inset: number): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(src.width - inset * 2));
  out.height = Math.max(1, Math.round(src.height - inset * 2));
  out.getContext('2d')!.drawImage(src, -inset, -inset);
  return out;
}

export function sheetLayout(project: Project, o: Pick<PrintOptions, 'page' | 'marginMm' | 'gapMm' | 'includeBleed'>) {
  const cs = project.cardSize;
  const cw = cs.widthMm + (o.includeBleed ? 2 * cs.bleedMm : 0);
  const ch = cs.heightMm + (o.includeBleed ? 2 * cs.bleedMm : 0);
  const [pw0, ph0] = PAGES[o.page];
  const fit = (pw: number, ph: number) => {
    const cols = Math.floor((pw - 2 * o.marginMm + o.gapMm) / (cw + o.gapMm));
    const rows = Math.floor((ph - 2 * o.marginMm + o.gapMm) / (ch + o.gapMm));
    return { cols: Math.max(0, cols), rows: Math.max(0, rows), pw, ph };
  };
  const portrait = fit(pw0, ph0);
  const landscape = fit(ph0, pw0);
  const best = landscape.cols * landscape.rows > portrait.cols * portrait.rows ? landscape : portrait;
  const gridW = best.cols * cw + (best.cols - 1) * o.gapMm;
  const gridH = best.rows * ch + (best.rows - 1) * o.gapMm;
  return {
    ...best,
    orientation: best === landscape ? ('landscape' as const) : ('portrait' as const),
    cw,
    ch,
    ox: (best.pw - gridW) / 2,
    oy: (best.ph - gridH) / 2,
    gridW,
    gridH,
    perPage: best.cols * best.rows,
  };
}

export async function exportPrintPdf(project: Project, cards: Card[], o: PrintOptions, progress: Progress): Promise<Blob> {
  const L = sheetLayout(project, o);
  if (L.perPage < 1) throw new Error('The card does not fit on this page with these margins.');
  const list = cards.flatMap((c) => Array.from({ length: o.useCopies ? Math.max(0, c.copies) : 1 }, () => c));
  if (!list.length) throw new Error('Nothing to export (all selected cards have 0 copies).');
  const dims = cardDims(project.cardSize);
  const bleedPx = dims.bleed * (o.dpi / 300);
  const pdf = new jsPDF({ unit: 'mm', format: o.page, orientation: L.orientation, compress: true });
  const cache = new Map<string, string>();
  const imgType = o.imageFormat === 'png' ? 'PNG' : 'JPEG';

  const imageFor = async (card: Card) => {
    let data = cache.get(card.id);
    if (!data) {
      let canvas = await renderCanvas(project, card, 'print', { dpi: o.dpi });
      if (!o.includeBleed) canvas = cropCanvas(canvas, bleedPx);
      data = o.imageFormat === 'png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', o.jpegQuality);
      cache.set(card.id, data);
    }
    return data;
  };

  const maskStyle: FoilStyle = o.foilPolarity === 'white' ? 'print-white' : 'print-black';
  const maskFor = async (card: Card) => {
    const key = `foil-${card.id}`;
    let data = cache.get(key);
    if (!data) {
      let canvas = await renderMask(project, card, 'print', maskStyle, { dpi: o.dpi });
      if (!o.includeBleed) canvas = cropCanvas(canvas, bleedPx);
      data = canvas.toDataURL('image/png');
      cache.set(key, data);
    }
    return data;
  };

  const pages = Math.ceil(list.length / L.perPage);
  const totalSteps = list.length * (1 + (o.backs ? 1 : 0) + (o.foilMask ? 1 : 0));
  let step = 0;
  const bleedMm = o.includeBleed ? project.cardSize.bleedMm : 0;

  const drawMarks = () => {
    if (!o.cropMarks) return;
    pdf.setDrawColor(0);
    pdf.setLineWidth(0.15);
    const len = Math.min(5, Math.max(1.5, Math.min(L.ox, L.oy) - 1.5));
    const gapOut = 1;
    for (let c = 0; c < L.cols; c++) {
      const x0 = L.ox + c * (L.cw + o.gapMm) + bleedMm;
      for (const x of [x0, x0 + project.cardSize.widthMm]) {
        pdf.line(x, L.oy - gapOut - len, x, L.oy - gapOut);
        pdf.line(x, L.oy + L.gridH + gapOut, x, L.oy + L.gridH + gapOut + len);
      }
    }
    for (let r = 0; r < L.rows; r++) {
      const y0 = L.oy + r * (L.ch + o.gapMm) + bleedMm;
      for (const y of [y0, y0 + project.cardSize.heightMm]) {
        pdf.line(L.ox - gapOut - len, y, L.ox - gapOut, y);
        pdf.line(L.ox + L.gridW + gapOut, y, L.ox + L.gridW + gapOut + len, y);
      }
    }
  };

  for (let page = 0; page < pages; page++) {
    if (page > 0) pdf.addPage(o.page, L.orientation);
    const slice = list.slice(page * L.perPage, (page + 1) * L.perPage);
    for (let i = 0; i < slice.length; i++) {
      const card = slice[i];
      const col = i % L.cols;
      const row = Math.floor(i / L.cols);
      const x = L.ox + col * (L.cw + o.gapMm);
      const y = L.oy + row * (L.ch + o.gapMm);
      pdf.addImage(await imageFor(card), imgType, x, y, L.cw, L.ch, `card-${card.id}`, 'NONE');
      progress(++step, totalSteps, `Page ${page + 1}/${pages}`);
      await tick();
    }
    drawMarks();
    if (o.foilMask) {
      // Same positions as the fronts, so the mask lines up when overlaid or printed for toner foil.
      pdf.addPage(o.page, L.orientation);
      if (maskStyle === 'print-white') {
        pdf.setFillColor(0, 0, 0);
        pdf.rect(L.ox, L.oy, L.gridW, L.gridH, 'F');
      }
      for (let i = 0; i < slice.length; i++) {
        const col = i % L.cols;
        const row = Math.floor(i / L.cols);
        const x = L.ox + col * (L.cw + o.gapMm);
        const y = L.oy + row * (L.ch + o.gapMm);
        pdf.addImage(await maskFor(slice[i]), 'PNG', x, y, L.cw, L.ch, `foil-${slice[i].id}`, 'NONE');
        progress(++step, totalSteps, `Foil mask ${page + 1}/${pages}`);
        await tick();
      }
      drawMarks();
      if (Math.min(L.ox, L.oy) > 4) {
        pdf.setFontSize(7);
        pdf.setTextColor(120);
        pdf.text(`FOIL MASK (${maskStyle === 'print-black' ? 'black' : 'white'} = foil) for page ${page + 1}`, L.ox, Math.max(3, L.oy - 7.5));
      }
    }
    if (o.backs) {
      pdf.addPage(o.page, L.orientation);
      for (let i = 0; i < slice.length; i++) {
        const back = backFor(project, slice[i]);
        const col = L.cols - 1 - (i % L.cols); // mirrored for long-edge duplex
        const row = Math.floor(i / L.cols);
        if (back) {
          const x = L.ox + col * (L.cw + o.gapMm);
          const y = L.oy + row * (L.ch + o.gapMm);
          pdf.addImage(await imageFor(back), imgType, x, y, L.cw, L.ch, `card-${back.id}`, 'NONE');
        }
        progress(++step, totalSteps, `Backs ${page + 1}/${pages}`);
        await tick();
      }
      drawMarks();
    }
  }
  return pdf.output('blob');
}

export async function exportPrintPngs(project: Project, cards: Card[], o: PrintOptions, progress: Progress): Promise<Blob> {
  const zip = new JSZip();
  const dims = cardDims(project.cardSize);
  const bleedPx = dims.bleed * (o.dpi / 300);
  const backs = new Map<string, Card>();
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    let canvas = await renderCanvas(project, card, 'print', { dpi: o.dpi });
    if (!o.includeBleed) canvas = cropCanvas(canvas, bleedPx);
    const blob = await withPngDpi(await canvasToBlob(canvas), o.dpi);
    const copies = o.useCopies && card.copies > 1 ? `-x${card.copies}` : '';
    zip.file(`fronts/${fileBase(project, card, i)}${copies}.png`, blob);
    if (o.foilMask && cardHasFoil(project, card, 'print')) {
      let mask = await renderMask(project, card, 'print', o.foilPolarity === 'white' ? 'print-white' : 'print-black', { dpi: o.dpi });
      if (!o.includeBleed) mask = cropCanvas(mask, bleedPx);
      zip.file(`foil/${fileBase(project, card, i)}${copies}.png`, await withPngDpi(await canvasToBlob(mask), o.dpi));
    }
    if (o.backs) {
      const b = backFor(project, card);
      if (b) backs.set(b.id, b);
    }
    progress(i + 1, cards.length + backs.size);
    await tick();
  }
  let k = 0;
  for (const b of backs.values()) {
    let canvas = await renderCanvas(project, b, 'print', { dpi: o.dpi });
    if (!o.includeBleed) canvas = cropCanvas(canvas, bleedPx);
    zip.file(`backs/${slugify(cardTitle(project, b))}-${b.id.slice(-4)}.png`, await withPngDpi(await canvasToBlob(canvas), o.dpi));
    progress(cards.length + ++k, cards.length + backs.size);
  }
  zip.file('cards.json', JSON.stringify(cardData(project, cards), null, 2));
  return zip.generateAsync({ type: 'blob' });
}

// ---------------------------------------------------------------------------
// Digital (vector + pixel)
// ---------------------------------------------------------------------------

export async function exportSvgs(project: Project, cards: Card[], progress: Progress, foil = false): Promise<Blob> {
  const zip = new JSZip();
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    const { w, h } = outputSize(project, 'vector');
    const svg = await cardSvgString(project, card, templateFor(project, card), 'vector', { w, h });
    zip.file(`${fileBase(project, card, i)}.svg`, svg);
    if (foil && cardHasFoil(project, card)) {
      zip.file(`${fileBase(project, card, i)}.foil.svg`, await foilMaskSvgString(project, card, templateFor(project, card), 'vector', 'alpha', { w, h }));
    }
    progress(i + 1, cards.length);
    await tick();
  }
  zip.file('cards.json', JSON.stringify(cardData(project, cards, (c, i) => `${fileBase(project, c, i)}.svg`, foil ? '.foil.svg' : undefined), null, 2));
  return zip.generateAsync({ type: 'blob' });
}

export async function exportPngs(
  project: Project,
  cards: Card[],
  mode: 'vector' | 'pixel',
  opts: { width?: number; scale?: number; foil?: boolean },
  progress: Progress,
): Promise<Blob> {
  const zip = new JSZip();
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    const canvas = await renderCanvas(project, card, mode, opts);
    zip.file(`${fileBase(project, card, i)}.png`, await canvasToBlob(canvas));
    if (opts.foil && cardHasFoil(project, card, mode)) {
      zip.file(`${fileBase(project, card, i)}.foil.png`, await canvasToBlob(await renderMask(project, card, mode, 'alpha', opts)));
    }
    progress(i + 1, cards.length);
    await tick();
  }
  zip.file('cards.json', JSON.stringify(cardData(project, cards, (c, i) => `${fileBase(project, c, i)}.png`, opts.foil ? '.foil.png' : undefined), null, 2));
  return zip.generateAsync({ type: 'blob' });
}

export interface AtlasOptions {
  padding: number;
  maxSize: number;
}

export async function exportAtlas(
  project: Project,
  cards: Card[],
  mode: 'vector' | 'pixel',
  opts: { width?: number; scale?: number; foil?: boolean } & AtlasOptions,
  progress: Progress,
): Promise<Blob> {
  const zip = new JSZip();
  const canvases: HTMLCanvasElement[] = [];
  const masks: (HTMLCanvasElement | null)[] = [];
  for (let i = 0; i < cards.length; i++) {
    canvases.push(await renderCanvas(project, cards[i], mode, opts));
    masks.push(opts.foil && cardHasFoil(project, cards[i], mode) ? await renderMask(project, cards[i], mode, 'alpha', opts) : null);
    progress(i + 1, cards.length + 1, 'Rendering');
    await tick();
  }
  if (!canvases.length) throw new Error('No cards to export.');
  const cw = canvases[0].width;
  const ch = canvases[0].height;
  const pad = Math.max(0, opts.padding);
  const maxCols = Math.max(1, Math.floor((opts.maxSize + pad) / (cw + pad)));
  const maxRows = Math.max(1, Math.floor((opts.maxSize + pad) / (ch + pad)));
  const perSheet = maxCols * maxRows;
  const sheets = Math.ceil(canvases.length / perSheet);
  const allFrames: Record<string, unknown> = {};

  for (let s = 0; s < sheets; s++) {
    const slice = canvases.slice(s * perSheet, (s + 1) * perSheet);
    let cols = Math.min(maxCols, Math.ceil(Math.sqrt(slice.length)));
    let rows = Math.ceil(slice.length / cols);
    if (rows > maxRows) {
      cols = maxCols;
      rows = Math.ceil(slice.length / cols);
    }
    const sheet = document.createElement('canvas');
    sheet.width = cols * cw + (cols - 1) * pad;
    sheet.height = rows * ch + (rows - 1) * pad;
    const c = sheet.getContext('2d')!;
    c.imageSmoothingEnabled = false;
    const foilSheet = opts.foil ? document.createElement('canvas') : null;
    if (foilSheet) {
      foilSheet.width = sheet.width;
      foilSheet.height = sheet.height;
    }
    const frames: Record<string, unknown> = {};
    const sheetName = sheets > 1 ? `sheet-${s + 1}.png` : 'sheet.png';
    slice.forEach((cv, i) => {
      const idx = s * perSheet + i;
      const card = cards[idx];
      const x = (i % cols) * (cw + pad);
      const y = Math.floor(i / cols) * (ch + pad);
      c.drawImage(cv, x, y);
      const m = masks[idx];
      if (foilSheet && m) foilSheet.getContext('2d')!.drawImage(m, x, y);
      const key = fileBase(project, card, idx);
      frames[key] = {
        frame: { x, y, w: cw, h: ch },
        rotated: false,
        trimmed: false,
        spriteSourceSize: { x: 0, y: 0, w: cw, h: ch },
        sourceSize: { w: cw, h: ch },
        cardId: card.id,
      };
      allFrames[key] = { ...(frames[key] as object), sheet: sheetName };
    });
    zip.file(sheetName, await canvasToBlob(sheet));
    if (foilSheet) zip.file(sheetName.replace('.png', '.foil.png'), await canvasToBlob(foilSheet));
    zip.file(sheetName.replace('.png', '.json'), JSON.stringify({ frames, meta: { app: 'BoosterPack', image: sheetName, foilImage: foilSheet ? sheetName.replace('.png', '.foil.png') : undefined, format: 'RGBA8888', size: { w: sheet.width, h: sheet.height }, scale: '1' } }, null, 2));
  }
  zip.file('cards.json', JSON.stringify({ ...cardDataWrapper(project, cards), frames: allFrames }, null, 2));
  progress(cards.length + 1, cards.length + 1);
  return zip.generateAsync({ type: 'blob' });
}

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

export function cardData(project: Project, cards: Card[], fileFor?: (c: Card, i: number) => string, foilSuffix?: string) {
  return cardDataWrapper(project, cards, fileFor, foilSuffix);
}

function cardDataWrapper(project: Project, cards: Card[], fileFor?: (c: Card, i: number) => string, foilSuffix?: string) {
  return {
    set: project.name,
    cardSize: { widthMm: project.cardSize.widthMm, heightMm: project.cardSize.heightMm },
    cards: cards.map((c, i) => {
      const t = findTemplate(project, c.templateId);
      const fields: Record<string, string> = {};
      const images: Record<string, string | null> = {};
      if (t) {
        for (const f of templateFields(t)) {
          if (f.kind === 'text') fields[f.key] = c.fields[f.key] ?? f.defaultText;
          else {
            const a = project.assets.find((x) => x.id === c.images[f.key]?.assetId);
            images[f.key] = a?.name ?? null;
          }
        }
      }
      return {
        id: c.id,
        key: fileBase(project, c, i),
        file: fileFor?.(c, i),
        name: cardTitle(project, c),
        template: t?.name,
        rarity: project.rarities.find((r) => r.id === c.rarityId)?.name ?? null,
        palette: project.palettes.find((p) => p.id === (c.paletteId ?? t?.paletteId))?.name ?? null,
        copies: c.copies,
        foil: cardHasFoil(project, c),
        foilFile: foilSuffix && cardHasFoil(project, c) ? `${fileBase(project, c, i)}${foilSuffix}` : undefined,
        fields,
        images,
      };
    }),
  };
}

export function exportJson(project: Project, cards: Card[]): Blob {
  return new Blob([JSON.stringify(cardData(project, cards), null, 2)], { type: 'application/json' });
}
