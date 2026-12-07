import { blankCard } from '../model/defaults';
import type { Card, Project, Template } from '../model/types';
import { templateFields } from '../render/resolve';

export function parseCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const delim = firstLine.includes('\t') && !firstLine.includes(',') ? '\t' : firstLine.split('\t').length > firstLine.split(',').length ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && cell === '') quoted = true;
    else if (ch === delim) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const esc = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function cardsToCsv(project: Project, template: Template): string {
  const fields = templateFields(template);
  const header = ['id', 'rarity', 'palette', 'copies', ...fields.map((f) => f.key)];
  const lines = [header.join(',')];
  for (const c of project.cards.filter((x) => x.templateId === template.id)) {
    const row = [
      c.id,
      project.rarities.find((r) => r.id === c.rarityId)?.name ?? '',
      project.palettes.find((p) => p.id === c.paletteId)?.name ?? '',
      String(c.copies),
      ...fields.map((f) =>
        f.kind === 'text' ? c.fields[f.key] ?? '' : project.assets.find((a) => a.id === c.images[f.key]?.assetId)?.name ?? '',
      ),
    ];
    lines.push(row.map(esc).join(','));
  }
  return lines.join('\n');
}

export interface CsvImportResult {
  created: Card[];
  updated: Card[];
  warnings: string[];
}

/** Turn CSV rows into new/updated cards for a template. Header names are matched to field keys or labels. */
export function csvToCards(project: Project, template: Template, text: string): CsvImportResult {
  const rows = parseCsv(text);
  const warnings: string[] = [];
  if (rows.length < 2) return { created: [], updated: [], warnings: ['The CSV needs a header row and at least one card row.'] };
  const header = rows[0].map((h) => h.trim());
  const fields = templateFields(template);
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const colFor = (names: string[]) => header.findIndex((h) => names.some((n) => norm(n) === norm(h)));
  const idCol = colFor(['id']);
  const rarityCol = colFor(['rarity']);
  const paletteCol = colFor(['palette', 'colours', 'colors']);
  const copiesCol = colFor(['copies', 'qty', 'quantity', 'count']);
  const fieldCols = fields.map((f) => ({ f, col: colFor([f.key, f.label]) }));
  const unknown = header.filter(
    (h, i) => i !== idCol && i !== rarityCol && i !== paletteCol && i !== copiesCol && !fieldCols.some((fc) => fc.col === i),
  );
  if (unknown.length) warnings.push(`Ignored columns: ${unknown.join(', ')}`);

  const created: Card[] = [];
  const updated: Card[] = [];
  for (const r of rows.slice(1)) {
    const get = (i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
    const existing = idCol >= 0 ? project.cards.find((c) => c.id === get(idCol)) : undefined;
    const card: Card = existing ? structuredClone(existing) : blankCard(template.id);
    if (rarityCol >= 0) {
      const v = norm(get(rarityCol));
      const rar = project.rarities.find((x) => norm(x.name) === v || norm(x.id) === v);
      if (v && !rar) warnings.push(`Unknown rarity "${get(rarityCol)}"`);
      card.rarityId = rar?.id ?? (v ? card.rarityId : null);
    }
    if (paletteCol >= 0) {
      const v = norm(get(paletteCol));
      const pal = project.palettes.find((x) => norm(x.name) === v || x.id === get(paletteCol));
      if (v && !pal) warnings.push(`Unknown palette "${get(paletteCol)}"`);
      card.paletteId = pal?.id ?? (v ? card.paletteId : null);
    }
    if (copiesCol >= 0) {
      const n = parseInt(get(copiesCol), 10);
      if (!Number.isNaN(n)) card.copies = Math.max(0, n);
    }
    for (const { f, col } of fieldCols) {
      if (col < 0) continue;
      const raw = r[col] ?? '';
      if (f.kind === 'text') card.fields[f.key] = raw.replace(/\\n/g, '\n');
      else {
        const name = raw.trim();
        if (!name) continue;
        const asset = project.assets.find((a) => a.name.toLowerCase() === name.toLowerCase() || a.name.replace(/\.[a-z0-9]+$/i, '').toLowerCase() === name.toLowerCase());
        if (!asset) warnings.push(`No image named "${name}" in the asset library`);
        else card.images[f.key] = { assetId: asset.id, zoom: 1, offsetX: 0, offsetY: 0 };
      }
    }
    (existing ? updated : created).push(card);
  }
  return { created, updated, warnings: [...new Set(warnings)] };
}
