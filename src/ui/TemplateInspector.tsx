import type { Draft } from 'immer';
import { useEffect, useState } from 'react';
import type { BlendMode, CardElement, DataField, EffectElement, ElementGroup, FoilRole, ImageElement, LineCap, LineOrnament, RecolorMode, ShapeElement, Template, TextElement } from '../model/types';
import { DEFAULT_BEVEL, DEFAULT_GLOW, DEFAULT_INNER, DEFAULT_RECOLOR } from '../render/fx';
import { pickFiles } from '../store/persistence';
import { defaultFoilRole } from '../render/foil';
import { projectDims } from '../model/util';
import { EFFECT_KINDS } from '../render/effects';
import { allFontFamilies } from '../render/fonts';
import { templateFields } from '../render/resolve';
import { DEFAULT_LINE, isValidPath, pathFromSvgFile, SHAPE_KINDS, shapeRadiusLabel } from '../render/shapes';
import { useStore } from '../store/store';
import {
  addTemplate,
  deleteSelected,
  deleteTemplate,
  duplicateSelected,
  geomOf,
  groupSelected,
  numberGroupFields,
  reorderElement,
  selectGroup,
  ungroup,
  updateElements,
  updateTemplate,
  writeGeom,
} from './actions';
import { ColorRefInput, PaintInput } from './ColorPicker';
import { Check, NumberInput, Row, Section, Seg, Select, Slider } from './controls';
import { Icon } from './Icon';

const TYPE_ICON: Record<CardElement['type'], string> = { text: 'text', shape: 'shape', image: 'image', effect: 'sparkle' };

const BLENDS: BlendMode[] = ['normal', 'multiply', 'screen', 'overlay', 'soft-light', 'hard-light', 'color-dodge', 'lighten', 'darken', 'color'];

export function TemplateInspector({ template }: { template: Template }) {
  const selected = useStore((s) => s.selectedElementIds);
  const groupId = useStore((s) => s.selectedGroupId);
  const els = template.elements.filter((e) => selected.includes(e.id));
  const group = groupId ? template.groups?.find((g) => g.id === groupId) : undefined;
  return (
    <>
      <TemplateSettings template={template} open={els.length === 0} />
      <LayersPanel template={template} />
      {group && <GroupInspector key={group.id} group={group} template={template} />}
      {!group && els.length === 1 && <ElementInspector key={els[0].id} el={els[0]} template={template} />}
      {!group && els.length > 1 && <MultiInspector els={els} />}
    </>
  );
}

function TemplateSettings({ template, open }: { template: Template; open: boolean }) {
  const project = useStore((s) => s.project);
  const showToast = useStore((s) => s.showToast);
  const fields = templateFields(template);
  const used = project.cards.filter((c) => c.templateId === template.id).length;
  return (
    <Section
      key={`ts-${open}`}
      title="Template"
      defaultOpen={open}
      actions={
        <>
          <button className="btn ghost sm icon" title="Duplicate template" onClick={() => addTemplate(template.kind, template)}>
            <Icon name="copy" size={14} />
          </button>
          <button
            className="btn ghost sm icon danger"
            title="Delete template"
            onClick={() => {
              if (!confirm(`Delete template “${template.name}”?`)) return;
              const err = deleteTemplate(template.id);
              if (err) showToast(err, 'error');
            }}
          >
            <Icon name="trash" size={14} />
          </button>
        </>
      }
    >
      <Row label="Name">
        <input className="input" value={template.name} onChange={(e) => updateTemplate(template.id, (t) => void (t.name = e.target.value), `tname-${template.id}`)} />
      </Row>
      <Row label="Kind">
        <Seg
          value={template.kind}
          onChange={(k) => updateTemplate(template.id, (t) => void (t.kind = k))}
          options={[
            { value: 'front', label: 'Card front' },
            { value: 'back', label: 'Card back' },
          ]}
        />
      </Row>
      <Row label="Palette">
        <Select
          value={template.paletteId}
          onChange={(v) => updateTemplate(template.id, (t) => void (t.paletteId = v))}
          options={project.palettes.map((p) => ({ value: p.id, label: p.name }))}
        />
      </Row>
      <div className="help">
        Used by {used} card{used === 1 ? '' : 's'}. Fields:{' '}
        {fields.length ? fields.map((f) => <code key={f.key} style={{ marginRight: 4 }}>{f.key}</code>) : 'none yet'}
      </div>
      <DataFieldsEditor template={template} />
    </Section>
  );
}

/** Fields cards fill in that aren't drawn directly; use them in placeholders like [[attack*{attack}]]. */
function DataFieldsEditor({ template }: { template: Template }) {
  const list = template.dataFields ?? [];
  const set = (fn: (l: DataField[]) => DataField[], merge?: string) =>
    updateTemplate(template.id, (t) => void (t.dataFields = fn(structuredClone(t.dataFields ?? []) as DataField[])), merge);
  return (
    <>
      <div className="group-label" style={{ margin: '8px 0 2px' }}>
        Data fields
      </div>
      <div className="help">
        Values each card fills in (stats, counts…) that you use inside text, e.g. <code>[[attack*{'{attack}'}]]</code> repeats the attack icon that many times. They
        become Table and CSV columns too.
      </div>
      {list.map((f, i) => (
        <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 56px 26px', gap: 5 }}>
          <input
            className="input"
            placeholder="key"
            value={f.key}
            onChange={(e) => set((l) => ((l[i].key = e.target.value.replace(/[^\w-]/g, '')), l), `df-k-${i}`)}
          />
          <input className="input" placeholder="Label" value={f.label} onChange={(e) => set((l) => ((l[i].label = e.target.value), l), `df-l-${i}`)} />
          <input className="input" placeholder="default" value={f.default} onChange={(e) => set((l) => ((l[i].default = e.target.value), l), `df-d-${i}`)} />
          <button className="btn ghost sm icon danger" title="Remove" onClick={() => set((l) => l.filter((_, j) => j !== i))}>
            <Icon name="x" size={13} />
          </button>
        </div>
      ))}
      <button
        className="btn sm"
        style={{ alignSelf: 'flex-start' }}
        onClick={() =>
          set((l) => {
            let k = 'stat';
            let n = 1;
            while (l.some((f) => f.key === `${k}${n}`)) n++;
            return [...l, { key: `${k}${n}`, label: `Stat ${n}`, default: '0' }];
          })
        }
      >
        <Icon name="plus" size={13} /> Add data field
      </button>
    </>
  );
}

