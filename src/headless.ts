/**
 * Page used by `npm run render` (scripts/render.mjs). It loads the same renderer and
 * exporters as the app, so command-line output matches what the Export dialog produces.
 */
import JSZip from 'jszip';
import { cardsToCsv } from './export/csv';
import { exportAtlas, exportJson, exportPngs, exportPrintPdf, exportPrintPngs, exportSvgs, type PrintOptions } from './export/exporters';
import { migrateProject } from './model/defaults';
import type { Card, Project } from './model/types';
import { slugify } from './model/util';
import { loadBuiltinFonts, loadProjectFonts } from './render/fonts';
import { cardTitle, findTemplate } from './render/resolve';
import { clearMeasureCache } from './render/textLayout';

export type HeadlessMode = 'vector' | 'print' | 'pixel' | 'svg' | 'pdf' | 'atlas' | 'pixel-atlas' | 'json' | 'csv';

export interface RunOptions {
  mode: HeadlessMode;
  cards?: string[];
  template?: string;
  backs?: boolean;
  width?: number;
  dpi?: number;
  scale?: number;
  foil?: boolean;
  bleed?: boolean;
  page?: 'a4' | 'letter' | 'a3';
  copies?: boolean;
}

interface OutFile {
  path: string;
  base64: string;
}

async function blobToB64(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

async function unzip(blob: Blob): Promise<OutFile[]> {
  const z = await JSZip.loadAsync(blob);
  const out: OutFile[] = [];
  for (const [path, f] of Object.entries(z.files)) if (!f.dir) out.push({ path, base64: await f.async('base64') });
  return out;
}

function pickCards(project: Project, o: RunOptions): Card[] {
  const isBack = (c: Card) => findTemplate(project, c.templateId)?.kind === 'back';
  let cards = o.backs && o.mode !== 'pdf' && o.mode !== 'print' ? project.cards : project.cards.filter((c) => !isBack(c));
  if (o.template) {
    const q = o.template.toLowerCase();
    cards = cards.filter((c) => findTemplate(project, c.templateId)?.name.toLowerCase().includes(q));
  }
  if (o.cards?.length) {
    const qs = o.cards.map((q) => q.trim().toLowerCase()).filter(Boolean);
    cards = cards.filter((c) => qs.some((q) => c.id.toLowerCase() === q || cardTitle(project, c).toLowerCase() === q));
  }
  return cards;
}

async function run(json: string, o: RunOptions) {
  const project = migrateProject(JSON.parse(json) as Project);
  await loadProjectFonts(project.fonts);
  clearMeasureCache();
  const cards = pickCards(project, o);
  if (!cards.length && o.mode !== 'csv') throw new Error('No cards matched. Check --cards / --template.');
  const progress = () => undefined;
  const print: PrintOptions = {
    ...project.print,
    dpi: o.dpi ?? project.print.dpi,
    includeBleed: o.bleed ?? project.print.includeBleed,
    page: o.page ?? project.print.page,
    useCopies: o.copies ?? project.print.useCopies,
    backs: !!o.backs,
    foilMask: !!o.foil,
  };
  const width = o.width ?? project.vector.width;
  const vecProject = { ...project, vector: { ...project.vector, width } };
  const scale = o.scale ?? 1;
  let files: OutFile[];
  switch (o.mode) {
    case 'pdf':
      files = [{ path: `${slugify(project.name)}-print-sheets.pdf`, base64: await blobToB64(await exportPrintPdf(project, cards, print, progress)) }];
      break;
    case 'print':
      files = await unzip(await exportPrintPngs(project, cards, print, progress));
      break;
    case 'vector':
      files = await unzip(await exportPngs(vecProject, cards, 'vector', { width, foil: o.foil }, progress));
      break;
    case 'svg':
      files = await unzip(await exportSvgs(vecProject, cards, progress, o.foil));
      break;
    case 'pixel':
      files = await unzip(await exportPngs(project, cards, 'pixel', { scale, foil: o.foil }, progress));
      break;
    case 'atlas':
      files = await unzip(await exportAtlas(vecProject, cards, 'vector', { width, padding: 2, maxSize: 4096, foil: o.foil }, progress));
      break;
    case 'pixel-atlas':
      files = await unzip(await exportAtlas(project, cards, 'pixel', { scale, padding: 2, maxSize: 4096, foil: o.foil }, progress));
      break;
    case 'json':
      files = [{ path: 'cards.json', base64: await blobToB64(exportJson(project, cards)) }];
      break;
    case 'csv': {
      const tpls = project.templates.filter((t) => !o.template || t.name.toLowerCase().includes(o.template.toLowerCase()));
      files = tpls.map((t) => ({ path: `${slugify(t.name)}.csv`, base64: btoa(unescape(encodeURIComponent(cardsToCsv(project, t)))) }));
      break;
    }
    default:
      throw new Error(`Unknown mode "${o.mode}"`);
  }
  return { files, cards: cards.map((c) => cardTitle(project, c)) };
}

function decode(b64: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Not an image'));
    img.src = `data:image/png;base64,${b64}`;
  });
}

/** Pixel diff of two PNGs: share of pixels that differ, plus a picture of where. */
async function compare(actualB64: string, baselineB64: string) {
  const [a, b] = await Promise.all([decode(actualB64), decode(baselineB64)]);
  if (a.naturalWidth !== b.naturalWidth || a.naturalHeight !== b.naturalHeight) {
    return { ratio: 1, sizeMismatch: `${b.naturalWidth}×${b.naturalHeight} → ${a.naturalWidth}×${a.naturalHeight}`, diff: null as string | null };
  }
  const w = a.naturalWidth;
  const h = a.naturalHeight;
  const ctx = (img: HTMLImageElement) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    x.drawImage(img, 0, 0);
    return x.getImageData(0, 0, w, h);
  };
  const A = ctx(a);
  const B = ctx(b);
  const out = new ImageData(w, h);
  let diff = 0;
  for (let i = 0; i < A.data.length; i += 4) {
    const d = Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2]), Math.abs(A.data[i + 3] - B.data[i + 3]));
    if (d > 24) {
      diff++;
      out.data.set([255, 40, 80, 255], i);
    } else {
      const g = (A.data[i] + A.data[i + 1] + A.data[i + 2]) / 3;
      out.data.set([g, g, g, 60], i);
    }
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.putImageData(out, 0, 0);
  return { ratio: diff / (w * h), sizeMismatch: null, diff: diff ? c.toDataURL('image/png').split(',')[1] : null };
}

declare global {
  interface Window {
    __headless: { ready: boolean; run: typeof run; compare: typeof compare };
  }
}

window.__headless = { ready: false, run, compare };
loadBuiltinFonts().then(() => {
  window.__headless.ready = true;
});
