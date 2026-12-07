/**
 * Text measuring + wrapping. Layout is computed once here and baked into the
 * SVG as absolutely positioned runs, so the editor preview, exported SVG and
 * rasterised PNGs all line-break identically.
 *
 * Rich text syntax:  **bold**   *italic*   [[icon name]]   [[icon*3]] (repeat)   newline = line break
 *                    [#e04040]coloured[/]   [$accent]palette colour[/]   [@rarity]rarity colour[/]
 *                    [color=red]named colour[/color]
 */

export interface TextStyle {
  family: string;
  weight: number;
  italic: boolean;
  letterSpacing: number;
}

type Token =
  | { kind: 'word'; text: string; bold: boolean; italic: boolean; color?: string }
  | { kind: 'space'; bold: boolean; italic: boolean; color?: string }
  | { kind: 'newline' }
  | { kind: 'icon'; name: string };

export interface LaidRun {
  kind: 'text';
  text: string;
  bold: boolean;
  italic: boolean;
  /** ColorRef for this run, when the text set one. */
  color?: string;
  x: number;
  width: number;
}
export interface LaidIcon {
  kind: 'icon';
  name: string;
  x: number;
  width: number;
}
export type LaidItem = LaidRun | LaidIcon;

export interface LaidLine {
  items: LaidItem[];
  width: number;
}

export interface TextLayout {
  lines: LaidLine[];
  fontSize: number;
  lineHeightPx: number;
  capHeight: number;
  blockHeight: number;
  maxLineWidth: number;
  fits: boolean;
}

let measureCtx: CanvasRenderingContext2D | null = null;
const widthCache = new Map<string, number>();
const capCache = new Map<string, number>();

function ctx(): CanvasRenderingContext2D {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d')!;
  return measureCtx;
}

function fontString(family: string, size: number, weight: number, italic: boolean) {
  return `${italic ? 'italic ' : ''}${weight} ${size}px "${family}"`;
}

/** Measure at a fixed reference size and scale; avoids cache blow-up during auto-shrink. */
const REF = 100;

function measure(text: string, style: TextStyle, size: number, bold: boolean, italic: boolean): number {
  const weight = bold ? Math.max(700, style.weight) : style.weight;
  const it = italic !== style.italic; // *italic* toggles relative to the base style
  const key = `${style.family}|${weight}|${it}|${text}`;
  let w = widthCache.get(key);
  if (w === undefined) {
    const c = ctx();
    c.font = fontString(style.family, REF, weight, it);
    w = c.measureText(text).width;
    if (widthCache.size > 50000) widthCache.clear();
    widthCache.set(key, w);
  }
  return (w * size) / REF + style.letterSpacing * text.length;
}

export function capHeightFor(family: string, weight: number, size: number): number {
  const key = `${family}|${weight}`;
  let ch = capCache.get(key);
  if (ch === undefined) {
    const c = ctx();
    c.font = fontString(family, REF, weight, false);
    const m = c.measureText('H');
    ch = m.actualBoundingBoxAscent || REF * 0.7;
    capCache.set(key, ch);
  }
  return (ch * size) / REF;
}

export function clearMeasureCache() {
  widthCache.clear();
  capCache.clear();
}