function GroupInspector({ group, template }: { group: ElementGroup; template: Template }) {
  const showToast = useStore((s) => s.showToast);
  const members = template.elements.filter((e) => e.group === group.id);
  const setG = (fn: (g: ElementGroup) => void, merge?: string) =>
    updateTemplate(
      template.id,
      (t) => {
        const g = t.groups?.find((x) => x.id === group.id);
        if (g) fn(g as ElementGroup);
      },
      merge ? `${merge}-${group.id}` : undefined,
    );
  const rep = group.repeat;
  const hashFields = [...new Set(members.flatMap((m) => ((m.type === 'text' || m.type === 'image') && m.field?.includes('#') ? [m.field] : [])))];
  const bounds = members.reduce(
    (b, m) => ({ y0: Math.min(b.y0, m.y), y1: Math.max(b.y1, m.y + m.h), x0: Math.min(b.x0, m.x), x1: Math.max(b.x1, m.x + m.w) }),
    { y0: Infinity, y1: -Infinity, x0: Infinity, x1: -Infinity },
  );
  return (
    <>
      <Section
        title={`Group · ${members.length} elements`}
        actions={
          <>
            <button className="btn ghost sm icon" title="Duplicate group (⌘D)" onClick={duplicateSelected}>
              <Icon name="copy" size={14} />
            </button>
            <button className="btn ghost sm" title="Ungroup (⇧⌘G)" onClick={() => ungroup(group.id)}>
              Ungroup
            </button>
          </>
        }
      >
        <Row label="Name">
          <input className="input" value={group.name} onChange={(e) => setG((g) => void (g.name = e.target.value), 'gname')} />
        </Row>
        <AlignRow ids={members.map((m) => m.id)} />
        <div className="help">Click any member on the canvas to select the whole group. ⌘-click picks one element.</div>
      </Section>
      <Section title="Repeat" defaultOpen>
        <Check
          checked={!!rep}
          onChange={(v) =>
            setG((g) => void (g.repeat = v ? { count: 2, dx: 0, dy: Math.round(bounds.y1 - bounds.y0 + 24), requireField: hashFields.find((f) => /name/i.test(f)) ?? hashFields[0] ?? '', collapse: true } : null))
          }
          label="Repeat this group as rows"
        />
        {rep && (
          <>
            <Row label="Rows">
              <NumberInput value={rep.count} min={1} max={50} precision={0} onChange={(v) => setG((g) => void (g.repeat!.count = Math.round(v)), 'rc')} />
            </Row>
            <div className="grid2">
              <NumberInput tag="↓" title="Vertical spacing between rows" value={rep.dy} onChange={(v) => setG((g) => void (g.repeat!.dy = v), 'rdy')} />
              <NumberInput tag="→" title="Horizontal spacing between rows" value={rep.dx} onChange={(v) => setG((g) => void (g.repeat!.dx = v), 'rdx')} />
            </div>
            <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setG((g) => void (g.repeat!.dy = Math.round(bounds.y1 - bounds.y0 + 24)))}>
              Space rows by group height
            </button>
            <Row label="Skip row if empty" title="A row is left out when this field is empty. # is the row number.">
              <input
                className="input"
                placeholder="e.g. ability#Name"
                value={rep.requireField ?? ''}
                onChange={(e) => setG((g) => void (g.repeat!.requireField = e.target.value), 'rrf')}
              />
            </Row>
            <Check checked={rep.collapse} onChange={(v) => setG((g) => void (g.repeat!.collapse = v))} label="Close the gap left by skipped rows" />
            <div className="help">
              In field keys, <code>#</code> is the row number: <code>ability#Name</code> reads <code>ability1Name</code> on row 1, <code>ability2Name</code> on row 2…
              {hashFields.length ? (
                <>
                  {' '}
                  Row fields: {hashFields.map((f) => <code key={f} style={{ marginRight: 4 }}>{f}</code>)}
                </>
              ) : null}
            </div>
            {!hashFields.length && (
              <button
                className="btn sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => {
                  const n = numberGroupFields(group.id);
                  showToast(n ? `Numbered ${n} field${n === 1 ? '' : 's'} (1 → #). Existing card values still show on row 1.` : 'No field keys with a 1 in them to number.', n ? 'info' : 'error');
                }}
              >
                Number the field keys (ability1Name → ability#Name)
              </button>
            )}
          </>
        )}
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Layers
// ---------------------------------------------------------------------------

