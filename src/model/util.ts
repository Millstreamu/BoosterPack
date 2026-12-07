import type { CardSize, Project } from './types';

export const DESIGN_DPI = 300;
export const mmToPx = (mm: number) => (mm * DESIGN_DPI) / 25.4;
export const pxToMm = (px: number) => (px * 25.4) / DESIGN_DPI;

export function uid(prefix = ''): string {
  const r = Math.random().toString(36).slice(2, 9);
  const t = Date.now().toString(36).slice(-4);
  return `${prefix}${t}${r}`;
}

export interface CardDims {
  W: number; // trim width (design px)
  H: number;
  bleed: number;
  safe: number;
  corner: number;
}

export function cardDims(size: CardSize): CardDims {
  return {
    W: Math.round(mmToPx(size.widthMm)),
    H: Math.round(mmToPx(size.heightMm)),
    bleed: mmToPx(size.bleedMm),
    safe: mmToPx(size.safeMm),
    corner: mmToPx(size.cornerMm),
  };
}

export function projectDims(p: Project): CardDims {
  return cardDims(p.cardSize);
}

export interface SizePreset {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
  cornerMm: number;
}

export const SIZE_PRESETS: SizePreset[] = [
  { id: 'poker', label: 'Poker / TCG (63 × 88 mm)', widthMm: 63, heightMm: 88, cornerMm: 3 },
  { id: 'bridge', label: 'Bridge (57 × 89 mm)', widthMm: 57, heightMm: 89, cornerMm: 3 },
  { id: 'tarot', label: 'Tarot (70 × 120 mm)', widthMm: 70, heightMm: 120, cornerMm: 4 },
  { id: 'mini', label: 'Mini (44 × 63 mm)', widthMm: 44, heightMm: 63, cornerMm: 2.5 },
  { id: 'square', label: 'Square (70 × 70 mm)', widthMm: 70, heightMm: 70, cornerMm: 3 },
  { id: 'jumbo', label: 'Jumbo (89 × 127 mm)', widthMm: 89, heightMm: 127, cornerMm: 4 },
];

export function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'card'
  );
}

export function deepClone<T>(v: T): T {
  return structuredClone(v);
}

/** Small deterministic PRNG (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image'));
    img.src = src;
  });
}

export function utf8ToBase64(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;base64,${utf8ToBase64(svg)}`;
}
