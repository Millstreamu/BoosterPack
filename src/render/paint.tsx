import type { Paint, PatternKind, Project } from '../model/types';
import { resolveColor, type ColorContext } from './colors';
import { colorizeStops, GradientMapFilter } from './fx';

type Box = { x: number; y: number; w: number; h: number };
type Ctx = ColorContext & { project: Project };

export const PATTERN_KINDS: { id: PatternKind; label: string }[] = [
  { id: 'dots', label: 'Dots' },
  { id: 'stripes', label: 'Stripes' },
  { id: 'grid', label: 'Grid' },
  { id: 'checker', label: 'Checker' },
  { id: 'diamonds', label: 'Diamonds' },
  { id: 'waves', label: 'Waves' },
];

function PatternTile({ paint, ctx }: { paint: Extract<Paint, { kind: 'pattern' }>; ctx: Ctx }) {
  const s = Math.max(1, paint.size);
  const w = Math.max(0.02, Math.min(1, paint.weight));
  const fg = resolveColor(paint.color, ctx);
  const bg = resolveColor(paint.background, ctx);
  const F = { fill: fg.color, fillOpacity: fg.opacity < 1 ? fg.opacity : undefined };
  const back = bg.opacity > 0 ? <rect width={s} height={s} fill={bg.color} fillOpacity={bg.opacity < 1 ? bg.opacity : undefined} /> : null;
  switch (paint.pattern) {
    case 'dots':
      return (
        <>
          {back}
          <circle cx={s / 2} cy={s / 2} r={(s / 2) * w} {...F} />
        </>
      );
    case 'stripes':
      return (
        <>
          {back}
          <rect x={0} y={0} width={s * w} height={s} {...F} />
        </>
      );
    case 'grid': {
      const t = Math.max(0.5, s * w * 0.35);
      return (
        <>
          {back}
          <rect x={0} y={0} width={s} height={t} {...F} />
          <rect x={0} y={0} width={t} height={s} {...F} />
        </>
      );
    }
    case 'checker':
      return (
        <>
          {back}
          <rect x={0} y={0} width={s / 2} height={s / 2} {...F} />
          <rect x={s / 2} y={s / 2} width={s / 2} height={s / 2} {...F} />
        </>
      );
    case 'diamonds': {
      const r = (s / 2) * w;
      const c = s / 2;
      return (
        <>
          {back}
          <path d={`M${c},${c - r}L${c + r},${c}L${c},${c + r}L${c - r},${c}Z`} {...F} />
        </>
      );
    }
    case 'waves': {
      const a = s * 0.18;
      return (
        <>
          {back}
          <path
            d={`M0,${s / 2}Q${s / 4},${s / 2 - a} ${s / 2},${s / 2}T${s},${s / 2}`}
            fill="none"
            stroke={fg.color}
            strokeOpacity={fg.opacity < 1 ? fg.opacity : undefined}
            strokeWidth={Math.max(0.5, s * w * 0.3)}
          />
        </>
      );
    }
  }
}

/** Gradient / pattern definition for a paint (or null for solid/none). Goes inside <defs>. */
export function PaintDef({ paint, id, ctx, box }: { paint: Paint; id: string; ctx: Ctx; box?: Box }) {
  const bx = box?.x ?? 0;
  const by = box?.y ?? 0;
  if (paint.kind === 'linear') {
    const a = (paint.angle * Math.PI) / 180;
    const dx = Math.cos(a) * 0.5;
    const dy = Math.sin(a) * 0.5;
    return (
      <linearGradient id={id} x1={0.5 - dx} y1={0.5 - dy} x2={0.5 + dx} y2={0.5 + dy}>
        {paint.stops.map((s, i) => {
          const c = resolveColor(s.color, ctx);
          return <stop key={i} offset={s.offset} stopColor={c.color} stopOpacity={c.opacity} />;
        })}
      </linearGradient>
    );
  }
  if (paint.kind === 'radial') {
    return (
      <radialGradient id={id} cx={0.5} cy={0.5} r={0.5}>
        {paint.stops.map((s, i) => {
          const c = resolveColor(s.color, ctx);
          return <stop key={i} offset={s.offset} stopColor={c.color} stopOpacity={c.opacity} />;
        })}
      </radialGradient>
    );
  }
  if (paint.kind === 'pattern') {
    const s = Math.max(1, paint.size);
    return (
      <pattern id={id} patternUnits="userSpaceOnUse" x={bx} y={by} width={s} height={s} patternTransform={paint.angle ? `rotate(${paint.angle} ${bx} ${by})` : undefined}>
        <PatternTile paint={paint} ctx={ctx} />
      </pattern>
    );
  }
  if (paint.kind === 'texture') {
    const asset = ctx.project.assets.find((a) => a.id === paint.assetId);
    if (!asset) {
      return (
        <pattern id={id} patternUnits="userSpaceOnUse" width={40} height={40}>
          <rect width={40} height={40} fill="#777" />
          <rect width={20} height={20} fill="#999" />
          <rect x={20} y={20} width={20} height={20} fill="#999" />
        </pattern>
      );
    }
    const k = Math.max(0.01, paint.scale);
    const tw = asset.width * k;
    const th = asset.height * k;
    const cz = paint.colorize ? colorizeStops(resolveColor(paint.colorize, ctx).color) : null;
    return (
      <>
        {cz && <GradientMapFilter id={`${id}-cz`} {...cz} amount={1} />}
        <pattern id={id} patternUnits="userSpaceOnUse" x={bx} y={by} width={tw} height={th} patternTransform={paint.angle ? `rotate(${paint.angle} ${bx} ${by})` : undefined}>
          <image href={asset.dataUrl} width={tw} height={th} preserveAspectRatio="none" filter={cz ? `url(#${id}-cz)` : undefined} />
        </pattern>
      </>
    );
  }
  return null;
}

/** Attribute values to use a paint as fill or stroke. */
export function paintAttrs(paint: Paint, id: string, ctx: ColorContext): { paint: string; opacity: number } {
  if (paint.kind === 'none') return { paint: 'none', opacity: 1 };
  if (paint.kind === 'solid') {
    const c = resolveColor(paint.color, ctx);
    return { paint: c.color, opacity: c.opacity };
  }
  return { paint: `url(#${id})`, opacity: 1 };
}

export function paintIsVisible(paint: Paint): boolean {
  return paint.kind !== 'none';
}
