import type { LineStyle, ShapeKind } from '../model/types';

/** Optional per-shape settings. */
export interface ShapeExtra {
  path?: string;
  /** rect: [top-left, top-right, bottom-right, bottom-left] */
  radii?: number[] | null;
  /** star: point count and inner radius ratio */
  points?: number;
  inner?: number;
  /** star: curve the sides through the inner points (✦) */
  curved?: boolean;
}

export const SHAPE_KINDS: { id: ShapeKind; label: string }[] = [
  { id: 'rect', label: 'Rectangle' },
  { id: 'ellipse', label: 'Ellipse' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'octagon', label: 'Octagon' },
  { id: 'star', label: 'Star' },
  { id: 'shield', label: 'Shield' },
  { id: 'banner', label: 'Ribbon banner' },
  { id: 'pointed', label: 'Pointed banner' },
  { id: 'pennant', label: 'Pennant / bookmark' },
  { id: 'chevron', label: 'Chevron' },
  { id: 'cut', label: 'Cut corners' },
  { id: 'inverted', label: 'Inverted corners' },
  { id: 'tab', label: 'Tab (round top)' },
  { id: 'heart', label: 'Heart' },
  { id: 'cross', label: 'Cross' },
  { id: 'line', label: 'Line / divider' },
  { id: 'path', label: 'Custom path…' },
];

/** What the shape's "radius" number controls, or null when unused. */
export function shapeRadiusLabel(kind: ShapeKind): string | null {
  switch (kind) {
    case 'rect':
    case 'inverted':
    case 'tab':
      return 'Corner radius';
    case 'pointed':
    case 'chevron':
      return 'Point depth';
    case 'pennant':
      return 'Notch depth';
    case 'cut':
      return 'Corner cut';
    case 'cross':
      return 'Arm thickness';
    default:
      return null;
  }
}

const n = (v: number) => Math.round(v * 100) / 100;

function poly(pts: [number, number][]): string {
  return 'M' + pts.map(([x, y]) => `${n(x)},${n(y)}`).join('L') + 'Z';
}

