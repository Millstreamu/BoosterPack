import { linear, makeEffect, makeImage, makeShape, makeText, radial, solid } from './factory';
import { art, builtinTextures } from './placeholderArt';
import { gildedNightPack } from './samples';
import type { Asset, Card, PixelSettings, PrintSettings, Project, Rarity, Template, VectorSettings } from './types';
import { uid } from './util';

export const DEFAULT_PIXEL_PALETTE = [
  '#0b0b12', '#24222e', '#45434f', '#6e6c78', '#a3a1aa', '#d6d4da', '#ffffff',
  '#3b1220', '#7a1f2b', '#c2412d', '#f08c3a', '#ffd166', '#fff1a8',
  '#1d3b1a', '#3f7d3a', '#8bbf4d', '#cfe57a',
  '#0f1c2e', '#1f4f8a', '#3d8fd1', '#8fd3ff',
  '#2a1640', '#5b3a8c', '#9a6dd7', '#e3b3ff',
  '#3a2414', '#6b4226', '#a5703f', '#e0b07a',
  '#7a2950', '#d65a8a', '#ffb3c9',
];

export const defaultPixel = (): PixelSettings => ({
  width: 256,
  font: 'Press Start 2P',
  useFont: true,
  snapFonts: true,
  quantize: 'off',
  levels: 6,
  dither: 0.5,
  customPalette: [...DEFAULT_PIXEL_PALETTE],
  crispEdges: true,
});

export const defaultPrint = (): PrintSettings => ({
  dpi: 300,
  page: 'a4',
  marginMm: 8,
  gapMm: 0,
  cropMarks: true,
  includeBleed: true,
  imageFormat: 'jpeg',
  jpegQuality: 0.92,
  backs: false,
  useCopies: true,
  foilMask: false,
  foilPolarity: 'black',
});

export const defaultVector = (): VectorSettings => ({ width: 750, roundCorners: true });

export const DEFAULT_SLOTS = [
  { key: 'frame', label: 'Frame' },
  { key: 'primary', label: 'Primary' },
  { key: 'secondary', label: 'Secondary' },
  { key: 'accent', label: 'Accent' },
  { key: 'panel', label: 'Panel' },
  { key: 'text', label: 'Text' },
  { key: 'textLight', label: 'Text (light)' },
];

export function defaultRarities(): Rarity[] {
  return [
    { id: 'common', name: 'Common', color: '#8d949c', color2: '#d3d8dd' },
    { id: 'uncommon', name: 'Uncommon', color: '#2f9e6e', color2: '#a6ecc9' },
    { id: 'rare', name: 'Rare', color: '#2f6fd6', color2: '#a9cbff' },
    { id: 'epic', name: 'Epic', color: '#8e3fd6', color2: '#e2b0ff' },
    { id: 'legendary', name: 'Legendary', color: '#e08a12', color2: '#ffe59a' },
  ];
}