function tokenize(text: string, rich: boolean): Token[] {
  const tokens: Token[] = [];
  let bold = false;
  let italic = false;
  const colors: string[] = [];
  let word = '';
  const color = () => colors[colors.length - 1];
  const flush = () => {
    if (word) tokens.push({ kind: 'word', text: word, bold, italic, color: color() });
    word = '';
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (rich) {
      if (ch === '\\' && i + 1 < text.length) {
        word += text[++i];
        continue;
      }
      if (ch === '*' && text[i + 1] === '*') {
        flush();
        bold = !bold;
        i++;
        continue;
      }
      if (ch === '*') {
        flush();
        italic = !italic;
        continue;
      }
      if (ch === '[' && text[i + 1] !== '[') {
        const rest = text.slice(i, i + 60);
        const open = /^\[(?:color=([^\]]+)|([#$@][^\]\s]*))\]/.exec(rest);
        if (open) {
          flush();
          colors.push((open[1] ?? open[2]).trim());
          i += open[0].length - 1;
          continue;
        }
        const close = /^\[\/(?:color)?\]/.exec(rest);
        if (close) {
          flush();
          colors.pop();
          i += close[0].length - 1;
          continue;
        }
      }
      if (ch === '[' && text[i + 1] === '[') {
        const end = text.indexOf(']]', i + 2);
        if (end > 0) {
          flush();
          const spec = text.slice(i + 2, end).trim();
          // [[name*N]] repeats the icon N times (N can come from a placeholder: [[attack*{attack}]])
          const m = /^(.*?)\s*[*×]\s*(\d+)\s*$/.exec(spec);
          const name = m ? m[1].trim() : spec;
          const count = m ? Math.min(60, parseInt(m[2], 10)) : 1;
          for (let k = 0; k < count; k++) tokens.push({ kind: 'icon', name });
          i = end + 1;
          continue;
        }
      }
    }
    if (ch === '\n') {
      flush();
      tokens.push({ kind: 'newline' });
    } else if (ch === ' ' || ch === '\t') {
      flush();
      tokens.push({ kind: 'space', bold, italic, color: color() });
    } else {
      word += ch;
    }
  }
  flush();
  return tokens;
}

interface Piece {
  kind: 'text' | 'icon';
  text: string;
  bold: boolean;
  italic: boolean;
  color?: string;
  width: number;
}

function layoutAt(
  tokens: Token[],
  style: TextStyle,
  size: number,
  maxWidth: number,
  wrap: boolean,
  iconAdvance: number,
): { lines: Piece[][]; widths: number[] } {
  const lines: Piece[][] = [];
  const widths: number[] = [];
  let line: Piece[] = [];
  let lineW = 0;
  let pendingSpace: Piece | null = null;
  const iconW = size * iconAdvance;

  const pushLine = () => {
    lines.push(line);
    widths.push(lineW);
    line = [];
    lineW = 0;
    pendingSpace = null;
  };

  const addPiece = (p: Piece) => {
    const spaceW: number = pendingSpace ? pendingSpace.width : 0;
    if (wrap && line.length > 0 && lineW + spaceW + p.width > maxWidth + 0.01) {
      pushLine();
    } else if (pendingSpace) {
      line.push(pendingSpace);
      lineW += spaceW;
    }
    pendingSpace = null;
    // Hard-break words longer than the whole line.
    if (wrap && p.kind === 'text' && p.width > maxWidth && line.length === 0 && p.text.length > 1) {
      let chunk = '';
      for (const ch of p.text) {
        const next = chunk + ch;
        if (chunk && measure(next, style, size, p.bold, p.italic) > maxWidth) {
          const w = measure(chunk, style, size, p.bold, p.italic);
          line.push({ ...p, text: chunk, width: w });
          lineW += w;
          pushLine();
          chunk = ch;
        } else chunk = next;
      }
      if (chunk) {
        const w = measure(chunk, style, size, p.bold, p.italic);
        line.push({ ...p, text: chunk, width: w });
        lineW += w;
      }
      return;
    }
    line.push(p);
    lineW += p.width;
  };

  for (const t of tokens) {
    if (t.kind === 'newline') {
      if (wrap) pushLine();
      else pendingSpace = { kind: 'text', text: ' ', bold: false, italic: false, width: measure(' ', style, size, false, false) };
    } else if (t.kind === 'space') {
      if (line.length === 0) continue;
      pendingSpace = { kind: 'text', text: ' ', bold: t.bold, italic: t.italic, color: t.color, width: measure(' ', style, size, t.bold, t.italic) };
    } else if (t.kind === 'icon') {
      addPiece({ kind: 'icon', text: t.name, bold: false, italic: false, width: iconW });
    } else {
      addPiece({ kind: 'text', text: t.text, bold: t.bold, italic: t.italic, color: t.color, width: measure(t.text, style, size, t.bold, t.italic) });
    }
  }
  if (line.length > 0 || lines.length === 0) pushLine();
  return { lines, widths };
}

function mergeRuns(pieces: Piece[], style: TextStyle, size: number): LaidItem[] {
  const out: LaidItem[] = [];
  let x = 0;
  let cur: LaidRun | null = null;
  for (const p of pieces) {
    if (p.kind === 'icon') {
      cur = null;
      out.push({ kind: 'icon', name: p.text, x, width: p.width });
      x += p.width;
      continue;
    }
    if (cur && cur.bold === p.bold && cur.italic === p.italic && cur.color === p.color) {
      cur.text += p.text;
    } else {
      cur = { kind: 'text', text: p.text, bold: p.bold, italic: p.italic, color: p.color, x, width: 0 };
      out.push(cur);
    }
    x += p.width;
  }
  // Re-measure merged runs so kerning across spaces is accounted for, and re-flow x.
  let rx = 0;
  for (const item of out) {
    item.x = rx;
    if (item.kind === 'text') item.width = measure(item.text, style, size, item.bold, item.italic);
    rx += item.width;
  }
  return out;
}

export interface LayoutRequest {
  text: string;
  rich: boolean;
  multiline: boolean;
  style: TextStyle;
  /** Font sizes to try, largest first. The first one that fits wins. */
  sizes: number[];
  lineHeight: number;
  boxW: number;
  boxH: number;
  /** Inline icon size and gap as multiples of the font size (defaults 0.95 and 0.1). */
  iconSize?: number;
  iconGap?: number;
}

export function layoutText(req: LayoutRequest): TextLayout {
  const tokens = tokenize(req.text, req.rich);
  let result: TextLayout | null = null;
  for (let i = 0; i < req.sizes.length; i++) {
    const size = req.sizes[i];
    const style = req.style;
    const { lines } = layoutAt(tokens, style, size, req.boxW, req.multiline, (req.iconSize ?? 0.95) + (req.iconGap ?? 0.1));
    const laid: LaidLine[] = lines.map((pieces) => {
      // trim trailing spaces
      while (pieces.length && pieces[pieces.length - 1].kind === 'text' && pieces[pieces.length - 1].text === ' ') pieces.pop();
      const items = mergeRuns(pieces, style, size);
      const width = items.reduce((m, it) => Math.max(m, it.x + it.width), 0);
      return { items, width };
    });
    const lineHeightPx = size * req.lineHeight;
    const blockHeight = laid.length * lineHeightPx;
    const maxLineWidth = laid.reduce((m, l) => Math.max(m, l.width), 0);
    const fits = blockHeight <= req.boxH + 0.5 && maxLineWidth <= req.boxW + 0.5;
    result = {
      lines: laid,
      fontSize: size,
      lineHeightPx,
      capHeight: capHeightFor(style.family, style.weight, size),
      blockHeight,
      maxLineWidth,
      fits,
    };
    if (fits) break;
  }
  return result!;
}

/** Descending list of sizes for auto-shrink in design units. */
export function shrinkSizes(start: number, min: number): number[] {
  const out: number[] = [];
  let s = start;
  const floor = Math.max(1, Math.min(min, start));
  while (s > floor) {
    out.push(s);
    s -= Math.max(0.5, s * 0.04);
  }
  out.push(floor);
  return out;
}

export function substitute(text: string, vars: Record<string, string>): string {
  return text.replace(/\{([\w -]+)\}/g, (m, k: string) => (k in vars ? vars[k] : m));
}