/** SVG path data for a shape filling the box (x, y, w, h). */
export function shapePath(kind: ShapeKind, x: number, y: number, w: number, h: number, radius = 0, extra: ShapeExtra = {}): string {
  w = Math.max(0, w);
  h = Math.max(0, h);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const r0 = Math.max(0, radius);
  switch (kind) {
    case 'rect': {
      if (extra.radii && extra.radii.length === 4) return roundedRect(x, y, w, h, extra.radii);
      const r = Math.min(r0, w / 2, h / 2);
      if (r <= 0) return poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
      return (
        `M${n(x + r)},${n(y)}H${n(x + w - r)}A${n(r)},${n(r)} 0 0 1 ${n(x + w)},${n(y + r)}` +
        `V${n(y + h - r)}A${n(r)},${n(r)} 0 0 1 ${n(x + w - r)},${n(y + h)}` +
        `H${n(x + r)}A${n(r)},${n(r)} 0 0 1 ${n(x)},${n(y + h - r)}` +
        `V${n(y + r)}A${n(r)},${n(r)} 0 0 1 ${n(x + r)},${n(y)}Z`
      );
    }
    case 'ellipse': {
      const rx = w / 2;
      const ry = h / 2;
      return `M${n(x)},${n(cy)}A${n(rx)},${n(ry)} 0 1 0 ${n(x + w)},${n(cy)}A${n(rx)},${n(ry)} 0 1 0 ${n(x)},${n(cy)}Z`;
    }
    case 'triangle':
      return poly([[cx, y], [x + w, y + h], [x, y + h]]);
    case 'diamond':
      return poly([[cx, y], [x + w, cy], [cx, y + h], [x, cy]]);
    case 'hexagon': {
      const k = Math.min(w * 0.25, h * 0.5);
      return poly([[x, cy], [x + k, y], [x + w - k, y], [x + w, cy], [x + w - k, y + h], [x + k, y + h]]);
    }
    case 'octagon': {
      const c = Math.min(w, h) * 0.29;
      return poly([
        [x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c],
        [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c],
      ]);
    }
    case 'star': {
      const spikes = Math.max(3, Math.min(32, Math.round(extra.points ?? 5)));
      const inner = Math.max(0.05, Math.min(0.95, extra.inner ?? 0.45));
      const raw: [number, number][] = [];
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? 1 : inner;
        const a = -Math.PI / 2 + (i * Math.PI) / spikes;
        raw.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      const minX = Math.min(...raw.map((p) => p[0]));
      const maxX = Math.max(...raw.map((p) => p[0]));
      const minY = Math.min(...raw.map((p) => p[1]));
      const maxY = Math.max(...raw.map((p) => p[1]));
      const fitted = raw.map(([px, py]): [number, number] => [x + ((px - minX) / (maxX - minX)) * w, y + ((py - minY) / (maxY - minY)) * h]);
      if (!extra.curved) return poly(fitted);
      // outer points joined by quadratic curves bent through the inner points
      let d = `M${n(fitted[0][0])},${n(fitted[0][1])}`;
      for (let i = 1; i < fitted.length; i += 2) {
        const c = fitted[i];
        const p = fitted[(i + 1) % fitted.length];
        d += `Q${n(c[0])},${n(c[1])} ${n(p[0])},${n(p[1])}`;
      }
      return d + 'Z';
    }
    case 'shield':
      return (
        `M${n(x)},${n(y)}H${n(x + w)}V${n(y + h * 0.45)}` +
        `C${n(x + w)},${n(y + h * 0.78)} ${n(cx + w * 0.18)},${n(y + h * 0.92)} ${n(cx)},${n(y + h)}` +
        `C${n(cx - w * 0.18)},${n(y + h * 0.92)} ${n(x)},${n(y + h * 0.78)} ${n(x)},${n(y + h * 0.45)}Z`
      );
    case 'banner': {
      const notch = Math.min(h * 0.45, w * 0.08);
      return poly([[x, y], [x + w, y], [x + w - notch, cy], [x + w, y + h], [x, y + h], [x + notch, cy]]);
    }
    case 'pointed': {
      const k = Math.min(r0 > 0 ? r0 : h / 2, w / 2);
      return poly([[x, cy], [x + k, y], [x + w - k, y], [x + w, cy], [x + w - k, y + h], [x + k, y + h]]);
    }
    case 'pennant': {
      const d = Math.min(r0 > 0 ? r0 : Math.min(h * 0.22, w * 0.35), h);
      return poly([[x, y], [x + w, y], [x + w, y + h], [cx, y + h - d], [x, y + h]]);
    }
    case 'chevron': {
      const k = Math.min(r0 > 0 ? r0 : Math.min(h / 2, w / 3), w / 2);
      return poly([[x, y], [x + w - k, y], [x + w, cy], [x + w - k, y + h], [x, y + h], [x + k, cy]]);
    }
    case 'cut': {
      const c = Math.min(r0 > 0 ? r0 : Math.min(w, h) * 0.15, w / 2, h / 2);
      return poly([
        [x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c],
        [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c],
      ]);
    }
    case 'inverted': {
      const r = Math.min(r0 > 0 ? r0 : Math.min(w, h) * 0.12, w / 2, h / 2);
      return (
        `M${n(x + r)},${n(y)}H${n(x + w - r)}A${n(r)},${n(r)} 0 0 0 ${n(x + w)},${n(y + r)}` +
        `V${n(y + h - r)}A${n(r)},${n(r)} 0 0 0 ${n(x + w - r)},${n(y + h)}` +
        `H${n(x + r)}A${n(r)},${n(r)} 0 0 0 ${n(x)},${n(y + h - r)}` +
        `V${n(y + r)}A${n(r)},${n(r)} 0 0 0 ${n(x + r)},${n(y)}Z`
      );
    }
    case 'tab': {
      const r = Math.min(r0 > 0 ? r0 : Math.min(w, h) * 0.2, w / 2, h);
      return (
        `M${n(x)},${n(y + h)}V${n(y + r)}A${n(r)},${n(r)} 0 0 1 ${n(x + r)},${n(y)}` +
        `H${n(x + w - r)}A${n(r)},${n(r)} 0 0 1 ${n(x + w)},${n(y + r)}V${n(y + h)}Z`
      );
    }
    case 'heart': {
      const X = (u: number) => n(x + u * w);
      const Y = (v: number) => n(y + v * h);
      return (
        `M${X(0.5)},${Y(0.24)}C${X(0.5)},${Y(0.1)} ${X(0.38)},${Y(0)} ${X(0.25)},${Y(0)}` +
        `C${X(0.1)},${Y(0)} ${X(0)},${Y(0.13)} ${X(0)},${Y(0.3)}C${X(0)},${Y(0.56)} ${X(0.26)},${Y(0.76)} ${X(0.5)},${Y(1)}` +
        `C${X(0.74)},${Y(0.76)} ${X(1)},${Y(0.56)} ${X(1)},${Y(0.3)}C${X(1)},${Y(0.13)} ${X(0.9)},${Y(0)} ${X(0.75)},${Y(0)}` +
        `C${X(0.62)},${Y(0)} ${X(0.5)},${Y(0.1)} ${X(0.5)},${Y(0.24)}Z`
      );
    }
    case 'cross': {
      const t = Math.min(r0 > 0 ? r0 : Math.min(w, h) / 3, w, h);
      const ax = cx - t / 2;
      const ay = cy - t / 2;
      return poly([
        [ax, y], [ax + t, y], [ax + t, ay], [x + w, ay], [x + w, ay + t], [ax + t, ay + t],
        [ax + t, y + h], [ax, y + h], [ax, ay + t], [x, ay + t], [x, ay], [ax, ay],
      ]);
    }
    case 'line':
      return lineGeometry(x, y, w, h, Math.max(1, Math.min(w, h) * 0.2), DEFAULT_LINE);
    case 'path':
      return fitPath(extra.path ?? '', x, y, w, h) ?? shapePath('rect', x, y, w, h, 0);
  }
}

