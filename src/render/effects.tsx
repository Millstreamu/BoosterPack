import type { ReactNode } from 'react';
import type { EffectElement, EffectKind } from '../model/types';
import { rng } from '../model/util';
import { resolveColor, type ColorContext } from './colors';
import { shapePath } from './shapes';

export const EFFECT_KINDS: { id: EffectKind; label: string; hint: string }[] = [
  { id: 'glow', label: 'Glow', hint: 'Soft radial light' },
  { id: 'sparkles', label: 'Sparkles', hint: 'Scattered four-point stars' },
  { id: 'rays', label: 'Light rays', hint: 'Sunburst from the centre' },
  { id: 'shine', label: 'Shine streak', hint: 'Diagonal glossy highlight' },
  { id: 'foil', label: 'Holo foil', hint: 'Rainbow holographic sheen' },
  { id: 'vignette', label: 'Vignette', hint: 'Darkened edges' },
  { id: 'grain', label: 'Grain', hint: 'Film / paper texture' },
  { id: 'bokeh', label: 'Bokeh', hint: 'Soft floating orbs' },
  { id: 'halftone', label: 'Halftone', hint: 'Comic-style dot screen that fades across' },
];

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const r2 = (v: number) => Math.round(v * 100) / 100;

function sparklePath(px: number, py: number, s: number) {
  const k = s * 0.16;
  return (
    `M${r2(px)},${r2(py - s)}L${r2(px + k)},${r2(py - k)}L${r2(px + s)},${r2(py)}L${r2(px + k)},${r2(py + k)}` +
    `L${r2(px)},${r2(py + s)}L${r2(px - k)},${r2(py + k)}L${r2(px - s)},${r2(py)}L${r2(px - k)},${r2(py - k)}Z`
  );
}

const HOLO = ['#ff3d9a', '#ffb33d', '#f8ff5c', '#3dffa8', '#3dd8ff', '#8a5cff', '#ff3d9a'];