export function frontTemplate(paletteId: string): Template {
  return {
    id: uid('t'),
    name: 'Classic Front',
    kind: 'front',
    paletteId,
    elements: [
      makeShape({ name: 'Background (bleed)', x: -40, y: -40, w: 824, h: 1119, fill: solid('$frame'), locked: true }),
      makeShape({ name: 'Rarity frame', x: 16, y: 16, w: 712, h: 1007, radius: 34, fill: linear(135, '@rarity2', '@rarity', '@rarity2'), foil: 'foil', foilFor: ['rare', 'epic', 'legendary'] }),
      makeShape({ name: 'Body', x: 32, y: 32, w: 680, h: 975, radius: 24, fill: linear(90, '$primary', '$secondary') }),
      makeImage({ name: 'Art', field: 'art', x: 56, y: 128, w: 632, h: 440, radius: 14, stroke: solid('$frame'), strokeWidth: 6 }),
      makeEffect('foil', { name: 'Holo foil (Epic+)', x: 59, y: 131, w: 626, h: 434, showFor: ['epic', 'legendary'], foil: 'foil' }),
      makeEffect('sparkles', { name: 'Sparkles (Legendary)', x: 76, y: 146, w: 592, h: 404, count: 18, size: 30, showFor: ['legendary'], seed: 4242, foil: 'foil' }),
      makeShape({
        name: 'Name plate',
        x: 44,
        y: 44,
        w: 656,
        h: 72,
        radius: 16,
        fill: solid('$panel'),
        stroke: solid('$frame'),
        strokeWidth: 5,
        shadow: { color: '#00000066', blur: 10, dx: 0, dy: 4 },
      }),
      makeText({ name: 'Name', field: 'name', text: 'Card Name', x: 70, y: 48, w: 536, h: 64, fontFamily: 'Cinzel', fontWeight: 700, fontSize: 42, minFontSize: 24 }),
      makeShape({
        name: 'Cost gem',
        shape: 'ellipse',
        x: 616,
        y: 36,
        w: 92,
        h: 92,
        fill: radial('$accent', '$primary'),
        stroke: solid('$frame'),
        strokeWidth: 5,
        requireField: 'cost',
        shadow: { color: '#00000066', blur: 10, dx: 0, dy: 4 },
      }),
      makeText({
        name: 'Cost',
        field: 'cost',
        text: '3',
        x: 616,
        y: 36,
        w: 92,
        h: 92,
        fontFamily: 'Cinzel',
        fontWeight: 900,
        fontSize: 54,
        color: '#ffffff',
        align: 'center',
        outlineColor: '$frame',
        outlineWidth: 4,
      }),
      makeShape({ name: 'Type line', shape: 'banner', x: 36, y: 578, w: 672, h: 60, fill: solid('$panel'), stroke: solid('$frame'), strokeWidth: 5 }),
      makeText({ name: 'Type', field: 'type', text: 'Creature — Beast', x: 86, y: 578, w: 520, h: 60, fontFamily: 'Cinzel', fontWeight: 700, fontSize: 28, minFontSize: 18 }),
      makeShape({ name: 'Rarity gem', shape: 'diamond', x: 626, y: 584, w: 48, h: 48, fill: linear(135, '@rarity2', '@rarity'), stroke: solid('$frame'), strokeWidth: 4, foil: 'foil', foilFor: ['rare', 'epic', 'legendary'] }),
      makeShape({ name: 'Text box', x: 56, y: 650, w: 632, h: 284, radius: 14, fill: solid('$panel'), stroke: solid('$frame'), strokeWidth: 4 }),
      makeText({
        name: 'Rules text',
        field: 'rules',
        text: 'Rules text goes here. Use **bold**, *italic* and [[flame]] icons.',
        x: 84,
        y: 664,
        w: 576,
        h: 232,
        multiline: true,
        richText: true,
        fontFamily: 'Lora',
        fontSize: 31,
        lineHeight: 1.28,
        minFontSize: 18,
      }),
      makeShape({
        name: 'Attack badge',
        shape: 'shield',
        x: 36,
        y: 890,
        w: 108,
        h: 126,
        fill: linear(90, '$secondary', '$primary'),
        stroke: solid('$frame'),
        strokeWidth: 5,
        requireField: 'attack',
        shadow: { color: '#00000066', blur: 10, dx: 0, dy: 4 },
      }),
      makeText({
        name: 'Attack',
        field: 'attack',
        text: '2',
        x: 36,
        y: 894,
        w: 108,
        h: 96,
        fontFamily: 'Cinzel',
        fontWeight: 900,
        fontSize: 56,
        color: '#ffffff',
        align: 'center',
        outlineColor: '$frame',
        outlineWidth: 4,
      }),
      makeShape({
        name: 'Health badge',
        shape: 'shield',
        x: 600,
        y: 890,
        w: 108,
        h: 126,
        fill: linear(90, '#f07a7a', '#b3262e'),
        stroke: solid('$frame'),
        strokeWidth: 5,
        requireField: 'health',
        shadow: { color: '#00000066', blur: 10, dx: 0, dy: 4 },
      }),
      makeText({
        name: 'Health',
        field: 'health',
        text: '3',
        x: 600,
        y: 894,
        w: 108,
        h: 96,
        fontFamily: 'Cinzel',
        fontWeight: 900,
        fontSize: 56,
        color: '#ffffff',
        align: 'center',
        outlineColor: '$frame',
        outlineWidth: 4,
      }),
      makeText({
        name: 'Collector line',
        text: '{number}/{total} · {rarity}',
        x: 160,
        y: 956,
        w: 424,
        h: 40,
        fontFamily: 'Inter',
        fontWeight: 700,
        fontSize: 20,
        color: '$textLight',
        align: 'center',
        letterSpacing: 2,
        uppercase: true,
        minFontSize: 12,
      }),
    ],
  };
}

