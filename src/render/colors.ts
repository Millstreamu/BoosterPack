import type { ColorRef, Palette, Rarity } from '../model/types';

export interface ColorContext {
  palette: Palette | undefined;
  rarity: Rarity | undefined;
}

export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function parseHex(hex: string): RGBA | null {
  let h = hex.trim().replace('#', '');
  if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(h)) return null;
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
    a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
  };
}

const toHex2 = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');

export function rgbaToHex({ r, g, b, a }: RGBA): string {
  return `#${toHex2(r)}${toHex2(g)}${toHex2(b)}${a < 1 ? toHex2(a * 255) : ''}`;
}

/** Resolve a color reference to a concrete '#rrggbb[aa]' hex (or 'transparent'). */
export function resolveHex(ref: ColorRef | undefined, ctx: ColorContext): string {
  if (!ref || ref === 'transparent') return 'transparent';
  // Optional alpha suffix on references: "$primary/50" = 50% opacity
  let alpha = 1;
  let base = ref;
  const slash = ref.lastIndexOf('/');
  if (slash > 0 && (ref.startsWith('$') || ref.startsWith('@'))) {
    alpha = Math.max(0, Math.min(100, Number(ref.slice(slash + 1)) || 0)) / 100;
    base = ref.slice(0, slash);
  }
  let hex: string;
  if (base.startsWith('$')) {
    hex = ctx.palette?.colors[base.slice(1)] ?? '#ff00ff';
  } else if (base === '@rarity') {
    hex = ctx.rarity?.color ?? '#9aa1a9';
  } else if (base === '@rarity2') {
    hex = ctx.rarity?.color2 ?? '#d6dade';
  } else {
    hex = base;
  }
  if (alpha < 1) {
    const c = parseHex(hex);
    if (c) return rgbaToHex({ ...c, a: c.a * alpha });
  }
  return hex;
}

/** Split into an SVG-friendly color + opacity pair. */
export function resolveColor(ref: ColorRef | undefined, ctx: ColorContext): { color: string; opacity: number } {
  const hex = resolveHex(ref, ctx);
  if (hex === 'transparent') return { color: '#000000', opacity: 0 };
  const c = parseHex(hex);
  if (!c) return { color: hex, opacity: 1 };
  return { color: `#${toHex2(c.r)}${toHex2(c.g)}${toHex2(c.b)}`, opacity: c.a };
}

export function cssColor(ref: ColorRef | undefined, ctx: ColorContext): string {
  const { color, opacity } = resolveColor(ref, ctx);
  if (opacity >= 1) return color;
  const c = parseHex(color)!;
  return `rgba(${c.r},${c.g},${c.b},${opacity.toFixed(3)})`;
}

export function luminance(hex: string): number {
  const c = parseHex(hex);
  if (!c) return 0.5;
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}

export function describeColorRef(ref: ColorRef, palettes: { slots: { key: string; label: string }[] }): string {
  if (ref.startsWith('$')) {
    const key = ref.slice(1).split('/')[0];
    return palettes.slots.find((s) => s.key === key)?.label ?? key;
  }
  if (ref.startsWith('@rarity2')) return 'Rarity (light)';
  if (ref.startsWith('@rarity')) return 'Rarity';
  if (ref === 'transparent') return 'None';
  return ref.toUpperCase();
}
