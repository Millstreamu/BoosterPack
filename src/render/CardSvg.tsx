import type { CSSProperties, ReactNode, SVGProps } from 'react';
import type {
  Asset,
  Card,
  CardElement,
  ImageElement,
  Project,
  RenderMode,
  ShapeElement,
  Template,
  TextElement,
} from '../model/types';
import { projectDims } from '../model/util';
import { resolveColor } from './colors';
import { EffectView } from './effects';
import { LayerFxFilter, RecolorFilter } from './fx';
import { isPixelFont, pixelGridFor } from './fonts';
import { PaintDef, paintAttrs } from './paint';
import { buildContext, effectiveBox, elementText, isElementVisible, renderElements, type RenderContext } from './resolve';
import { DEFAULT_LINE, lineGeometry, shapePath } from './shapes';
import { layoutText, shrinkSizes } from './textLayout';

export interface CardSvgProps {
  project: Project;
  template: Template;
  card: Card | null;
  mode: RenderMode;
  idPrefix: string;
  width?: number | string;
  height?: number | string;
  /** Inline @font-face CSS for standalone/exported SVGs. */
  fontCss?: string;
  className?: string;
  style?: CSSProperties;
}

type Box = { x: number; y: number; w: number; h: number };

export function viewBoxFor(project: Project, mode: RenderMode): [number, number, number, number] {
  const d = projectDims(project);
  if (mode === 'print') return [-d.bleed, -d.bleed, d.W + 2 * d.bleed, d.H + 2 * d.bleed];
  return [0, 0, d.W, d.H];
}

/** Outline of the card: the full bleed box for print, the rounded trim otherwise. */
export function cardClipD(project: Project, mode: RenderMode): string {
  const d = projectDims(project);
  const vb = viewBoxFor(project, mode);
  if (mode === 'print') return shapePath('rect', vb[0], vb[1], vb[2], vb[3], 0);
  const s = mode === 'pixel' ? project.pixel.width / d.W : 1;
  const baseCorner = mode === 'vector' && !project.vector.roundCorners ? 0 : d.corner;
  const corner = mode === 'pixel' ? Math.round(baseCorner * s) / s : baseCorner;
  return shapePath('rect', 0, 0, d.W, d.H, corner);
}

export function CardSvg(props: CardSvgProps) {
  const { project, template, card, mode, idPrefix: idp } = props;
  const rc = buildContext(project, template, card, mode);
  const vb = viewBoxFor(project, mode);
  const pixel = mode === 'pixel';
  const clipD = cardClipD(project, mode);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={vb.join(' ')}
      width={props.width}
      height={props.height}
      className={props.className}
      style={props.style}
      shapeRendering={pixel && project.pixel.crispEdges ? 'crispEdges' : undefined}
    >
      <defs>
        {props.fontCss ? <style dangerouslySetInnerHTML={{ __html: props.fontCss }} /> : null}
        <clipPath id={`${idp}-card`}>
          <path d={clipD} />
        </clipPath>
        {pixel && (
          <>
            <filter id={`${idp}-pxhard`} filterUnits="userSpaceOnUse" x={vb[0] - 50} y={vb[1] - 50} width={vb[2] + 100} height={vb[3] + 100} colorInterpolationFilters="sRGB">
              <feComponentTransfer>
                <feFuncA type="discrete" tableValues="0 1" />
              </feComponentTransfer>
            </filter>
            <filter id={`${idp}-pxband`} filterUnits="userSpaceOnUse" x={vb[0] - 50} y={vb[1] - 50} width={vb[2] + 100} height={vb[3] + 100} colorInterpolationFilters="sRGB">
              <feComponentTransfer>
                <feFuncA type="discrete" tableValues="0 0.25 0.5 0.75 1" />
              </feComponentTransfer>
            </filter>
          </>
        )}
      </defs>
      <g clipPath={`url(#${idp}-card)`}>
        {renderElements(template, rc).map((el) => (
          <ElementView key={el.id} el={el} rc={rc} idp={idp} />
        ))}
      </g>
    </svg>
  );
}

/**
 * One element, transformed. With `silhouette` (a filter url) the element is drawn as a flat
 * shape in one colour, ignoring opacity and blend: that's how foil masks are built.
 */
