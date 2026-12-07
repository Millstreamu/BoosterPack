/**
 * "Gilded Night": an original dark-and-gold sample built only from regular template features:
 * texture fills, a greyscale filigree frame recoloured per rarity, bevel/glow/inner-shadow layer
 * effects, pointed banners, a custom-path compass star, an embossed rune ring and coloured keywords.
 */
import { linear, makeEffect, makeImage, makeShape, makeText, radial, solid } from './factory';
import { compassStarPath, gildedArt } from './placeholderArt';
import type { Asset, Bevel, Card, Paint, Palette, Project, Shadow, Template } from './types';
import { uid } from './util';

const GOLD = { dark: '#3a2606', mid: '#c9962e', light: '#fff1b8' };
const RARE_UP = ['rare', 'epic', 'legendary'];

const slate = (assetId: string, colorize: string, scale = 0.8): Paint => ({ kind: 'texture', assetId, scale, angle: 0, colorize });
const bevel = (p: Partial<Bevel> = {}): Bevel => ({ size: 4, depth: 3, angle: 225, highlight: '#ffffff', shade: '#000000', strength: 0.55, shine: 0.4, ...p });
const drop = (blur = 10, dy = 4, color = '#000000aa'): Shadow => ({ color, blur, dx: 0, dy });
const goldRing = linear(135, GOLD.light, GOLD.mid, GOLD.dark, GOLD.mid);
const rarityRing = linear(135, '@rarity2', '@rarity', '#24170a', '@rarity2');