function roundedRect(x: number, y: number, w: number, h: number, radii: number[]): string {
  const m = Math.min(w / 2, h / 2);
  const [tl, tr, br, bl] = radii.map((r) => Math.max(0, Math.min(r || 0, m)));
  const arc = (r: number, ex: number, ey: number) => (r > 0 ? `A${n(r)},${n(r)} 0 0 1 ${n(ex)},${n(ey)}` : `L${n(ex)},${n(ey)}`);
  return (
    `M${n(x + tl)},${n(y)}H${n(x + w - tr)}${arc(tr, x + w, y + tr)}` +
    `V${n(y + h - br)}${arc(br, x + w - br, y + h)}` +
    `H${n(x + bl)}${arc(bl, x, y + h - bl)}` +
    `V${n(y + tl)}${arc(tl, x + tl, y)}Z`
  );
}

// ---------------------------------------------------------------------------
// Lines / dividers, drawn as filled geometry so gradients work on them
// ---------------------------------------------------------------------------

export const DEFAULT_LINE: LineStyle = { startCap: 'none', endCap: 'none', capSize: 3, ornament: 'diamond', ornamentSize: 22, gap: 6 };

/**
 * A line along the box's longer side, `t` thick, with optional end caps and a centre ornament.
 */
export function lineGeometry(x: number, y: number, w: number, h: number, t: number, st: LineStyle): string {
  const horiz = w >= h;
  const L = horiz ? w : h;
  const P = (u: number, v: number): [number, number] => (horiz ? [x + u, y + h / 2 + v] : [x + w / 2 + v, y + u]);
  const pt = (u: number, v: number) => P(u, v).map(n).join(',');
  const parts: string[] = [];
  const half = t / 2;
  const k = Math.max(t, st.capSize * t);

  const circle = (u: number, r: number, ccw = false) => {
    const [cx, cy] = P(u, 0);
    const s = ccw ? 0 : 1;
    return `M${n(cx - r)},${n(cy)}A${n(r)},${n(r)} 0 1 ${s} ${n(cx + r)},${n(cy)}A${n(r)},${n(r)} 0 1 ${s} ${n(cx - r)},${n(cy)}Z`;
  };
  const diamond = (u: number, s: number) => `M${pt(u - s / 2, 0)}L${pt(u, -s / 2)}L${pt(u + s / 2, 0)}L${pt(u, s / 2)}Z`;
  const sparkle = (u: number, s: number) => {
    const r = s / 2;
    const q = r * 0.22;
    return `M${pt(u - r, 0)}L${pt(u - q, -q)}L${pt(u, -r)}L${pt(u + q, -q)}L${pt(u + r, 0)}L${pt(u + q, q)}L${pt(u, r)}L${pt(u - q, q)}Z`;
  };

  // Caps: how far the bar is inset at each end, and the cap shape itself.
  const cap = (kind: LineStyle['startCap'], end: 0 | 1): number => {
    const u0 = end === 0 ? 0 : L;
    const dir = end === 0 ? 1 : -1;
    switch (kind) {
      case 'dot':
        parts.push(circle(u0 + (dir * k) / 2, k / 2));
        return k / 2;
      case 'diamond':
        parts.push(diamond(u0 + (dir * k) / 2, k));
        return k / 2;
      case 'arrow':
        parts.push(`M${pt(u0, 0)}L${pt(u0 + dir * k, -k / 2)}L${pt(u0 + dir * k, k / 2)}Z`);
        return k * 0.6;
      case 'bar':
        parts.push(
          `M${pt(u0, -k / 2)}L${pt(u0 + dir * t, -k / 2)}L${pt(u0 + dir * t, k / 2)}L${pt(u0, k / 2)}Z`,
        );
        return 0;
      default:
        return 0;
    }
  };
  const a = cap(st.startCap, 0);
  const b = cap(st.endCap, 1);
  const round = (kind: LineStyle['startCap']) => kind === 'round';

  const bar = (u0: number, u1: number, rs: boolean, re: boolean) => {
    if (u1 - u0 <= 0.5) return;
    if (!rs && !re) {
      parts.push(`M${pt(u0, -half)}L${pt(u1, -half)}L${pt(u1, half)}L${pt(u0, half)}Z`);
      return;
    }
    // rounded ends: semicircles of radius t/2
    const [sx, sy] = P(u0 + (rs ? half : 0), -half);
    let d = `M${n(sx)},${n(sy)}L${pt(u1 - (re ? half : 0), -half)}`;
    d += re ? `A${n(half)},${n(half)} 0 0 1 ${pt(u1 - half, half)}` : `L${pt(u1, -half)}L${pt(u1, half)}`;
    d += `L${pt(u0 + (rs ? half : 0), half)}`;
    d += rs ? `A${n(half)},${n(half)} 0 0 1 ${n(sx)},${n(sy)}` : `L${pt(u0, half)}L${pt(u0, -half)}`;
    parts.push(d + 'Z');
  };

  const mid = L / 2;
  const os = Math.max(0, st.ornamentSize);
  if (st.ornament === 'none' || os <= 0) {
    bar(a, L - b, round(st.startCap), round(st.endCap));
  } else {
    const hole = os / 2 + Math.max(0, st.gap);
    bar(a, mid - hole, round(st.startCap), false);
    bar(mid + hole, L - b, false, round(st.endCap));
    if (st.ornament === 'diamond') parts.push(diamond(mid, os));
    else if (st.ornament === 'dot') parts.push(circle(mid, os / 2));
    else if (st.ornament === 'star') parts.push(sparkle(mid, os));
    else if (st.ornament === 'ring') parts.push(circle(mid, os / 2) + circle(mid, Math.max(0.5, os / 2 - t), true));
  }
  return parts.join('');
}

