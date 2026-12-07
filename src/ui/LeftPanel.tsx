import { useMemo, useState, useSyncExternalStore } from 'react';
import { folderWatcher } from '../store/folderWatch';
import type { Card, Template } from '../model/types';
import { cardTitle, findTemplate, templateFields } from '../render/resolve';
import { getActiveTemplate, getPreviewCard, isBackCard, useStore, type LeftTab } from '../store/store';
import { pickFiles } from '../store/persistence';
import { addCard, addGildedSample, addTemplate, assetUsage, importImageFiles, replaceAssetFromFiles, updateCard } from './actions';
import { CardThumb } from './CardThumb';
import { startImport } from './ImportDialog';
import { Menu } from './controls';
import { Icon } from './Icon';
import { PalettesPanel, ProjectPanel, RaritiesPanel } from './SettingsPanels';

const TABS: { id: LeftTab; label: string; icon: string }[] = [
  { id: 'cards', label: 'Cards', icon: 'cards' },
  { id: 'templates', label: 'Templates', icon: 'template' },
  { id: 'assets', label: 'Assets', icon: 'image' },
  { id: 'palettes', label: 'Colours', icon: 'palette' },
  { id: 'rarities', label: 'Rarity', icon: 'gem' },
  { id: 'project', label: 'Project', icon: 'settings' },
];

export function LeftPanel() {
  const tab = useStore((s) => s.leftTab);
  const setUI = useStore((s) => s.setUI);
  return (
    <div className="left">
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={`tab${tab === t.id ? ' on' : ''}`} onClick={() => setUI({ leftTab: t.id })}>
            <Icon name={t.icon} />
            {t.label}
          </button>
        ))}
      </div>
      <div className="tab-body">
        {tab === 'cards' && <CardsPanel />}
        {tab === 'templates' && <TemplatesPanel />}
        {tab === 'assets' && <AssetsPanel />}
        {tab === 'palettes' && <PalettesPanel />}
        {tab === 'rarities' && <RaritiesPanel />}
        {tab === 'project' && <ProjectPanel />}
      </div>
    </div>
  );
}

function CardTile({ card, template, on }: { card: Card; template: Template; on: boolean }) {
  const project = useStore((s) => s.project);
  const selectCard = useStore((s) => s.selectCard);
  const setUI = useStore((s) => s.setUI);
  const rarity = project.rarities.find((r) => r.id === card.rarityId);
  const back = template.kind === 'back';
  return (
    <div
      className={`card-tile${on ? ' on' : ''}`}
      onClick={() => {
        selectCard(card.id);
        setUI({ editMode: 'card' });
      }}
    >
      <CardThumb project={project} card={card} template={template} />
      {back && <span className="badge">BACK</span>}
      {back && project.defaultBackId === card.id && <span className="badge" style={{ top: 26 }}>DEFAULT</span>}
      <div className="title">
        {rarity && <span className="dot" style={{ background: rarity.color }} />}
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{cardTitle(project, card)}</span>
      </div>
      <div className="meta">
        <span>{template.name}</span>
        {!back && <span>×{card.copies}</span>}
      </div>
    </div>
  );
}

function CardsPanel() {
  const project = useStore((s) => s.project);
  const selectedCardId = useStore((s) => s.selectedCardId);
  const [q, setQ] = useState('');
  const [rarityFilter, setRarityFilter] = useState<string | null>(null);

  const { fronts, backs } = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const match = (c: Card) => {
      if (rarityFilter && c.rarityId !== rarityFilter) return false;
      if (!needle) return true;
      return [cardTitle(project, c), ...Object.values(c.fields)].some((v) => v?.toLowerCase().includes(needle));
    };
    const all = project.cards.filter(match);
    return { fronts: all.filter((c) => !isBackCard(project, c)), backs: all.filter((c) => isBackCard(project, c)) };
  }, [project, q, rarityFilter]);

  const fronts0 = project.templates.filter((t) => t.kind === 'front');
  const backs0 = project.templates.filter((t) => t.kind === 'back');

  return (
    <>
      <div className="panel-head">
        <h3>Cards ({project.cards.length})</h3>
        <Menu
          align="right"
          button={(_, toggle) => (
            <button className="btn primary sm" onClick={toggle}>
              <Icon name="plus" size={14} /> New card
            </button>
          )}
        >
          {(close) => (
            <>
              <div className="label">Card front from…</div>
              {fronts0.map((t) => (
                <button key={t.id} onClick={() => (addCard(t.id), close())}>
                  <Icon name="cards" size={14} /> {t.name}
                </button>
              ))}
              {backs0.length > 0 && <div className="label">Card back from…</div>}
              {backs0.map((t) => (
                <button key={t.id} onClick={() => (addCard(t.id), close())}>
                  <Icon name="frame" size={14} /> {t.name}
                </button>
              ))}
            </>
          )}
        </Menu>
      </div>
      <div className="panel-scroll">
        <input className="search" placeholder="Search cards…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips" style={{ marginBottom: 8 }}>
          {project.rarities.map((r) => (
            <button key={r.id} className={`chip${rarityFilter === r.id ? ' on' : ''}`} onClick={() => setRarityFilter(rarityFilter === r.id ? null : r.id)} style={{ height: 22, fontSize: 11 }}>
              <span className="dot" style={{ background: r.color, width: 7, height: 7 }} />
              {r.name}
            </button>
          ))}
        </div>
        <div className="card-grid">
          {fronts.map((c) => {
            const t = findTemplate(project, c.templateId);
            return t ? <CardTile key={c.id} card={c} template={t} on={c.id === selectedCardId} /> : null;
          })}
        </div>
        {fronts.length === 0 && <div className="empty">No cards match.</div>}
        {backs.length > 0 && (
          <>
            <div className="group-label">Card backs</div>
            <div className="card-grid">
              {backs.map((c) => {
                const t = findTemplate(project, c.templateId);
                return t ? <CardTile key={c.id} card={c} template={t} on={c.id === selectedCardId} /> : null;
              })}
            </div>
          </>
        )}
      </div>
    </>
  );
}

