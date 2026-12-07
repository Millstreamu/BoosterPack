import type { FontAsset } from '../model/types';

import cinzel400 from '@fontsource/cinzel/files/cinzel-latin-400-normal.woff2?url';
import cinzel700 from '@fontsource/cinzel/files/cinzel-latin-700-normal.woff2?url';
import cinzel900 from '@fontsource/cinzel/files/cinzel-latin-900-normal.woff2?url';
import lora400 from '@fontsource/lora/files/lora-latin-400-normal.woff2?url';
import lora400i from '@fontsource/lora/files/lora-latin-400-italic.woff2?url';
import lora700 from '@fontsource/lora/files/lora-latin-700-normal.woff2?url';
import lora700i from '@fontsource/lora/files/lora-latin-700-italic.woff2?url';
import inter400 from '@fontsource/inter/files/inter-latin-400-normal.woff2?url';
import inter400i from '@fontsource/inter/files/inter-latin-400-italic.woff2?url';
import inter700 from '@fontsource/inter/files/inter-latin-700-normal.woff2?url';
import inter700i from '@fontsource/inter/files/inter-latin-700-italic.woff2?url';
import inter900 from '@fontsource/inter/files/inter-latin-900-normal.woff2?url';
import merri400 from '@fontsource/merriweather/files/merriweather-latin-400-normal.woff2?url';
import merri400i from '@fontsource/merriweather/files/merriweather-latin-400-italic.woff2?url';
import merri700 from '@fontsource/merriweather/files/merriweather-latin-700-normal.woff2?url';
import merri700i from '@fontsource/merriweather/files/merriweather-latin-700-italic.woff2?url';
import oswald400 from '@fontsource/oswald/files/oswald-latin-400-normal.woff2?url';
import oswald700 from '@fontsource/oswald/files/oswald-latin-700-normal.woff2?url';
import bebas400 from '@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2?url';
import fredoka400 from '@fontsource/fredoka/files/fredoka-latin-400-normal.woff2?url';
import fredoka700 from '@fontsource/fredoka/files/fredoka-latin-700-normal.woff2?url';
import bangers400 from '@fontsource/bangers/files/bangers-latin-400-normal.woff2?url';
import silk400 from '@fontsource/silkscreen/files/silkscreen-latin-400-normal.woff2?url';
import silk700 from '@fontsource/silkscreen/files/silkscreen-latin-700-normal.woff2?url';
import pressStart400 from '@fontsource/press-start-2p/files/press-start-2p-latin-400-normal.woff2?url';
import pixelify400 from '@fontsource/pixelify-sans/files/pixelify-sans-latin-400-normal.woff2?url';
import pixelify700 from '@fontsource/pixelify-sans/files/pixelify-sans-latin-700-normal.woff2?url';
import vt400 from '@fontsource/vt323/files/vt323-latin-400-normal.woff2?url';

export interface FontFile {
  weight: number;
  style: 'normal' | 'italic';
  url: string;
}

export interface FontDef {
  family: string;
  category: 'display' | 'body' | 'pixel' | 'custom';
  files: FontFile[];
  /** For pixel fonts: the em size (px) the glyphs are designed on. */
  pixelGrid?: number;
}

const f = (weight: number, url: string, style: 'normal' | 'italic' = 'normal'): FontFile => ({ weight, style, url });