// ---------------------------------------------------------------------------
// Custom SVG paths: parsed to absolute commands, then scaled into the element box.
// ---------------------------------------------------------------------------

type Seg = { c: 'M' | 'L' | 'C' | 'Q' | 'A' | 'Z'; v: number[] };

export function parsePath(d: string): Seg[] {
  const segs: Seg[] = [];
  let i = 0;
  const skip = () => {
    while (i < d.length && /[\s,]/.test(d[i])) i++;
  };
  const num = () => {
    skip();
    const m = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(d.slice(i, i + 40));
    if (!m) throw new Error(`Expected a number at ${i}`);
    i += m[0].length;
    return parseFloat(m[0]);
  };
  const flag = () => {
    skip();
    const ch = d[i];
    if (ch !== '0' && ch !== '1') throw new Error(`Expected an arc flag at ${i}`);
    i++;
    return ch === '1' ? 1 : 0;
  };
  let cmd = '';
  let cx = 0, cy = 0, sx = 0, sy = 0;
  let lastC: [number, number] | null = null;
  let lastQ: [number, number] | null = null;
  for (;;) {
    skip();
    if (i >= d.length) break;
    if (/[a-zA-Z]/.test(d[i])) cmd = d[i++];
    else if (!cmd || cmd === 'Z' || cmd === 'z') throw new Error(`Unexpected "${d[i]}" at ${i}`);
    const rel = cmd !== cmd.toUpperCase();
    const C = cmd.toUpperCase();
    const ox = rel ? cx : 0;
    const oy = rel ? cy : 0;
    let keepC = false;
    let keepQ = false;
    switch (C) {
      case 'Z':
        segs.push({ c: 'Z', v: [] });
        cx = sx;
        cy = sy;
        break;
      case 'M': {
        cx = sx = num() + ox;
        cy = sy = num() + oy;
        segs.push({ c: 'M', v: [cx, cy] });
        cmd = rel ? 'l' : 'L'; // extra pairs after M are line-tos
        break;
      }
      case 'L':
        cx = num() + ox;
        cy = num() + oy;
        segs.push({ c: 'L', v: [cx, cy] });
        break;
      case 'H':
        cx = num() + ox;
        segs.push({ c: 'L', v: [cx, cy] });
        break;
      case 'V':
        cy = num() + oy;
        segs.push({ c: 'L', v: [cx, cy] });
        break;
      case 'C': {
        const v = [num() + ox, num() + oy, num() + ox, num() + oy, num() + ox, num() + oy];
        segs.push({ c: 'C', v });
        lastC = [v[2], v[3]];
        [cx, cy] = [v[4], v[5]];
        keepC = true;
        break;
      }
      case 'S': {
        const x1: number = lastC ? 2 * cx - lastC[0] : cx;
        const y1: number = lastC ? 2 * cy - lastC[1] : cy;
        const v: number[] = [x1, y1, num() + ox, num() + oy, num() + ox, num() + oy];
        segs.push({ c: 'C', v });
        lastC = [v[2], v[3]];
        [cx, cy] = [v[4], v[5]];
        keepC = true;
        break;
      }
      case 'Q': {
        const v = [num() + ox, num() + oy, num() + ox, num() + oy];
        segs.push({ c: 'Q', v });
        lastQ = [v[0], v[1]];
        [cx, cy] = [v[2], v[3]];
        keepQ = true;
        break;
      }
      case 'T': {
        const x1: number = lastQ ? 2 * cx - lastQ[0] : cx;
        const y1: number = lastQ ? 2 * cy - lastQ[1] : cy;
        const v: number[] = [x1, y1, num() + ox, num() + oy];
        segs.push({ c: 'Q', v });
        lastQ = [x1, y1];
        [cx, cy] = [v[2], v[3]];
        keepQ = true;
        break;
      }
      case 'A': {
        const rx = num();
        const ry = num();
        const rot = num();
        const large = flag();
        const sweep = flag();
        cx = num() + ox;
        cy = num() + oy;
        segs.push({ c: 'A', v: [rx, ry, rot, large, sweep, cx, cy] });
        break;
      }
      default:
        throw new Error(`Unknown command "${cmd}"`);
    }
    if (!keepC) lastC = null;
    if (!keepQ) lastQ = null;
  }
  return segs;
}

