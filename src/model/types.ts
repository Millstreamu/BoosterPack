/**
 * Core data model.
 *
 * Design coordinates are pixels at 300 DPI, with (0,0) at the top-left of the
 * trim line. The bleed area extends into negative coordinates and past W/H.
 */

/** '#rrggbb' | '#rrggbbaa' | '$slotKey' (palette slot) | '@rarity' | '@rarity2' | 'transparent' */
export type ColorRef = string;

export interface GradientStop {
  offset: number; // 0..1
  color: ColorRef;
}

export type PatternKind = 'dots' | 'stripes' | 'grid' | 'checker' | 'diamonds' | 'waves';

export type Paint =
  | { kind: 'none' }
  | { kind: 'solid'; color: ColorRef }
  | { kind: 'linear'; angle: number; stops: GradientStop[] }
  | { kind: 'radial'; stops: GradientStop[] }
  /** An image from the asset library repeated as a texture, optionally recoloured to one colour. */
  | { kind: 'texture'; assetId: string | null; scale: number; angle: number; colorize: ColorRef | null }
  /** A repeating vector pattern. */
  | { kind: 'pattern'; pattern: PatternKind; color: ColorRef; background: ColorRef; size: number; weight: number; angle: number };

export type ShapeKind =
  | 'rect'
  | 'ellipse'
  | 'triangle'
  | 'diamond'
  | 'hexagon'
  | 'octagon'
  | 'star'
  | 'shield'
  | 'banner'
  | 'pointed'
  | 'pennant'
  | 'chevron'
  | 'cut'
  | 'inverted'
  | 'tab'
  | 'heart'
  | 'cross'
  | 'line'
  | 'path';

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'soft-light'
  | 'hard-light'
  | 'color-dodge'
  | 'lighten'
  | 'darken'
  | 'color';

export interface Shadow {
  color: ColorRef;
  blur: number;
  dx: number;
  dy: number;
}

export interface Glow {
  color: ColorRef;
  blur: number;
  spread: number;
}

/** Emboss / bevel lighting. depth < 0 presses the shape in (debossed). */
export interface Bevel {
  size: number;
  depth: number;
  angle: number;
  highlight: ColorRef;
  shade: ColorRef;
  /** 0..1 strength of the lighting. */
  strength: number;
  /** 0..1 metallic specular shine. */
  shine: number;
}

export type RecolorMode = 'none' | 'solid' | 'colorize' | 'gradient';

/** Recolour an image (e.g. one grayscale frame becomes gold, silver or the rarity colour). */
export interface Recolor {
  mode: RecolorMode;
  /** solid/colorize: the colour. gradient: shadows → midtones → highlights. */
  color: ColorRef;
  dark: ColorRef;
  light: ColorRef;
  /** 0..1 mix with the original. */
  amount: number;
}

/** Per-element tweaks that only apply in pixel-art mode. Values are design units. */
export interface PixelOverride {
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  fontSize?: number; // in output pixels
  fontFamily?: string;
  hidden?: boolean;
}

export interface ElementBase {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  opacity: number;
  blend: BlendMode;
  hidden?: boolean;
  locked?: boolean;
  /** Only show for these rarity ids. Empty/undefined = every rarity. */
  showFor?: string[];
  /**
   * Hide this element when any of these card fields is empty (comma-separated keys),
   * e.g. stat badges on spells. Inside a repeater, '#' is the row number.
   */
  requireField?: string;
  /** Group this element belongs to (see Template.groups). */
  group?: string;
  pixel?: PixelOverride;
  /**
   * Role in the foil / spot-UV mask. Undefined = default for the type:
   * shapes, text and images block foil beneath them; effects are ignored.
   */
  foil?: FoilRole;
  /** When foil is 'foil': only these rarities get foil (empty = all). */
  foilFor?: string[];
  /** Layer effects (shapes, text and images). */
  innerShadow?: Shadow | null;
  glow?: Glow | null;
  bevel?: Bevel | null;
}

export type FoilRole = 'foil' | 'block' | 'ignore';
export type CardFoil = 'template' | 'none' | 'full';

export interface ShapeElement extends ElementBase {
  type: 'shape';
  shape: ShapeKind;
  fill: Paint;
  stroke: Paint;
  strokeWidth: number;
  radius: number;
  shadow?: Shadow | null;
  /** SVG path data for shape: 'path'. Scaled to fit the element box. */
  path?: string;
  /** Per-corner radius [top-left, top-right, bottom-right, bottom-left] for rect; overrides radius. */
  radii?: number[] | null;
  /** Star: number of points, inner radius (0..1) and curved (concave) sides, like ✦. */
  points?: number;
  innerRatio?: number;
  starCurved?: boolean;
  /** Line/divider settings for shape: 'line' (drawn with the stroke paint). */
  line?: LineStyle;
}

export type LineCap = 'none' | 'round' | 'dot' | 'diamond' | 'arrow' | 'bar';
export type LineOrnament = 'none' | 'diamond' | 'dot' | 'star' | 'ring';

export interface LineStyle {
  startCap: LineCap;
  endCap: LineCap;
  /** Cap size as a multiple of the line thickness. */
  capSize: number;
  ornament: LineOrnament;
  /** Ornament size in design px. */
  ornamentSize: number;
  /** Gap either side of the ornament in design px. */
  gap: number;
}