function front(paletteId: string, a: { frame: string; slate: string }): Template {
  return {
    id: uid('t'),
    name: 'Gilded Night Front',
    kind: 'front',
    paletteId,
    elements: [
      makeShape({ name: 'Background (bleed)', x: -40, y: -40, w: 824, h: 1119, fill: slate(a.slate, '$frame', 0.9), locked: true }),
      makeShape({ name: 'Stone body', x: 24, y: 24, w: 696, h: 991, radius: 26, fill: slate(a.slate, '$primary', 0.7), innerShadow: { color: '#000000cc', blur: 34, dx: 0, dy: 0 } }),
      makeImage({ name: 'Art', field: 'art', x: 64, y: 150, w: 616, h: 412, radius: 6, innerShadow: { color: '#000000b0', blur: 28, dx: 0, dy: 0 } }),
      makeEffect('foil', { name: 'Holo (Legendary)', x: 64, y: 150, w: 616, h: 412, showFor: ['legendary'], foil: 'foil', intensity: 0.35 }),
      makeShape({ name: 'Art border', x: 58, y: 144, w: 628, h: 424, radius: 10, fill: { kind: 'none' }, stroke: rarityRing, strokeWidth: 8, bevel: bevel({ size: 2.5, shine: 0.6 }), foil: 'foil', foilFor: RARE_UP }),
      makeShape({
        name: 'Rules panel',
        x: 64,
        y: 640,
        w: 616,
        h: 282,
        radius: 12,
        fill: linear(90, '$panel/95', '$frame/95'),
        stroke: solid('$accent/45'),
        strokeWidth: 2,
        innerShadow: { color: '#00000099', blur: 18, dx: 0, dy: 5 },
      }),
      makeText({
        name: 'Rules text',
        field: 'rules',
        text: 'Deal [#e0533d]**3 damage**[/] to every unit in a lane, then gain 1 [[shield]].\n*“The stone remembers every oath.”*',
        x: 96,
        y: 662,
        w: 552,
        h: 228,
        multiline: true,
        richText: true,
        fontFamily: 'Lora',
        fontSize: 29,
        lineHeight: 1.32,
        minFontSize: 17,
        color: '$text',
        align: 'center',
      }),
      makeImage({
        name: 'Filigree frame (recoloured)',
        assetId: a.frame,
        x: 0,
        y: 0,
        w: 744,
        h: 1039,
        fit: 'stretch',
        recolor: { mode: 'gradient', dark: '#120c04', color: '@rarity', light: '@rarity2', amount: 1 },
        shadow: drop(8, 3),
        foil: 'foil',
        foilFor: RARE_UP,
        locked: true,
      }),
      makeShape({
        name: 'Title banner',
        shape: 'pointed',
        x: 140,
        y: 58,
        w: 464,
        h: 72,
        fill: linear(90, '$secondary', '$frame'),
        stroke: rarityRing,
        strokeWidth: 4,
        bevel: bevel({ size: 3, strength: 0.45, shine: 0.3 }),
        shadow: drop(12, 5),
      }),
      makeText({ name: 'Name', field: 'name', text: 'Card Name', x: 180, y: 60, w: 384, h: 68, fontFamily: 'Cinzel', fontWeight: 700, fontSize: 38, minFontSize: 22, color: '$textLight', align: 'center', letterSpacing: 1, shadow: drop(4, 2, '#000000') }),
      makeShape({
        name: 'Cost badge',
        shape: 'ellipse',
        x: 36,
        y: 36,
        w: 116,
        h: 116,
        fill: radial('$secondary', '$frame'),
        stroke: goldRing,
        strokeWidth: 8,
        bevel: bevel({ size: 4, depth: 4, strength: 0.6, shine: 0.75 }),
        glow: { color: '@rarity/70', blur: 24, spread: 2 },
        requireField: 'cost',
      }),
      makeText({ name: 'Cost', field: 'cost', text: '5', x: 36, y: 36, w: 116, h: 116, fontFamily: 'Cinzel', fontWeight: 900, fontSize: 56, color: '#ffffff', align: 'center', shadow: drop(4, 2, '#000000') }),
      makeShape({ name: 'Type banner', shape: 'pointed', x: 170, y: 574, w: 404, h: 50, fill: solid('$frame'), stroke: solid('$accent/70'), strokeWidth: 2.5, shadow: drop(8, 3) }),
      makeText({ name: 'Type', field: 'type', text: 'Unit — Warden', x: 204, y: 574, w: 336, h: 50, fontFamily: 'Cinzel', fontWeight: 700, fontSize: 22, minFontSize: 14, color: '$text', align: 'center', letterSpacing: 1 }),
      makeShape({
        name: 'Attack badge',
        shape: 'ellipse',
        x: 34,
        y: 544,
        w: 112,
        h: 112,
        fill: radial('#1d3646', '#0a1218'),
        stroke: linear(135, '#c9ecff', '#3f8fb8', '#0d2533'),
        strokeWidth: 7,
        bevel: bevel({ shine: 0.6 }),
        glow: { color: '#3fa9d6aa', blur: 18, spread: 1 },
        requireField: 'attack',
      }),
      makeText({ name: 'Attack', field: 'attack', text: '4', x: 34, y: 544, w: 112, h: 112, fontFamily: 'Cinzel', fontWeight: 900, fontSize: 50, color: '#ffffff', align: 'center', shadow: drop(4, 2, '#000000') }),
      makeShape({
        name: 'Health badge',
        shape: 'ellipse',
        x: 598,
        y: 544,
        w: 112,
        h: 112,
        fill: radial('#1d3a25', '#09130c'),
        stroke: linear(135, '#d3f7cb', '#46a35a', '#0e2a17'),
        strokeWidth: 7,
        bevel: bevel({ shine: 0.6 }),
        glow: { color: '#46a35aaa', blur: 18, spread: 1 },
        requireField: 'health',
      }),
      makeText({ name: 'Health', field: 'health', text: '6', x: 598, y: 544, w: 112, h: 112, fontFamily: 'Cinzel', fontWeight: 900, fontSize: 50, color: '#ffffff', align: 'center', shadow: drop(4, 2, '#000000') }),
      makeShape({
        name: 'Rarity gem',
        shape: 'diamond',
        x: 346,
        y: 896,
        w: 52,
        h: 52,
        fill: linear(135, '@rarity2', '@rarity'),
        stroke: solid('#1a1208'),
        strokeWidth: 3,
        bevel: bevel({ size: 3, depth: 4, shine: 0.9 }),
        glow: { color: '@rarity/80', blur: 18, spread: 1 },
        foil: 'foil',
        foilFor: RARE_UP,
      }),
      makeText({ name: 'Set line', pixel: { hidden: true }, text: '{set} · {number:3}/{total:3}', x: 186, y: 950, w: 150, h: 28, fontFamily: 'Inter', fontWeight: 700, fontSize: 15, minFontSize: 10, color: '$text/55', uppercase: true, letterSpacing: 1.5 }),
      makeText({ name: 'Artist', pixel: { hidden: true }, field: 'artist', text: 'Art: Your Name', x: 408, y: 950, w: 150, h: 28, fontFamily: 'Inter', fontWeight: 700, fontSize: 15, minFontSize: 10, color: '$text/55', align: 'right', uppercase: true, letterSpacing: 1.5 }),
    ],
  };
}