const bboxCache = new Map<string, { x: number; y: number; w: number; h: number } | null>();

/** Geometric bounding box (uses the browser so curves and arcs are exact). */
export function pathBBox(d: string): { x: number; y: number; w: number; h: number } | null {
  if (bboxCache.has(d)) return bboxCache.get(d)!;
  let box: { x: number; y: number; w: number; h: number } | null = null;
  try {
    parsePath(d);
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden');
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
    document.body.appendChild(svg);
    const b = p.getBBox();
    svg.remove();
    if (b.width > 0 || b.height > 0) box = { x: b.x, y: b.y, w: b.width, h: b.height };
  } catch {
    box = null;
  }
  if (bboxCache.size > 500) bboxCache.clear();
  bboxCache.set(d, box);
  return box;
}

export function isValidPath(d: string): boolean {
  return !!d.trim() && pathBBox(d) !== null;
}

function fitPath(d: string, x: number, y: number, w: number, h: number): string | null {
  const bb = pathBBox(d);
  if (!bb) return null;
  const sx = bb.w > 0 ? w / bb.w : 1;
  const sy = bb.h > 0 ? h / bb.h : 1;
  const X = (v: number) => n(x + (v - bb.x) * sx);
  const Y = (v: number) => n(y + (v - bb.y) * sy);
  let out = '';
  for (const s of parsePath(d)) {
    const v = s.v;
    switch (s.c) {
      case 'M':
      case 'L':
        out += `${s.c}${X(v[0])},${Y(v[1])}`;
        break;
      case 'C':
        out += `C${X(v[0])},${Y(v[1])} ${X(v[2])},${Y(v[3])} ${X(v[4])},${Y(v[5])}`;
        break;
      case 'Q':
        out += `Q${X(v[0])},${Y(v[1])} ${X(v[2])},${Y(v[3])}`;
        break;
      case 'A':
        out += `A${n(v[0] * sx)},${n(v[1] * sy)} ${v[2]} ${v[3]} ${v[4]} ${X(v[5])},${Y(v[6])}`;
        break;
      case 'Z':
        out += 'Z';
        break;
    }
  }
  return out;
}

