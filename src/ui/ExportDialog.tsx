import { useEffect, useMemo, useState } from 'react';
import { cardsToCsv } from '../export/csv';
import { exportAtlas, exportJson, exportPngs, exportPrintPdf, exportPrintPngs, exportSvgs, sheetLayout, type PrintOptions } from '../export/exporters';
import type { Card } from '../model/types';
import { slugify } from '../model/util';
import { cardHasFoil } from '../render/foil';
import { outputSize, rasterizeCard, templateFor, upscale } from '../render/rasterize';
import { isBackCard, useStore } from '../store/store';
import { downloadBlob } from '../store/persistence';
import { Check, NumberInput, Row, Seg, Select } from './controls';
import { Icon } from './Icon';

type Kind = 'print' | 'vector' | 'pixel' | 'data';
type Scope = 'all' | 'current' | 'rarity' | 'template';

const KINDS: { id: Kind; title: string; sub: string; icon: string }[] = [
  { id: 'print', title: 'Physical print', sub: 'PDF sheets with crop marks, or PNGs with bleed for print shops', icon: 'print' },
  { id: 'vector', title: 'Digital (HD)', sub: 'Crisp SVG or high-res PNG for games, web and socials', icon: 'vector' },
  { id: 'pixel', title: 'Pixel art', sub: 'Low-res pixel cards, upscaled cleanly', icon: 'pixel' },
  { id: 'data', title: 'Card data', sub: 'JSON for your game, or CSV for spreadsheets', icon: 'csv' },
];