function back(paletteId: string, a: { frame: string; slate: string; runes: string }): Template {
  return {
    id: uid('t'),
    name: 'Gilded Night Back',
    kind: 'back',
    paletteId,
    elements: [
      makeShape({ name: 'Background (bleed)', x: -40, y: -40, w: 824, h: 1119, fill: slate(a.slate, '$frame', 0.9), locked: true }),
      makeShape({ name: 'Stone body', x: 24, y: 24, w: 696, h: 991, radius: 26, fill: slate(a.slate, '$primary', 0.7), innerShadow: { color: '#000000cc', blur: 40, dx: 0, dy: 0 } }),
      makeImage({
        name: 'Embossed runes',
        assetId: a.runes,
        x: 72,
        y: 220,
        w: 600,
        h: 600,
        fit: 'contain',
        recolor: { mode: 'solid', color: '$primary', dark: '#000000', light: '#ffffff', amount: 1 },
        bevel: bevel({ size: 2.5, depth: -3.5, strength: 0.8, shine: 0 }),
      }),
      makeImage({
        name: 'Gold filigree',
        assetId: a.frame,
        x: 0,
        y: 0,
        w: 744,
        h: 1039,
        fit: 'stretch',
        recolor: { mode: 'gradient', dark: GOLD.dark, color: GOLD.mid, light: GOLD.light, amount: 1 },
        shadow: drop(8, 3),
        foil: 'foil',
        locked: true,
      }),
      makeShape({
        name: 'Compass star (custom path)',
        shape: 'path',
        path: compassStarPath(),
        x: 232,
        y: 380,
        w: 280,
        h: 280,
        fill: linear(135, GOLD.light, GOLD.mid, '#5a3a0c', '#e8c46a'),
        stroke: solid('#2a1a06'),
        strokeWidth: 2,
        bevel: bevel({ size: 5, depth: 5, strength: 0.6, shine: 0.9 }),
        glow: { color: '#d8b25e66', blur: 34, spread: 0 },
        foil: 'foil',
      }),
      makeShape({ name: 'Star ring', shape: 'ellipse', x: 307, y: 455, w: 130, h: 130, fill: { kind: 'none' }, stroke: goldRing, strokeWidth: 7, bevel: bevel({ size: 2, shine: 0.7 }), foil: 'foil' }),
      makeText({
        name: 'Title',
        text: '{set}',
        x: 176,
        y: 838,
        w: 392,
        h: 80,
        fontFamily: 'Cinzel',
        fontWeight: 900,
        fontSize: 52,
        minFontSize: 24,
        color: '$accent',
        align: 'center',
        uppercase: true,
        letterSpacing: 4,
        shadow: drop(6, 3, '#000000'),
        bevel: bevel({ size: 1.5, depth: 2, strength: 0.6, shine: 0.7 }),
        foil: 'foil',
      }),
      makeEffect('vignette', { name: 'Vignette', x: 24, y: 24, w: 696, h: 991, intensity: 0.5 }),
    ],
  };
}

export interface SamplePack {
  palette: Palette;
  assets: Asset[];
  templates: Template[];
  cards: Card[];
}

/** Build the pack against a project (re-uses its placeholder art and icons when present). */
export function gildedNightPack(project: Pick<Project, 'assets' | 'paletteSlots'>): SamplePack {
  const byName = (n: string) => project.assets.find((x) => x.name === n);
  const mk = (name: string, art: { dataUrl: string; width: number; height: number }) => byName(name) ?? { id: uid('a'), name, ...art };
  const aFrame = mk('Gilded filigree (grey)', gildedArt.frame());
  const aSlate = mk('Slate texture', gildedArt.slate());
  const aRunes = mk('Rune ring', gildedArt.runes());
  const assets = [aFrame, aSlate, aRunes].filter((a) => !project.assets.includes(a));

  const colors: Record<string, string> = { frame: '#121317', primary: '#2b2e37', secondary: '#4a5061', accent: '#d8b25e', panel: '#191b21', text: '#e8e2d4', textLight: '#f7f0df' };
  for (const s of project.paletteSlots) if (!(s.key in colors)) colors[s.key] = '#888888';
  const palette: Palette = { id: uid('p'), name: 'Gilded Night', colors };

  const f = front(palette.id, { frame: aFrame.id, slate: aSlate.id });
  const b = back(palette.id, { frame: aFrame.id, slate: aSlate.id, runes: aRunes.id });
  const art = (n: string) => ({ assetId: byName(n)?.id ?? null, zoom: 1, offsetX: 0, offsetY: 0 });
  const backCard: Card = { id: uid('c'), templateId: b.id, rarityId: null, paletteId: null, fields: {}, images: {}, copies: 1, backId: null };
  const card = (rarityId: string, fields: Record<string, string>, artName: string): Card => ({
    id: uid('c'),
    templateId: f.id,
    rarityId,
    paletteId: null,
    fields,
    images: { art: art(artName) },
    copies: 1,
    backId: backCard.id,
  });
  const cards: Card[] = [
    card(
      'rare',
      {
        name: 'Ironbark Warden',
        cost: '5',
        type: 'Unit — Warden',
        rules: '**Guard.** When an enemy attacks this lane, it takes [#e0533d]**2 damage**[/] first. [[shield]]\n*“The forest keeps its oaths.”*',
        attack: '4',
        health: '7',
        artist: 'Art: Placeholder',
      },
      'Forest (placeholder)',
    ),
    card(
      'legendary',
      {
        name: 'Cinder Oracle',
        cost: '7',
        type: 'Unit — Seer',
        rules: 'When played, deal [#e0533d]**3 damage**[/] to every enemy in a lane and draw a card. [[flame]]\n*“Every ember is a prophecy.”*',
        attack: '6',
        health: '5',
        artist: 'Art: Placeholder',
      },
      'Volcano (placeholder)',
    ),
    card(
      'epic',
      {
        name: 'Void Lance',
        cost: '3',
        type: 'Spell — Strike',
        rules: 'Deal [#e0533d]**30 damage**[/] to one unit. If it survives, it gets [$accent]**−10 defense**[/] this turn.',
        attack: '',
        health: '',
        artist: 'Art: Placeholder',
      },
      'Void (placeholder)',
    ),
    backCard,
  ];
  return { palette, assets, templates: [f, b], cards };
}