/** Pull every <path d> (and basic shapes) out of an SVG file so it can be used as a custom shape. */
export function pathFromSvgFile(svgText: string): string | null {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const root = doc.querySelector('svg');
  if (!root) return null;
  // Render it so we can bake each element's transform into its coordinates.
  const holder = document.createElement('div');
  holder.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden';
  holder.appendChild(document.importNode(root, true));
  document.body.appendChild(holder);
  const live = holder.querySelector('svg')!;
  const parts: string[] = [];
  try {
    for (const el of live.querySelectorAll<SVGGeometryElement>('path, rect, circle, ellipse, polygon, polyline')) {
      if (el.closest('defs, clipPath, mask, pattern, symbol')) continue;
      let d = '';
      const a = (k: string) => parseFloat(el.getAttribute(k) ?? '0') || 0;
      switch (el.tagName.toLowerCase()) {
        case 'path':
          d = el.getAttribute('d') ?? '';
          break;
        case 'rect':
          d = shapePath('rect', a('x'), a('y'), a('width'), a('height'), a('rx') || a('ry'));
          break;
        case 'circle':
          d = shapePath('ellipse', a('cx') - a('r'), a('cy') - a('r'), 2 * a('r'), 2 * a('r'));
          break;
        case 'ellipse':
          d = shapePath('ellipse', a('cx') - a('rx'), a('cy') - a('ry'), 2 * a('rx'), 2 * a('ry'));
          break;
        default: {
          const pts = (el.getAttribute('points') ?? '').trim().split(/[\s,]+/).map(Number);
          for (let k = 0; k + 1 < pts.length; k += 2) d += `${k ? 'L' : 'M'}${pts[k]},${pts[k + 1]}`;
          if (el.tagName.toLowerCase() === 'polygon') d += 'Z';
        }
      }
      if (!d) continue;
      const m = el.getCTM();
      const rm = live.getCTM();
      if (m && rm) {
        const t = rm.inverse().multiply(m);
        if (t.a !== 1 || t.b !== 0 || t.c !== 0 || t.d !== 1 || t.e !== 0 || t.f !== 0) d = transformPath(d, t);
      }
      parts.push(d);
    }
  } finally {
    holder.remove();
  }
  return parts.length ? parts.join(' ') : null;
}

/** Apply an affine transform to path data (arcs get their radii scaled). */
function transformPath(d: string, m: DOMMatrix): string {
  const P = (x: number, y: number) => `${n(m.a * x + m.c * y + m.e)},${n(m.b * x + m.d * y + m.f)}`;
  const k = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
  let out = '';
  for (const s of parsePath(d)) {
    const v = s.v;
    if (s.c === 'M' || s.c === 'L') out += s.c + P(v[0], v[1]);
    else if (s.c === 'C') out += `C${P(v[0], v[1])} ${P(v[2], v[3])} ${P(v[4], v[5])}`;
    else if (s.c === 'Q') out += `Q${P(v[0], v[1])} ${P(v[2], v[3])}`;
    else if (s.c === 'A') out += `A${n(v[0] * k)},${n(v[1] * k)} ${v[2]} ${v[3]} ${m.a * m.d - m.b * m.c < 0 ? 1 - v[4] : v[4]} ${P(v[5], v[6])}`;
    else out += 'Z';
  }
  return out;
}
