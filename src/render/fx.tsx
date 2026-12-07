/**
 * SVG filters for layer effects (glow, drop/inner shadow, bevel & emboss) and
 * image recolouring (solid, colourise, gradient map).
 */
import type { ReactNode } from 'react';
import type { Bevel, CardElement, ColorRef, Glow, Recolor, Shadow } from '../model/types';
import { parseHex, resolveColor, rgbaToHex, type ColorContext } from './colors';

type Box = { x: number; y: number; w: number; h: number };

const lum = '0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0';

function mixHex(a: string, b: string, t: number): string {
  const A = parseHex(a) ?? { r: 0, g: 0, b: 0, a: 1 };
  const B = parseHex(b) ?? { r: 0, g: 0, b: 0, a: 1 };
  return rgbaToHex({ r: A.r + (B.r - A.r) * t, g: A.g + (B.g - A.g) * t, b: A.b + (B.b - A.b) * t, a: 1 });
}

function rgb01(hex: string): [number, number, number] {
  const c = parseHex(hex) ?? { r: 0, g: 0, b: 0, a: 1 };
  return [c.r / 255, c.g / 255, c.b / 255];
}

/** Map an image's brightness through dark → mid → light, mixed with the original by `amount`. */
export function GradientMapFilter({ id, dark, mid, light, amount }: { id: string; dark: string; mid: string; light: string; amount: number }) {
  const [d, m, l] = [rgb01(dark), rgb01(mid), rgb01(light)];
  const t = (k: number) => `${d[k].toFixed(3)} ${m[k].toFixed(3)} ${l[k].toFixed(3)}`;
  return (
    <filter id={id} x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
      <feColorMatrix type="matrix" values={lum} result="gray" />
      <feComponentTransfer in="gray" result="mapped">
        <feFuncR type="table" tableValues={t(0)} />
        <feFuncG type="table" tableValues={t(1)} />
        <feFuncB type="table" tableValues={t(2)} />
      </feComponentTransfer>
      <feComposite in="mapped" in2="SourceGraphic" operator="arithmetic" k1={0} k2={amount} k3={1 - amount} k4={0} />
    </filter>
  );
}

/** Colourise: dark and light tones derived from one colour. */
export function colorizeStops(hex: string) {
  return { dark: mixHex(hex, '#000000', 0.78), mid: hex, light: mixHex(hex, '#ffffff', 0.62) };
}

export function RecolorFilter({ id, recolor, ctx }: { id: string; recolor: Recolor; ctx: ColorContext }) {
  const c = resolveColor(recolor.color, ctx).color;
  const amount = Math.max(0, Math.min(1, recolor.amount));
  if (recolor.mode === 'solid') {
    return (
      <filter id={id} x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
        <feFlood floodColor={c} result="f" />
        <feComposite in="f" in2="SourceAlpha" operator="in" result="s" />
        <feComposite in="s" in2="SourceGraphic" operator="arithmetic" k1={0} k2={amount} k3={1 - amount} k4={0} />
      </filter>
    );
  }
  if (recolor.mode === 'colorize') {
    const s = colorizeStops(c);
    return <GradientMapFilter id={id} {...s} amount={amount} />;
  }
  return (
    <GradientMapFilter
      id={id}
      dark={resolveColor(recolor.dark, ctx).color}
      mid={c}
      light={resolveColor(recolor.light, ctx).color}
      amount={amount}
    />
  );
}

export function hasLayerFx(el: CardElement, includeDrop: boolean): boolean {
  const drop = includeDrop && 'shadow' in el && !!el.shadow;
  return drop || !!el.innerShadow || !!el.glow || !!el.bevel;
}

/**
 * One filter combining every layer effect on an element.
 * `drop` is false in pixel mode, where drop shadows are drawn as hard offset copies instead.
 */
