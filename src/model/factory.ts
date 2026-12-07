import type {
  EffectElement,
  EffectKind,
  ImageElement,
  Paint,
  ShapeElement,
  ShapeKind,
  TextElement,
} from './types';
import { uid } from './util';

const base = (name: string, x: number, y: number, w: number, h: number) => ({
  id: uid('e'),
  name,
  x,
  y,
  w,
  h,
  rotation: 0,
  opacity: 1,
  blend: 'normal' as const,
});

export const solid = (color: string): Paint => ({ kind: 'solid', color });
export const linear = (angle: number, ...colors: string[]): Paint => ({
  kind: 'linear',
  angle,
  stops: colors.map((color, i) => ({ offset: colors.length === 1 ? 0 : i / (colors.length - 1), color })),
});
export const radial = (...colors: string[]): Paint => ({
  kind: 'radial',
  stops: colors.map((color, i) => ({ offset: colors.length === 1 ? 0 : i / (colors.length - 1), color })),
});
export const none: Paint = { kind: 'none' };

export function makeShape(p: Partial<ShapeElement> & { x: number; y: number; w: number; h: number }): ShapeElement {
  return {
    ...base(p.name ?? 'Shape', p.x, p.y, p.w, p.h),
    type: 'shape',
    shape: 'rect',
    fill: solid('$primary'),
    stroke: none,
    strokeWidth: 0,
    radius: 0,
    shadow: null,
    ...p,
  } as ShapeElement;
}

export function makeText(p: Partial<TextElement> & { x: number; y: number; w: number; h: number }): TextElement {
  return {
    ...base(p.name ?? 'Text', p.x, p.y, p.w, p.h),
    type: 'text',
    text: 'Text',
    multiline: false,
    richText: false,
    fontFamily: 'Inter',
    fontSize: 36,
    fontWeight: 400,
    italic: false,
    color: '$text',
    align: 'left',
    vAlign: 'middle',
    lineHeight: 1.2,
    letterSpacing: 0,
    uppercase: false,
    autoShrink: true,
    minFontSize: 16,
    outlineColor: '#000000',
    outlineWidth: 0,
    shadow: null,
    ...p,
  } as TextElement;
}

export function makeImage(p: Partial<ImageElement> & { x: number; y: number; w: number; h: number }): ImageElement {
  return {
    ...base(p.name ?? 'Image', p.x, p.y, p.w, p.h),
    type: 'image',
    assetId: null,
    fit: 'cover',
    mask: 'rect',
    radius: 0,
    stroke: none,
    strokeWidth: 0,
    pixelated: false,
    placeholder: '$secondary',
    ...p,
  } as ImageElement;
}

const EFFECT_DEFAULTS: Record<EffectKind, Partial<EffectElement>> = {
  glow: { color: '#fff4c2', intensity: 0.7, blend: 'screen' },
  sparkles: { color: '#ffffff', color2: '#fff1a8', count: 16, size: 28, intensity: 0.9 },
  rays: { color: '#fff4c2', count: 16, intensity: 0.35, blend: 'screen' },
  shine: { color: '#ffffff', angle: 55, intensity: 0.5, blend: 'screen' },
  foil: { count: 3, angle: 35, intensity: 0.45, blend: 'overlay' },
  vignette: { color: '#000000', intensity: 0.55 },
  grain: { size: 1, intensity: 0.25, blend: 'overlay', contrast: 3 },
  bokeh: { color: '#ffffff', color2: '$accent', count: 10, size: 46, intensity: 0.6, blend: 'screen' },
  halftone: { color: '#ffffff', size: 18, intensity: 0.8, count: 80, angle: 90, blend: 'normal', opacity: 0.35 },
};

export function makeEffect(kind: EffectKind, p: Partial<EffectElement> & { x: number; y: number; w: number; h: number }): EffectElement {
  const label = kind.charAt(0).toUpperCase() + kind.slice(1);
  return {
    ...base(p.name ?? label, p.x, p.y, p.w, p.h),
    type: 'effect',
    effect: kind,
    color: '#ffffff',
    color2: '#ffffff',
    intensity: 0.5,
    count: 12,
    size: 24,
    angle: 0,
    seed: Math.floor(Math.random() * 100000),
    ...EFFECT_DEFAULTS[kind],
    ...p,
  } as EffectElement;
}

export function shapeOf(kind: ShapeKind, x: number, y: number, w: number, h: number): ShapeElement {
  return makeShape({ name: kind.charAt(0).toUpperCase() + kind.slice(1), shape: kind, x, y, w, h });
}