export function backTemplate(paletteId: string): Template {
  return {
    id: uid('t'),
    name: 'Classic Back',
    kind: 'back',
    paletteId,
    elements: [
      makeShape({ name: 'Background (bleed)', x: -40, y: -40, w: 824, h: 1119, fill: solid('$frame'), locked: true }),
      makeShape({ name: 'Border', x: 16, y: 16, w: 712, h: 1007, radius: 34, fill: linear(135, '$accent', '$secondary', '$accent') }),
      makeShape({ name: 'Body', x: 32, y: 32, w: 680, h: 975, radius: 24, fill: radial('$secondary', '$primary', '$frame') }),
      makeEffect('rays', { name: 'Rays', x: 32, y: 32, w: 680, h: 975, color: '$accent', intensity: 0.28, count: 18 }),
      makeShape({ name: 'Outer diamond', shape: 'diamond', x: 152, y: 300, w: 440, h: 440, fill: linear(90, '$secondary', '$primary'), stroke: solid('$accent'), strokeWidth: 10 }),
      makeShape({ name: 'Inner diamond', shape: 'diamond', x: 252, y: 400, w: 240, h: 240, fill: solid('$accent') }),
      makeShape({ name: 'Star', shape: 'star', x: 317, y: 465, w: 110, h: 110, fill: solid('$frame') }),
      makeText({
        name: 'Title',
        text: '{set}',
        x: 72,
        y: 130,
        w: 600,
        h: 100,
        fontFamily: 'Cinzel',
        fontWeight: 900,
        fontSize: 64,
        color: '$accent',
        align: 'center',
        letterSpacing: 4,
        uppercase: true,
        outlineColor: '$frame',
        outlineWidth: 3,
      }),
      makeText({
        name: 'Subtitle',
        text: 'Trading Card Game',
        x: 72,
        y: 820,
        w: 600,
        h: 60,
        fontFamily: 'Cinzel',
        fontWeight: 700,
        fontSize: 28,
        color: '$textLight',
        align: 'center',
        letterSpacing: 8,
        uppercase: true,
      }),
      makeEffect('sparkles', { name: 'Sparkles', x: 60, y: 60, w: 624, h: 919, count: 26, size: 22, color: '$accent', color2: '#ffffff', intensity: 0.7, seed: 99 }),
      makeEffect('vignette', { name: 'Vignette', x: 32, y: 32, w: 680, h: 975, intensity: 0.45 }),
    ],
  };
}

function asset(name: string, a: { dataUrl: string; width: number; height: number }): Asset {
  return { id: uid('a'), name, ...a };
}

const fill = (assetId: string | null) => ({ assetId, zoom: 1, offsetX: 0, offsetY: 0 });

export function blankCard(templateId: string, rarityId: string | null = null): Card {
  return { id: uid('c'), templateId, rarityId, paletteId: null, fields: {}, images: {}, copies: 1, backId: null };
}

