import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CardElement, ImageFill, Project, RenderMode, Template, Card } from '../model/types';
import { clamp, projectDims } from '../model/util';
import { CardSvg, findAsset, imagePlacement, viewBoxFor } from '../render/CardSvg';
import { EFFECT_KINDS } from '../render/effects';
import { FoilShimmer } from '../render/foil';
import { rasterizeCard } from '../render/rasterize';
import { buildContext, effectiveBox, isElementVisible, renderElements, sourceId, type RenderContext } from '../render/resolve';
import { SHAPE_KINDS } from '../render/shapes';
import { getActiveTemplate, getPreviewCard, useStore } from '../store/store';
import { addElement, geomOf, updateCard, updateElements, writeGeom, type Box } from './actions';
import { Menu, Seg } from './controls';
import { Icon } from './Icon';

type Pt = { x: number; y: number };

type Gesture =
  | { kind: 'move'; start: Pt; starts: Map<string, Box>; ids: string[]; merge: string; moved: boolean }
  | { kind: 'resize'; id: string; sx: number; sy: number; start: Pt; box: Box; rot: number; merge: string }
  | { kind: 'rotate'; id: string; center: Pt; merge: string }
  | { kind: 'art'; cardId: string; field: string; start: Pt; fill: ImageFill; rangeX: number; rangeY: number; merge: string }
  | { kind: 'pan'; client: Pt; pan: Pt };

interface SnapLine {
  axis: 'x' | 'y';
  pos: number;
}

let gestureSeq = 0;

function hitTest(pt: Pt, els: CardElement[], rc: RenderContext, accept: (el: CardElement) => boolean): CardElement[] {
  const hits: CardElement[] = [];
  for (let i = els.length - 1; i >= 0; i--) {
    const el = els[i];
    if (!isElementVisible(el, rc) || !accept(el)) continue;
    const b = effectiveBox(el, rc);
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const a = (-el.rotation * Math.PI) / 180;
    const dx = pt.x - cx;
    const dy = pt.y - cy;
    const lx = dx * Math.cos(a) - dy * Math.sin(a);
    const ly = dx * Math.sin(a) + dy * Math.cos(a);
    if (Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2) hits.push(el);
  }
  return hits;
}

function PixelPreview({ project, template, card }: { project: Project; template: Template; card: Card | null }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const canvas = await rasterizeCard(project, card, template, 'pixel');
        if (!cancelled) setUrl(canvas.toDataURL());
      } catch (e) {
        console.error(e);
      }
    }, 90);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [project, template, card]);
  return url ? <img className="render pixel-img" src={url} alt="" draggable={false} /> : null;
}