export function EffectView({ el, box, ctx, id }: { el: EffectElement; box: Box; ctx: ColorContext; id: string }) {
  const content = <EffectContent el={el} box={box} ctx={ctx} id={id} />;
  const clip = el.mask ?? (el.effect === 'halftone' ? 'rect' : null);
  if (!clip) return content;
  return (
    <>
      <defs>
        <clipPath id={`${id}-clip`}>
          <path d={shapePath(clip, box.x, box.y, box.w, box.h, el.radius ?? 0)} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-clip)`}>{content}</g>
    </>
  );
}

function EffectContent({ el, box, ctx, id }: { el: EffectElement; box: Box; ctx: ColorContext; id: string }) {
  const { x, y, w, h } = box;
  const c1 = resolveColor(el.color, ctx);
  const c2 = resolveColor(el.color2, ctx);
  const I = Math.max(0, Math.min(1, el.intensity));
  const cx = x + w / 2;
  const cy = y + h / 2;

  switch (el.effect) {
    case 'glow':
      return (
        <>
          <defs>
            <radialGradient id={id}>
              <stop offset={0} stopColor={c1.color} stopOpacity={I * c1.opacity} />
              <stop offset={0.55} stopColor={c1.color} stopOpacity={I * c1.opacity * 0.35} />
              <stop offset={1} stopColor={c1.color} stopOpacity={0} />
            </radialGradient>
          </defs>
          <ellipse cx={cx} cy={cy} rx={w / 2} ry={h / 2} fill={`url(#${id})`} />
        </>
      );

    case 'rays': {
      const count = Math.max(3, Math.round(el.count));
      const R = Math.hypot(w, h) * 0.6;
      const wedges: string[] = [];
      for (let i = 0; i < count; i++) {
        const a0 = ((el.angle + (i * 360) / count) * Math.PI) / 180;
        const a1 = a0 + Math.PI / count;
        wedges.push(
          `M${r2(cx)},${r2(cy)}L${r2(cx + Math.cos(a0) * R)},${r2(cy + Math.sin(a0) * R)}L${r2(cx + Math.cos(a1) * R)},${r2(cy + Math.sin(a1) * R)}Z`,
        );
      }
      return (
        <>
          <defs>
            <radialGradient id={id} gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r={Math.max(w, h) / 2}>
              <stop offset={0} stopColor={c1.color} stopOpacity={I * c1.opacity} />
              <stop offset={1} stopColor={c1.color} stopOpacity={0} />
            </radialGradient>
            <clipPath id={`${id}-c`}>
              <rect x={x} y={y} width={w} height={h} />
            </clipPath>
          </defs>
          <path d={wedges.join('')} fill={`url(#${id})`} clipPath={`url(#${id}-c)`} />
        </>
      );
    }

    case 'sparkles': {
      const rand = rng(el.seed);
      const items: ReactNode[] = [];
      for (let i = 0; i < Math.round(el.count); i++) {
        const px = x + rand() * w;
        const py = y + rand() * h;
        const s = el.size * (0.35 + rand() * 0.65);
        const op = (0.55 + rand() * 0.45) * I;
        const useSecond = rand() < 0.3;
        const col = useSecond ? c2 : c1;
        if (rand() < 0.25) {
          items.push(<circle key={i} cx={r2(px)} cy={r2(py)} r={r2(s * 0.14)} fill={col.color} opacity={op * col.opacity} />);
        } else {
          items.push(<path key={i} d={sparklePath(px, py, s)} fill={col.color} opacity={op * col.opacity} />);
        }
      }
      return <>{items}</>;
    }

    case 'shine': {
      const a = (el.angle * Math.PI) / 180;
      const dx = Math.cos(a) * 0.5;
      const dy = Math.sin(a) * 0.5;
      return (
        <>
          <defs>
            <linearGradient id={id} x1={0.5 - dx} y1={0.5 - dy} x2={0.5 + dx} y2={0.5 + dy}>
              <stop offset={0} stopColor={c1.color} stopOpacity={0} />
              <stop offset={0.36} stopColor={c1.color} stopOpacity={0} />
              <stop offset={0.44} stopColor={c1.color} stopOpacity={I * c1.opacity} />
              <stop offset={0.5} stopColor={c1.color} stopOpacity={I * c1.opacity * 0.2} />
              <stop offset={0.56} stopColor={c1.color} stopOpacity={I * c1.opacity * 0.55} />
              <stop offset={0.62} stopColor={c1.color} stopOpacity={0} />
              <stop offset={1} stopColor={c1.color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <rect x={x} y={y} width={w} height={h} fill={`url(#${id})`} />
        </>
      );
    }

    case 'foil': {
      const a = (el.angle * Math.PI) / 180;
      const bands = Math.max(1, el.count);
      const L = 0.5 / bands;
      const dx = Math.cos(a) * L;
      const dy = Math.sin(a) * L;
      const b = a + Math.PI / 2;
      const bx = Math.cos(b) * 0.5;
      const by = Math.sin(b) * 0.5;
      return (
        <>
          <defs>
            <linearGradient id={id} x1={0.5 - dx} y1={0.5 - dy} x2={0.5 + dx} y2={0.5 + dy} spreadMethod="repeat">
              {HOLO.map((col, i) => (
                <stop key={i} offset={i / (HOLO.length - 1)} stopColor={col} stopOpacity={I} />
              ))}
            </linearGradient>
            <linearGradient id={`${id}-s`} x1={0.5 - bx} y1={0.5 - by} x2={0.5 + bx} y2={0.5 + by}>
              <stop offset={0} stopColor="#ffffff" stopOpacity={0} />
              <stop offset={0.3} stopColor="#ffffff" stopOpacity={I * 0.6} />
              <stop offset={0.45} stopColor="#ffffff" stopOpacity={0} />
              <stop offset={0.65} stopColor="#ffffff" stopOpacity={I * 0.45} />
              <stop offset={0.8} stopColor="#ffffff" stopOpacity={0} />
            </linearGradient>
          </defs>
          <rect x={x} y={y} width={w} height={h} fill={`url(#${id})`} />
          <rect x={x} y={y} width={w} height={h} fill={`url(#${id}-s)`} />
        </>
      );
    }

    case 'vignette':
      return (
        <>
          <defs>
            <radialGradient id={id} cx={0.5} cy={0.5} r={0.72}>
              <stop offset={0.45} stopColor={c1.color} stopOpacity={0} />
              <stop offset={1} stopColor={c1.color} stopOpacity={I * c1.opacity} />
            </radialGradient>
          </defs>
          <rect x={x} y={y} width={w} height={h} fill={`url(#${id})`} />
        </>
      );

    case 'grain':
      return (
        <>
          <defs>
            <filter id={id} filterUnits="userSpaceOnUse" x={x} y={y} width={w} height={h} colorInterpolationFilters="sRGB">
              <feTurbulence type="fractalNoise" baseFrequency={0.65 / Math.max(0.1, el.size)} numOctaves={2} seed={el.seed} />
              <feColorMatrix type="saturate" values="0" />
              {/* raw turbulence sits near mid-grey; contrast stretches it around 0.5 so grain reads at normal opacities */}
              {(el.contrast ?? 1) !== 1 && (
                <feComponentTransfer>
                  <feFuncR type="linear" slope={el.contrast} intercept={0.5 - 0.5 * (el.contrast ?? 1)} />
                  <feFuncG type="linear" slope={el.contrast} intercept={0.5 - 0.5 * (el.contrast ?? 1)} />
                  <feFuncB type="linear" slope={el.contrast} intercept={0.5 - 0.5 * (el.contrast ?? 1)} />
                  <feFuncA type="linear" slope={0} intercept={1} />
                </feComponentTransfer>
              )}
            </filter>
          </defs>
          <rect x={x} y={y} width={w} height={h} filter={`url(#${id})`} opacity={I} />
        </>
      );

    case 'halftone': {
      // Dots on a 45° screen; they shrink toward `angle` by `count`% (0 = even dots).
      const s = Math.max(3, el.size);
      const maxR = (s / 2) * 1.25 * Math.max(0.05, I);
      const fade = Math.max(0, Math.min(100, el.count)) / 100;
      const a = (el.angle * Math.PI) / 180;
      const dir = [Math.cos(a), Math.sin(a)];
      const span = Math.abs(w * dir[0]) + Math.abs(h * dir[1]) || 1;
      const R = Math.hypot(w, h) / 2 + s;
      const n = Math.ceil(R / s);
      const c45 = Math.SQRT1_2;
      let d = '';
      for (let u = -n; u <= n; u++) {
        for (let v = -n; v <= n; v++) {
          const px = cx + (u - v) * s * c45;
          const py = cy + (u + v) * s * c45;
          if (px < x - s || px > x + w + s || py < y - s || py > y + h + s) continue;
          const t = 0.5 + ((px - cx) * dir[0] + (py - cy) * dir[1]) / span;
          const r = maxR * (1 - fade * Math.max(0, Math.min(1, t)));
          if (r < 0.4) continue;
          d += `M${r2(px - r)},${r2(py)}a${r2(r)},${r2(r)} 0 1 0 ${r2(2 * r)},0a${r2(r)},${r2(r)} 0 1 0 ${r2(-2 * r)},0`;
        }
      }
      return <path d={d} fill={c1.color} fillOpacity={c1.opacity < 1 ? c1.opacity : undefined} />;
    }

    case 'bokeh': {
      const rand = rng(el.seed);
      const items: ReactNode[] = [];
      for (let i = 0; i < Math.round(el.count); i++) {
        const px = x + rand() * w;
        const py = y + rand() * h;
        const rad = el.size * (0.4 + rand() * 0.6);
        const second = rand() < 0.4;
        items.push(
          <circle key={i} cx={r2(px)} cy={r2(py)} r={r2(rad)} fill={`url(#${id}-${second ? 2 : 1})`} opacity={0.5 + rand() * 0.5} />,
        );
      }
      return (
        <>
          <defs>
            {[c1, c2].map((c, i) => (
              <radialGradient key={i} id={`${id}-${i + 1}`}>
                <stop offset={0} stopColor={c.color} stopOpacity={I * c.opacity * 0.7} />
                <stop offset={0.7} stopColor={c.color} stopOpacity={I * c.opacity * 0.3} />
                <stop offset={1} stopColor={c.color} stopOpacity={0} />
              </radialGradient>
            ))}
          </defs>
          {items}
        </>
      );
    }
  }
  return null;
}