export function createStarterProject(name = 'My Card Game'): Project {
  const palettes = [
    { id: uid('p'), name: 'Ember', colors: { frame: '#2a1410', primary: '#b8392a', secondary: '#e8803a', accent: '#ffd166', panel: '#f6ead7', text: '#2b1d14', textLight: '#fff6e8' } },
    { id: uid('p'), name: 'Tide', colors: { frame: '#0f1c2e', primary: '#1f5f9e', secondary: '#3fa6d4', accent: '#a8e6ff', panel: '#e8f2f7', text: '#10202f', textLight: '#f2fbff' } },
    { id: uid('p'), name: 'Grove', colors: { frame: '#142114', primary: '#386f33', secondary: '#86b64a', accent: '#e5d36a', panel: '#eef2df', text: '#1b2616', textLight: '#f6fbe9' } },
    { id: uid('p'), name: 'Void', colors: { frame: '#120d1c', primary: '#4e3180', secondary: '#9064cf', accent: '#f0a6ff', panel: '#ece6f4', text: '#1d1428', textLight: '#f8f0ff' } },
    { id: uid('p'), name: 'Royal', colors: { frame: '#0d1226', primary: '#23306b', secondary: '#3a4fa8', accent: '#f2c14e', panel: '#f5efe0', text: '#151a33', textLight: '#fdf6e3' } },
  ];
  const [ember, tide, grove, voidP, royal] = palettes;
  const front = frontTemplate(ember.id);
  const back = backTemplate(royal.id);

  const aVolcano = asset('Volcano (placeholder)', art.volcano());
  const aSea = asset('Sea (placeholder)', art.sea());
  const aForest = asset('Forest (placeholder)', art.forest());
  const aVoid = asset('Void (placeholder)', art.void());
  const aFlame = asset('flame', art.flame());
  const aShield = asset('shield', art.shield());
  const aDrop = asset('drop', art.drop());

  const backCard: Card = { ...blankCard(back.id), fields: {} };

  const cards: Card[] = [
    {
      ...blankCard(front.id, 'legendary'),
      paletteId: ember.id,
      fields: {
        name: 'Ember Drake',
        cost: '5',
        type: 'Creature — Dragon',
        rules: '**Flying.** When Ember Drake enters, deal 3 [[flame]] damage to any target.\n*Its wings carry the last light of the old sun.*',
        attack: '5',
        health: '4',
      },
      images: { art: fill(aVolcano.id) },
    },
    {
      ...blankCard(front.id, 'rare'),
      paletteId: tide.id,
      fields: {
        name: 'Tidecaller Adept',
        cost: '3',
        type: 'Creature — Mage',
        rules: 'Whenever you cast a spell, gain 1 [[drop]] and draw a card.\n*The sea answers those who listen.*',
        attack: '2',
        health: '3',
      },
      images: { art: fill(aSea.id) },
      copies: 2,
    },
    {
      ...blankCard(front.id, 'common'),
      paletteId: grove.id,
      fields: {
        name: 'Grove Sentinel',
        cost: '2',
        type: 'Creature — Treefolk',
        rules: '**Guard.** Grove Sentinel can block one extra attacker each turn. [[shield]]',
        attack: '1',
        health: '5',
      },
      images: { art: fill(aForest.id) },
      copies: 3,
    },
    {
      ...blankCard(front.id, 'epic'),
      paletteId: voidP.id,
      fields: {
        name: 'Whisper of the Void',
        cost: '4',
        type: 'Spell — Curse',
        rules: 'Destroy target creature. Its controller loses 2 life.\n*It does not speak. It listens back.*',
        attack: '',
        health: '',
      },
      images: { art: fill(aVoid.id) },
    },
    backCard,
  ];

  const now = Date.now();
  const textures = builtinTextures()
    .filter((t) => t.name !== 'Slate texture')
    .map((t) => asset(t.name, t));
  const baseAssets = [aVolcano, aSea, aForest, aVoid, aFlame, aShield, aDrop, ...textures];
  const slots = DEFAULT_SLOTS.map((s) => ({ ...s }));
  const gilded = gildedNightPack({ assets: baseAssets, paletteSlots: slots });
  return {
    version: 1,
    id: uid('proj'),
    name,
    createdAt: now,
    updatedAt: now,
    cardSize: { preset: 'poker', widthMm: 63, heightMm: 88, bleedMm: 3, safeMm: 3, cornerMm: 3 },
    paletteSlots: slots,
    palettes: [...palettes, gilded.palette],
    rarities: defaultRarities(),
    templates: [front, back, ...gilded.templates],
    cards: [...cards, ...gilded.cards],
    assets: [...baseAssets, ...gilded.assets],
    fonts: [],
    defaultBackId: backCard.id,
    pixel: defaultPixel(),
    print: defaultPrint(),
    vector: defaultVector(),
  };
}

/** Fill in any settings added in later versions so old project files keep loading. */
export function migrateProject(p: Project): Project {
  return {
    ...p,
    fonts: p.fonts ?? [],
    pixel: { ...defaultPixel(), ...(p.pixel ?? {}) },
    print: { ...defaultPrint(), ...(p.print ?? {}) },
    vector: { ...defaultVector(), ...(p.vector ?? {}) },
    cards: p.cards.map((c) => ({ ...c, copies: c.copies ?? 1, backId: c.backId ?? null, images: c.images ?? {}, fields: c.fields ?? {} })),
  };
}