function TemplatesPanel() {
  const s = useStore();
  const project = s.project;
  const active = getActiveTemplate(s);
  const preview = getPreviewCard(s);
  return (
    <>
      <div className="panel-head">
        <h3>Templates</h3>
        <Menu
          align="right"
          button={(_, toggle) => (
            <button className="btn primary sm" onClick={toggle}>
              <Icon name="plus" size={14} /> New
            </button>
          )}
        >
          {(close) => (
            <>
              <button onClick={() => (addTemplate('front'), close())}>
                <Icon name="cards" size={14} /> Blank card front
              </button>
              <button onClick={() => (addTemplate('back'), close())}>
                <Icon name="frame" size={14} /> Blank card back
              </button>
              {active && (
                <button onClick={() => (addTemplate(active.kind, active), close())}>
                  <Icon name="copy" size={14} /> Duplicate “{active.name}”
                </button>
              )}
              <button onClick={() => (close(), startImport())}>
                <Icon name="upload" size={14} /> Import from project file…
              </button>
              <hr />
              <div className="label">Samples</div>
              <button onClick={() => (addGildedSample(), close())}>
                <Icon name="sparkle" size={14} /> Gilded Night (dark & gold)
              </button>
            </>
          )}
        </Menu>
      </div>
      <div className="panel-scroll">
        <div className="help" style={{ marginBottom: 10 }}>
          A template is the shared layout. Cards fill in its fields with their own text and art.
        </div>
        <div className="card-grid">
          {project.templates.map((t) => {
            const count = project.cards.filter((c) => c.templateId === t.id).length;
            const sample = preview && preview.templateId === t.id ? preview : project.cards.find((c) => c.templateId === t.id) ?? null;
            return (
              <div
                key={t.id}
                className={`card-tile${active?.id === t.id && s.editMode === 'template' ? ' on' : ''}`}
                onClick={() => s.setUI({ selectedTemplateId: t.id, editMode: 'template', selectedElementIds: [] })}
              >
                <CardThumb project={project} card={sample} template={t} />
                {t.kind === 'back' && <span className="badge">BACK</span>}
                <div className="title">{t.name}</div>
                <div className="meta">
                  <span>{templateFields(t).length} fields</span>
                  <span>
                    {count} card{count === 1 ? '' : 's'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

function AssetsPanel() {
  const s = useStore();
  const project = s.project;
  const [sel, setSel] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const asset = project.assets.find((a) => a.id === sel);
  const card = getPreviewCard(s);
  const template = getActiveTemplate(s);
  const artFields = template ? templateFields(template).filter((f) => f.kind === 'image') : [];

  const onFiles = async (files: File[]) => {
    const added = await importImageFiles(files);
    if (added.length) {
      setSel(added[added.length - 1].id);
      s.showToast(`Added ${added.length} image${added.length > 1 ? 's' : ''}`);
    }
  };

  return (
    <>
      <div className="panel-head">
        <h3>Assets ({project.assets.length})</h3>
      </div>
      <div className="panel-scroll">
        <FolderLink />
        <div
          className={`dropzone${over ? ' over' : ''}`}
          onClick={async () => onFiles(await pickFiles('image/*'))}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            onFiles([...e.dataTransfer.files]);
          }}
        >
          <Icon name="upload" size={20} />
          <div>Drop images here or click to upload</div>
          <div style={{ fontSize: 11 }}>PNG, JPG, WebP, GIF, SVG</div>
        </div>
        {asset && (
          <div style={{ background: 'var(--panel-2)', borderRadius: 9, padding: 10, marginBottom: 10, display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div
              title="Drop an image here to replace this one"
              style={{ height: 120, background: `#0d0f13 url("${asset.dataUrl}") center/contain no-repeat`, borderRadius: 6 }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={async (e) => {
                e.preventDefault();
                const f = e.dataTransfer.files[0];
                if (f && (await replaceAssetFromFiles([{ assetId: asset.id, file: f }]))) s.showToast(`Replaced “${asset.name}” everywhere it’s used`);
              }}
            />
            <input
              className="input"
              value={asset.name}
              onChange={(e) =>
                s.update((p) => {
                  const a = p.assets.find((x) => x.id === asset.id);
                  if (a) a.name = e.target.value;
                }, `asset-${asset.id}`)
              }
            />
            <div className="help">
              {asset.width} × {asset.height}px · used {assetUsage(project, asset.id)}× · inline icon: <code>[[{asset.name}]]</code>
            </div>
            <button
              className="btn sm"
              style={{ alignSelf: 'flex-start' }}
              title="Swap in a new file. Cards and templates keep using this image."
              onClick={async () => {
                const [f] = await pickFiles('image/*', false);
                if (f && (await replaceAssetFromFiles([{ assetId: asset.id, file: f }]))) s.showToast(`Replaced “${asset.name}” everywhere it’s used`);
              }}
            >
              <Icon name="upload" size={13} /> Replace from file…
            </button>
            {card && artFields.length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {artFields.map((f) => (
                  <button
                    key={f.key}
                    className="btn sm"
                    onClick={() => {
                      updateCard(card.id, (c) => void (c.images[f.key] = { assetId: asset.id, zoom: 1, offsetX: 0, offsetY: 0 }));
                      s.setUI({ editMode: 'card', focusedField: f.key });
                    }}
                  >
                    Use as “{f.label}”
                  </button>
                ))}
              </div>
            )}
            <button
              className="btn sm danger"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => {
                const n = assetUsage(project, asset.id);
                if (!confirm(n ? `This image is used ${n}× — delete anyway?` : `Delete “${asset.name}”?`)) return;
                s.update((p) => {
                  p.assets = p.assets.filter((a) => a.id !== asset.id);
                  for (const c of p.cards) for (const k of Object.keys(c.images)) if (c.images[k].assetId === asset.id) c.images[k].assetId = null;
                  for (const t of p.templates) for (const e of t.elements) if (e.type === 'image' && e.assetId === asset.id) e.assetId = null;
                });
                setSel(null);
              }}
            >
              <Icon name="trash" size={13} /> Delete
            </button>
          </div>
        )}
        <div className="asset-grid">
          {project.assets.map((a) => (
            <div key={a.id} className={`asset${sel === a.id ? ' on' : ''}`} onClick={() => setSel(sel === a.id ? null : a.id)} title={a.name}>
              <div className="img" style={{ backgroundImage: `url("${a.dataUrl}")` }} />
              <div className="nm">{a.name}</div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function FolderLink() {
  const st = useSyncExternalStore(
    (fn) => folderWatcher.subscribe(fn),
    () => folderWatcher.state,
  );
  const showToast = useStore((s) => s.showToast);
  if (!st.supported) {
    return <div className="help" style={{ marginBottom: 10 }}>Linking a folder of art (auto-updating images) needs Chrome or Edge.</div>;
  }
  const box = { background: 'var(--panel-2)', borderRadius: 9, padding: 10, marginBottom: 10, display: 'flex', flexDirection: 'column' as const, gap: 6 };
  if (st.status === 'off') {
    return (
      <div style={box}>
        <button
          className="btn sm"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => folderWatcher.link().catch((e) => (e as Error).name !== 'AbortError' && showToast(String(e), 'error'))}
        >
          <Icon name="folder" size={13} /> Link an art folder…
        </button>
        <div className="help">Images in the folder update assets with the same name whenever the file changes, e.g. re-exporting <code>attack.png</code> updates the “attack” asset on every card.</div>
      </div>
    );
  }
  if (st.status === 'needs-permission') {
    return (
      <div style={box}>
        <div className="help">The browser needs your OK to read “{st.folder}” again.</div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn sm primary" onClick={() => folderWatcher.reconnect()}>
            Reconnect
          </button>
          <button className="btn sm" onClick={() => folderWatcher.unlink()}>
            Unlink
          </button>
        </div>
      </div>
    );
  }
  return (
    <div style={box}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span className="dot" style={{ background: 'var(--ok)' }} />
        <span style={{ flex: 1, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Watching “{st.folder}”</span>
      </div>
      <div className="help">
        {st.matched} image{st.matched === 1 ? '' : 's'} linked by name. Changes are picked up within a couple of seconds.
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button className="btn sm" onClick={() => folderWatcher.syncNow()}>
          Sync now
        </button>
        {st.unmatched.length > 0 && (
          <button
            className="btn sm"
            title={st.unmatched.join(', ')}
            onClick={async () => {
              const n = await folderWatcher.importNew();
              showToast(`Imported ${n} new image${n === 1 ? '' : 's'}`);
            }}
          >
            Import {st.unmatched.length} new
          </button>
        )}
        <button className="btn sm" onClick={() => folderWatcher.unlink()}>
          Unlink
        </button>
      </div>
    </div>
  );
}
