import type { Draft } from 'immer';
import { useState } from 'react';
import { cardsToCsv, csvToCards } from '../export/csv';
import type { Card } from '../model/types';
import { slugify } from '../model/util';
import { templateFields } from '../render/resolve';
import { useStore } from '../store/store';
import { downloadBlob, pickFile } from '../store/persistence';
import { addCard, deleteCard, duplicateCard, updateCard } from './actions';
import { CardThumb } from './CardThumb';
import { Select } from './controls';
import { Icon } from './Icon';

export function TableView() {
  const project = useStore((s) => s.project);
  const selectedCardId = useStore((s) => s.selectedCardId);
  const selectedTemplateId = useStore((s) => s.selectedTemplateId);
  const setUI = useStore((s) => s.setUI);
  const selectCard = useStore((s) => s.selectCard);
  const showToast = useStore((s) => s.showToast);
  const [templateId, setTemplateId] = useState(
    project.templates.find((t) => t.id === selectedTemplateId)?.id ?? project.templates.find((t) => t.kind === 'front')?.id ?? project.templates[0].id,
  );
  const template = project.templates.find((t) => t.id === templateId) ?? project.templates[0];
  const fields = templateFields(template);
  const cards = project.cards.filter((c) => c.templateId === template.id);

  const importCsv = async () => {
    const file = await pickFile('.csv,.tsv,text/csv,text/plain');
    if (!file) return;
    const res = csvToCards(project, template, await file.text());
    if (!res.created.length && !res.updated.length) return showToast(res.warnings[0] ?? 'Nothing to import', 'error');
    useStore.getState().update((p) => {
      for (const u of res.updated) {
        const i = p.cards.findIndex((c) => c.id === u.id);
        if (i >= 0) p.cards[i] = u as Draft<Card>;
      }
      p.cards.push(...(res.created as Draft<Card>[]));
    });
    showToast(
      `Imported ${res.created.length} new, updated ${res.updated.length}.${res.warnings.length ? ` ${res.warnings.slice(0, 2).join(' · ')}` : ''}`,
      res.warnings.length ? 'error' : 'info',
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div className="table-bar">
        <span className="help">Template</span>
        <Select value={template.id} onChange={setTemplateId} options={project.templates.map((t) => ({ value: t.id, label: `${t.name}${t.kind === 'back' ? ' (back)' : ''}` }))} style={{ width: 200 }} />
        <button className="btn sm primary" onClick={() => addCard(template.id)}>
          <Icon name="plus" size={13} /> Add card
        </button>
        <span style={{ flex: 1 }} />
        <button className="btn sm" onClick={importCsv} title="Columns are matched to field keys; include an id column to update existing cards">
          <Icon name="upload" size={13} /> Import CSV
        </button>
        <button
          className="btn sm"
          onClick={() => downloadBlob(new Blob([cardsToCsv(project, template)], { type: 'text/csv' }), `${slugify(project.name)}-${slugify(template.name)}.csv`)}
        >
          <Icon name="download" size={13} /> Export CSV
        </button>
      </div>
      <div className="table-wrap">
        <table className="cards">
          <thead>
            <tr>
              <th style={{ width: 60 }} />
              {fields.map((f) => (
                <th key={f.key}>{f.label}</th>
              ))}
              {template.kind === 'front' && <th>Rarity</th>}
              <th>Palette</th>
              {template.kind === 'front' && <th>Copies</th>}
              <th />
            </tr>
          </thead>
          <tbody>
            {cards.map((c) => (
              <tr key={c.id} className={c.id === selectedCardId ? 'on' : ''} onClick={() => selectCard(c.id)}>
                <td>
                  <div style={{ width: 52, cursor: 'pointer' }} title="Open in editor" onDoubleClick={() => setUI({ view: 'design', editMode: 'card' })}>
                    <CardThumb project={project} card={c} template={template} />
                  </div>
                </td>
                {fields.map((f) => (
                  <td key={f.key}>
                    {f.kind === 'text' ? (
                      f.multiline ? (
                        <textarea
                          className="input"
                          value={c.fields[f.key] ?? f.defaultText}
                          onChange={(e) => updateCard(c.id, (d) => void (d.fields[f.key] = e.target.value), `t-${c.id}-${f.key}`)}
                        />
                      ) : (
                        <input
                          className="input"
                          style={{ width: f.key === 'name' ? 200 : f.defaultText.length < 4 ? 64 : 160 }}
                          value={c.fields[f.key] ?? f.defaultText}
                          onChange={(e) => updateCard(c.id, (d) => void (d.fields[f.key] = e.target.value), `t-${c.id}-${f.key}`)}
                        />
                      )
                    ) : (
                      <select
                        className="select"
                        style={{ width: 170 }}
                        value={c.images[f.key]?.assetId ?? ''}
                        onChange={(e) =>
                          updateCard(c.id, (d) => void (d.images[f.key] = { assetId: e.target.value || null, zoom: 1, offsetX: 0, offsetY: 0 }))
                        }
                      >
                        <option value="">— default —</option>
                        {project.assets.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                ))}
                {template.kind === 'front' && (
                  <td>
                    <select className="select" style={{ width: 120 }} value={c.rarityId ?? ''} onChange={(e) => updateCard(c.id, (d) => void (d.rarityId = e.target.value || null))}>
                      <option value="">None</option>
                      {project.rarities.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </td>
                )}
                <td>
                  <select className="select" style={{ width: 120 }} value={c.paletteId ?? ''} onChange={(e) => updateCard(c.id, (d) => void (d.paletteId = e.target.value || null))}>
                    <option value="">Default</option>
                    {project.palettes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </td>
                {template.kind === 'front' && (
                  <td>
                    <input
                      className="input"
                      style={{ width: 56 }}
                      type="number"
                      min={0}
                      value={c.copies}
                      onChange={(e) => updateCard(c.id, (d) => void (d.copies = Math.max(0, parseInt(e.target.value, 10) || 0)), `cp-${c.id}`)}
                    />
                  </td>
                )}
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="btn ghost sm icon" title="Open in editor" onClick={() => (selectCard(c.id), setUI({ view: 'design', editMode: 'card' }))}>
                    <Icon name="design" size={13} />
                  </button>
                  <button className="btn ghost sm icon" title="Duplicate" onClick={() => duplicateCard(c.id)}>
                    <Icon name="copy" size={13} />
                  </button>
                  <button className="btn ghost sm icon danger" title="Delete" onClick={() => confirm('Delete this card?') && deleteCard(c.id)}>
                    <Icon name="trash" size={13} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {cards.length === 0 && <div className="empty">No cards use this template yet.</div>}
      </div>
    </div>
  );
}