function LayersPanel({ template }: { template: Template }) {
  const selected = useStore((s) => s.selectedElementIds);
  const selectElements = useStore((s) => s.selectElements);
  const rarities = useStore((s) => s.project.rarities);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const groupId = useStore((s) => s.selectedGroupId);
  const list = [...template.elements].map((el, i) => ({ el, i })).reverse();
  const groups = new Map((template.groups ?? []).map((g) => [g.id, g]));
  const headed = new Set<string>();

  return (
    <Section
      title={`Layers (${template.elements.length})`}
      actions={
        <>
          {selected.length >= 1 && !groupId && (
            <button className="btn ghost sm" title="Group (⌘G)" onClick={groupSelected}>
              Group
            </button>
          )}
          {selected.length === 1 && (
            <>
              <button className="btn ghost sm icon" title="Bring forward" onClick={() => reorderElement(selected[0], 'up')}>
                <Icon name="up" size={14} />
              </button>
              <button className="btn ghost sm icon" title="Send backward" onClick={() => reorderElement(selected[0], 'down')}>
                <Icon name="down" size={14} />
              </button>
            </>
          )}
        </>
      }
    >
      <div className="layers">
        {list.map(({ el, i }) => {
          const on = selected.includes(el.id);
          const field = 'field' in el ? el.field : undefined;
          const g = el.group ? groups.get(el.group) : undefined;
          const header = g && !headed.has(g.id) ? (headed.add(g.id), g) : null;
          return (
            <div key={el.id} style={{ display: 'contents' }}>
            {header && (
              <div className={`layer group-row${groupId === header.id ? ' on' : ''}`} onClick={() => selectGroup(header.id)} onDoubleClick={() => setRenaming(`g:${header.id}`)}>
                <span className="ty">
                  <Icon name="layers" size={14} />
                </span>
                {renaming === `g:${header.id}` ? (
                  <input
                    className="input"
                    style={{ height: 22 }}
                    autoFocus
                    defaultValue={header.name}
                    onBlur={(e) => {
                      const name = e.target.value || header.name;
                      updateTemplate(template.id, (t) => {
                        const gg = t.groups?.find((x) => x.id === header.id);
                        if (gg) gg.name = name;
                      });
                      setRenaming(null);
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  />
                ) : (
                  <span className="nm" style={{ fontWeight: 600 }}>
                    {header.name}
                  </span>
                )}
                {header.repeat && <span className="fld">×{header.repeat.count}</span>}
              </div>
            )}
            <div
              className={`layer${on ? ' on' : ''}${overIdx === i && dragId ? ' dragover' : ''}`}
              style={g ? { marginLeft: 14 } : undefined}
              draggable={renaming !== el.id}
              onDragStart={() => setDragId(el.id)}
              onDragOver={(e) => {
                e.preventDefault();
                setOverIdx(i);
              }}
              onDragEnd={() => {
                setDragId(null);
                setOverIdx(null);
              }}
              onDrop={() => {
                if (dragId && dragId !== el.id) reorderElement(dragId, i + 1);
                setDragId(null);
                setOverIdx(null);
              }}
              onClick={(e) => {
                if (e.shiftKey) selectElements(on ? selected.filter((x) => x !== el.id) : [...selected, el.id]);
                else selectElements([el.id]);
              }}
              onDoubleClick={() => setRenaming(el.id)}
            >
              <span className="ty">
                <Icon name={TYPE_ICON[el.type]} size={14} />
              </span>
              {renaming === el.id ? (
                <input
                  className="input"
                  style={{ height: 22 }}
                  autoFocus
                  defaultValue={el.name}
                  onBlur={(e) => {
                    updateElements([el.id], (x) => void (x.name = e.target.value || x.name));
                    setRenaming(null);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                />
              ) : (
                <span className={`nm${el.hidden ? ' dim' : ''}`}>{el.name}</span>
              )}
              {field && <span className="fld">{field}</span>}
              {el.foil === 'foil' && (
                <span className="foil" title={el.foilFor?.length ? `Foil for ${el.foilFor.map((id) => rarities.find((r) => r.id === id)?.name).join(', ')}` : 'Foil'}>
                  ✦
                </span>
              )}
              {el.showFor && el.showFor.length > 0 && (
                <span title={`Only: ${el.showFor.map((id) => rarities.find((r) => r.id === id)?.name).join(', ')}`} style={{ display: 'flex', gap: 2 }}>
                  {el.showFor.slice(0, 3).map((id) => (
                    <span key={id} className="dot" style={{ width: 6, height: 6, background: rarities.find((r) => r.id === id)?.color }} />
                  ))}
                </span>
              )}
              <button
                className={`ib${el.locked ? ' on' : ''}`}
                title={el.locked ? 'Unlock' : 'Lock'}
                onClick={(e) => {
                  e.stopPropagation();
                  updateElements([el.id], (x) => void (x.locked = !x.locked));
                }}
              >
                <Icon name={el.locked ? 'lock' : 'unlock'} />
              </button>
              <button
                className="ib"
                title={el.hidden ? 'Show' : 'Hide'}
                onClick={(e) => {
                  e.stopPropagation();
                  updateElements([el.id], (x) => void (x.hidden = !x.hidden));
                }}
              >
                <Icon name={el.hidden ? 'eyeOff' : 'eye'} />
              </button>
            </div>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Element inspector
// ---------------------------------------------------------------------------

function useEl<T extends CardElement>(el: T) {
  return (fn: (d: Draft<T>) => void, merge?: string) => updateElements([el.id], fn as (d: Draft<CardElement>) => void, merge ? `${merge}-${el.id}` : undefined);
}

function AlignRow({ ids }: { ids: string[] }) {
  const project = useStore((s) => s.project);
  const mode = useStore((s) => s.previewMode);
  const template = project.templates.find((t) => t.elements.some((e) => e.id === ids[0]));
  if (!template) return null;
  const d = projectDims(project);
  const els = template.elements.filter((e) => ids.includes(e.id));
  const boxes = els.map((e) => geomOf(e, mode));
  const bounds =
    els.length > 1
      ? {
          x0: Math.min(...boxes.map((b) => b.x)),
          y0: Math.min(...boxes.map((b) => b.y)),
          x1: Math.max(...boxes.map((b) => b.x + b.w)),
          y1: Math.max(...boxes.map((b) => b.y + b.h)),
        }
      : { x0: 0, y0: 0, x1: d.W, y1: d.H };
  const align = (kind: 'l' | 'c' | 'r' | 't' | 'm' | 'b') =>
    updateElements(ids, (el) => {
      const g = geomOf(el as CardElement, mode);
      const p: Partial<typeof g> = {};
      if (kind === 'l') p.x = bounds.x0;
      if (kind === 'c') p.x = Math.round((bounds.x0 + bounds.x1) / 2 - g.w / 2);
      if (kind === 'r') p.x = bounds.x1 - g.w;
      if (kind === 't') p.y = bounds.y0;
      if (kind === 'm') p.y = Math.round((bounds.y0 + bounds.y1) / 2 - g.h / 2);
      if (kind === 'b') p.y = bounds.y1 - g.h;
      writeGeom(el, p, mode);
    });
  const B = ({ k, label, title }: { k: 'l' | 'c' | 'r' | 't' | 'm' | 'b'; label: string; title: string }) => (
    <button className="btn sm" style={{ flex: 1, padding: 0 }} title={title} onClick={() => align(k)}>
      {label}
    </button>
  );
  return (
    <Row label={els.length > 1 ? 'Align' : 'Align to card'}>
      <B k="l" label="⇤" title="Align left" />
      <B k="c" label="↔" title="Centre horizontally" />
      <B k="r" label="⇥" title="Align right" />
      <B k="t" label="⤒" title="Align top" />
      <B k="m" label="↕" title="Centre vertically" />
      <B k="b" label="⤓" title="Align bottom" />
    </Row>
  );
}

function MultiInspector({ els }: { els: CardElement[] }) {
  return (
    <Section title={`${els.length} elements selected`}>
      <AlignRow ids={els.map((e) => e.id)} />
      <div style={{ display: 'flex', gap: 6 }}>
        <button className="btn sm" onClick={duplicateSelected}>
          <Icon name="copy" size={13} /> Duplicate
        </button>
        <button className="btn sm danger" onClick={deleteSelected}>
          <Icon name="trash" size={13} /> Delete
        </button>
      </div>
    </Section>
  );
}

function ElementInspector({ el, template }: { el: CardElement; template: Template }) {
  const mode = useStore((s) => s.previewMode);
  const project = useStore((s) => s.project);
  const set = useEl(el);
  const g = geomOf(el, mode);
  const pixel = mode === 'pixel';
  const setGeom = (patch: Partial<typeof g>) => updateElements([el.id], (d) => writeGeom(d, patch, mode), `geom-${el.id}`);
  const fields = templateFields(template).filter((f) => f.key !== ('field' in el ? el.field : undefined));

  return (
    <>
      <Section
        title={el.type === 'effect' ? 'Flare / effect' : el.type.charAt(0).toUpperCase() + el.type.slice(1)}
        actions={
          <>
            <button className="btn ghost sm icon" title="Duplicate (⌘D)" onClick={duplicateSelected}>
              <Icon name="copy" size={14} />
            </button>
            <button className="btn ghost sm icon danger" title="Delete (⌫)" onClick={deleteSelected}>
              <Icon name="trash" size={14} />
            </button>
          </>
        }
      >
        <Row label="Name">
          <input className="input" value={el.name} onChange={(e) => set((d) => void (d.name = e.target.value), 'name')} />
        </Row>
        {pixel && (
          <div className="help" style={{ background: '#f2a93b14', padding: '6px 8px', borderRadius: 6 }}>
            <b>Pixel mode:</b> position, size and font changes here only affect the pixel-art version.
            {el.pixel && Object.keys(el.pixel).length > 0 && (
              <button className="btn sm" style={{ marginTop: 6 }} onClick={() => set((d) => void delete d.pixel)}>
                Reset pixel tweaks
              </button>
            )}
          </div>
        )}
        <div className="grid2">
          <NumberInput tag="X" value={g.x} onChange={(v) => setGeom({ x: v })} />
          <NumberInput tag="Y" value={g.y} onChange={(v) => setGeom({ y: v })} />
          <NumberInput tag="W" value={g.w} min={1} onChange={(v) => setGeom({ w: v })} />
          <NumberInput tag="H" value={g.h} min={1} onChange={(v) => setGeom({ h: v })} />
          <NumberInput tag="↻" value={el.rotation} step={1} onChange={(v) => set((d) => void (d.rotation = v), 'rot')} title="Rotation (degrees)" />
          <NumberInput tag="α" value={Math.round(el.opacity * 100)} min={0} max={100} precision={0} onChange={(v) => set((d) => void (d.opacity = v / 100), 'op')} title="Opacity %" />
        </div>
        <AlignRow ids={[el.id]} />
        <Row label="Blend">
          <Select value={el.blend ?? 'normal'} onChange={(v) => set((d) => void (d.blend = v))} options={BLENDS.map((b) => ({ value: b, label: b }))} />
        </Row>
        {pixel && (
          <Check checked={!!el.pixel?.hidden} onChange={(v) => set((d) => void (d.pixel = { ...(d.pixel ?? {}), hidden: v }))} label="Hide in pixel version" />
        )}
      </Section>

      {el.type === 'text' && <TextProps el={el} />}
      {el.type === 'shape' && <ShapeProps el={el} />}
      {el.type === 'image' && <ImageProps el={el} />}
      {el.type === 'effect' && <EffectProps el={el} />}
      {el.type !== 'effect' && <LayerEffects el={el} />}

      <Section title="Show when" defaultOpen={!!(el.showFor?.length || el.requireField)}>
        <div className="help">Show only for these rarities (none ticked = always):</div>
        <div className="chips">
          {project.rarities.map((r) => {
            const on = !!el.showFor?.includes(r.id);
            return (
              <button
                key={r.id}
                className={`chip${on ? ' on' : ''}`}
                onClick={() => set((d) => void (d.showFor = on ? (d.showFor ?? []).filter((x) => x !== r.id) : [...(d.showFor ?? []), r.id]))}
              >
                <span className="dot" style={{ background: r.color }} />
                {r.name}
              </button>
            );
          })}
        </div>
        <RequireFields el={el} template={template} />
      </Section>
      <FoilSection el={el} />
    </>
  );
}

function FoilSection({ el }: { el: CardElement }) {
  const set = useEl(el);
  const rarities = useStore((s) => s.project.rarities);
  const showFoil = useStore((s) => s.showFoil);
  const def = defaultFoilRole(el);
  const label: Record<FoilRole, string> = { foil: 'Foil', block: 'Blocks foil underneath', ignore: 'Ignored' };
  return (
    <Section title="Foil / spot UV" defaultOpen={el.foil === 'foil'}>
      <Row label="Foil role">
        <Select<string>
          value={el.foil ?? ''}
          onChange={(v) => set((d) => void (d.foil = (v || undefined) as FoilRole | undefined))}
          options={[
            { value: '', label: `${label[def]} (default)` },
            { value: 'foil', label: 'Foil' },
            ...(def !== 'block' ? [{ value: 'block', label: label.block }] : []),
            ...(def !== 'ignore' ? [{ value: 'ignore', label: label.ignore }] : []),
          ]}
        />
      </Row>
      {el.foil === 'foil' && (
        <>
          <div className="help">Foil only for these rarities (none ticked = every rarity):</div>
          <div className="chips">
            {rarities.map((r) => {
              const on = !!el.foilFor?.includes(r.id);
              return (
                <button
                  key={r.id}
                  className={`chip${on ? ' on' : ''}`}
                  onClick={() => set((d) => void (d.foilFor = on ? (d.foilFor ?? []).filter((x) => x !== r.id) : [...(d.foilFor ?? []), r.id]))}
                >
                  <span className="dot" style={{ background: r.color }} />
                  {r.name}
                </button>
              );
            })}
          </div>
        </>
      )}
      <div className="help">
        Foil areas export as a separate mask image. Elements above a foil element block it unless set to <i>Ignored</i>.{' '}
        {!showFoil && (
          <a href="#" style={{ color: 'var(--accent-2)' }} onClick={(e) => (e.preventDefault(), useStore.getState().setUI({ showFoil: true }))}>
            Show foil on canvas
          </a>
        )}
      </div>
    </Section>
  );
}

function RequireFields({ el, template }: { el: CardElement; template: Template }) {
  const set = useEl(el);
  const current = (el.requireField ?? '').split(',').map((k) => k.trim()).filter(Boolean);
  // offer the template's keys as written (with # for repeated rows), not the per-row expansions
  const keys = [
    ...new Set([
      ...template.elements.flatMap((e) => ((e.type === 'text' || e.type === 'image') && e.field ? [e.field] : [])),
      ...(template.dataFields ?? []).map((f) => f.key),
      ...current,
    ]),
  ];
  const toggle = (k: string) => {
    const next = current.includes(k) ? current.filter((x) => x !== k) : [...current, k];
    set((d) => void (d.requireField = next.length ? next.join(', ') : undefined));
  };
  return (
    <>
      <div className="help">Hide when any of these fields is empty (e.g. stat badges on spells):</div>
      <div className="chips">
        {keys.map((k) => (
          <button key={k} className={`chip${current.includes(k) ? ' on' : ''}`} onClick={() => toggle(k)} style={{ height: 22, fontSize: 11 }}>
            {k}
          </button>
        ))}
      </div>
    </>
  );
}

function FieldToggle({ el, base, noun }: { el: TextElement | ImageElement; base: string; noun: string }) {
  const set = useEl(el);
  const [key, setKey] = useState(el.field ?? '');
  useEffect(() => setKey(el.field ?? ''), [el.field]);
  return (
    <>
      <Check
        checked={!!el.field}
        onChange={(v) => set((d) => void (d.field = v ? el.field || base : undefined))}
        label={<span>Each card sets its own {noun}</span>}
      />
      {el.field && (
        <Row label="Field key" title="Cards store their value under this key. Elements sharing a key show the same value.">
          <input
            className="input"
            value={key}
            onChange={(e) => setKey(e.target.value.replace(/[^\w-]/g, ''))}
            onBlur={() => {
              if (!key || key === el.field) return setKey(el.field ?? '');
              const old = el.field!;
              useStore.getState().update((p) => {
                for (const t of p.templates) for (const e of t.elements) if (e.id === el.id && (e.type === 'text' || e.type === 'image')) e.field = key;
                // carry card values over to the new key
                for (const c of p.cards) {
                  if (old in c.fields && !(key in c.fields)) c.fields[key] = c.fields[old];
                  if (old in c.images && !(key in c.images)) c.images[key] = c.images[old];
                }
              });
            }}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
        </Row>
      )}
    </>
  );
}

function TextProps({ el }: { el: TextElement }) {
  const set = useEl(el);
  const project = useStore((s) => s.project);
  const mode = useStore((s) => s.previewMode);
  const focusedField = useStore((s) => s.focusedField);
  const families = allFontFamilies(project.fonts);
  const fontOptions = families.map((f) => ({
    value: f.family,
    label: f.family,
    group: { display: 'Display', body: 'Body', pixel: 'Pixel', custom: 'Your fonts' }[f.category],
  }));

  useEffect(() => {
    if (focusedField === `el:${el.id}`) document.getElementById(`eltext-${el.id}`)?.focus();
  }, [focusedField, el.id]);

  return (
    <>
      <Section title="Text">
        <FieldToggle el={el} base="field" noun="text" />
        <span className="help">{el.field ? 'Default text (used when a card leaves the field blank):' : 'Text:'}</span>
        <textarea id={`eltext-${el.id}`} className="textarea" rows={el.multiline ? 4 : 2} value={el.text} onChange={(e) => set((d) => void (d.text = e.target.value), 'text')} />
        {el.richText && (
          <>
            <div className="help">
              Inline icons: <code>[[name]]</code>, repeated with <code>[[name*3]]</code> or <code>[[name*{'{field}'}]]</code>. Size, gap and offset are multiples of the font
              size:
            </div>
            <div className="grid4" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
              <NumberInput tag="Sz" title="Icon size" value={el.iconSize ?? 0.95} min={0.1} step={0.05} onChange={(v) => set((d) => void (d.iconSize = v), 'isz')} />
              <NumberInput tag="Gap" title="Gap after each icon" value={el.iconGap ?? 0.1} min={0} step={0.05} onChange={(v) => set((d) => void (d.iconGap = v), 'igap')} />
              <NumberInput tag="↕" title="Vertical offset" value={el.iconShift ?? 0} step={0.05} onChange={(v) => set((d) => void (d.iconShift = v), 'ishift')} />
            </div>
          </>
        )}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Check checked={el.multiline} onChange={(v) => set((d) => void (d.multiline = v))} label="Wrap lines" />
          <Check checked={el.richText} onChange={(v) => set((d) => void (d.richText = v))} label="Rich text" title="**bold**, *italic*, [[icon]]" />
          <Check checked={el.uppercase} onChange={(v) => set((d) => void (d.uppercase = v))} label="ALL CAPS" />
        </div>
      </Section>
      <Section title="Font">
        <Row label="Family">
          <Select value={el.fontFamily} onChange={(v) => set((d) => void (d.fontFamily = v))} options={fontOptions} />
        </Row>
        <Row label="Weight">
          <Select
            value={String(el.fontWeight)}
            onChange={(v) => set((d) => void (d.fontWeight = Number(v)))}
            options={[
              { value: '400', label: 'Regular' },
              { value: '700', label: 'Bold' },
              { value: '900', label: 'Black' },
            ]}
          />
          <button className={`btn sm icon${el.italic ? ' active' : ''}`} title="Italic" onClick={() => set((d) => void (d.italic = !d.italic))} style={{ fontStyle: 'italic', fontFamily: 'serif' }}>
            I
          </button>
        </Row>
        <div className="grid2">
          <NumberInput tag="Sz" title="Font size" value={el.fontSize} min={1} onChange={(v) => set((d) => void (d.fontSize = v), 'fs')} />
          <NumberInput tag="Min" title="Smallest size when auto-shrinking" value={el.minFontSize} min={1} onChange={(v) => set((d) => void (d.minFontSize = v), 'mfs')} />
          <NumberInput tag="LH" title="Line height" value={el.lineHeight} step={0.05} min={0.5} onChange={(v) => set((d) => void (d.lineHeight = v), 'lh')} />
          <NumberInput tag="LS" title="Letter spacing" value={el.letterSpacing} step={0.5} onChange={(v) => set((d) => void (d.letterSpacing = v), 'ls')} />
        </div>
        <Check checked={el.autoShrink} onChange={(v) => set((d) => void (d.autoShrink = v))} label="Shrink text to fit the box" />
        <Row label="Align">
          <Seg
            value={el.align}
            onChange={(v) => set((d) => void (d.align = v))}
            options={[
              { value: 'left', label: 'Left' },
              { value: 'center', label: 'Centre' },
              { value: 'right', label: 'Right' },
            ]}
          />
        </Row>
        <Row label="Vertical">
          <Seg
            value={el.vAlign}
            onChange={(v) => set((d) => void (d.vAlign = v))}
            options={[
              { value: 'top', label: 'Top' },
              { value: 'middle', label: 'Middle' },
              { value: 'bottom', label: 'Bottom' },
            ]}
          />
        </Row>
        <Row label="Colour">
          <ColorRefInput value={el.color} onChange={(c) => set((d) => void (d.color = c))} />
        </Row>
        <Row label="Outline">
          <ColorRefInput value={el.outlineColor} onChange={(c) => set((d) => void (d.outlineColor = c))} />
          <div style={{ width: 70 }}>
            <NumberInput tag="W" value={el.outlineWidth} min={0} step={0.5} onChange={(v) => set((d) => void (d.outlineWidth = v), 'ow')} />
          </div>
        </Row>
      </Section>
      {mode === 'pixel' && (
        <Section title="Pixel font">
          <Row label="Font">
            <Select
              value={el.pixel?.fontFamily ?? ''}
              onChange={(v) => set((d) => void (d.pixel = { ...(d.pixel ?? {}), fontFamily: v || undefined }))}
              options={[{ value: '', label: `Project default (${project.pixel.useFont ? project.pixel.font : 'same as design'})` }, ...fontOptions]}
            />
          </Row>
          <Row label="Size (px)">
            <NumberInput
              value={el.pixel?.fontSize ?? 0}
              min={0}
              precision={0}
              onChange={(v) => set((d) => void (d.pixel = { ...(d.pixel ?? {}), fontSize: v > 0 ? v : undefined }), 'pfs')}
              title="0 = automatic"
            />
          </Row>
          <div className="help">Size 0 = automatic (scaled from the design and snapped to the font’s pixel grid).</div>
        </Section>
      )}
    </>
  );
}

function PathEditor({ value, onChange }: { value: string; onChange: (d: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const ok = !text.trim() || isValidPath(text);
  return (
    <>
      <textarea
        className="textarea"
        rows={3}
        spellCheck={false}
        style={{ fontFamily: 'ui-monospace, monospace', fontSize: 11 }}
        placeholder="Paste SVG path data, e.g. M0,0 L100,0 L50,80 Z"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (isValidPath(e.target.value)) onChange(e.target.value);
        }}
      />
      {!ok && <div className="help" style={{ color: 'var(--danger)' }}>That path doesn’t parse yet.</div>}
      <button
        className="btn sm"
        style={{ alignSelf: 'flex-start' }}
        onClick={async () => {
          const [f] = await pickFiles('.svg,image/svg+xml', false);
          if (!f) return;
          const d = pathFromSvgFile(await f.text());
          if (d) onChange(d);
          else useStore.getState().showToast('No shapes found in that SVG.', 'error');
        }}
      >
        <Icon name="upload" size={13} /> Load shape from SVG…
      </button>
      <div className="help">The shape is stretched to fit the element box, and takes palette fills, strokes and effects like any other shape.</div>
    </>
  );
}

/** One radius for all corners, or one per corner. */
function CornerRadius({ radius, radii, onRadius, onRadii }: { radius: number; radii?: number[] | null; onRadius: (v: number) => void; onRadii: (v: number[] | null) => void }) {
  const each = !!radii && radii.length === 4;
  return (
    <>
      <Row label="Corner radius">
        {each ? (
          <span className="help" style={{ flex: 1 }}>
            Per corner
          </span>
        ) : (
          <NumberInput value={radius} min={0} onChange={onRadius} />
        )}
        <button className={`btn sm${each ? ' active' : ''}`} title="Set each corner separately" onClick={() => onRadii(each ? null : [radius, radius, radius, radius])}>
          Each
        </button>
      </Row>
      {each && (
        <div className="grid4">
          {['↖', '↗', '↘', '↙'].map((tag, i) => (
            <NumberInput key={i} tag={tag} title={['Top left', 'Top right', 'Bottom right', 'Bottom left'][i]} value={radii![i]} min={0} onChange={(v) => onRadii(radii!.map((r, j) => (j === i ? v : r)))} />
          ))}
        </div>
      )}
    </>
  );
}

const CAPS: { value: LineCap; label: string }[] = [
  { value: 'none', label: 'Flat' },
  { value: 'round', label: 'Round' },
  { value: 'dot', label: 'Dot' },
  { value: 'diamond', label: 'Diamond' },
  { value: 'arrow', label: 'Arrow' },
  { value: 'bar', label: 'Bar' },
];
const ORNAMENTS: { value: LineOrnament; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'diamond', label: 'Diamond' },
  { value: 'dot', label: 'Dot' },
  { value: 'ring', label: 'Ring' },
  { value: 'star', label: 'Sparkle' },
];

function LineProps({ el }: { el: ShapeElement }) {
  const set = useEl(el);
  const ln = el.line ?? DEFAULT_LINE;
  const setL = (patch: Partial<typeof ln>, merge?: string) => set((d) => void (d.line = { ...(d.line ?? DEFAULT_LINE), ...patch }), merge);
  return (
    <>
      <div className="help">The line runs along the box’s longer side. It uses the stroke colour, and stroke width sets its thickness.</div>
      <div className="grid2">
        <Select<LineCap> value={ln.startCap} onChange={(v) => setL({ startCap: v })} options={CAPS.map((c) => ({ ...c, label: `Start: ${c.label}` }))} />
        <Select<LineCap> value={ln.endCap} onChange={(v) => setL({ endCap: v })} options={CAPS.map((c) => ({ ...c, label: `End: ${c.label}` }))} />
      </div>
      <Row label="Cap size">
        <Slider value={ln.capSize} min={1} max={8} step={0.5} onChange={(v) => setL({ capSize: v }, 'lcs')} format={(v) => `${v}×`} />
      </Row>
      <Row label="Ornament">
        <Select<LineOrnament> value={ln.ornament} onChange={(v) => setL({ ornament: v })} options={ORNAMENTS} />
      </Row>
      {ln.ornament !== 'none' && (
        <div className="grid2">
          <NumberInput tag="Sz" title="Ornament size" value={ln.ornamentSize} min={0} onChange={(v) => setL({ ornamentSize: v }, 'los')} />
          <NumberInput tag="Gap" title="Space either side of the ornament" value={ln.gap} min={0} onChange={(v) => setL({ gap: v }, 'lgap')} />
        </div>
      )}
    </>
  );
}

function ShapeProps({ el }: { el: ShapeElement }) {
  const set = useEl(el);
  const radiusLabel = el.shape === 'rect' ? null : shapeRadiusLabel(el.shape);
  return (
    <Section title="Shape">
      <Row label="Shape">
        <Select value={el.shape} onChange={(v) => set((d) => void (d.shape = v))} options={SHAPE_KINDS.map((s) => ({ value: s.id, label: s.label }))} />
      </Row>
      {el.shape === 'path' && <PathEditor value={el.path ?? ''} onChange={(d) => set((x) => void (x.path = d), 'path')} />}
      {el.shape === 'line' && <LineProps el={el} />}
      {el.shape === 'rect' && (
        <CornerRadius
          radius={el.radius}
          radii={el.radii}
          onRadius={(v) => set((d) => void (d.radius = v), 'rad')}
          onRadii={(v) => set((d) => void (d.radii = v), 'radii')}
        />
      )}
      {el.shape === 'star' && (
        <div className="grid2">
          <NumberInput tag="Pts" title="Number of points" value={el.points ?? 5} min={3} max={32} precision={0} onChange={(v) => set((d) => void (d.points = Math.round(v)), 'pts')} />
          <NumberInput tag="In" title="Inner radius (0–1). Low values make sharp sparkles." value={el.innerRatio ?? 0.45} min={0.05} max={0.95} step={0.05} onChange={(v) => set((d) => void (d.innerRatio = v), 'inr')} />
        </div>
      )}
      {el.shape === 'star' && <Check checked={!!el.starCurved} onChange={(v) => set((d) => void (d.starCurved = v))} label="Curved sides (✦ sparkle)" />}
      {radiusLabel && (
        <Row label={radiusLabel} title="0 = automatic">
          <NumberInput value={el.radius} min={0} onChange={(v) => set((d) => void (d.radius = v), 'rad')} />
        </Row>
      )}
      {el.shape !== 'line' && (
        <Row label="Fill">
          <PaintInput value={el.fill} onChange={(p) => set((d) => void (d.fill = p as never))} />
        </Row>
      )}
      <Row label={el.shape === 'line' ? 'Line colour' : 'Stroke'}>
        <PaintInput value={el.stroke} onChange={(p) => set((d) => void (d.stroke = p as never))} />
      </Row>
      {el.stroke.kind !== 'none' && (
        <Row label={el.shape === 'line' ? 'Thickness' : 'Stroke width'}>
          <NumberInput value={el.strokeWidth} min={0} step={0.5} onChange={(v) => set((d) => void (d.strokeWidth = v), 'sw')} />
        </Row>
      )}
    </Section>
  );
}

function ImageProps({ el }: { el: ImageElement }) {
  const set = useEl(el);
  const project = useStore((s) => s.project);
  const radiusLabel = el.mask === 'rect' ? null : shapeRadiusLabel(el.mask);
  const rc = el.recolor ?? null;
  return (
    <>
      <Section title="Image">
        <FieldToggle el={el} base="art" noun="image" />
        <Row label={el.field ? 'Default' : 'Image'}>
          <Select value={el.assetId ?? ''} onChange={(v) => set((d) => void (d.assetId = v || null))} options={[{ value: '', label: '— Placeholder —' }, ...project.assets.map((a) => ({ value: a.id, label: a.name }))]} />
        </Row>
        <Row label="Fit">
          <Seg
            value={el.fit}
            onChange={(v) => set((d) => void (d.fit = v))}
            options={[
              { value: 'cover', label: 'Fill' },
              { value: 'contain', label: 'Fit' },
              { value: 'stretch', label: 'Stretch' },
            ]}
          />
        </Row>
        <Row label="Mask">
          <Select value={el.mask} onChange={(v) => set((d) => void (d.mask = v))} options={SHAPE_KINDS.map((s) => ({ value: s.id, label: s.label }))} />
        </Row>
        {el.mask === 'path' && <PathEditor value={el.maskPath ?? ''} onChange={(d) => set((x) => void (x.maskPath = d), 'mpath')} />}
        {el.mask === 'rect' && (
          <CornerRadius
            radius={el.radius}
            radii={el.radii}
            onRadius={(v) => set((d) => void (d.radius = v), 'rad')}
            onRadii={(v) => set((d) => void (d.radii = v), 'radii')}
          />
        )}
        {radiusLabel && (
          <Row label={radiusLabel}>
            <NumberInput value={el.radius} min={0} onChange={(v) => set((d) => void (d.radius = v), 'rad')} />
          </Row>
        )}
        <Row label="Border">
          <PaintInput value={el.stroke} onChange={(p) => set((d) => void (d.stroke = p as never))} />
        </Row>
        {el.stroke.kind !== 'none' && (
          <Row label="Border width">
            <NumberInput value={el.strokeWidth} min={0} step={0.5} onChange={(v) => set((d) => void (d.strokeWidth = v), 'sw')} />
          </Row>
        )}
        <Row label="Placeholder">
          <ColorRefInput value={el.placeholder} onChange={(c) => set((d) => void (d.placeholder = c))} />
        </Row>
        <Check checked={el.pixelated} onChange={(v) => set((d) => void (d.pixelated = v))} label="Source is pixel art (no smoothing)" />
      </Section>
      <Section title="Recolour" defaultOpen={!!rc && rc.mode !== 'none'}>
        <div className="help">Turn one grey or gold frame into any palette or rarity colour. Works best on greyscale art.</div>
        <Row label="Mode">
          <Select<RecolorMode>
            value={rc?.mode ?? 'none'}
            onChange={(m) => set((d) => void (d.recolor = m === 'none' ? null : { ...(d.recolor ?? DEFAULT_RECOLOR), mode: m }))}
            options={[
              { value: 'none', label: 'Original colours' },
              { value: 'colorize', label: 'Colourise (keep shading)' },
              { value: 'gradient', label: 'Gradient map (3 colours)' },
              { value: 'solid', label: 'Solid silhouette' },
            ]}
          />
        </Row>
        {rc && rc.mode !== 'none' && (
          <>
            {rc.mode === 'gradient' && (
              <Row label="Shadows">
                <ColorRefInput value={rc.dark} onChange={(c) => set((d) => void (d.recolor = { ...d.recolor!, dark: c }))} />
              </Row>
            )}
            <Row label={rc.mode === 'gradient' ? 'Midtones' : 'Colour'}>
              <ColorRefInput value={rc.color} onChange={(c) => set((d) => void (d.recolor = { ...d.recolor!, color: c }))} />
            </Row>
            {rc.mode === 'gradient' && (
              <Row label="Highlights">
                <ColorRefInput value={rc.light} onChange={(c) => set((d) => void (d.recolor = { ...d.recolor!, light: c }))} />
              </Row>
            )}
            <Row label="Amount">
              <Slider value={rc.amount} onChange={(v) => set((d) => void (d.recolor = { ...d.recolor!, amount: v }), 'rca')} format={(v) => `${Math.round(v * 100)}%`} />
            </Row>
            {rc.mode === 'gradient' && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {METALS.map((m) => (
                  <button key={m.name} className="btn sm" onClick={() => set((d) => void (d.recolor = { ...d.recolor!, dark: m.dark, color: m.mid, light: m.light }))}>
                    <span className="dot" style={{ background: `linear-gradient(135deg, ${m.light}, ${m.mid.startsWith('#') ? m.mid : '#888'}, ${m.dark})` }} />
                    {m.name}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </Section>
    </>
  );
}

const METALS = [
  { name: 'Gold', dark: '#3a2606', mid: '#c9962e', light: '#fff1b8' },
  { name: 'Silver', dark: '#22262c', mid: '#9aa3ad', light: '#f4f7fa' },
  { name: 'Bronze', dark: '#2c1407', mid: '#a5622c', light: '#ffd3a1' },
  { name: 'Rarity', dark: '#120c04', mid: '@rarity', light: '@rarity2' },
];

function LayerEffects({ el }: { el: ShapeElement | TextElement | ImageElement }) {
  const set = useEl(el);
  const on = !!(el.shadow || el.glow || el.innerShadow || el.bevel);
  const N = (props: { tag: string; title: string; value: number; min?: number; max?: number; step?: number; onChange: (v: number) => void }) => (
    <NumberInput tag={props.tag} title={props.title} value={props.value} min={props.min} max={props.max} step={props.step} onChange={props.onChange} />
  );
  return (
    <Section title="Layer effects" defaultOpen={on}>
      <Check
        checked={!!el.shadow}
        onChange={(v) => set((d) => void (d.shadow = v ? { color: '#00000088', blur: 10, dx: 0, dy: 4 } : null))}
        label="Drop shadow"
      />
      {el.shadow && (
        <>
          <ColorRefInput value={el.shadow.color} onChange={(c) => set((d) => void (d.shadow = { ...d.shadow!, color: c }))} />
          <div className="grid4" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
            <N tag="B" title="Blur" value={el.shadow.blur} min={0} onChange={(v) => set((d) => void (d.shadow = { ...d.shadow!, blur: v }), 'dsb')} />
            <N tag="X" title="Offset X" value={el.shadow.dx} onChange={(v) => set((d) => void (d.shadow = { ...d.shadow!, dx: v }), 'dsx')} />
            <N tag="Y" title="Offset Y" value={el.shadow.dy} onChange={(v) => set((d) => void (d.shadow = { ...d.shadow!, dy: v }), 'dsy')} />
          </div>
        </>
      )}
      <Check checked={!!el.glow} onChange={(v) => set((d) => void (d.glow = v ? { ...DEFAULT_GLOW } : null))} label="Outer glow" />
      {el.glow && (
        <>
          <ColorRefInput value={el.glow.color} onChange={(c) => set((d) => void (d.glow = { ...d.glow!, color: c }))} />
          <div className="grid2">
            <N tag="B" title="Blur" value={el.glow.blur} min={0} onChange={(v) => set((d) => void (d.glow = { ...d.glow!, blur: v }), 'gb')} />
            <N tag="Sp" title="Spread" value={el.glow.spread} min={0} onChange={(v) => set((d) => void (d.glow = { ...d.glow!, spread: v }), 'gs')} />
          </div>
        </>
      )}
      <Check checked={!!el.innerShadow} onChange={(v) => set((d) => void (d.innerShadow = v ? { ...DEFAULT_INNER } : null))} label="Inner shadow" />
      {el.innerShadow && (
        <>
          <ColorRefInput value={el.innerShadow.color} onChange={(c) => set((d) => void (d.innerShadow = { ...d.innerShadow!, color: c }))} />
          <div className="grid4" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
            <N tag="B" title="Blur" value={el.innerShadow.blur} min={0} onChange={(v) => set((d) => void (d.innerShadow = { ...d.innerShadow!, blur: v }), 'isb')} />
            <N tag="X" title="Offset X" value={el.innerShadow.dx} onChange={(v) => set((d) => void (d.innerShadow = { ...d.innerShadow!, dx: v }), 'isx')} />
            <N tag="Y" title="Offset Y" value={el.innerShadow.dy} onChange={(v) => set((d) => void (d.innerShadow = { ...d.innerShadow!, dy: v }), 'isy')} />
          </div>
        </>
      )}
      <Check checked={!!el.bevel} onChange={(v) => set((d) => void (d.bevel = v ? { ...DEFAULT_BEVEL } : null))} label="Bevel & emboss" />
      {el.bevel && (
        <>
          <div className="grid2">
            <N tag="Sz" title="Size (softness of the edge)" value={el.bevel.size} min={0.5} onChange={(v) => set((d) => void (d.bevel = { ...d.bevel!, size: v }), 'bvs')} />
            <N tag="D" title="Depth (negative = pressed in)" value={el.bevel.depth} step={0.5} onChange={(v) => set((d) => void (d.bevel = { ...d.bevel!, depth: v }), 'bvd')} />
          </div>
          <Row label="Light angle">
            <Slider value={el.bevel.angle} min={0} max={360} step={5} onChange={(v) => set((d) => void (d.bevel = { ...d.bevel!, angle: v }), 'bva')} format={(v) => `${v}°`} />
          </Row>
          <Row label="Strength">
            <Slider value={el.bevel.strength} onChange={(v) => set((d) => void (d.bevel = { ...d.bevel!, strength: v }), 'bvst')} />
          </Row>
          <Row label="Metal shine">
            <Slider value={el.bevel.shine} onChange={(v) => set((d) => void (d.bevel = { ...d.bevel!, shine: v }), 'bvsh')} />
          </Row>
          <Row label="Highlight">
            <ColorRefInput value={el.bevel.highlight} onChange={(c) => set((d) => void (d.bevel = { ...d.bevel!, highlight: c }))} />
          </Row>
          <Row label="Shade">
            <ColorRefInput value={el.bevel.shade} onChange={(c) => set((d) => void (d.bevel = { ...d.bevel!, shade: c }))} />
          </Row>
          <div className="help">Tip: depth −3 with a dark highlight makes an embossed stamp, like a logo pressed into a card back.</div>
        </>
      )}
    </Section>
  );
}

function EffectProps({ el }: { el: EffectElement }) {
  const set = useEl(el);
  const k = el.effect;
  const uses = {
    color2: k === 'sparkles' || k === 'bokeh',
    color: k !== 'foil' && k !== 'grain',
    count: k === 'sparkles' || k === 'rays' || k === 'bokeh' || k === 'foil' || k === 'halftone',
    size: k === 'sparkles' || k === 'bokeh' || k === 'grain' || k === 'halftone',
    angle: k === 'rays' || k === 'shine' || k === 'foil' || k === 'halftone',
    seed: k === 'sparkles' || k === 'bokeh' || k === 'grain',
  };
  const countLabel = k === 'foil' ? 'Bands' : k === 'rays' ? 'Rays' : k === 'halftone' ? 'Fade %' : 'Count';
  const sizeLabel = k === 'grain' ? 'Grain size' : k === 'halftone' ? 'Dot spacing' : 'Size';
  return (
    <Section title="Effect">
      <Row label="Kind">
        <Select value={el.effect} onChange={(v) => set((d) => void (d.effect = v))} options={EFFECT_KINDS.map((e) => ({ value: e.id, label: e.label }))} />
      </Row>
      {uses.color && (
        <Row label="Colour">
          <ColorRefInput value={el.color} onChange={(c) => set((d) => void (d.color = c))} />
        </Row>
      )}
      {uses.color2 && (
        <Row label="Colour 2">
          <ColorRefInput value={el.color2} onChange={(c) => set((d) => void (d.color2 = c))} />
        </Row>
      )}
      <Row label={k === 'halftone' ? 'Dot size' : 'Intensity'}>
        <Slider value={el.intensity} onChange={(v) => set((d) => void (d.intensity = v), 'int')} />
      </Row>
      {uses.count && (
        <Row label={countLabel}>
          <Slider
            value={el.count}
            min={k === 'halftone' ? 0 : 1}
            max={k === 'rays' ? 48 : k === 'halftone' ? 100 : 60}
            step={1}
            onChange={(v) => set((d) => void (d.count = v), 'cnt')}
          />
        </Row>
      )}
      {uses.size && (
        <Row label={sizeLabel}>
          <Slider value={el.size} min={k === 'grain' ? 0.2 : 4} max={k === 'grain' ? 6 : 120} step={k === 'grain' ? 0.1 : 1} onChange={(v) => set((d) => void (d.size = v), 'sz')} />
        </Row>
      )}
      {k === 'grain' && (
        <Row label="Contrast">
          <Slider value={el.contrast ?? 1} min={1} max={5} step={0.1} onChange={(v) => set((d) => void (d.contrast = v), 'gct')} format={(v) => `${v.toFixed(1)}×`} />
        </Row>
      )}
      {uses.angle && (
        <Row label={k === 'halftone' ? 'Fade toward' : 'Angle'}>
          <Slider value={el.angle} min={-180} max={180} step={1} onChange={(v) => set((d) => void (d.angle = v), 'ang')} format={(v) => `${v}°`} />
        </Row>
      )}
      <Row label="Clip to">
        <Select<string>
          value={el.mask ?? ''}
          onChange={(v) => set((d) => void (d.mask = (v || null) as EffectElement['mask']))}
          options={[{ value: '', label: k === 'halftone' ? 'Box' : 'Nothing' }, ...SHAPE_KINDS.filter((s) => s.id !== 'path').map((s) => ({ value: s.id, label: s.label }))]}
        />
      </Row>
      {el.mask && shapeRadiusLabel(el.mask) && (
        <Row label={shapeRadiusLabel(el.mask)!}>
          <NumberInput value={el.radius ?? 0} min={0} onChange={(v) => set((d) => void (d.radius = v), 'erad')} />
        </Row>
      )}
      {uses.seed && (
        <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => set((d) => void (d.seed = Math.floor(Math.random() * 100000)))}>
          <Icon name="sparkle" size={13} /> Shuffle
        </button>
      )}
    </Section>
  );
}