export function ExportDialog() {
  const project = useStore((s) => s.project);
  const selectedCardId = useStore((s) => s.selectedCardId);
  const setUI = useStore((s) => s.setUI);
  const showToast = useStore((s) => s.showToast);

  const [kind, setKind] = useState<Kind>('print');
  const [scope, setScope] = useState<Scope>('all');
  const [rarities, setRarities] = useState<string[]>([]);
  const [templateId, setTemplateId] = useState(project.templates.find((t) => t.kind === 'front')?.id ?? project.templates[0]?.id);
  const [includeBacks, setIncludeBacks] = useState(false);

  const [print, setPrint] = useState<PrintOptions>({ ...project.print });
  const [printOut, setPrintOut] = useState<'pdf' | 'png'>('pdf');
  const [vecFormat, setVecFormat] = useState<'png' | 'svg' | 'atlas'>('png');
  const [vecWidth, setVecWidth] = useState(project.vector.width);
  const [roundCorners, setRoundCorners] = useState(project.vector.roundCorners);
  const [pxFormat, setPxFormat] = useState<'png' | 'atlas'>('png');
  const [pxScale, setPxScale] = useState(4);
  const [atlasPad, setAtlasPad] = useState(2);
  const [atlasMax, setAtlasMax] = useState(4096);
  const [dataFormat, setDataFormat] = useState<'json' | 'csv'>('json');
  const [foilDigital, setFoilDigital] = useState(false);

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; label?: string } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const fronts = project.cards.filter((c) => !isBackCard(project, c));
  const backs = project.cards.filter((c) => isBackCard(project, c));
  const current = project.cards.find((c) => c.id === selectedCardId);

  const cards: Card[] = useMemo(() => {
    let list: Card[];
    if (scope === 'current') list = current ? [current] : [];
    else if (scope === 'rarity') list = fronts.filter((c) => c.rarityId && rarities.includes(c.rarityId));
    else if (scope === 'template') list = project.cards.filter((c) => c.templateId === templateId);
    else list = fronts;
    if (includeBacks && kind !== 'print' && scope !== 'current') list = [...list, ...backs.filter((b) => !list.includes(b))];
    return list;
  }, [scope, current, fronts, backs, rarities, templateId, project.cards, includeBacks, kind]);

  // live preview of the first card in the selection
  const previewCard = scope === 'current' ? current : (cards.find((c) => c.id === selectedCardId) ?? cards[0]);
  const exportProject = useMemo(() => ({ ...project, vector: { width: vecWidth, roundCorners } }), [project, vecWidth, roundCorners]);
  useEffect(() => {
    if (!previewCard || kind === 'data') return setPreview(null);
    let cancel = false;
    (async () => {
      const mode = kind === 'print' ? 'print' : kind;
      let c = await rasterizeCard(exportProject, previewCard, templateFor(project, previewCard), mode, { dpi: 72, width: 360 });
      if (kind === 'pixel') c = upscale(c, Math.max(1, Math.floor(260 / c.width)));
      if (!cancel) setPreview(c.toDataURL());
    })();
    return () => {
      cancel = true;
    };
  }, [previewCard, kind, exportProject, project]);

  const base = slugify(project.name);
  const foilCount = cards.filter((c) => cardHasFoil(project, c)).length;
  const foilHelp = `${foilCount} of ${cards.length} card${cards.length === 1 ? '' : 's'} ${foilCount === 1 ? 'has' : 'have'} foil.`;
  const layout = sheetLayout(project, print);
  const copies = cards.reduce((n, c) => n + (print.useCopies ? c.copies : 1), 0);

  const run = async () => {
    if (!cards.length) return showToast('No cards selected for export.', 'error');
    setBusy(true);
    setProgress({ done: 0, total: cards.length });
    const onProgress = (done: number, total: number, label?: string) => setProgress({ done, total, label });
    try {
      let blob: Blob;
      let name: string;
      if (kind === 'print') {
        useStore.getState().update((d) => void (d.print = { ...print }));
        if (printOut === 'pdf') {
          blob = await exportPrintPdf(project, cards, print, onProgress);
          name = `${base}-print-sheets.pdf`;
        } else {
          blob = await exportPrintPngs(project, cards, print, onProgress);
          name = `${base}-print-${print.dpi}dpi.zip`;
        }
      } else if (kind === 'vector') {
        useStore.getState().update((d) => void (d.vector = { width: vecWidth, roundCorners }));
        const p = exportProject;
        if (vecFormat === 'svg') {
          blob = await exportSvgs(p, cards, onProgress, foilDigital);
          name = `${base}-svg.zip`;
        } else if (vecFormat === 'png') {
          blob = await exportPngs(p, cards, 'vector', { width: vecWidth, foil: foilDigital }, onProgress);
          name = `${base}-${vecWidth}px.zip`;
        } else {
          blob = await exportAtlas(p, cards, 'vector', { width: vecWidth, padding: atlasPad, maxSize: atlasMax, foil: foilDigital }, onProgress);
          name = `${base}-spritesheet.zip`;
        }
      } else if (kind === 'pixel') {
        if (pxFormat === 'png') {
          blob = await exportPngs(project, cards, 'pixel', { scale: pxScale, foil: foilDigital }, onProgress);
          name = `${base}-pixel-x${pxScale}.zip`;
        } else {
          blob = await exportAtlas(project, cards, 'pixel', { scale: pxScale, padding: atlasPad, maxSize: atlasMax, foil: foilDigital }, onProgress);
          name = `${base}-pixel-spritesheet-x${pxScale}.zip`;
        }
      } else {
        if (dataFormat === 'json') {
          blob = exportJson(project, cards);
          name = `${base}-cards.json`;
        } else {
          const t = project.templates.find((x) => x.id === templateId)!;
          blob = new Blob([cardsToCsv(project, t)], { type: 'text/csv' });
          name = `${base}-${slugify(t.name)}.csv`;
        }
      }
      downloadBlob(blob, name);
      showToast(`Exported ${name}`);
    } catch (e) {
      console.error(e);
      showToast((e as Error).message || 'Export failed', 'error');
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const pixelSize = outputSize(project, 'pixel');
  const vecH = outputSize(exportProject, 'vector').h;
  const printSize = outputSize(project, 'print', { dpi: print.dpi });

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && !busy && setUI({ exportOpen: false })}>
      <div className="modal">
        <div className="modal-head">
          <Icon name="download" />
          <h2>Export</h2>
          <button className="btn ghost icon" onClick={() => !busy && setUI({ exportOpen: false })}>
            <Icon name="x" />
          </button>
        </div>
        <div className="modal-body" style={{ flexDirection: 'column', gap: 0 }}>
          <div className="export-kinds">
            {KINDS.map((k) => (
              <button key={k.id} className={`export-kind${kind === k.id ? ' on' : ''}`} onClick={() => setKind(k.id)}>
                <b>
                  <Icon name={k.icon} size={14} /> {k.title}
                </b>
                <span>{k.sub}</span>
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 18 }}>
            <div className="export-col">
              {!(kind === 'data' && dataFormat === 'csv') && (
                <>
                  <Row label="Cards">
                    <Select<Scope>
                      value={scope}
                      onChange={setScope}
                      options={[
                        { value: 'all', label: `All cards (${fronts.length})` },
                        { value: 'current', label: `Current card${current ? ` (${current.fields.name || 'selected'})` : ''}` },
                        { value: 'rarity', label: 'By rarity…' },
                        { value: 'template', label: 'By template…' },
                      ]}
                    />
                  </Row>
                  {scope === 'rarity' && (
                    <div className="chips">
                      {project.rarities.map((r) => (
                        <button
                          key={r.id}
                          className={`chip${rarities.includes(r.id) ? ' on' : ''}`}
                          onClick={() => setRarities(rarities.includes(r.id) ? rarities.filter((x) => x !== r.id) : [...rarities, r.id])}
                        >
                          <span className="dot" style={{ background: r.color }} />
                          {r.name}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
              {(scope === 'template' || (kind === 'data' && dataFormat === 'csv')) && (
                <Row label="Template">
                  <Select value={templateId} onChange={setTemplateId} options={project.templates.map((t) => ({ value: t.id, label: t.name }))} />
                </Row>
              )}

              {kind === 'print' && (
                <>
                  <Row label="Output">
                    <Seg
                      value={printOut}
                      onChange={setPrintOut}
                      options={[
                        { value: 'pdf', label: 'PDF sheets' },
                        { value: 'png', label: 'PNG per card' },
                      ]}
                    />
                  </Row>
                  <Row label="Resolution">
                    <Seg
                      value={String(print.dpi)}
                      onChange={(v) => setPrint({ ...print, dpi: Number(v) })}
                      options={[
                        { value: '300', label: '300 DPI' },
                        { value: '600', label: '600 DPI' },
                      ]}
                    />
                  </Row>
                  <Check checked={print.includeBleed} onChange={(v) => setPrint({ ...print, includeBleed: v })} label={`Include ${project.cardSize.bleedMm} mm bleed`} />
                  <Check checked={print.useCopies} onChange={(v) => setPrint({ ...print, useCopies: v })} label="Use each card’s copy count" />
                  <Check checked={print.backs} onChange={(v) => setPrint({ ...print, backs: v })} label={printOut === 'pdf' ? 'Add back pages (mirrored for double-sided)' : 'Include card backs'} />
                  <Check
                    checked={print.foilMask}
                    onChange={(v) => setPrint({ ...print, foilMask: v })}
                    label={printOut === 'pdf' ? 'Add foil / spot-UV mask pages' : 'Include foil / spot-UV masks'}
                  />
                  {print.foilMask && (
                    <>
                      <Row label="Mask colour">
                        <Seg
                          value={print.foilPolarity}
                          onChange={(v) => setPrint({ ...print, foilPolarity: v })}
                          options={[
                            { value: 'black', label: 'Black = foil' },
                            { value: 'white', label: 'White = foil' },
                          ]}
                        />
                      </Row>
                      <div className="help">
                        {foilHelp} {printOut === 'pdf' ? 'Each fronts page is followed by its mask page in the same positions.' : 'Masks go in a foil/ folder with the same file names as the fronts.'} Check
                        your printer’s spec for which colour they want.
                      </div>
                    </>
                  )}
                  {printOut === 'pdf' && (
                    <>
                      <Row label="Page">
                        <Seg
                          value={print.page}
                          onChange={(v) => setPrint({ ...print, page: v })}
                          options={[
                            { value: 'a4', label: 'A4' },
                            { value: 'letter', label: 'Letter' },
                            { value: 'a3', label: 'A3' },
                          ]}
                        />
                      </Row>
                      <Row label="Margin (mm)">
                        <NumberInput value={print.marginMm} min={0} step={0.5} onChange={(v) => setPrint({ ...print, marginMm: v })} />
                        <span className="help" style={{ whiteSpace: 'nowrap' }}>Gap</span>
                        <NumberInput value={print.gapMm} min={0} step={0.5} onChange={(v) => setPrint({ ...print, gapMm: v })} title="Gap between cards (mm)" />
                      </Row>
                      {print.includeBleed && sheetLayout(project, { ...print, includeBleed: false }).perPage > layout.perPage && (
                        <div className="help" style={{ color: 'var(--accent-2)' }}>
                          Tip: without bleed, {sheetLayout(project, { ...print, includeBleed: false }).perPage} cards fit per page (fine for home printing and
                          cutting on the crop marks).
                        </div>
                      )}
                      <Check checked={print.cropMarks} onChange={(v) => setPrint({ ...print, cropMarks: v })} label="Crop marks" />
                      <Row label="Images">
                        <Seg
                          value={print.imageFormat}
                          onChange={(v) => setPrint({ ...print, imageFormat: v })}
                          options={[
                            { value: 'jpeg', label: 'JPEG (smaller)' },
                            { value: 'png', label: 'PNG (lossless)' },
                          ]}
                        />
                      </Row>
                    </>
                  )}
                  <div className="help">
                    Each card renders at {printSize.w} × {printSize.h}px{print.includeBleed ? ' including bleed' : ''}.{' '}
                    {printOut === 'png' && 'PNGs are tagged with their DPI, ready for online print services.'}
                  </div>
                </>
              )}

              {kind === 'vector' && (
                <>
                  <Row label="Format">
                    <Seg
                      value={vecFormat}
                      onChange={setVecFormat}
                      options={[
                        { value: 'png', label: 'PNG' },
                        { value: 'svg', label: 'SVG' },
                        { value: 'atlas', label: 'Sprite sheet' },
                      ]}
                    />
                  </Row>
                  {vecFormat !== 'svg' && (
                    <Row label="Width (px)">
                      <NumberInput value={vecWidth} min={64} max={4096} precision={0} step={10} onChange={(v) => setVecWidth(Math.round(v))} />
                      <span className="help" style={{ whiteSpace: 'nowrap' }}>× {vecH}</span>
                    </Row>
                  )}
                  <Check checked={roundCorners} onChange={setRoundCorners} label="Rounded corners (transparent)" />
                  <Check checked={foilDigital} onChange={setFoilDigital} label="Foil masks for shaders (white on transparent)" />
                  {foilDigital && <div className="help">{foilHelp} Each foil card gets a matching <code>.foil</code> file{vecFormat === 'atlas' ? ' and the sheet gets sheet.foil.png with the same layout' : ''}.</div>}
                  <Check checked={includeBacks} onChange={setIncludeBacks} label="Include card back designs" />
                  <div className="help">
                    {vecFormat === 'svg'
                      ? 'Fonts and images are embedded, so each SVG works on its own. Scales to any size.'
                      : vecFormat === 'atlas'
                        ? 'One image with every card plus a JSON frame map (TexturePacker-style hash), loadable in most engines.'
                        : 'Transparent PNGs, one per card, plus cards.json with every field.'}
                  </div>
                </>
              )}

              {kind === 'pixel' && (
                <>
                  <Row label="Format">
                    <Seg
                      value={pxFormat}
                      onChange={setPxFormat}
                      options={[
                        { value: 'png', label: 'PNG per card' },
                        { value: 'atlas', label: 'Sprite sheet' },
                      ]}
                    />
                  </Row>
                  <Row label="Scale">
                    <Seg
                      value={String(pxScale)}
                      onChange={(v) => setPxScale(Number(v))}
                      options={[1, 2, 3, 4, 6, 8].map((n) => ({ value: String(n), label: `${n}×` }))}
                    />
                  </Row>
                  <Check checked={includeBacks} onChange={setIncludeBacks} label="Include card back designs" />
                  <Check checked={foilDigital} onChange={setFoilDigital} label="Foil masks for shaders (white on transparent)" />
                  {foilDigital && <div className="help">{foilHelp}</div>}
                  <div className="help">
                    Native size {pixelSize.w} × {pixelSize.h}px → exported at {pixelSize.w * pxScale} × {pixelSize.h * pxScale}px with nearest-neighbour scaling. Change
                    resolution, font and colour reduction under <b>Project → Pixel art</b>.
                  </div>
                </>
              )}

              {kind === 'data' && (
                <>
                  <Row label="Format">
                    <Seg
                      value={dataFormat}
                      onChange={setDataFormat}
                      options={[
                        { value: 'json', label: 'JSON' },
                        { value: 'csv', label: 'CSV' },
                      ]}
                    />
                  </Row>
                  <div className="help">
                    {dataFormat === 'json'
                      ? 'Every card’s fields, rarity, palette and copy count. Image exports include the same file next to the images.'
                      : 'One row per card for the chosen template. Edit it in a spreadsheet and import it back from the Table view.'}
                  </div>
                </>
              )}

              {(kind === 'vector' || kind === 'pixel') && (vecFormat === 'atlas' || pxFormat === 'atlas') && ((kind === 'vector' && vecFormat === 'atlas') || (kind === 'pixel' && pxFormat === 'atlas')) && (
                <div className="grid2">
                  <NumberInput tag="Pad" title="Padding between frames (px)" value={atlasPad} min={0} precision={0} onChange={(v) => setAtlasPad(Math.round(v))} />
                  <NumberInput tag="Max" title="Max sheet size (px). Larger sets split into several sheets." value={atlasMax} min={256} max={16384} step={256} precision={0} onChange={(v) => setAtlasMax(Math.round(v))} />
                </div>
              )}
            </div>

            <div className="export-preview">
              {kind === 'print' && printOut === 'pdf' ? (
                <SheetPreview layout={layout} bleed={print.includeBleed} />
              ) : preview ? (
                <img src={preview} alt="" style={{ maxWidth: 260, maxHeight: 320, imageRendering: kind === 'pixel' ? 'pixelated' : 'auto', filter: 'drop-shadow(0 6px 14px #000a)' }} />
              ) : (
                <div className="help">No preview</div>
              )}
              <div className="help" style={{ textAlign: 'center' }}>
                {kind === 'print' && printOut === 'pdf'
                  ? layout.perPage
                    ? `${layout.cols} × ${layout.rows} per ${print.page.toUpperCase()} ${layout.orientation} page · ${copies} cards → ${Math.ceil(copies / layout.perPage)} page${Math.ceil(copies / layout.perPage) === 1 ? '' : 's'}${print.backs ? ' + backs' : ''}${print.foilMask ? ' + foil masks' : ''}`
                    : 'Card does not fit on this page'
                  : `${cards.length} card${cards.length === 1 ? '' : 's'}`}
              </div>
            </div>
          </div>
        </div>
        <div className="modal-foot">
          {progress ? (
            <>
              <div className="progress">
                <i style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
              </div>
              <span className="help">
                {progress.label ?? 'Rendering'} {progress.done}/{progress.total}
              </span>
            </>
          ) : (
            <span className="help" style={{ flex: 1 }}>
              {cards.length} card{cards.length === 1 ? '' : 's'} selected
            </span>
          )}
          <button className="btn" disabled={busy} onClick={() => setUI({ exportOpen: false })}>
            Close
          </button>
          <button className="btn primary" disabled={busy || (!cards.length && !(kind === 'data' && dataFormat === 'csv'))} onClick={run}>
            <Icon name="download" size={14} /> {busy ? 'Exporting…' : 'Export'}
          </button>
        </div>
      </div>
    </div>
  );
}

function SheetPreview({ layout, bleed }: { layout: ReturnType<typeof sheetLayout>; bleed: boolean }) {
  const k = Math.min(240 / layout.pw, 300 / layout.ph);
  const cells = [];
  for (let r = 0; r < layout.rows; r++)
    for (let c = 0; c < layout.cols; c++) {
      cells.push(
        <i
          key={`${r}-${c}`}
          style={{
            left: (layout.ox + c * (layout.cw + (layout.gridW - layout.cols * layout.cw) / Math.max(1, layout.cols - 1 || 1))) * k,
            top: (layout.oy + r * (layout.ch + (layout.gridH - layout.rows * layout.ch) / Math.max(1, layout.rows - 1 || 1))) * k,
            width: layout.cw * k,
            height: layout.ch * k,
            borderRadius: bleed ? 0 : 3,
          }}
        />,
      );
    }
  return (
    <div className="sheet-preview" style={{ width: layout.pw * k, height: layout.ph * k }}>
      {cells}
    </div>
  );
}