export function Canvas() {
  const project = useStore((s) => s.project);
  const editMode = useStore((s) => s.editMode);
  const previewMode = useStore((s) => s.previewMode);
  const selected = useStore((s) => s.selectedElementIds);
  const focusedField = useStore((s) => s.focusedField);
  const showFoil = useStore((s) => s.showFoil);
  const template = useStore(getActiveTemplate);
  const card = useStore(getPreviewCard);
  const setUI = useStore((s) => s.setUI);

  const vpRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [vp, setVp] = useState({ w: 800, h: 600 });
  const [view, setView] = useState<{ fit: boolean; zoom: number; pan: Pt }>({ fit: true, zoom: 1, pan: { x: 0, y: 0 } });
  const [hover, setHover] = useState<string | null>(null);
  const [snaps, setSnaps] = useState<SnapLine[]>([]);
  const [panning, setPanning] = useState(false);
  const gesture = useRef<Gesture | null>(null);
  const spaceDown = useRef(false);

  useLayoutEffect(() => {
    const el = vpRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setVp({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setVp({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')) {
        spaceDown.current = true;
        e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceDown.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const vb = viewBoxFor(project, previewMode);
  const fitZoom = Math.max(0.05, Math.min((vp.w - 80) / vb[2], (vp.h - 110) / vb[3]));
  const zoom = view.fit ? fitZoom : view.zoom;
  const stageW = vb[2] * zoom;
  const stageH = vb[3] * zoom;
  const pan = view.fit ? { x: 0, y: 0 } : view.pan;
  const left = (vp.w - stageW) / 2 + pan.x;
  const top = (vp.h - stageH) / 2 + pan.y + 18;

  const setZoomAt = useCallback(
    (z: number, clientX?: number, clientY?: number) => {
      const rect = vpRef.current?.getBoundingClientRect();
      const nz = clamp(z, 0.05, 8);
      const cx = clientX !== undefined && rect ? clientX - rect.left : vp.w / 2;
      const cy = clientY !== undefined && rect ? clientY - rect.top : vp.h / 2;
      const dx = (cx - left) / zoom;
      const dy = (cy - top) / zoom;
      const nW = vb[2] * nz;
      const nH = vb[3] * nz;
      setView({ fit: false, zoom: nz, pan: { x: cx - (vp.w - nW) / 2 - dx * nz, y: cy - (vp.h - nH) / 2 - 18 - dy * nz } });
    },
    [left, top, zoom, vb, vp],
  );

  const onWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      setZoomAt(zoom * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
    } else {
      setView({ fit: false, zoom, pan: { x: pan.x - e.deltaX, y: pan.y - e.deltaY } });
    }
  };

  if (!template) return <div className="viewport" />;

  const rc = buildContext(project, template, card, previewMode);
  const els = renderElements(template, rc);
  const srcLocked = (el: CardElement) => !!template.elements.find((x) => x.id === sourceId(el.id))?.locked;
  const dims = projectDims(project);

  const toDesign = (clientX: number, clientY: number): Pt => {
    const svg = svgRef.current!;
    const m = svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };

  const startPan = (e: React.PointerEvent) => {
    gesture.current = { kind: 'pan', client: { x: e.clientX, y: e.clientY }, pan: { ...pan } };
    setPanning(true);
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button === 1 || spaceDown.current) {
      e.preventDefault();
      startPan(e);
      return;
    }
    if (e.button !== 0) return;
    const pt = toDesign(e.clientX, e.clientY);
    const handle = (e.target as Element).getAttribute('data-handle');
    const merge = `g${++gestureSeq}`;
    const mode = previewMode;

    if (handle && editMode === 'template' && selected.length === 1) {
      const el = template.elements.find((x) => x.id === selected[0]);
      if (!el) return;
      const box = geomOf(el, mode);
      if (handle === 'rot') {
        const inst = els.find((x) => sourceId(x.id) === el.id);
        const ib = inst ? effectiveBox(inst, rc) : box;
        gesture.current = { kind: 'rotate', id: el.id, center: { x: ib.x + ib.w / 2, y: ib.y + ib.h / 2 }, merge };
      } else {
        const [sx, sy] = handle.split(',').map(Number);
        gesture.current = { kind: 'resize', id: el.id, sx, sy, start: pt, box, rot: el.rotation, merge };
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (editMode === 'card') {
      const hits = hitTest(pt, els, rc, (el) => (el.type === 'text' || el.type === 'image') && !!el.field);
      const el = hits[0];
      if (!el || !('field' in el) || !el.field) {
        setUI({ focusedField: null });
        return;
      }
      setUI({ focusedField: el.field });
      if (el.type === 'image' && card) {
        const fill = card.images[el.field] ?? { assetId: null, zoom: 1, offsetX: 0, offsetY: 0 };
        const asset = findAsset(project, fill.assetId ?? el.assetId);
        if (asset) {
          const box = effectiveBox(el, rc);
          const p = imagePlacement(asset, box, el.fit, fill.zoom, fill.offsetX, fill.offsetY);
          gesture.current = {
            kind: 'art',
            cardId: card.id,
            field: el.field,
            start: pt,
            fill: { ...fill, assetId: fill.assetId ?? el.assetId },
            rangeX: Math.abs(p.w - box.w) / 2,
            rangeY: Math.abs(p.h - box.h) / 2,
            merge,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      }
      return;
    }

    // template mode (hits are drawn copies; selection works on the template elements they came from)
    const hits = hitTest(pt, els, rc, (el) => !srcLocked(el)).map((h) => template.elements.find((x) => x.id === sourceId(h.id))!).filter(Boolean);
    let target = hits[0];
    if (e.altKey && hits.length > 1) {
      const cur = hits.findIndex((h) => selected.includes(h.id));
      target = hits[(cur + 1) % hits.length];
    } else if (hits.length && selected.length >= 1 && hits.some((h) => selected.includes(h.id))) {
      // keep the current selection when clicking inside it, so it can be dragged
      target = hits.find((h) => selected.includes(h.id))!;
    }
    if (!target) {
      useStore.getState().setUI({ selectedElementIds: [], selectedGroupId: null });
      startPan(e);
      return;
    }
    let ids: string[];
    let groupId: string | null = null;
    const deep = e.metaKey || e.ctrlKey;
    if (e.shiftKey) {
      ids = selected.includes(target.id) ? selected.filter((i) => i !== target.id) : [...selected, target.id];
    } else if (selected.includes(target.id)) {
      ids = selected;
      groupId = useStore.getState().selectedGroupId;
    } else if (target.group && !deep && template.groups?.some((g) => g.id === target.group)) {
      // clicking a grouped element selects the whole group (⌘-click picks just this one)
      ids = template.elements.filter((x) => x.group === target.group && !x.locked).map((x) => x.id);
      groupId = target.group;
    } else {
      ids = [target.id];
    }
    useStore.getState().setUI({ selectedElementIds: ids, selectedGroupId: groupId });
    const movable = ids.filter((id) => !template.elements.find((x) => x.id === id)?.locked);
    const starts = new Map<string, Box>();
    for (const id of movable) {
      const el = template.elements.find((x) => x.id === id);
      if (el) starts.set(id, geomOf(el, mode));
    }
    gesture.current = { kind: 'move', start: pt, starts, ids: movable, merge, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const snapCandidates = (exclude: string[]) => {
    const xs = [0, dims.W / 2, dims.W, dims.safe, dims.W - dims.safe];
    const ys = [0, dims.H / 2, dims.H, dims.safe, dims.H - dims.safe];
    for (const el of els) {
      if (exclude.includes(sourceId(el.id)) || !isElementVisible(el, rc) || el.rotation) continue;
      const b = effectiveBox(el, rc);
      if (b.w > dims.W * 1.02 && b.h > dims.H * 1.02) continue; // bleed backgrounds
      xs.push(b.x, b.x + b.w / 2, b.x + b.w);
      ys.push(b.y, b.y + b.h / 2, b.y + b.h);
    }
    return { xs, ys };
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const g = gesture.current;
    if (!g) {
      if (editMode === 'template' || editMode === 'card') {
        const pt = toDesign(e.clientX, e.clientY);
        const hits = hitTest(pt, els, rc, (el) =>
          editMode === 'card' ? (el.type === 'text' || el.type === 'image') && !!('field' in el && el.field) : !el.locked,
        );
        const id = hits[0]?.id ?? null;
        if (id !== hover) setHover(id);
      }
      return;
    }
    if (g.kind === 'pan') {
      setView({ fit: false, zoom, pan: { x: g.pan.x + e.clientX - g.client.x, y: g.pan.y + e.clientY - g.client.y } });
      return;
    }
    const pt = toDesign(e.clientX, e.clientY);
    const mode = previewMode;
    if (g.kind === 'move') {
      let dx = pt.x - g.start.x;
      let dy = pt.y - g.start.y;
      if (!g.moved && Math.hypot(dx, dy) * zoom < 3) return;
      g.moved = true;
      if (e.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      // snapping on the selection bounding box
      const lines: SnapLine[] = [];
      if (!e.altKey && g.ids.length) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const b of g.starts.values()) {
          x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
          x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
        }
        const { xs, ys } = snapCandidates(g.ids);
        const th = 6 / zoom;
        const best = (edges: number[], cands: number[]) => {
          let bd = th, adj = 0, pos: number | null = null;
          for (const ed of edges) for (const c of cands) {
            const d = c - ed;
            if (Math.abs(d) < bd) { bd = Math.abs(d); adj = d; pos = c; }
          }
          return { adj, pos };
        };
        const sx = best([x0 + dx, (x0 + x1) / 2 + dx, x1 + dx], xs);
        const sy = best([y0 + dy, (y0 + y1) / 2 + dy, y1 + dy], ys);
        dx += sx.adj;
        dy += sy.adj;
        if (sx.pos !== null) lines.push({ axis: 'x', pos: sx.pos });
        if (sy.pos !== null) lines.push({ axis: 'y', pos: sy.pos });
      }
      setSnaps(lines);
      updateElements(
        g.ids,
        (el) => {
          const s0 = g.starts.get(el.id)!;
          writeGeom(el, { x: Math.round(s0.x + dx), y: Math.round(s0.y + dy) }, mode);
        },
        g.merge,
      );
    } else if (g.kind === 'resize') {
      const a = (g.rot * Math.PI) / 180;
      const wx = pt.x - g.start.x;
      const wy = pt.y - g.start.y;
      // pointer delta in the element's local (unrotated) frame
      const lx = wx * Math.cos(-a) - wy * Math.sin(-a);
      const ly = wx * Math.sin(-a) + wy * Math.cos(-a);
      let dw = g.sx * lx;
      let dh = g.sy * ly;
      let w = Math.max(4, g.box.w + dw);
      let h = Math.max(4, g.box.h + dh);
      if (e.shiftKey && g.sx && g.sy) {
        const k = Math.max(w / g.box.w, h / g.box.h);
        w = g.box.w * k;
        h = g.box.h * k;
      }
      dw = w - g.box.w;
      dh = h - g.box.h;
      // keep the opposite edge fixed: shift centre by half the growth in local space, then rotate back
      const cxl = (g.sx * dw) / 2;
      const cyl = (g.sy * dh) / 2;
      const cx = g.box.x + g.box.w / 2 + cxl * Math.cos(a) - cyl * Math.sin(a);
      const cy = g.box.y + g.box.h / 2 + cxl * Math.sin(a) + cyl * Math.cos(a);
      updateElements(
        [g.id],
        (el) => writeGeom(el, { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w: Math.round(w), h: Math.round(h) }, mode),
        g.merge,
      );
    } else if (g.kind === 'rotate') {
      let ang = (Math.atan2(pt.y - g.center.y, pt.x - g.center.x) * 180) / Math.PI + 90;
      if (ang > 180) ang -= 360;
      ang = e.shiftKey ? Math.round(ang / 15) * 15 : Math.round(ang);
      updateElements([g.id], (el) => void (el.rotation = ang), g.merge);
    } else if (g.kind === 'art') {
      const dx = pt.x - g.start.x;
      const dy = pt.y - g.start.y;
      const ox = g.rangeX > 0.5 ? clamp(g.fill.offsetX - dx / g.rangeX, -1, 1) : g.fill.offsetX;
      const oy = g.rangeY > 0.5 ? clamp(g.fill.offsetY - dy / g.rangeY, -1, 1) : g.fill.offsetY;
      updateCard(g.cardId, (c) => void (c.images[g.field] = { ...g.fill, offsetX: ox, offsetY: oy }), g.merge);
    }
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    gesture.current = null;
    setSnaps([]);
    setPanning(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* not captured */
    }
  };

  const onDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (editMode !== 'template') {
      return;
    }
    const pt = toDesign(e.clientX, e.clientY);
    const hit = hitTest(pt, els, rc, (el) => el.type === 'text' && !srcLocked(el))[0];
    if (hit) setUI({ focusedField: `el:${sourceId(hit.id)}` });
  };

  // ---------------------------------------------------------------------------
  // overlay drawing
  // ---------------------------------------------------------------------------
  const hs = 9 / zoom;
  const outline = (el: CardElement, cls: 'sel' | 'hover' | 'field') => {
    const b = effectiveBox(el, rc);
    const color = cls === 'sel' ? '#5aa9ff' : cls === 'field' ? '#f2a93b' : '#5aa9ff99';
    return (
      <rect
        key={`${cls}-${el.id}`}
        x={b.x}
        y={b.y}
        width={b.w}
        height={b.h}
        fill="none"
        stroke={color}
        strokeWidth={cls === 'hover' ? 1 : 1.5}
        strokeDasharray={cls === 'hover' ? '4 3' : undefined}
        vectorEffect="non-scaling-stroke"
        transform={el.rotation ? `rotate(${el.rotation} ${b.x + b.w / 2} ${b.y + b.h / 2})` : undefined}
        pointerEvents="none"
      />
    );
  };

  const selEls = els.filter((e) => selected.includes(sourceId(e.id)) && isElementVisible(e, rc));
  const selSource = selected.length === 1 ? template.elements.find((e) => e.id === selected[0]) : undefined;
  // handles go on the first drawn copy of the selected element
  const single = editMode === 'template' && selSource && !selSource.locked ? (selEls.find((e) => sourceId(e.id) === selSource.id) ?? null) : null;
  let handles: React.ReactNode = null;
  if (single) {
    const b = effectiveBox(single, rc);
    const pts: [number, number][] = [
      [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0],
    ];
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const cursor = (sx: number, sy: number) => {
      const base = sx === 0 ? 90 : sy === 0 ? 0 : sx === sy ? 45 : 135;
      const a = (((base + single.rotation) % 180) + 180) % 180;
      return a < 22.5 || a >= 157.5 ? 'ew-resize' : a < 67.5 ? 'nwse-resize' : a < 112.5 ? 'ns-resize' : 'nesw-resize';
    };
    handles = (
      <g transform={single.rotation ? `rotate(${single.rotation} ${cx} ${cy})` : undefined}>
        <line x1={cx} y1={b.y} x2={cx} y2={b.y - 28 / zoom} stroke="#5aa9ff" strokeWidth={1.5} vectorEffect="non-scaling-stroke" pointerEvents="none" />
        <circle data-handle="rot" cx={cx} cy={b.y - 28 / zoom} r={hs * 0.65} fill="#fff" stroke="#5aa9ff" strokeWidth={1.5} vectorEffect="non-scaling-stroke" style={{ cursor: 'grab' }} />
        {pts.map(([sx, sy]) => (
          <rect
            key={`${sx},${sy}`}
            data-handle={`${sx},${sy}`}
            x={cx + (sx * b.w) / 2 - hs / 2}
            y={cy + (sy * b.h) / 2 - hs / 2}
            width={hs}
            height={hs}
            rx={hs * 0.2}
            fill="#fff"
            stroke="#5aa9ff"
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
            style={{ cursor: cursor(sx, sy) }}
          />
        ))}
      </g>
    );
  }

  const focusedEls =
    editMode === 'card' && focusedField
      ? els.filter((e) => (e.type === 'text' || e.type === 'image') && e.field === focusedField && isElementVisible(e, rc))
      : [];
  const hoverEl = hover && !selected.includes(sourceId(hover)) ? els.find((e) => e.id === hover) : undefined;

  const guideStroke = { fill: 'none', vectorEffect: 'non-scaling-stroke' as const, pointerEvents: 'none' as const };

  return (
    <div
      ref={vpRef}
      className={`viewport${panning ? ' grabbing' : ''}`}
      onWheel={onWheel}
      onPointerDown={(e) => {
        if (e.target === vpRef.current) {
          if (editMode === 'template') useStore.getState().selectElements([]);
          startPan(e);
        }
      }}
      onPointerMove={(e) => {
        const g = gesture.current;
        if (g?.kind === 'pan' && e.target === vpRef.current) {
          setView({ fit: false, zoom, pan: { x: g.pan.x + e.clientX - g.client.x, y: g.pan.y + e.clientY - g.client.y } });
        }
      }}
      onPointerUp={() => {
        if (gesture.current?.kind === 'pan') {
          gesture.current = null;
          setPanning(false);
        }
      }}
    >
      <div className="canvas-bar">
        <div className="floating">
          <Seg
            accent
            value={editMode}
            onChange={(m) => setUI({ editMode: m, selectedElementIds: [], focusedField: null })}
            options={[
              { value: 'card', label: <><Icon name="cards" size={14} /> Card</>, title: 'Fill in this card’s text and art' },
              { value: 'template', label: <><Icon name="template" size={14} /> Template</>, title: 'Edit the shared layout' },
            ]}
          />
        </div>
        {editMode === 'template' && <AddMenu />}
        <div className="spacer" />
        <div className="floating">
          <Seg
            value={previewMode}
            onChange={(m: RenderMode) => {
              setUI({ previewMode: m });
              setView((v) => ({ ...v, fit: true }));
            }}
            options={[
              { value: 'print', label: <><Icon name="print" size={14} /> Print</>, title: 'Physical card: shows bleed, trim and safe area' },
              { value: 'vector', label: <><Icon name="vector" size={14} /> Digital</>, title: 'Digital card (vector / high-res)' },
              { value: 'pixel', label: <><Icon name="pixel" size={14} /> Pixel</>, title: 'Pixel-art version of the card' },
            ]}
          />
        </div>
        <div className="floating">
          <button
            className={`btn ghost sm${showFoil ? ' active' : ''}`}
            onClick={() => setUI({ showFoil: !showFoil })}
            title="Highlight foil / spot-UV areas with an animated shimmer"
          >
            <Icon name="sparkle" size={14} /> Foil
          </button>
        </div>
        <div className="floating">
          <button className="btn ghost sm icon" onClick={() => setZoomAt(zoom / 1.25)} title="Zoom out">
            <Icon name="minus" size={14} />
          </button>
          <span className="zoom-label">{Math.round(zoom * 100)}%</span>
          <button className="btn ghost sm icon" onClick={() => setZoomAt(zoom * 1.25)} title="Zoom in">
            <Icon name="plus" size={14} />
          </button>
          <button className="btn ghost sm icon" onClick={() => setView({ fit: true, zoom, pan: { x: 0, y: 0 } })} title="Fit to screen">
            <Icon name="fit" size={14} />
          </button>
        </div>
      </div>

      <div className="stage" style={{ left, top, width: stageW, height: stageH }}>
        {previewMode === 'pixel' ? (
          <PixelPreview project={project} template={template} card={card} />
        ) : (
          <CardSvg project={project} template={template} card={card} mode={previewMode} idPrefix="main" className="render" />
        )}
        {showFoil && <FoilShimmer project={project} template={template} card={card} mode={previewMode} className="render foil-fx" />}
        <svg
          ref={svgRef}
          className="overlay"
          viewBox={vb.join(' ')}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={() => setHover(null)}
          onDoubleClick={onDoubleClick}
          style={{ cursor: editMode === 'card' && hover ? 'pointer' : undefined }}
        >
          {previewMode === 'print' && (
            <>
              <rect x={0} y={0} width={dims.W} height={dims.H} stroke="#00e1ff" strokeWidth={1} strokeDasharray="6 4" {...guideStroke} />
              <rect x={dims.safe} y={dims.safe} width={dims.W - 2 * dims.safe} height={dims.H - 2 * dims.safe} stroke="#ff4fd8" strokeWidth={1} strokeDasharray="2 4" {...guideStroke} />
            </>
          )}
          {previewMode !== 'print' && editMode === 'template' && (
            <rect x={dims.safe} y={dims.safe} width={dims.W - 2 * dims.safe} height={dims.H - 2 * dims.safe} stroke="#ffffff55" strokeWidth={1} strokeDasharray="2 4" {...guideStroke} />
          )}
          {hoverEl && outline(hoverEl, editMode === 'card' ? 'field' : 'hover')}
          {focusedEls.map((el) => outline(el, 'field'))}
          {editMode === 'template' && selEls.map((el) => outline(el, 'sel'))}
          {snaps.map((s, i) =>
            s.axis === 'x' ? (
              <line key={i} x1={s.pos} x2={s.pos} y1={vb[1]} y2={vb[1] + vb[3]} stroke="#ff4fd8" strokeWidth={1} vectorEffect="non-scaling-stroke" pointerEvents="none" />
            ) : (
              <line key={i} y1={s.pos} y2={s.pos} x1={vb[0]} x2={vb[0] + vb[2]} stroke="#ff4fd8" strokeWidth={1} vectorEffect="non-scaling-stroke" pointerEvents="none" />
            ),
          )}
          {handles}
        </svg>
      </div>

      <div className="canvas-hint">
        {editMode === 'card'
          ? 'Click text or art to edit it · drag art to reposition it'
          : previewMode === 'pixel'
            ? 'Pixel mode: moving and resizing here only changes the pixel version'
            : 'Drag to move · Shift to constrain · Alt-click to pick what’s underneath · Space-drag to pan'}
      </div>
      {previewMode === 'print' && (
        <div className="mode-banner">
          <span style={{ color: '#00e1ff' }}>– – trim</span> &nbsp; <span style={{ color: '#ff4fd8' }}>· · safe area</span> &nbsp; outside trim = bleed
        </div>
      )}
    </div>
  );
}

function AddMenu() {
  return (
    <Menu
      button={(open, toggle) => (
        <div className="floating">
          <button className={`btn sm${open ? ' active' : ''}`} onClick={toggle}>
            <Icon name="plus" size={14} /> Add
          </button>
        </div>
      )}
    >
      {(close) => (
        <>
          <div className="label">Content</div>
          <button onClick={() => (addElement({ type: 'text', field: true }), close())}>
            <Icon name="field" size={14} /> Text field <span className="hint">varies per card</span>
          </button>
          <button onClick={() => (addElement({ type: 'image', field: true }), close())}>
            <Icon name="image" size={14} /> Art field <span className="hint">varies per card</span>
          </button>
          <button onClick={() => (addElement({ type: 'text' }), close())}>
            <Icon name="text" size={14} /> Static text
          </button>
          <button onClick={() => (addElement({ type: 'image' }), close())}>
            <Icon name="image" size={14} /> Static image
          </button>
          <hr />
          <div className="label">Shapes</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
            {SHAPE_KINDS.map((s) => (
              <button key={s.id} onClick={() => (addElement({ type: 'shape', shape: s.id }), close())}>
                {s.label}
              </button>
            ))}
          </div>
          <hr />
          <div className="label">Flares & effects</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
            {EFFECT_KINDS.map((k) => (
              <button key={k.id} title={k.hint} onClick={() => (addElement({ type: 'effect', effect: k.id }), close())}>
                <Icon name="sparkle" size={13} /> {k.label}
              </button>
            ))}
          </div>
        </>
      )}
    </Menu>
  );
}
