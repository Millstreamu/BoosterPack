import { useState } from 'react';
import type { ColorRef, Paint, PatternKind } from '../model/types';
import { PATTERN_KINDS } from '../render/paint';
import { pickFiles } from '../store/persistence';
import { addBuiltinTextures, importImageFiles } from './actions';
import { describeColorRef, parseHex, resolveHex, rgbaToHex, type ColorContext } from '../render/colors';
import { buildContext } from '../render/resolve';
import { getActiveTemplate, getPreviewCard, useStore } from '../store/store';
import { Check, NumberInput, Select, Slider, useDismiss } from './controls';
import { Icon } from './Icon';

function useColorContext(): ColorContext & { slots: { key: string; label: string }[] } {
  const s = useStore();
  const t = getActiveTemplate(s);
  const card = getPreviewCard(s);
  const p = s.project;
  if (!t) return { palette: p.palettes[0], rarity: p.rarities[0], slots: p.paletteSlots };
  const rc = buildContext(p, t, card, 'vector');
  return { palette: rc.palette, rarity: rc.rarity ?? p.rarities[p.rarities.length - 1], slots: p.paletteSlots };
}

export function Swatch({ hex }: { hex: string }) {
  return (
    <span className="sw">
      <i style={{ background: hex === 'transparent' ? 'transparent' : hex }} />
    </span>
  );
}

function splitAlpha(ref: ColorRef): { base: string; alpha: number } {
  if (ref.startsWith('$') || ref.startsWith('@')) {
    const i = ref.lastIndexOf('/');
    if (i > 0) return { base: ref.slice(0, i), alpha: Number(ref.slice(i + 1)) / 100 };
    return { base: ref, alpha: 1 };
  }
  const c = parseHex(ref);
  if (c) return { base: rgbaToHex({ ...c, a: 1 }), alpha: c.a };
  return { base: ref, alpha: 1 };
}

function withAlpha(base: string, alpha: number): ColorRef {
  const a = Math.round(alpha * 100);
  if (base.startsWith('$') || base.startsWith('@')) return a >= 100 ? base : `${base}/${a}`;
  const c = parseHex(base);
  if (!c) return base;
  return rgbaToHex({ ...c, a: alpha });
}

export function ColorRefInput({ value, onChange, allowNone }: { value: ColorRef; onChange: (v: ColorRef) => void; allowNone?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const ref = useDismiss(open, () => setOpen(false));
  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!open) {
      // fixed positioning so panels with overflow don't clip it; flip above when there's no room below
      const r = e.currentTarget.getBoundingClientRect();
      const h = 360;
      const top = r.bottom + h + 8 > window.innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4;
      setPos({ top, left: Math.max(8, Math.min(r.right - 250, window.innerWidth - 258)) });
    }
    setOpen(!open);
  };
  const ctx = useColorContext();
  const hex = resolveHex(value, ctx);
  const { base, alpha } = splitAlpha(value);
  const [hexText, setHexText] = useState('');
  const solidHex = hex === 'transparent' ? '#000000' : hex.slice(0, 7);

  return (
    <div ref={ref} style={{ position: 'relative', flex: 1, minWidth: 0, display: 'flex' }}>
      <button className="swatch-btn" onClick={toggle}>
        <Swatch hex={hex} />
        <span className="name">
          {describeColorRef(value, { slots: ctx.slots })}
          {alpha < 1 && value !== 'transparent' ? ` · ${Math.round(alpha * 100)}%` : ''}
        </span>
      </button>
      {open && (
        <div className="popover" style={{ position: 'fixed', top: pos.top, left: pos.left }}>
          <h5>Palette ({ctx.palette?.name})</h5>
          <div className="sw-grid">
            {ctx.slots.map((s) => (
              <button
                key={s.key}
                title={s.label}
                className={base === `$${s.key}` ? 'on' : ''}
                style={{ background: ctx.palette?.colors[s.key] ?? '#f0f' }}
                onClick={() => onChange(withAlpha(`$${s.key}`, alpha))}
              />
            ))}
          </div>
          <h5 style={{ marginTop: 10 }}>Rarity</h5>
          <div className="sw-grid">
            <button title="Rarity colour" className={base === '@rarity' ? 'on' : ''} style={{ background: ctx.rarity?.color }} onClick={() => onChange(withAlpha('@rarity', alpha))} />
            <button title="Rarity colour (light)" className={base === '@rarity2' ? 'on' : ''} style={{ background: ctx.rarity?.color2 }} onClick={() => onChange(withAlpha('@rarity2', alpha))} />
          </div>
          <h5 style={{ marginTop: 10 }}>Custom</h5>
          <div style={{ display: 'flex', gap: 6 }}>
            <input type="color" value={solidHex} onChange={(e) => onChange(withAlpha(e.target.value, alpha))} />
            <input
              className="input"
              placeholder={solidHex}
              value={hexText}
              onChange={(e) => {
                setHexText(e.target.value);
                const c = parseHex(e.target.value);
                if (c) onChange(rgbaToHex(c));
              }}
              onBlur={() => setHexText('')}
            />
            {allowNone && (
              <button className="btn sm" style={{ height: 28 }} onClick={() => onChange('transparent')} title="No colour">
                <Icon name="x" size={14} />
              </button>
            )}
          </div>
          <div className="row" style={{ marginTop: 6 }}>
            <span className="lbl" style={{ width: 54 }}>
              Opacity
            </span>
            <div className="ctl">
              <input className="range" type="range" min={0} max={1} step={0.01} value={alpha} onChange={(e) => onChange(withAlpha(base, parseFloat(e.target.value)))} />
              <span style={{ width: 34, textAlign: 'right', color: 'var(--muted)', fontSize: 12 }}>{Math.round(alpha * 100)}%</span>
            </div>
          </div>
          <div className="help" style={{ marginTop: 6 }}>
            Palette and rarity colours change automatically per card.
          </div>
        </div>
      )}
    </div>
  );
}

