import { useState } from 'react';
import { mergeProjects } from '../model/merge';
import { loadProjectFonts } from '../render/fonts';
import { clearMeasureCache } from '../render/textLayout';
import { readProjectFile } from '../store/persistence';
import { useStore } from '../store/store';
import { CardThumb } from './CardThumb';
import { Check } from './controls';
import { Icon } from './Icon';

export async function startImport() {
  const s = useStore.getState();
  try {
    const res = await readProjectFile();
    if (res) s.setUI({ importSource: res });
  } catch (e) {
    s.showToast(`Could not open: ${(e as Error).message}`, 'error');
  }
}

export function ImportDialog() {
  const src = useStore((s) => s.importSource)!;
  const setUI = useStore((s) => s.setUI);
  const sp = src.project;
  const [picked, setPicked] = useState<string[]>(sp.templates.map((t) => t.id));
  const [withCards, setWithCards] = useState(true);
  const close = () => setUI({ importSource: null });
  const cardCount = sp.cards.filter((c) => picked.includes(c.templateId)).length;

  const run = async () => {
    const s = useStore.getState();
    const res = mergeProjects(s.project, sp, { templateIds: picked, includeCards: withCards });
    await loadProjectFonts(res.project.fonts);
    clearMeasureCache();
    s.update((d) => void Object.assign(d, res.project));
    s.setUI({
      importSource: null,
      selectedCardId: res.firstCardId ?? s.selectedCardId,
      selectedTemplateId: res.firstTemplateId ?? s.selectedTemplateId,
      editMode: res.firstCardId ? 'card' : 'template',
      selectedElementIds: [],
      leftTab: res.firstCardId ? 'cards' : 'templates',
    });
    s.showToast(res.summary.join(' '));
  };

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal" style={{ width: 640 }}>
        <div className="modal-head">
          <Icon name="upload" />
          <h2>Import from “{src.name}”</h2>
          <button className="btn ghost icon" onClick={close}>
            <Icon name="x" />
          </button>
        </div>
        <div className="modal-body" style={{ flexDirection: 'column', gap: 10 }}>
          <div className="help">
            Pick templates to copy into <b>{useStore.getState().project.name}</b>. Their palettes, images, fonts and rarities come along; anything you already have is
            reused. Your current project isn’t changed otherwise, and you can undo the import.
          </div>
          <div className="card-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
            {sp.templates.map((t) => {
              const on = picked.includes(t.id);
              const sample = sp.cards.find((c) => c.templateId === t.id) ?? null;
              const n = sp.cards.filter((c) => c.templateId === t.id).length;
              return (
                <div key={t.id} className={`card-tile${on ? ' on' : ''}`} onClick={() => setPicked(on ? picked.filter((x) => x !== t.id) : [...picked, t.id])}>
                  <CardThumb project={sp} card={sample} template={t} />
                  {t.kind === 'back' && <span className="badge">BACK</span>}
                  <div className="title">
                    <input type="checkbox" readOnly checked={on} style={{ accentColor: 'var(--accent)' }} /> {t.name}
                  </div>
                  <div className="meta">
                    <span>
                      {n} card{n === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          <Check checked={withCards} onChange={setWithCards} label={`Also import their cards (${cardCount})`} />
        </div>
        <div className="modal-foot">
          <span className="help" style={{ flex: 1 }}>
            {picked.length} template{picked.length === 1 ? '' : 's'} selected
          </span>
          <button className="btn" onClick={close}>
            Cancel
          </button>
          <button className="btn primary" disabled={!picked.length} onClick={run}>
            <Icon name="download" size={14} /> Import
          </button>
        </div>
      </div>
    </div>
  );
}
