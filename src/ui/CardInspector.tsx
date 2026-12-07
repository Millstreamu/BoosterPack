import { useEffect } from 'react';
import type { Card, ImageFill, Template } from '../model/types';
import { cardTitle, templateFields, type FieldDef } from '../render/resolve';
import { cardHasFoil } from '../render/foil';
import { isBackCard, useStore } from '../store/store';
import { pickFiles } from '../store/persistence';
import { deleteCard, duplicateCard, importImageFiles, updateCard } from './actions';
import { Check, NumberInput, Row, Section, Select, Slider } from './controls';
import { Icon } from './Icon';

export function CardInspector({ card, template }: { card: Card; template: Template }) {
  const project = useStore((s) => s.project);
  const focusedField = useStore((s) => s.focusedField);
  const setUI = useStore((s) => s.setUI);
  const showFoil = useStore((s) => s.showFoil);
  const fields = templateFields(template);
  const isBack = isBackCard(project, card);

  useEffect(() => {
    if (!focusedField) return;
    const el = document.getElementById(`field-${focusedField}`);
    if (el && document.activeElement !== el) {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.focus({ preventScroll: true });
    }
  }, [focusedField]);

  const set = (fn: (c: Card) => void, merge?: string) => updateCard(card.id, fn as never, merge);

  const backs = project.cards.filter((c) => isBackCard(project, c));
  const sameKind = project.templates.filter((t) => t.kind === template.kind);

  return (
    <>
      <Section
        title={isBack ? 'Card back' : 'Card'}
        actions={
          <>
            <button className="btn ghost sm icon" title="Duplicate card (⌘D)" onClick={() => duplicateCard(card.id)}>
              <Icon name="copy" size={14} />
            </button>
            <button
              className="btn ghost sm icon danger"
              title="Delete card"
              onClick={() => {
                if (confirm(`Delete “${cardTitle(project, card)}”?`)) deleteCard(card.id);
              }}
            >
              <Icon name="trash" size={14} />
            </button>
          </>
        }
      >
        <Row label="Template">
          <Select
            value={card.templateId}
            onChange={(v) => set((c) => void (c.templateId = v))}
            options={sameKind.map((t) => ({ value: t.id, label: t.name }))}
          />
          <button className="btn sm" title="Edit this card’s template" onClick={() => setUI({ editMode: 'template', selectedTemplateId: template.id, selectedElementIds: [] })}>
            <Icon name="design" size={13} /> Edit
          </button>
        </Row>
        {!isBack && (
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <span className="lbl" style={{ paddingTop: 4 }}>
              Rarity
            </span>
            <div className="ctl chips">
              {project.rarities.map((r) => (
                <button key={r.id} className={`chip${card.rarityId === r.id ? ' on' : ''}`} onClick={() => set((c) => void (c.rarityId = r.id))}>
                  <span className="dot" style={{ background: `linear-gradient(135deg, ${r.color2}, ${r.color})` }} />
                  {r.name}
                </button>
              ))}
              <button className={`chip${!card.rarityId ? ' on' : ''}`} onClick={() => set((c) => void (c.rarityId = null))}>
                None
              </button>
            </div>
          </div>
        )}
        <Row label="Palette">
          <Select
            value={card.paletteId ?? ''}
            onChange={(v) => set((c) => void (c.paletteId = v || null))}
            options={[
              { value: '', label: `Template default (${project.palettes.find((p) => p.id === template.paletteId)?.name ?? '—'})` },
              ...project.palettes.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
        </Row>
        {!isBack && (
          <>
            <Row label="Print copies" title="How many of this card go into print exports">
              <NumberInput value={card.copies} min={0} max={999} precision={0} onChange={(v) => set((c) => void (c.copies = Math.round(v)))} />
            </Row>
            <Row label="Back">
              <Select
                value={card.backId ?? ''}
                onChange={(v) => set((c) => void (c.backId = v || null))}
                options={[
                  { value: '', label: 'Project default' },
                  { value: 'none', label: 'No back' },
                  ...backs.map((b) => ({ value: b.id, label: cardTitle(project, b) })),
                ]}
              />
            </Row>
          </>
        )}
        <Row label="Foil" title="Which parts of this card get foil or spot UV in print, and a shader mask in digital exports">
          <Select
            value={card.foil ?? 'template'}
            onChange={(v) => set((c) => void (c.foil = v === 'template' ? undefined : v))}
            options={[
              { value: 'template', label: cardHasFoil(project, { ...card, foil: 'template' }) ? 'From template' : 'From template (none for this rarity)' },
              { value: 'none', label: 'No foil' },
              { value: 'full', label: 'Whole card' },
            ]}
          />
          <button
            className={`btn sm icon${showFoil ? ' active' : ''}`}
            title="Show foil areas on the canvas"
            onClick={() => setUI({ showFoil: !showFoil })}
          >
            <Icon name="sparkle" size={14} />
          </button>
        </Row>
        {isBack && (
          <Check
            checked={project.defaultBackId === card.id}
            onChange={(v) => useStore.getState().update((p) => void (p.defaultBackId = v ? card.id : null))}
            label="Default back for all cards"
          />
        )}
      </Section>

      <Section title="Content">
        {fields.length === 0 && (
          <div className="help">
            This template has no card fields yet. Switch to <b>Template</b> mode and add a <i>Text field</i> or <i>Art field</i>, or tick “Each card sets
            its own…” on an element.
          </div>
        )}
        {fields.map((f) => (f.kind === 'text' ? <TextField key={f.key} f={f} card={card} /> : <ArtField key={f.key} f={f} card={card} template={template} />))}
        {fields.some((f) => f.rich) && (
          <div className="help">
            Rules text: <code>**bold**</code> <code>*italic*</code> <code>[[icon]]</code> (any image name from Assets),{' '}
            <code>[#e04040]red words[/]</code> or <code>[$accent]palette colour[/]</code>. Placeholders: <code>{'{rarity}'}</code>{' '}
            <code>{'{number:2}'}</code> (→ 01) <code>{'{total}'}</code> <code>{'{set}'}</code> or any field key.
          </div>
        )}
      </Section>

      <Section title="Notes" defaultOpen={!!card.notes}>
        <textarea
          className="textarea"
          placeholder="Design notes (not printed)"
          value={card.notes ?? ''}
          onChange={(e) => set((c) => void (c.notes = e.target.value), `notes-${card.id}`)}
        />
      </Section>
    </>
  );
}

function TextField({ f, card }: { f: FieldDef; card: Card }) {
  const focused = useStore((s) => s.focusedField === f.key);
  const setUI = useStore((s) => s.setUI);
  const value = card.fields[f.key] ?? f.defaultText;
  const onChange = (v: string) => updateCard(card.id, (c) => void (c.fields[f.key] = v), `field-${card.id}-${f.key}`);
  const common = {
    id: `field-${f.key}`,
    value,
    onFocus: () => setUI({ focusedField: f.key }),
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ fontSize: 12, color: focused ? 'var(--accent-2)' : 'var(--muted)', display: 'flex', justifyContent: 'space-between' }}>
        {f.label}
        <span style={{ color: 'var(--faint)', fontSize: 10.5 }}>{f.key}</span>
      </span>
      {f.multiline ? (
        <textarea className={`textarea${focused ? ' field-focus' : ''}`} rows={4} {...common} />
      ) : (
        <input className={`input${focused ? ' field-focus' : ''}`} {...common} />
      )}
    </div>
  );
}

function ArtField({ f, card, template }: { f: FieldDef; card: Card; template: Template }) {
  const project = useStore((s) => s.project);
  const focused = useStore((s) => s.focusedField === f.key);
  const el = template.elements.find((e) => e.type === 'image' && e.field === f.key);
  const fill: ImageFill = card.images[f.key] ?? { assetId: null, zoom: 1, offsetX: 0, offsetY: 0 };
  const asset = project.assets.find((a) => a.id === (fill.assetId ?? (el && el.type === 'image' ? el.assetId : null)));
  const setFill = (patch: Partial<ImageFill>, merge?: string) =>
    updateCard(card.id, (c) => void (c.images[f.key] = { ...fill, ...patch }), merge);

  return (
    <div id={`field-${f.key}`} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 8, margin: '0 -8px', borderRadius: 8, background: focused ? '#f2a93b10' : undefined }}>
      <span style={{ fontSize: 12, color: focused ? 'var(--accent-2)' : 'var(--muted)', display: 'flex', justifyContent: 'space-between' }}>
        {f.label}
        <span style={{ color: 'var(--faint)', fontSize: 10.5 }}>{f.key}</span>
      </span>
      <div className="art-pick">
        <div className="prev" style={{ backgroundImage: asset ? `url("${asset.dataUrl}")` : undefined }} />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
          <Select
            value={fill.assetId ?? ''}
            onChange={(v) => setFill({ assetId: v || null, zoom: 1, offsetX: 0, offsetY: 0 })}
            options={[{ value: '', label: '— Template default —' }, ...project.assets.map((a) => ({ value: a.id, label: a.name }))]}
          />
          <button
            className="btn sm"
            onClick={async () => {
              const files = await pickFiles('image/*', false);
              const [a] = await importImageFiles(files);
              if (a) setFill({ assetId: a.id, zoom: 1, offsetX: 0, offsetY: 0 });
            }}
          >
            <Icon name="upload" size={13} /> Upload image…
          </button>
        </div>
      </div>
      {asset && (
        <>
          <Row label="Zoom">
            <Slider value={fill.zoom} min={0.5} max={4} step={0.01} onChange={(v) => setFill({ zoom: v }, `zoom-${card.id}`)} format={(v) => `${Math.round(v * 100)}%`} />
          </Row>
          <Row label="Pan X">
            <Slider value={fill.offsetX} min={-1} max={1} step={0.01} onChange={(v) => setFill({ offsetX: v }, `px-${card.id}`)} />
          </Row>
          <Row label="Pan Y">
            <Slider value={fill.offsetY} min={-1} max={1} step={0.01} onChange={(v) => setFill({ offsetY: v }, `py-${card.id}`)} />
          </Row>
          <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setFill({ zoom: 1, offsetX: 0, offsetY: 0 })}>
            Reset framing
          </button>
        </>
      )}
    </div>
  );
}
