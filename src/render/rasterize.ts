import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Card, Project, RenderMode, Template } from '../model/types';
import { projectDims } from '../model/util';
import { CardSvg, textFamily } from './CardSvg';
import { parseHex } from './colors';
import { FoilMaskSvg, type FoilStyle } from './foil';
import { fontFaceCss } from './fonts';
import { buildContext, findTemplate } from './resolve';

export function templateFor(project: Project, card: Card): Template {
  const t = findTemplate(project, card.templateId) ?? project.templates[0];
  return t;
}

export function outputSize(project: Project, mode: RenderMode, opts: { dpi?: number; width?: number } = {}) {
  const d = projectDims(project);
  if (mode === 'print') {
    const dpi = opts.dpi ?? project.print.dpi;
    const k = dpi / 300;
    return { w: Math.round((d.W + 2 * d.bleed) * k), h: Math.round((d.H + 2 * d.bleed) * k) };
  }
  if (mode === 'pixel') {
    const w = project.pixel.width;
    return { w, h: Math.round((w * d.H) / d.W) };
  }
  const w = opts.width ?? project.vector.width;
  return { w, h: Math.round((w * d.H) / d.W) };
}

function usedFamilies(project: Project, template: Template, card: Card | null, mode: RenderMode): Set<string> {
  const rc = buildContext(project, template, card, mode);
  const set = new Set<string>();
  for (const el of template.elements) if (el.type === 'text') set.add(textFamily(el, rc));
  return set;
}

/** Standalone SVG document for a card, with fonts and images embedded. */
export async function cardSvgString(
  project: Project,
  card: Card | null,
  template: Template,
  mode: RenderMode,
  size?: { w: number; h: number },
): Promise<string> {
  const css = await fontFaceCss(usedFamilies(project, template, card, mode), project.fonts);
  const markup = renderToStaticMarkup(
    createElement(CardSvg, {
      project,
      template,
      card,
      mode,
      idPrefix: 'c',
      fontCss: css,
      width: size?.w,
      height: size?.h,
    }),
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n${markup}`;
}

export async function svgToCanvas(svg: string, w: number, h: number): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.decoding = 'sync';
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext('2d')!;
    c.drawImage(img, 0, 0, w, h);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function rasterizeCard(
  project: Project,
  card: Card | null,
  template: Template,
  mode: RenderMode,
  opts: { dpi?: number; width?: number } = {},
): Promise<HTMLCanvasElement> {
  const { w, h } = outputSize(project, mode, opts);
  const svg = await cardSvgString(project, card, template, mode, { w, h });
  const canvas = await svgToCanvas(svg, w, h);
  if (mode === 'pixel') postProcessPixel(canvas, project, card, template);
  return canvas;
}

// ---------------------------------------------------------------------------
// Foil masks
// ---------------------------------------------------------------------------

export async function foilMaskSvgString(
  project: Project,
  card: Card | null,
  template: Template,
  mode: RenderMode,
  style: FoilStyle,
  size?: { w: number; h: number },
): Promise<string> {
  const css = await fontFaceCss(usedFamilies(project, template, card, mode), project.fonts);
  const markup = renderToStaticMarkup(
    createElement(FoilMaskSvg, { project, template, card, mode, style, idPrefix: 'm', fontCss: css, width: size?.w, height: size?.h }),
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n${markup}`;
}

export async function rasterizeFoilMask(
  project: Project,
  card: Card | null,
  template: Template,
  mode: RenderMode,
  style: FoilStyle,
  opts: { dpi?: number; width?: number } = {},
): Promise<HTMLCanvasElement> {
  const { w, h } = outputSize(project, mode, opts);
  const svg = await foilMaskSvgString(project, card, template, mode, style, { w, h });
  const canvas = await svgToCanvas(svg, w, h);
  if (mode === 'pixel' || style !== 'alpha') {
    // Masks for print and pixel art are strictly two-tone.
    const c = canvas.getContext('2d')!;
    const img = c.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (style === 'alpha') {
        d[i + 3] = d[i + 3] >= 128 ? 255 : 0;
        d[i] = d[i + 1] = d[i + 2] = 255;
      } else {
        const v = d[i] >= 128 ? 255 : 0;
        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
  }
  return canvas;
}

// ---------------------------------------------------------------------------
// Pixel-art post-processing
// ---------------------------------------------------------------------------

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);

export function pixelPaletteFor(project: Project, card: Card | null, template: Template): [number, number, number][] {
  const s = project.pixel;
  let hexes: string[] = [];
  if (s.quantize === 'custom') hexes = s.customPalette;
  else if (s.quantize === 'card') {
    const rc = buildContext(project, template, card, 'pixel');
    hexes = [...Object.values(rc.palette?.colors ?? {}), '#000000', '#ffffff'];
    if (rc.rarity) hexes.push(rc.rarity.color, rc.rarity.color2);
  }
  const out: [number, number, number][] = [];
  for (const hx of hexes) {
    const c = parseHex(hx);
    if (c) out.push([c.r, c.g, c.b]);
  }
  return out;
}

export function postProcessPixel(canvas: HTMLCanvasElement, project: Project, card: Card | null, template: Template) {
  const s = project.pixel;
  const c = canvas.getContext('2d')!;
  const img = c.getImageData(0, 0, canvas.width, canvas.height);
  const data = img.data;
  const W = canvas.width;
  const pal = s.quantize === 'custom' || s.quantize === 'card' ? pixelPaletteFor(project, card, template) : [];
  const levels = Math.max(2, Math.min(32, Math.round(s.levels)));
  const step = 255 / (levels - 1);
  const ditherAmt = s.dither;

  // Pre-compute palette spread for dithering amplitude.
  const ditherScale = s.quantize === 'levels' ? step : 48;

  for (let i = 0; i < data.length; i += 4) {
    // Hard alpha: pixel art has no partial transparency.
    data[i + 3] = data[i + 3] >= 128 ? 255 : 0;
    if (data[i + 3] === 0) continue;
    if (s.quantize === 'off') continue;
    const p = i >> 2;
    const x = p % W;
    const y = (p / W) | 0;
    const d = ditherAmt > 0 ? BAYER4[(y & 3) * 4 + (x & 3)] * ditherScale * ditherAmt : 0;
    let r = data[i] + d;
    let g = data[i + 1] + d;
    let b = data[i + 2] + d;
    if (s.quantize === 'levels') {
      r = Math.round(Math.max(0, Math.min(255, r)) / step) * step;
      g = Math.round(Math.max(0, Math.min(255, g)) / step) * step;
      b = Math.round(Math.max(0, Math.min(255, b)) / step) * step;
    } else if (pal.length) {
      let best = 0;
      let bestD = Infinity;
      for (let k = 0; k < pal.length; k++) {
        const pr = pal[k][0] - r;
        const pg = pal[k][1] - g;
        const pb = pal[k][2] - b;
        // weighted (redmean-ish) distance reads closer to perception than plain RGB
        const dist = 2 * pr * pr + 4 * pg * pg + 3 * pb * pb;
        if (dist < bestD) {
          bestD = dist;
          best = k;
        }
      }
      [r, g, b] = pal[best];
    }
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
  c.putImageData(img, 0, 0);
}

export function upscale(src: HTMLCanvasElement, factor: number): HTMLCanvasElement {
  if (factor === 1) return src;
  const out = document.createElement('canvas');
  out.width = src.width * factor;
  out.height = src.height * factor;
  const c = out.getContext('2d')!;
  c.imageSmoothingEnabled = false;
  c.drawImage(src, 0, 0, out.width, out.height);
  return out;
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Canvas export failed'))), type, quality),
  );
}
