import { useState } from 'react';
import { DEFAULT_PIXEL_PALETTE } from '../model/defaults';
import type { FontAsset, Palette, QuantizeMode } from '../model/types';
import { SIZE_PRESETS, readFileAsDataUrl, uid } from '../model/util';
import { parseHex } from '../render/colors';
import { BUILTIN_FONTS, loadProjectFonts } from '../render/fonts';
import { clearMeasureCache } from '../render/textLayout';
import { getPreviewCard, useStore } from '../store/store';
import { pickFiles } from '../store/persistence';
import { updateCard } from './actions';
import { Check, NumberInput, Row, Section, Select, Slider } from './controls';
import { Icon } from './Icon';

// ---------------------------------------------------------------------------
// Palettes
// ---------------------------------------------------------------------------

function HexInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <>
      <input type="color" value={value.slice(0, 7)} onChange={(e) => onChange(e.target.value)} />
      <input
        className="input"
        style={{ width: 84, fontFamily: 'ui-monospace, monospace', fontSize: 12 }}
        value={text ?? value}
        onChange={(e) => {
          setText(e.target.value);
          if (parseHex(e.target.value)) onChange(e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`);
        }}
        onBlur={() => setText(null)}
      />
    </>
  );
}

export function PalettesPanel() {
  const s = useStore();
  const project = s.project;
  const card = getPreviewCard(s);
  const [open, setOpen] = useState<string | null>(project.palettes[0]?.id ?? null);
  const [newSlot, setNewSlot] = useState('');

  const updatePalette = (id: string, fn: (p: Palette) => void, merge?: string) =>
    s.update((d) => {
      const p = d.palettes.find((x) => x.id === id);
      if (p) fn(p);
    }, merge);

  return (
    <>
      <div className="panel-head">
        <h3>Colour palettes</h3>
        <button
          className="btn primary sm"
          onClick={() => {
            const base = project.palettes.find((p) => p.id === open) ?? project.palettes[0];
            const p: Palette = { id: uid('p'), name: 'New palette', colors: { ...(base?.colors ?? {}) } };
            s.update((d) => void d.palettes.push(p));
            setOpen(p.id);
          }}
        >
          <Icon name="plus" size={14} /> New
        </button>
      </div>
      <div className="panel-scroll">
        <div className="help" style={{ marginBottom: 10 }}>
          Templates use colour <b>slots</b> (Frame, Primary…). Each card can pick a palette, so one template can come in many colourways.
        </div>
        {project.palettes.map((p) => (
          <div key={p.id} style={{ background: 'var(--panel-2)', borderRadius: 9, marginBottom: 8, border: `1px solid ${open === p.id ? 'var(--border-strong)' : 'transparent'}` }}>
            <div className="list-item" onClick={() => setOpen(open === p.id ? null : p.id)}>
              <div style={{ display: 'flex', borderRadius: 4, overflow: 'hidden', boxShadow: '0 0 0 1px #0006' }}>
                {project.paletteSlots.map((sl) => (
                  <span key={sl.key} style={{ width: 14, height: 22, background: p.colors[sl.key] ?? '#f0f' }} />
                ))}
              </div>
              <span className="grow" style={{ fontWeight: 600 }}>
                {p.name}
              </span>
              <span className="sub">{project.cards.filter((c) => c.paletteId === p.id).length || ''}</span>
            </div>
            {open === p.id && (
              <div style={{ padding: '4px 10px 10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <input className="input" value={p.name} onChange={(e) => updatePalette(p.id, (x) => void (x.name = e.target.value), `pn-${p.id}`)} />
                {project.paletteSlots.map((sl) => (
                  <div key={sl.key} className="row">
                    <span className="lbl" style={{ width: 92 }}>
                      {sl.label}
                    </span>
                    <div className="ctl">
                      <HexInput value={p.colors[sl.key] ?? '#ff00ff'} onChange={(v) => updatePalette(p.id, (x) => void (x.colors[sl.key] = v), `pc-${p.id}-${sl.key}`)} />
                    </div>
                  </div>
                ))}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                  {card && (
                    <button className="btn sm" onClick={() => updateCard(card.id, (c) => void (c.paletteId = p.id))}>
                      Apply to current card
                    </button>
                  )}
                  <button
                    className="btn sm icon"
                    title="Duplicate palette"
                    onClick={() => {
                      const np: Palette = { id: uid('p'), name: `${p.name} copy`, colors: { ...p.colors } };
                      s.update((d) => void d.palettes.push(np));
                      setOpen(np.id);
                    }}
                  >
                    <Icon name="copy" size={13} />
                  </button>
                  <button
                    className="btn sm icon danger"
                    title="Delete palette"
                    disabled={project.palettes.length <= 1}
                    onClick={() => {
                      if (!confirm(`Delete palette “${p.name}”? Cards using it fall back to their template’s palette.`)) return;
                      s.update((d) => {
                        d.palettes = d.palettes.filter((x) => x.id !== p.id);
                        for (const c of d.cards) if (c.paletteId === p.id) c.paletteId = null;
                        for (const t of d.templates) if (t.paletteId === p.id) t.paletteId = d.palettes[0].id;
                      });
                    }}
                  >
                    <Icon name="trash" size={13} />
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}

        <div className="group-label">Colour slots</div>
        <div className="help" style={{ marginBottom: 6 }}>
          Slots are shared by every palette. Rename them freely; templates refer to the slot, not its name.
        </div>
        {project.paletteSlots.map((sl, i) => (
          <div key={sl.key} className="row">
            <input
              className="input"
              value={sl.label}
              onChange={(e) => s.update((d) => void (d.paletteSlots[i].label = e.target.value), `slot-${sl.key}`)}
            />
            <code style={{ color: 'var(--faint)', fontSize: 11, width: 70, overflow: 'hidden' }}>${sl.key}</code>
            <button
              className="btn ghost sm icon danger"
              title="Remove slot"
              onClick={() => {
                if (!confirm(`Remove the “${sl.label}” slot? Elements using it will show magenta until you pick another colour.`)) return;
                s.update((d) => {
                  d.paletteSlots = d.paletteSlots.filter((x) => x.key !== sl.key);
                  for (const p of d.palettes) delete p.colors[sl.key];
                });
              }}
            >
              <Icon name="x" size={13} />
            </button>
          </div>
        ))}
        <div className="row" style={{ marginTop: 4 }}>
          <input className="input" placeholder="New slot name (e.g. Gold trim)" value={newSlot} onChange={(e) => setNewSlot(e.target.value)} />
          <button
            className="btn sm"
            disabled={!newSlot.trim()}
            onClick={() => {
              const label = newSlot.trim();
              let key = label.toLowerCase().replace(/[^a-z0-9]+(.)?/g, (_, c: string) => (c ? c.toUpperCase() : '')) || 'slot';
              while (project.paletteSlots.some((x) => x.key === key)) key += '2';
              s.update((d) => {
                d.paletteSlots.push({ key, label });
                for (const p of d.palettes) p.colors[key] = '#888888';
              });
              setNewSlot('');
            }}
          >
            Add
          </button>
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Rarities
// ---------------------------------------------------------------------------

export function RaritiesPanel() {
  const s = useStore();
  const project = s.project;
  return (
    <>
      <div className="panel-head">
        <h3>Rarities</h3>
        <button
          className="btn primary sm"
          onClick={() => s.update((d) => void d.rarities.push({ id: uid('r'), name: 'New rarity', color: '#c03a6b', color2: '#ffb0d0' }))}
        >
          <Icon name="plus" size={14} /> New
        </button>
      </div>
      <div className="panel-scroll">
        <div className="help" style={{ marginBottom: 10 }}>
          Each rarity has two colours that templates can use (<b>Rarity</b> and <b>Rarity (light)</b> in any colour picker). Elements can also be set to
          appear only for certain rarities, e.g. holo foil on Epic+.
        </div>
        {project.rarities.map((r, i) => {
          const count = project.cards.filter((c) => c.rarityId === r.id).length;
          return (
            <div key={r.id} style={{ background: 'var(--panel-2)', borderRadius: 9, padding: 10, marginBottom: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="row">
                <span className="dot" style={{ width: 18, height: 18, borderRadius: 5, background: `linear-gradient(135deg, ${r.color2}, ${r.color})` }} />
                <input className="input" value={r.name} onChange={(e) => s.update((d) => void (d.rarities[i].name = e.target.value), `rn-${r.id}`)} />
                <span className="sub" style={{ color: 'var(--muted)', fontSize: 11, whiteSpace: 'nowrap' }}>
                  {count} card{count === 1 ? '' : 's'}
                </span>
              </div>
              <div className="row">
                <span className="lbl" style={{ width: 60 }}>
                  Colours
                </span>
                <div className="ctl">
                  <input type="color" value={r.color} onChange={(e) => s.update((d) => void (d.rarities[i].color = e.target.value), `rc-${r.id}`)} />
                  <input type="color" value={r.color2} onChange={(e) => s.update((d) => void (d.rarities[i].color2 = e.target.value), `rc2-${r.id}`)} />
                  <span style={{ flex: 1 }} />
                  <button
                    className="btn ghost sm icon"
                    disabled={i === 0}
                    title="Move up"
                    onClick={() => s.update((d) => void d.rarities.splice(i - 1, 0, d.rarities.splice(i, 1)[0]))}
                  >
                    <Icon name="up" size={13} />
                  </button>
                  <button
                    className="btn ghost sm icon"
                    disabled={i === project.rarities.length - 1}
                    title="Move down"
                    onClick={() => s.update((d) => void d.rarities.splice(i + 1, 0, d.rarities.splice(i, 1)[0]))}
                  >
                    <Icon name="down" size={13} />
                  </button>
                  <button
                    className="btn ghost sm icon danger"
                    title="Delete rarity"
                    onClick={() => {
                      if (!confirm(`Delete rarity “${r.name}”?${count ? ` ${count} card(s) will have no rarity.` : ''}`)) return;
                      s.update((d) => {
                        d.rarities = d.rarities.filter((x) => x.id !== r.id);
                        for (const c of d.cards) if (c.rarityId === r.id) c.rarityId = null;
                        for (const t of d.templates) for (const e of t.elements) if (e.showFor) e.showFor = e.showFor.filter((x) => x !== r.id);
                      });
                    }}
                  >
                    <Icon name="trash" size={13} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Project settings
// ---------------------------------------------------------------------------

export function ProjectPanel() {
  const s = useStore();
  const project = s.project;
  const cs = project.cardSize;
  const px = project.pixel;
  const [scaleLayout, setScaleLayout] = useState(true);

  const setSize = (w: number, h: number, preset: string, corner?: number) => {
    const sx = w / cs.widthMm;
    const sy = h / cs.heightMm;
    s.update((d) => {
      d.cardSize = { ...d.cardSize, widthMm: w, heightMm: h, preset, cornerMm: corner ?? d.cardSize.cornerMm };
      if (scaleLayout && (sx !== 1 || sy !== 1)) {
        const k = Math.min(sx, sy);
        for (const t of d.templates)
          for (const e of t.elements) {
            e.x *= sx;
            e.w *= sx;
            e.y *= sy;
            e.h *= sy;
            if (e.pixel) e.pixel = undefined;
            if (e.type === 'text') {
              e.fontSize *= k;
              e.minFontSize *= k;
              e.outlineWidth *= k;
            }
            if (e.type === 'shape' || e.type === 'image') {
              e.radius *= k;
              e.strokeWidth *= k;
            }
            if (e.type === 'effect') e.size *= k;
          }
      }
    });
  };

  const setPixel = (patch: Partial<typeof px>, merge?: string) => s.update((d) => void Object.assign(d.pixel, patch), merge);

  return (
    <>
      <div className="panel-head">
        <h3>Project</h3>
        <button className="btn sm" onClick={() => s.setUI({ projectsOpen: true })}>
          <Icon name="folder" size={13} /> All projects
        </button>
      </div>
      <div className="panel-scroll" style={{ padding: 0 }}>
        <Section title="Card size">
          <Row label="Preset">
            <Select
              value={cs.preset}
              onChange={(v) => {
                const p = SIZE_PRESETS.find((x) => x.id === v);
                if (p) setSize(p.widthMm, p.heightMm, p.id, p.cornerMm);
                else s.update((d) => void (d.cardSize.preset = 'custom'));
              }}
              options={[...SIZE_PRESETS.map((p) => ({ value: p.id, label: p.label })), { value: 'custom', label: 'Custom' }]}
            />
          </Row>
          <div className="grid2">
            <NumberInput tag="W" title="Width (mm)" value={cs.widthMm} min={10} step={0.5} onChange={(v) => setSize(v, cs.heightMm, 'custom')} />
            <NumberInput tag="H" title="Height (mm)" value={cs.heightMm} min={10} step={0.5} onChange={(v) => setSize(cs.widthMm, v, 'custom')} />
          </div>
          <Check checked={scaleLayout} onChange={setScaleLayout} label="Scale layouts when size changes" />
          <Row label="Bleed (mm)" title="Extra artwork past the cut line. Most printers want 3 mm (≈1/8 in).">
            <NumberInput value={cs.bleedMm} min={0} step={0.5} onChange={(v) => s.update((d) => void (d.cardSize.bleedMm = v))} />
          </Row>
          <Row label="Safe (mm)" title="Keep important text this far inside the cut line.">
            <NumberInput value={cs.safeMm} min={0} step={0.5} onChange={(v) => s.update((d) => void (d.cardSize.safeMm = v))} />
          </Row>
          <Row label="Corners (mm)" title="Rounded corners for digital and pixel exports (printers round corners themselves).">
            <NumberInput value={cs.cornerMm} min={0} step={0.5} onChange={(v) => s.update((d) => void (d.cardSize.cornerMm = v))} />
          </Row>
        </Section>

        <Section title="Pixel art">
          <Row label="Width (px)" title="Native width of the pixel card. Height follows the card's shape.">
            <Select
              value={String(px.width)}
              onChange={(v) => setPixel({ width: Number(v) })}
              options={[64, 96, 128, 160, 192, 224, 256, 320, 384].map((w) => ({
                value: String(w),
                label: `${w} × ${Math.round((w * cs.heightMm) / cs.widthMm)}`,
              }))}
            />
          </Row>
          <Row label="Pixel font">
            <Select
              value={px.font}
              onChange={(v) => setPixel({ font: v })}
              options={BUILTIN_FONTS.filter((f) => f.category === 'pixel').map((f) => ({ value: f.family, label: f.family }))}
            />
          </Row>
          <Check checked={px.useFont} onChange={(v) => setPixel({ useFont: v })} label="Use the pixel font for all text" />
          <Check checked={px.snapFonts} onChange={(v) => setPixel({ snapFonts: v })} label="Snap text to the font’s pixel grid" />
          <Check checked={px.crispEdges} onChange={(v) => setPixel({ crispEdges: v })} label="Hard edges (no anti-aliasing)" />
          <Row label="Colours">
            <Select<QuantizeMode>
              value={px.quantize}
              onChange={(v) => setPixel({ quantize: v })}
              options={[
                { value: 'off', label: 'Keep all colours' },
                { value: 'card', label: 'Card palette only' },
                { value: 'custom', label: 'Custom palette' },
                { value: 'levels', label: 'Posterise (levels)' },
              ]}
            />
          </Row>
          {px.quantize === 'levels' && (
            <Row label="Levels">
              <Slider value={px.levels} min={2} max={16} step={1} onChange={(v) => setPixel({ levels: v }, 'pxl')} />
            </Row>
          )}
          {px.quantize !== 'off' && (
            <Row label="Dither">
              <Slider value={px.dither} onChange={(v) => setPixel({ dither: v }, 'pxd')} />
            </Row>
          )}
          {px.quantize === 'custom' && (
            <>
              <div className="sw-grid" style={{ gridTemplateColumns: 'repeat(8, 1fr)' }}>
                {px.customPalette.map((c, i) => (
                  <button
                    key={i}
                    title={`${c} — click to remove`}
                    style={{ background: c }}
                    onClick={() => setPixel({ customPalette: px.customPalette.filter((_, j) => j !== i) })}
                  />
                ))}
              </div>
              <div className="row">
                <AddColour onAdd={(c) => setPixel({ customPalette: [...px.customPalette, c] })} />
                <button className="btn sm" onClick={() => setPixel({ customPalette: [...DEFAULT_PIXEL_PALETTE] })}>
                  Reset
                </button>
                <button
                  className="btn sm"
                  title="Collect every colour from your palettes and rarities"
                  onClick={() => {
                    const set = new Set<string>(['#000000', '#ffffff']);
                    for (const p of project.palettes) for (const c of Object.values(p.colors)) set.add(c.slice(0, 7).toLowerCase());
                    for (const r of project.rarities) {
                      set.add(r.color);
                      set.add(r.color2);
                    }
                    setPixel({ customPalette: [...set] });
                  }}
                >
                  From project
                </button>
              </div>
            </>
          )}
        </Section>

        <FontsSection />

        <Section title="About this project" defaultOpen={false}>
          <div className="help">
            {project.cards.length} cards · {project.templates.length} templates · {project.assets.length} images. Your work autosaves in this browser. Use{' '}
            <b>Save</b> to keep a <code>.boosterpack</code> file you can back up or move to another computer.
          </div>
        </Section>
      </div>
    </>
  );
}

function AddColour({ onAdd }: { onAdd: (c: string) => void }) {
  const [c, setC] = useState('#888888');
  return (
    <>
      <input type="color" value={c} onChange={(e) => setC(e.target.value)} />
      <button className="btn sm" onClick={() => onAdd(c)}>
        Add
      </button>
    </>
  );
}

function FontsSection() {
  const s = useStore();
  const fonts = s.project.fonts;
  return (
    <Section title="Your fonts" defaultOpen={fonts.length > 0}>
      <div className="help">Upload .ttf, .otf, .woff or .woff2 files. They’re saved inside the project and embedded in SVG exports.</div>
      {fonts.map((f, i) => (
        <div key={f.id} className="row">
          <input
            className="input"
            value={f.family}
            onChange={(e) => s.update((d) => void (d.fonts[i].family = e.target.value), `font-${f.id}`)}
            onBlur={() => loadProjectFonts(s.project.fonts).then(() => clearMeasureCache())}
            style={{ fontFamily: `'${f.family}'` }}
          />
          <select className="select" style={{ width: 80 }} value={f.weight} onChange={(e) => s.update((d) => void (d.fonts[i].weight = Number(e.target.value)))}>
            <option value={400}>Regular</option>
            <option value={700}>Bold</option>
            <option value={900}>Black</option>
          </select>
          <button className="btn ghost sm icon danger" title="Remove" onClick={() => s.update((d) => void d.fonts.splice(i, 1))}>
            <Icon name="x" size={13} />
          </button>
        </div>
      ))}
      <button
        className="btn sm"
        style={{ alignSelf: 'flex-start' }}
        onClick={async () => {
          const files = await pickFiles('.ttf,.otf,.woff,.woff2,font/*');
          const added: FontAsset[] = [];
          for (const f of files) {
            const dataUrl = await readFileAsDataUrl(f);
            const base = f.name.replace(/\.[a-z0-9]+$/i, '');
            const bold = /bold|black|heavy/i.test(base);
            const family = base.replace(/[-_ ]?(regular|bold|black|heavy|italic|medium|light)$/i, '').replace(/[-_]/g, ' ');
            added.push({ id: uid('f'), family, dataUrl, weight: /black|heavy/i.test(base) ? 900 : bold ? 700 : 400, style: /italic/i.test(base) ? 'italic' : 'normal' });
          }
          if (!added.length) return;
          await loadProjectFonts(added);
          clearMeasureCache();
          s.update((d) => void d.fonts.push(...added));
          s.showToast(`Added ${added.map((a) => a.family).join(', ')}`);
        }}
      >
        <Icon name="upload" size={13} /> Upload font…
      </button>
    </Section>
  );
}