export interface TextElement extends ElementBase {
  type: 'text';
  /** Default content. May contain {placeholders}. */
  text: string;
  /** When set, each card can supply its own value for this key. */
  field?: string;
  multiline: boolean;
  richText: boolean;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  italic: boolean;
  color: ColorRef;
  align: 'left' | 'center' | 'right';
  vAlign: 'top' | 'middle' | 'bottom';
  lineHeight: number;
  letterSpacing: number;
  uppercase: boolean;
  autoShrink: boolean;
  minFontSize: number;
  outlineColor: ColorRef;
  outlineWidth: number;
  shadow?: Shadow | null;
  /** Inline [[icon]] size, gap and vertical shift, as multiples of the font size. */
  iconSize?: number;
  iconGap?: number;
  iconShift?: number;
}

export interface ImageElement extends ElementBase {
  type: 'image';
  field?: string;
  /** Default asset (used when the card doesn't supply one). */
  assetId: string | null;
  fit: 'cover' | 'contain' | 'stretch';
  mask: ShapeKind;
  radius: number;
  stroke: Paint;
  strokeWidth: number;
  /** Draw with nearest-neighbour scaling (for pixel-art source images). */
  pixelated: boolean;
  placeholder: ColorRef;
  /** Path data when mask is 'path'. */
  maskPath?: string;
  /** Per-corner radius for a rect mask [tl, tr, br, bl]. */
  radii?: number[] | null;
  shadow?: Shadow | null;
  recolor?: Recolor | null;
}

export type EffectKind = 'glow' | 'sparkles' | 'rays' | 'shine' | 'foil' | 'vignette' | 'grain' | 'bokeh' | 'halftone';

export interface EffectElement extends ElementBase {
  type: 'effect';
  effect: EffectKind;
  color: ColorRef;
  color2: ColorRef;
  intensity: number; // 0..1
  count: number;
  size: number;
  angle: number;
  seed: number;
  /** Grain: contrast multiplier (missing = 1, the original look, so older projects don't change). */
  contrast?: number;
  /** Clip the effect to a shape (default: none, just the box). */
  mask?: ShapeKind | null;
  radius?: number;
}

export type CardElement = ShapeElement | TextElement | ImageElement | EffectElement;
export type ElementType = CardElement['type'];

/** A field cards fill in that isn't drawn by itself; use it in {placeholders}, e.g. [[attack*{attack}]]. */
export interface DataField {
  key: string;
  label: string;
  default: string;
}

export interface RepeatSettings {
  /** How many rows to draw (row numbers 1..count replace '#' in field keys). */
  count: number;
  /** Offset between rows, in design px. */
  dx: number;
  dy: number;
  /** Skip a row when this field is empty ('#' = row number), e.g. 'ability#Name'. */
  requireField?: string;
  /** Close the gap left by skipped rows. */
  collapse: boolean;
}

export interface ElementGroup {
  id: string;
  name: string;
  repeat?: RepeatSettings | null;
}

export interface Template {
  id: string;
  name: string;
  kind: 'front' | 'back';
  paletteId: string;
  elements: CardElement[];
  dataFields?: DataField[];
  groups?: ElementGroup[];
}

/** Per-card art placement for an image field. */
export interface ImageFill {
  assetId: string | null;
  zoom: number; // 1 = fit
  offsetX: number; // -1..1
  offsetY: number; // -1..1
}

export interface Card {
  id: string;
  templateId: string;
  rarityId: string | null;
  /** Overrides the template's palette. */
  paletteId: string | null;
  fields: Record<string, string>;
  images: Record<string, ImageFill>;
  copies: number;
  /** Card id of a back design. null = project default. 'none' = no back. */
  backId: string | null;
  /** Foil for this card: follow the template, none at all, or the whole card. */
  foil?: CardFoil;
  notes?: string;
}

export interface PaletteSlot {
  key: string;
  label: string;
}

export interface Palette {
  id: string;
  name: string;
  colors: Record<string, string>;
}

export interface Rarity {
  id: string;
  name: string;
  color: string;
  color2: string;
}

export interface Asset {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
}

export interface FontAsset {
  id: string;
  family: string;
  dataUrl: string;
  weight: number;
  style: 'normal' | 'italic';
}

export interface CardSize {
  preset: string;
  widthMm: number;
  heightMm: number;
  bleedMm: number;
  safeMm: number;
  cornerMm: number;
}

export type QuantizeMode = 'off' | 'card' | 'custom' | 'levels';

export interface PixelSettings {
  width: number; // output pixel width at 1x
  font: string; // default pixel font
  useFont: boolean; // substitute every text element with the pixel font
  snapFonts: boolean; // snap font size to multiples of the font's grid
  quantize: QuantizeMode;
  levels: number;
  dither: number; // 0..1 ordered dither strength
  customPalette: string[];
  crispEdges: boolean;
}

export interface PrintSettings {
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
  /** Which colour marks foil in print masks. Most print shops want black. */
  foilPolarity: 'black' | 'white';
}

export interface VectorSettings {
  width: number;
  roundCorners: boolean;
}

export interface Project {
  version: 1;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  cardSize: CardSize;
  paletteSlots: PaletteSlot[];
  palettes: Palette[];
  rarities: Rarity[];
  templates: Template[];
  cards: Card[];
  assets: Asset[];
  fonts: FontAsset[];
  defaultBackId: string | null;
  pixel: PixelSettings;
  print: PrintSettings;
  vector: VectorSettings;
}

export type RenderMode = 'print' | 'vector' | 'pixel';