function paintColor(p: Paint): ColorRef {
  switch (p.kind) {
    case 'solid':
      return p.color;
    case 'linear':
    case 'radial':
      return p.stops[0]?.color ?? '$primary';
    case 'pattern':
      return p.color;
    case 'texture':
      return p.colorize ?? '$primary';
    default:
      return '$primary';
  }
}

const PAINT_KINDS: { value: Paint['kind']; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'solid', label: 'Solid colour' },
  { value: 'linear', label: 'Linear gradient' },
  { value: 'radial', label: 'Radial gradient' },
  { value: 'pattern', label: 'Pattern' },
  { value: 'texture', label: 'Texture image' },
];

function MiniRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="row">
      <span className="lbl" style={{ width: 62 }}>
        {label}
      </span>
      <div className="ctl">{children}</div>
    </div>
  );
}

export function PaintInput({ value, onChange }: { value: Paint; onChange: (p: Paint) => void }) {
  const assets = useStore((s) => s.project.assets);
  const firstColor = paintColor(value);
  const switchTo = (k: Paint['kind']) => {
    if (k === value.kind) return;
    if (k === 'none') onChange({ kind: 'none' });
    else if (k === 'solid') onChange({ kind: 'solid', color: firstColor });
    else if (k === 'pattern') onChange({ kind: 'pattern', pattern: 'dots', color: firstColor, background: 'transparent', size: 24, weight: 0.5, angle: 45 });
    else if (k === 'texture') {
      const tex = assets.find((a) => /texture|paper|stone|parchment|grain|noise/i.test(a.name)) ?? assets[0];
      onChange({ kind: 'texture', assetId: tex?.id ?? null, scale: 0.5, angle: 0, colorize: null });
    } else {
      const stops =
        value.kind === 'linear' || value.kind === 'radial'
          ? value.stops
          : [
              { offset: 0, color: firstColor },
              { offset: 1, color: '$secondary' },
            ];
      onChange(k === 'linear' ? { kind: 'linear', angle: 90, stops } : { kind: 'radial', stops });
    }
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 0 }}>
      <Select value={value.kind} onChange={switchTo} options={PAINT_KINDS} />
      {value.kind === 'solid' && <ColorRefInput value={value.color} onChange={(c) => onChange({ kind: 'solid', color: c })} />}
      {(value.kind === 'linear' || value.kind === 'radial') && (
        <>
          {value.kind === 'linear' && (
            <MiniRow label="Angle">
              <NumberInput tag="°" value={value.angle} step={5} onChange={(a) => onChange({ ...value, angle: a })} />
            </MiniRow>
          )}
          {value.stops.map((s, i) => (
            <div key={i} style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
              <ColorRefInput
                value={s.color}
                onChange={(c) => onChange({ ...value, stops: value.stops.map((x, j) => (j === i ? { ...x, color: c } : x)) })}
              />
              <div style={{ width: 62 }}>
                <NumberInput
                  tag="%"
                  value={Math.round(s.offset * 100)}
                  min={0}
                  max={100}
                  precision={0}
                  onChange={(v) => onChange({ ...value, stops: value.stops.map((x, j) => (j === i ? { ...x, offset: v / 100 } : x)) })}
                />
              </div>
              <button
                className="btn ghost sm icon"
                disabled={value.stops.length <= 2}
                onClick={() => onChange({ ...value, stops: value.stops.filter((_, j) => j !== i) })}
                title="Remove stop"
              >
                <Icon name="x" size={13} />
              </button>
            </div>
          ))}
          <button
            className="btn sm"
            onClick={() => {
              const last = value.stops[value.stops.length - 1];
              const stops = [...value.stops.map((x, j, a) => ({ ...x, offset: j / a.length })), { offset: 1, color: last?.color ?? '$accent' }];
              onChange({ ...value, stops });
            }}
          >
            <Icon name="plus" size={13} /> Add stop
          </button>
        </>
      )}
      {value.kind === 'pattern' && (
        <>
          <MiniRow label="Pattern">
            <Select<PatternKind> value={value.pattern} onChange={(v) => onChange({ ...value, pattern: v })} options={PATTERN_KINDS.map((p) => ({ value: p.id, label: p.label }))} />
          </MiniRow>
          <MiniRow label="Colour">
            <ColorRefInput value={value.color} onChange={(c) => onChange({ ...value, color: c })} />
          </MiniRow>
          <MiniRow label="Behind">
            <ColorRefInput value={value.background} onChange={(c) => onChange({ ...value, background: c })} allowNone />
          </MiniRow>
          <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <NumberInput tag="Sz" title="Tile size" value={value.size} min={2} onChange={(v) => onChange({ ...value, size: v })} />
            <NumberInput tag="°" title="Angle" value={value.angle} step={5} onChange={(v) => onChange({ ...value, angle: v })} />
          </div>
          <MiniRow label="Weight">
            <Slider value={value.weight} min={0.05} max={1} onChange={(v) => onChange({ ...value, weight: v })} />
          </MiniRow>
        </>
      )}
      {value.kind === 'texture' && (
        <>
          <div style={{ display: 'flex', gap: 6 }}>
            <Select
              value={value.assetId ?? ''}
              onChange={(v) => onChange({ ...value, assetId: v || null })}
              options={[{ value: '', label: '— choose image —' }, ...assets.map((a) => ({ value: a.id, label: a.name }))]}
            />
            <button
              className="btn sm icon"
              title="Upload a texture image"
              onClick={async () => {
                const [a] = await importImageFiles(await pickFiles('image/*', false));
                if (a) onChange({ ...value, assetId: a.id });
              }}
            >
              <Icon name="upload" size={13} />
            </button>
          </div>
          {!assets.some((a) => /texture/i.test(a.name)) && (
            <button
              className="btn sm"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => {
                const paper = addBuiltinTextures();
                if (paper) onChange({ ...value, assetId: paper, colorize: value.colorize ?? '$panel' });
              }}
            >
              <Icon name="plus" size={13} /> Add built-in paper, canvas & slate
            </button>
          )}
          <MiniRow label="Scale">
            <Slider value={value.scale} min={0.05} max={3} step={0.01} onChange={(v) => onChange({ ...value, scale: v })} format={(v) => `${Math.round(v * 100)}%`} />
          </MiniRow>
          <MiniRow label="Angle">
            <Slider value={value.angle} min={-180} max={180} step={1} onChange={(v) => onChange({ ...value, angle: v })} format={(v) => `${v}°`} />
          </MiniRow>
          <Check checked={!!value.colorize} onChange={(v) => onChange({ ...value, colorize: v ? firstColor : null })} label="Recolour to one colour" />
          {value.colorize && <ColorRefInput value={value.colorize} onChange={(c) => onChange({ ...value, colorize: c })} />}
        </>
      )}
    </div>
  );
}
