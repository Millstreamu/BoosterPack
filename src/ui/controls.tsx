import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';

export function Section({
  title,
  children,
  actions,
  defaultOpen = true,
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="section">
      <div className="section-head">
        <h4 style={{ cursor: 'pointer' }} onClick={() => setOpen(!open)}>
          {title}
        </h4>
        {actions}
        <button className="btn ghost sm icon" onClick={() => setOpen(!open)} title={open ? 'Collapse' : 'Expand'}>
          <span style={{ display: 'inline-flex', transform: open ? 'none' : 'rotate(-90deg)', transition: 'transform .15s' }}>
            <Icon name="chevron" size={14} />
          </span>
        </button>
      </div>
      {open && <div className="section-body">{children}</div>}
    </div>
  );
}

export function Row({ label, children, title }: { label: ReactNode; children: ReactNode; title?: string }) {
  return (
    <div className="row" title={title}>
      <span className="lbl">{label}</span>
      <div className="ctl">{children}</div>
    </div>
  );
}

/** Number input with drag-to-scrub on its tag. */
export function NumberInput({
  value,
  onChange,
  tag,
  step = 1,
  min,
  max,
  precision = 2,
  title,
}: {
  value: number;
  onChange: (v: number) => void;
  tag?: string;
  step?: number;
  min?: number;
  max?: number;
  precision?: number;
  title?: string;
}) {
  const round = (v: number) => Math.round(v * 10 ** precision) / 10 ** precision;
  const [text, setText] = useState(String(round(value)));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(String(round(value)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const clampV = (v: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
  const commit = (s: string) => {
    const v = parseFloat(s);
    if (Number.isFinite(v)) onChange(clampV(v));
  };
  const onScrub = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const start = value;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      onChange(clampV(round(start + Math.round(dx / 2) * step * (ev.shiftKey ? 10 : 1))));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <div className="num" title={title}>
      {tag && (
        <span className="tag" onPointerDown={onScrub}>
          {tag}
        </span>
      )}
      <input
        className="input"
        style={tag ? undefined : { paddingLeft: 8 }}
        value={text}
        inputMode="decimal"
        onFocus={() => (focused.current = true)}
        onBlur={() => {
          focused.current = false;
          setText(String(round(value)));
        }}
        onChange={(e) => {
          setText(e.target.value);
          commit(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const d = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
            const v = clampV(round(value + d));
            onChange(v);
            setText(String(v));
          } else if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
      />
    </div>
  );
}

export function Slider({
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.01,
  format,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (v: number) => string;
}) {
  return (
    <>
      <input className="range" type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
      <span style={{ width: 40, textAlign: 'right', color: 'var(--muted)', fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
        {format ? format(value) : Math.round(value * 100) / 100}
      </span>
    </>
  );
}

export function Check({ checked, onChange, label, title }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; title?: string }) {
  return (
    <label className="check" title={title}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function Select<T extends string>({
  value,
  onChange,
  options,
  style,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; group?: string }[];
  style?: React.CSSProperties;
}) {
  const groups = [...new Set(options.map((o) => o.group ?? ''))];
  return (
    <select className="select" value={value} onChange={(e) => onChange(e.target.value as T)} style={style}>
      {groups.map((g) =>
        g ? (
          <optgroup key={g} label={g}>
            {options
              .filter((o) => o.group === g)
              .map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
          </optgroup>
        ) : (
          options
            .filter((o) => !o.group)
            .map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))
        ),
      )}
    </select>
  );
}

export function Seg<T extends string>({
  value,
  onChange,
  options,
  accent,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; title?: string }[];
  accent?: boolean;
}) {
  return (
    <div className={`seg${accent ? ' accent' : ''}`}>
      {options.map((o) => (
        <button key={o.value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)} title={o.title}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Closes on outside click / Escape. */
export function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, close]);
  return ref;
}

export function Menu({
  button,
  children,
  align = 'left',
}: {
  button: (open: boolean, toggle: () => void) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const ref = useDismiss(open, close);
  return (
    <div className="menu-wrap" ref={ref}>
      {button(open, () => setOpen(!open))}
      {open && <div className={`menu ${align === 'right' ? 'right' : ''}`}>{children(close)}</div>}
    </div>
  );
}