export function LayerFxFilter({
  id,
  box,
  ctx,
  drop,
  glow,
  inner,
  bevel,
}: {
  id: string;
  box: Box;
  ctx: ColorContext;
  drop?: Shadow | null;
  glow?: Glow | null;
  inner?: Shadow | null;
  bevel?: Bevel | null;
}) {
  const pad =
    20 +
    Math.max(
      glow ? glow.blur * 1.6 + glow.spread : 0,
      drop ? drop.blur * 1.6 + Math.max(Math.abs(drop.dx), Math.abs(drop.dy)) : 0,
      bevel ? bevel.size : 0,
    );
  const nodes: ReactNode[] = [];
  const merge: string[] = [];
  const col = (ref: ColorRef) => resolveColor(ref, ctx);

  if (glow) {
    const c = col(glow.color);
    if (glow.spread > 0) nodes.push(<feMorphology key="gm" in="SourceAlpha" operator="dilate" radius={glow.spread} result="gd" />);
    nodes.push(
      <feGaussianBlur key="gb" in={glow.spread > 0 ? 'gd' : 'SourceAlpha'} stdDeviation={Math.max(0.01, glow.blur / 2)} result="gb" />,
      <feFlood key="gf" floodColor={c.color} floodOpacity={c.opacity} result="gc" />,
      <feComposite key="gx" in="gc" in2="gb" operator="in" result="glow" />,
    );
    merge.push('glow');
  }
  if (drop) {
    const c = col(drop.color);
    nodes.push(
      <feGaussianBlur key="db" in="SourceAlpha" stdDeviation={Math.max(0.01, drop.blur / 2)} result="dbl" />,
      <feOffset key="do" in="dbl" dx={drop.dx} dy={drop.dy} result="dof" />,
      <feFlood key="df" floodColor={c.color} floodOpacity={c.opacity} result="dc" />,
      <feComposite key="dx" in="dc" in2="dof" operator="in" result="drop" />,
    );
    merge.push('drop');
  }
  merge.push('SourceGraphic');
  if (inner) {
    const c = col(inner.color);
    nodes.push(
      <feComponentTransfer key="ii" in="SourceAlpha" result="inv">
        <feFuncA type="table" tableValues="1 0" />
      </feComponentTransfer>,
      <feGaussianBlur key="ib" in="inv" stdDeviation={Math.max(0.01, inner.blur / 2)} result="ibl" />,
      <feOffset key="io" in="ibl" dx={inner.dx} dy={inner.dy} result="iof" />,
      <feFlood key="if" floodColor={c.color} floodOpacity={c.opacity} result="ic" />,
      <feComposite key="ix" in="ic" in2="iof" operator="in" result="ish" />,
      <feComposite key="iy" in="ish" in2="SourceAlpha" operator="in" result="inner" />,
    );
    merge.push('inner');
  }
  if (bevel) {
    const hi = col(bevel.highlight);
    const sh = col(bevel.shade);
    const strength = Math.max(0, Math.min(1, bevel.strength));
    nodes.push(
      <feGaussianBlur key="bb" in="SourceAlpha" stdDeviation={Math.max(0.5, bevel.size / 2)} result="bbl" />,
      // Lit from `angle`; a flat surface comes out at 0.5 grey (elevation 30°).
      <feDiffuseLighting key="bd" in="bbl" surfaceScale={bevel.depth} diffuseConstant={1} lightingColor="#ffffff" result="blit">
        <feDistantLight azimuth={bevel.angle} elevation={30} />
      </feDiffuseLighting>,
      <feColorMatrix key="bh" in="blit" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  2 0 0 0 -1" result="hiA" />,
      <feColorMatrix key="bs" in="blit" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -2 0 0 0 1" result="shA" />,
      <feFlood key="bhf" floodColor={hi.color} floodOpacity={hi.opacity * strength} result="hiC" />,
      <feFlood key="bsf" floodColor={sh.color} floodOpacity={sh.opacity * strength} result="shC" />,
      <feComposite key="bhc" in="hiC" in2="hiA" operator="in" result="hi1" />,
      <feComposite key="bsc" in="shC" in2="shA" operator="in" result="sh1" />,
      <feComposite key="bhi" in="hi1" in2="SourceAlpha" operator="in" result="bevHi" />,
      <feComposite key="bsi" in="sh1" in2="SourceAlpha" operator="in" result="bevSh" />,
    );
    merge.push('bevSh', 'bevHi');
    if (bevel.shine > 0) {
      nodes.push(
        <feSpecularLighting key="sp" in="bbl" surfaceScale={bevel.depth} specularConstant={bevel.shine * 1.4} specularExponent={22} lightingColor={hi.color} result="spec">
          <feDistantLight azimuth={bevel.angle} elevation={50} />
        </feSpecularLighting>,
        <feComposite key="spi" in="spec" in2="SourceAlpha" operator="in" result="shine" />,
      );
      merge.push('shine');
    }
  }
  return (
    <filter
      id={id}
      filterUnits="userSpaceOnUse"
      x={box.x - pad}
      y={box.y - pad}
      width={box.w + pad * 2}
      height={box.h + pad * 2}
      colorInterpolationFilters="sRGB"
    >
      {nodes}
      <feMerge>
        {merge.map((m) => (
          <feMergeNode key={m} in={m} />
        ))}
      </feMerge>
    </filter>
  );
}

export const DEFAULT_GLOW: Glow = { color: '$accent', blur: 18, spread: 2 };
export const DEFAULT_INNER: Shadow = { color: '#000000aa', blur: 12, dx: 0, dy: 4 };
export const DEFAULT_BEVEL: Bevel = { size: 8, depth: 4, angle: 225, highlight: '#ffffff', shade: '#000000', strength: 0.7, shine: 0.4 };
export const DEFAULT_RECOLOR: Recolor = { mode: 'colorize', color: '@rarity', dark: '#1a1206', light: '#fff3c4', amount: 1 };