export const BUILTIN_FONTS: FontDef[] = [
  { family: 'Cinzel', category: 'display', files: [f(400, cinzel400), f(700, cinzel700), f(900, cinzel900)] },
  { family: 'Oswald', category: 'display', files: [f(400, oswald400), f(700, oswald700)] },
  { family: 'Bebas Neue', category: 'display', files: [f(400, bebas400)] },
  { family: 'Bangers', category: 'display', files: [f(400, bangers400)] },
  { family: 'Fredoka', category: 'display', files: [f(400, fredoka400), f(700, fredoka700)] },
  {
    family: 'Lora',
    category: 'body',
    files: [f(400, lora400), f(400, lora400i, 'italic'), f(700, lora700), f(700, lora700i, 'italic')],
  },
  {
    family: 'Merriweather',
    category: 'body',
    files: [f(400, merri400), f(400, merri400i, 'italic'), f(700, merri700), f(700, merri700i, 'italic')],
  },
  {
    family: 'Inter',
    category: 'body',
    files: [f(400, inter400), f(400, inter400i, 'italic'), f(700, inter700), f(700, inter700i, 'italic'), f(900, inter900)],
  },
  { family: 'Silkscreen', category: 'pixel', files: [f(400, silk400), f(700, silk700)], pixelGrid: 8 },
  { family: 'Press Start 2P', category: 'pixel', files: [f(400, pressStart400)], pixelGrid: 8 },
  { family: 'Pixelify Sans', category: 'pixel', files: [f(400, pixelify400), f(700, pixelify700)], pixelGrid: 10 },
  { family: 'VT323', category: 'pixel', files: [f(400, vt400)], pixelGrid: 16 },
];

const builtinByFamily = new Map(BUILTIN_FONTS.map((d) => [d.family, d]));

export function pixelGridFor(family: string): number {
  return builtinByFamily.get(family)?.pixelGrid ?? 8;
}

export function isPixelFont(family: string) {
  return builtinByFamily.get(family)?.category === 'pixel';
}

const loadedKeys = new Set<string>();

async function addFace(family: string, source: string | ArrayBuffer, weight: number, style: string) {
  const key = `${family}|${weight}|${style}|${typeof source === 'string' ? source.slice(0, 80) : source.byteLength}`;
  if (loadedKeys.has(key)) return;
  loadedKeys.add(key);
  try {
    const face = new FontFace(family, typeof source === 'string' ? `url(${source})` : source, {
      weight: String(weight),
      style,
    });
    await face.load();
    document.fonts.add(face);
  } catch (e) {
    console.warn('Font failed to load', family, e);
  }
}

export async function loadBuiltinFonts(): Promise<void> {
  const jobs: Promise<void>[] = [];
  for (const def of BUILTIN_FONTS) {
    for (const file of def.files) jobs.push(addFace(def.family, file.url, file.weight, file.style));
  }
  await Promise.all(jobs);
}

export async function loadProjectFonts(fonts: FontAsset[]): Promise<void> {
  await Promise.all(fonts.map((ft) => addFace(ft.family, ft.dataUrl, ft.weight, ft.style)));
}

export function allFontFamilies(projectFonts: FontAsset[]): { family: string; category: FontDef['category'] }[] {
  const out: { family: string; category: FontDef['category'] }[] = BUILTIN_FONTS.map((d) => ({
    family: d.family,
    category: d.category,
  }));
  const seen = new Set(out.map((o) => o.family));
  for (const ft of projectFonts) {
    if (!seen.has(ft.family)) {
      seen.add(ft.family);
      out.push({ family: ft.family, category: 'custom' });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Embedding fonts into exported SVG files
// ---------------------------------------------------------------------------

const base64Cache = new Map<string, string>();

async function urlToDataUrl(url: string, mime: string): Promise<string> {
  if (url.startsWith('data:')) return url;
  const cached = base64Cache.get(url);
  if (cached) return cached;
  const buf = await (await fetch(url)).arrayBuffer();
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const dataUrl = `data:${mime};base64,${btoa(bin)}`;
  base64Cache.set(url, dataUrl);
  return dataUrl;
}

/** Build @font-face CSS (with fonts inlined) for the given families. */
export async function fontFaceCss(families: Set<string>, projectFonts: FontAsset[]): Promise<string> {
  const rules: string[] = [];
  for (const family of families) {
    const def = builtinByFamily.get(family);
    if (def) {
      for (const file of def.files) {
        const data = await urlToDataUrl(file.url, 'font/woff2');
        rules.push(
          `@font-face{font-family:'${family}';src:url(${data}) format('woff2');font-weight:${file.weight};font-style:${file.style};}`,
        );
      }
    }
    for (const ft of projectFonts.filter((p) => p.family === family)) {
      rules.push(`@font-face{font-family:'${family}';src:url(${ft.dataUrl});font-weight:${ft.weight};font-style:${ft.style};}`);
    }
  }
  return rules.join('\n');
}