export function ElementView({ el, rc, idp, silhouette }: { el: CardElement; rc: RenderContext; idp: string; silhouette?: string }) {
  if (!isElementVisible(el, rc)) return null;
  const box = effectiveBox(el, rc);
  const id = `${idp}-${el.id}`;
  let content: ReactNode = null;
  switch (el.type) {
    case 'shape':
      content = <ShapeView el={el} box={box} rc={rc} id={id} />;
      break;
    case 'text':
      content = <TextView el={el} box={box} rc={rc} id={id} />;
      break;
    case 'image':
      content = <ImageView el={el} box={box} rc={rc} id={id} />;
      break;
    case 'effect':
      content = <EffectView el={el} box={box} ctx={rc} id={id} />;
      break;
  }
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  let filter: string | undefined = silhouette;
  if (!filter && rc.mode === 'pixel' && rc.project.pixel.crispEdges) {
    filter = el.type === 'effect' ? `url(#${idp}-pxband)` : `url(#${idp}-pxhard)`;
  }
  return (
    <g
      transform={el.rotation ? `rotate(${el.rotation} ${cx} ${cy})` : undefined}
      opacity={!silhouette && el.opacity < 1 ? el.opacity : undefined}
      style={!silhouette && el.blend && el.blend !== 'normal' ? { mixBlendMode: el.blend } : undefined}
      filter={filter}
    >
      {content}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Layer effects
// ---------------------------------------------------------------------------

/** Filter for an element's glow / shadows / bevel, or nothing when it has none. */
function fxFor(el: CardElement, rc: RenderContext, id: string, box: Box, includeDrop: boolean): { def: ReactNode; filter?: string } {
  if (rc.maskMode) return { def: null };
  const drop = includeDrop && 'shadow' in el ? (el.shadow ?? null) : null;
  if (!drop && !el.glow && !el.innerShadow && !el.bevel) return { def: null };
  return {
    def: <LayerFxFilter id={`${id}-fx`} box={box} ctx={rc} drop={drop} glow={el.glow} inner={el.innerShadow} bevel={el.bevel} />,
    filter: `url(#${id}-fx)`,
  };
}

/** Pixel art uses crisp offset copies instead of blurred drop shadows. */
function pixelOffset(v: number, rc: RenderContext) {
  const px = 1 / rc.pixelScale;
  return (Math.round(v * rc.pixelScale) || Math.sign(v)) * px;
}

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

function LineView({ el, box, rc, id }: { el: ShapeElement; box: Box; rc: RenderContext; id: string }) {
  const paint = el.stroke.kind !== 'none' ? el.stroke : el.fill;
  const t = Math.max(0.5, el.strokeWidth || 3);
  const d = lineGeometry(box.x, box.y, box.w, box.h, t, el.line ?? DEFAULT_LINE);
  const p = paintAttrs(paint, `${id}-l`, rc);
  const pixel = rc.mode === 'pixel';
  const sh = el.shadow;
  const fx = fxFor(el, rc, id, box, !pixel);
  let shadowNode: ReactNode = null;
  if (sh && pixel && !rc.maskMode) {
    const c = resolveColor(sh.color, rc);
    shadowNode = <path d={d} transform={`translate(${pixelOffset(sh.dx, rc)} ${pixelOffset(sh.dy, rc)})`} fill={c.color} fillOpacity={c.opacity} />;
  }
  return (
    <>
      <defs>
        <PaintDef paint={paint} id={`${id}-l`} ctx={rc} box={box} />
        {fx.def}
      </defs>
      {shadowNode}
      <path d={d} fill={p.paint} fillOpacity={p.opacity < 1 ? p.opacity : undefined} filter={fx.filter} />
    </>
  );
}

function ShapeView({ el, box, rc, id }: { el: ShapeElement; box: Box; rc: RenderContext; id: string }) {
  if (el.shape === 'line') return <LineView el={el} box={box} rc={rc} id={id} />;
  const sw = el.stroke.kind === 'none' ? 0 : el.strokeWidth;
  const inset = sw / 2;
  const d = shapePath(el.shape, box.x + inset, box.y + inset, box.w - sw, box.h - sw, Math.max(0, el.radius - inset), {
    path: el.path,
    radii: el.radii ? el.radii.map((r) => Math.max(0, r - inset)) : null,
    points: el.points,
    inner: el.innerRatio,
    curved: el.starCurved,
  });
  const fill = paintAttrs(el.fill, `${id}-f`, rc);
  const stroke = paintAttrs(el.stroke, `${id}-s`, rc);
  const pixel = rc.mode === 'pixel';
  const sh = el.shadow;
  let shadowNode: ReactNode = null;
  if (sh && pixel && !rc.maskMode) {
    const c = resolveColor(sh.color, rc);
    shadowNode = (
      <path
        d={d}
        transform={`translate(${pixelOffset(sh.dx, rc)} ${pixelOffset(sh.dy, rc)})`}
        fill={c.color}
        fillOpacity={c.opacity}
        stroke={sw ? c.color : 'none'}
        strokeWidth={sw}
        strokeOpacity={c.opacity}
      />
    );
  }
  const fx = fxFor(el, rc, id, box, !pixel);
  return (
    <>
      <defs>
        <PaintDef paint={el.fill} id={`${id}-f`} ctx={rc} box={box} />
        <PaintDef paint={el.stroke} id={`${id}-s`} ctx={rc} box={box} />
        {fx.def}
      </defs>
      {shadowNode}
      <path
        d={d}
        fill={fill.paint}
        fillOpacity={fill.opacity < 1 ? fill.opacity : undefined}
        stroke={sw > 0 ? stroke.paint : 'none'}
        strokeOpacity={stroke.opacity < 1 ? stroke.opacity : undefined}
        strokeWidth={sw > 0 ? sw : undefined}
        strokeLinejoin="round"
        filter={fx.filter}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Images
// ---------------------------------------------------------------------------

export function findAsset(project: Project, id: string | null | undefined): Asset | undefined {
  if (!id) return undefined;
  return project.assets.find((a) => a.id === id);
}

export function findIconAsset(project: Project, name: string): Asset | undefined {
  const n = name.toLowerCase();
  return project.assets.find((a) => {
    const an = a.name.toLowerCase();
    return an === n || an.replace(/\.[a-z0-9]+$/, '') === n || a.id === name;
  });
}

export function imagePlacement(
  asset: { width: number; height: number },
  box: Box,
  fit: ImageElement['fit'],
  zoom: number,
  offsetX: number,
  offsetY: number,
) {
  if (fit === 'stretch') {
    const dw = box.w * zoom;
    const dh = box.h * zoom;
    return {
      x: box.x + (box.w - dw) / 2 + offsetX * Math.abs(dw - box.w) / 2,
      y: box.y + (box.h - dh) / 2 + offsetY * Math.abs(dh - box.h) / 2,
      w: dw,
      h: dh,
    };
  }
  const iw = Math.max(1, asset.width);
  const ih = Math.max(1, asset.height);
  const base = fit === 'cover' ? Math.max(box.w / iw, box.h / ih) : Math.min(box.w / iw, box.h / ih);
  const s = base * zoom;
  const dw = iw * s;
  const dh = ih * s;
  return {
    x: box.x + (box.w - dw) / 2 - (offsetX * Math.abs(dw - box.w)) / 2,
    y: box.y + (box.h - dh) / 2 - (offsetY * Math.abs(dh - box.h)) / 2,
    w: dw,
    h: dh,
  };
}

function ImageView({ el, box, rc, id }: { el: ImageElement; box: Box; rc: RenderContext; id: string }) {
  const fillData = el.field ? rc.card?.images[el.field] : undefined;
  const assetId = fillData?.assetId ?? el.assetId;
  const asset = findAsset(rc.project, assetId);
  const sw = el.stroke.kind === 'none' ? 0 : el.strokeWidth;
  const maskD = shapePath(el.mask, box.x, box.y, box.w, box.h, el.radius, { path: el.maskPath, radii: el.radii });
  const strokeD = shapePath(el.mask, box.x + sw / 2, box.y + sw / 2, box.w - sw, box.h - sw, Math.max(0, el.radius - sw / 2), {
    path: el.maskPath,
    radii: el.radii ? el.radii.map((r) => Math.max(0, r - sw / 2)) : null,
  });
  const stroke = paintAttrs(el.stroke, `${id}-s`, rc);
  const ph = resolveColor(el.placeholder, rc);
  const recolor = !rc.maskMode && el.recolor && el.recolor.mode !== 'none' ? el.recolor : null;
  let img: ReactNode = null;
  if (asset) {
    const p = imagePlacement(asset, box, el.fit, fillData?.zoom ?? 1, fillData?.offsetX ?? 0, fillData?.offsetY ?? 0);
    img = (
      <image
        href={asset.dataUrl}
        x={p.x}
        y={p.y}
        width={p.w}
        height={p.h}
        preserveAspectRatio="none"
        filter={recolor ? `url(#${id}-rc)` : undefined}
        style={el.pixelated ? { imageRendering: 'pixelated' } : undefined}
      />
    );
  } else {
    const s = Math.min(box.w, box.h) * 0.22;
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    img = (
      <>
        <rect x={box.x} y={box.y} width={box.w} height={box.h} fill={ph.color} fillOpacity={ph.opacity} />
        <path
          d={`M${cx - s},${cy + s * 0.6}L${cx - s * 0.3},${cy - s * 0.3}L${cx + s * 0.1},${cy + s * 0.2}L${cx + s * 0.45},${cy - s * 0.1}L${cx + s},${cy + s * 0.6}Z`}
          fill="#ffffff"
          fillOpacity={0.25}
        />
        <circle cx={cx + s * 0.55} cy={cy - s * 0.55} r={s * 0.18} fill="#ffffff" fillOpacity={0.25} />
      </>
    );
  }
  const fx = fxFor(el, rc, id, box, true);
  return (
    <>
      <defs>
        <clipPath id={`${id}-m`}>
          <path d={maskD} />
        </clipPath>
        <PaintDef paint={el.stroke} id={`${id}-s`} ctx={rc} box={box} />
        {recolor && <RecolorFilter id={`${id}-rc`} recolor={recolor} ctx={rc} />}
        {fx.def}
      </defs>
      <g filter={fx.filter}>
        <g clipPath={`url(#${id}-m)`}>{img}</g>
        {sw > 0 && (
          <path d={strokeD} fill="none" stroke={stroke.paint} strokeOpacity={stroke.opacity < 1 ? stroke.opacity : undefined} strokeWidth={sw} strokeLinejoin="round" />
        )}
      </g>
    </>
  );
}

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

export function textFamily(el: TextElement, rc: RenderContext): string {
  if (rc.mode !== 'pixel') return el.fontFamily;
  if (el.pixel?.fontFamily) return el.pixel.fontFamily;
  return rc.project.pixel.useFont ? rc.project.pixel.font : el.fontFamily;
}

function pixelSizes(el: TextElement, rc: RenderContext, family: string): number[] {
  const s = rc.pixelScale;
  const grid = rc.project.pixel.snapFonts && isPixelFont(family) ? pixelGridFor(family) : 1;
  if (el.pixel?.fontSize) return [el.pixel.fontSize / s];
  const target = el.fontSize * s;
  const start = Math.max(grid, Math.round(target / grid) * grid);
  const out: number[] = [start];
  if (el.autoShrink) {
    const minPx = Math.max(grid, Math.floor((el.minFontSize * s) / grid) * grid);
    for (let v = start - grid; v >= Math.min(minPx, start); v -= grid) out.push(v);
    if (grid > 1 && out[out.length - 1] > grid / 2) {
      // allow half-grid as a last resort for fonts that still read at half size
    }
  }
  return out.map((px) => px / s);
}

const ASCII_MAP: Record<string, string> = {
  '\u2014': '-', '\u2013': '-', '\u2012': '-', '\u2212': '-',
  '\u2018': "'", '\u2019': "'", '\u201C': '"', '\u201D': '"',
  '\u2026': '...', '\u00A0': ' ', '\u2022': '*',
};

function asciiFold(s: string): string {
  return s.replace(/[\u2012-\u2014\u2212\u2018\u2019\u201C\u201D\u2026\u00A0\u2022]/g, (c) => ASCII_MAP[c] ?? c);
}

function TextView({ el, box, rc, id }: { el: TextElement; box: Box; rc: RenderContext; id: string }) {
  const pixel = rc.mode === 'pixel';
  const family = textFamily(el, rc);
  let content = elementText(el, rc);
  if (!content.trim()) return null;
  // Pixel fonts cover plain ASCII only; swap typographic characters for lookalikes.
  if (pixel && isPixelFont(family)) content = asciiFold(content);
  const letterSpacing = pixel && isPixelFont(family) ? 0 : el.letterSpacing;
  const style = { family, weight: el.fontWeight, italic: el.italic, letterSpacing };
  const sizes = pixel ? pixelSizes(el, rc, family) : el.autoShrink ? shrinkSizes(el.fontSize, el.minFontSize) : [el.fontSize];
  const iconSize = el.iconSize ?? 0.95;
  const iconGap = el.iconGap ?? 0.1;
  const layout = layoutText({
    text: content,
    rich: el.richText,
    multiline: el.multiline,
    style,
    sizes,
    lineHeight: el.lineHeight,
    boxW: box.w,
    boxH: box.h,
    iconSize,
    iconGap,
  });
  const s = rc.pixelScale;
  const snap = (v: number) => (pixel ? Math.round(v * s) / s : v);
  const lh = layout.lineHeightPx;
  let top = box.y;
  if (el.vAlign === 'middle') top = box.y + (box.h - layout.blockHeight) / 2;
  else if (el.vAlign === 'bottom') top = box.y + box.h - layout.blockHeight;

  const lines = layout.lines.map((line, i) => {
    const baseline = snap(top + i * lh + (lh + layout.capHeight) / 2);
    let lx = box.x;
    if (el.align === 'center') lx = box.x + (box.w - line.width) / 2;
    else if (el.align === 'right') lx = box.x + box.w - line.width;
    return { line, baseline, lx: snap(lx) };
  });

  const col = resolveColor(el.color, rc);
  const outline = el.outlineWidth > 0 ? resolveColor(el.outlineColor, rc) : null;

  const runFill = (ref: string | undefined) => (ref ? resolveColor(ref, rc) : null);
  const renderText = (fill: string, fillOpacity: number, dx: number, dy: number, key: string, extra?: SVGProps<SVGTextElement>, runColors = false) =>
    lines.map(({ line, baseline, lx }, i) => (
      <text
        key={`${key}-${i}`}
        y={baseline + dy}
        fontFamily={`'${family}'`}
        fontSize={layout.fontSize}
        fontWeight={el.fontWeight}
        fontStyle={el.italic ? 'italic' : 'normal'}
        letterSpacing={letterSpacing || undefined}
        fill={fill}
        fillOpacity={fillOpacity < 1 ? fillOpacity : undefined}
        xmlSpace="preserve"
        style={{ whiteSpace: 'pre' }}
        {...extra}
      >
        {line.items.map((it, j) =>
          it.kind === 'text' ? (
            <tspan
              key={j}
              x={lx + it.x + dx}
              fontWeight={it.bold ? Math.max(700, el.fontWeight) : undefined}
              fontStyle={it.italic ? (el.italic ? 'normal' : 'italic') : undefined}
              fill={runColors ? runFill(it.color)?.color : undefined}
              fillOpacity={runColors && it.color ? runFill(it.color)!.opacity : undefined}
            >
              {it.text}
            </tspan>
          ) : null,
        )}
      </text>
    ));

  const icons = lines.flatMap(({ line, baseline, lx }, i) =>
    line.items
      .filter((it) => it.kind === 'icon')
      .map((it, j) => {
        const size = layout.fontSize * iconSize;
        const ix = snap(lx + it.x + (it.width - size) / 2);
        const iy = snap(baseline - layout.capHeight / 2 - size / 2 + (el.iconShift ?? 0) * layout.fontSize);
        const asset = findIconAsset(rc.project, it.kind === 'icon' ? it.name : '');
        if (!asset) {
          return (
            <rect key={`ic-${i}-${j}`} x={ix} y={iy} width={size} height={size} rx={size * 0.2} fill="none" stroke={col.color} strokeWidth={Math.max(1, size * 0.08)} strokeDasharray={`${size * 0.15}`} />
          );
        }
        return (
          <image
            key={`ic-${i}-${j}`}
            href={asset.dataUrl}
            x={ix}
            y={iy}
            width={size}
            height={size}
            preserveAspectRatio="xMidYMid meet"
            style={pixel ? { imageRendering: 'pixelated' } : undefined}
          />
        );
      }),
  );

  const nodes: ReactNode[] = [];
  const sh = rc.maskMode ? null : el.shadow;
  const fx = fxFor(el, rc, id, box, !pixel);
  if (pixel) {
    const px = 1 / s;
    if (sh) {
      const c = resolveColor(sh.color, rc);
      nodes.push(...renderText(c.color, c.opacity, pixelOffset(sh.dx, rc), pixelOffset(sh.dy, rc), 'sh'));
    }
    if (outline) {
      const k = Math.max(1, Math.round(el.outlineWidth * s * 0.5)) * px;
      const offsets = [[-k, 0], [k, 0], [0, -k], [0, k], [-k, -k], [k, -k], [-k, k], [k, k]];
      offsets.forEach(([dx, dy], i) => nodes.push(...renderText(outline.color, outline.opacity, dx, dy, `o${i}`)));
    }
    nodes.push(...renderText(col.color, col.opacity, 0, 0, 'main', undefined, true));
  } else {
    nodes.push(
      ...renderText(
        col.color,
        col.opacity,
        0,
        0,
        'main',
        outline
          ? {
              stroke: outline.color,
              strokeOpacity: outline.opacity < 1 ? outline.opacity : undefined,
              strokeWidth: el.outlineWidth * 2,
              strokeLinejoin: 'round',
              paintOrder: 'stroke fill',
            }
          : undefined,
        true,
      ),
    );
  }

  return (
    <>
      {fx.def && <defs>{fx.def}</defs>}
      <g filter={fx.filter}>
        {nodes}
        {icons}
      </g>
    </>
  );
}
