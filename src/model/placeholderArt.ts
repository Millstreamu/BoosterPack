/** Procedural placeholder artwork so a new project looks like something straight away. */
import { rng, svgDataUrl } from './util';

const W = 1200;
const H = 820;

function wrap(body: string, defs = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>${defs}</defs>${body}</svg>`;
}

function ridge(seed: number, baseY: number, amp: number, steps: number, jag = 0.5): string {
  const r = rng(seed);
  let d = `M0,${H}L0,${baseY}`;
  for (let i = 1; i <= steps; i++) {
    const x = (i / steps) * W;
    const y = baseY - amp * (0.3 + r() * 0.7) * (i % 2 ? 1 : jag);
    d += `L${x.toFixed(0)},${y.toFixed(0)}`;
  }
  return d + `L${W},${H}Z`;
}

function stars(seed: number, n: number, maxY: number, color = '#ffffff') {
  const r = rng(seed);
  let s = '';
  for (let i = 0; i < n; i++) {
    s += `<circle cx="${(r() * W).toFixed(0)}" cy="${(r() * maxY).toFixed(0)}" r="${(0.8 + r() * 2.2).toFixed(1)}" fill="${color}" opacity="${(0.4 + r() * 0.6).toFixed(2)}"/>`;
  }
  return s;
}

export function volcanoArt() {
  const r = rng(7);
  let embers = '';
  for (let i = 0; i < 70; i++) {
    embers += `<circle cx="${(420 + r() * 400).toFixed(0)}" cy="${(80 + r() * 380).toFixed(0)}" r="${(2 + r() * 5).toFixed(1)}" fill="#ffd27a" opacity="${(0.4 + r() * 0.6).toFixed(2)}"/>`;
  }
  return wrap(
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>
     <circle cx="600" cy="300" r="320" fill="url(#halo)"/>
     <path d="${ridge(3, 560, 120, 9)}" fill="#5a1d14"/>
     <path d="M250,${H}L520,330L560,350L600,320L640,345L680,330L950,${H}Z" fill="#2c0e0a"/>
     <path d="M560,350L600,320L640,345L620,420L600,520L585,420Z" fill="url(#lava)"/>
     <path d="${ridge(11, 700, 90, 12)}" fill="#1a0806"/>
     ${embers}`,
    `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a0b12"/><stop offset="0.55" stop-color="#b8381c"/><stop offset="1" stop-color="#f39a3b"/></linearGradient>
     <radialGradient id="halo"><stop offset="0" stop-color="#ffcf6b" stop-opacity="0.9"/><stop offset="1" stop-color="#ff7a2b" stop-opacity="0"/></radialGradient>
     <linearGradient id="lava" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2a8"/><stop offset="1" stop-color="#ff5a1f"/></linearGradient>`,
  );
}

export function seaArt() {
  let waves = '';
  const cols = ['#1b4f7a', '#16426a', '#103456', '#0a2742'];
  cols.forEach((c, k) => {
    const y0 = 470 + k * 85;
    let d = `M0,${H}L0,${y0}`;
    for (let x = 0; x <= W; x += 40) d += `L${x},${(y0 + Math.sin(x / 70 + k * 1.7) * (16 + k * 4)).toFixed(0)}`;
    waves += `<path d="${d}L${W},${H}Z" fill="${c}"/>`;
  });
  return wrap(
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>
     ${stars(5, 120, 420)}
     <circle cx="820" cy="210" r="190" fill="url(#halo)"/>
     <circle cx="820" cy="210" r="92" fill="#eaf6ff"/>
     <rect x="740" y="455" width="160" height="10" rx="5" fill="#eaf6ff" opacity="0.5"/>
     <rect x="770" y="490" width="100" height="8" rx="4" fill="#eaf6ff" opacity="0.35"/>
     ${waves}`,
    `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#06122a"/><stop offset="1" stop-color="#1f6f9e"/></linearGradient>
     <radialGradient id="halo"><stop offset="0" stop-color="#bfe9ff" stop-opacity="0.6"/><stop offset="1" stop-color="#bfe9ff" stop-opacity="0"/></radialGradient>`,
  );
}

export function forestArt() {
  const r = rng(21);
  let trees = '';
  for (let layer = 0; layer < 3; layer++) {
    const col = ['#4d7a3a', '#2f5a2a', '#1b3a1b'][layer];
    const baseY = 560 + layer * 90;
    for (let i = 0; i < 18; i++) {
      const x = r() * W;
      const h = 160 + r() * 140 + layer * 40;
      const w = h * 0.42;
      trees += `<path d="M${x.toFixed(0)},${(baseY - h).toFixed(0)}L${(x + w / 2).toFixed(0)},${baseY}L${(x - w / 2).toFixed(0)},${baseY}Z" fill="${col}"/>`;
    }
    trees += `<rect x="0" y="${baseY}" width="${W}" height="${H - baseY}" fill="${col}"/>`;
  }
  return wrap(
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>
     <circle cx="300" cy="230" r="260" fill="url(#halo)"/>
     <circle cx="300" cy="230" r="80" fill="#fff6cf"/>
     <path d="${ridge(9, 480, 160, 7, 0.7)}" fill="#8fb36a" opacity="0.7"/>
     ${trees}`,
    `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fd3c7"/><stop offset="1" stop-color="#f3e7a5"/></linearGradient>
     <radialGradient id="halo"><stop offset="0" stop-color="#fffbe0" stop-opacity="0.9"/><stop offset="1" stop-color="#fffbe0" stop-opacity="0"/></radialGradient>`,
  );
}

export function voidArt() {
  let rings = '';
  for (let i = 0; i < 9; i++) {
    rings += `<ellipse cx="600" cy="400" rx="${80 + i * 55}" ry="${30 + i * 22}" fill="none" stroke="#c58cff" stroke-opacity="${(0.55 - i * 0.05).toFixed(2)}" stroke-width="${6 - i * 0.5}" transform="rotate(${-18 + i * 4} 600 400)"/>`;
  }
  return wrap(
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>
     ${stars(13, 160, H, '#f0dcff')}
     <circle cx="600" cy="400" r="340" fill="url(#halo)"/>
     ${rings}
     <path d="M600,190L690,400L600,610L510,400Z" fill="url(#gem)"/>
     <path d="M600,190L690,400L600,400Z" fill="#ffffff" opacity="0.25"/>`,
    `<radialGradient id="sky" cx="0.5" cy="0.5" r="0.8"><stop offset="0" stop-color="#3b1a63"/><stop offset="1" stop-color="#0b0614"/></radialGradient>
     <radialGradient id="halo"><stop offset="0" stop-color="#d59bff" stop-opacity="0.55"/><stop offset="1" stop-color="#d59bff" stop-opacity="0"/></radialGradient>
     <linearGradient id="gem" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6d6ff"/><stop offset="1" stop-color="#7a3cc8"/></linearGradient>`,
  );
}

export function backArt() {
  return wrap(
    `<rect width="${W}" height="${H}" fill="#1a1230"/>${stars(31, 200, H, '#ffe9b0')}`,
  );
}

export function flameIcon() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><defs><linearGradient id="g" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#d8331b"/><stop offset="1" stop-color="#ffb02e"/></linearGradient></defs><path d="M64 6C70 34 100 46 100 80c0 22-16 40-36 40S28 102 28 80c0-16 8-26 16-34 0 14 6 22 14 24C52 50 56 26 64 6Z" fill="url(#g)" stroke="#5a1408" stroke-width="6" stroke-linejoin="round"/><path d="M64 70c8 10 14 16 14 28 0 9-6 16-14 16s-14-7-14-16c0-10 8-16 14-28Z" fill="#ffe28a"/></svg>`;
}

export function shieldIcon() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><path d="M64 8 108 22v36c0 30-20 52-44 62C40 110 20 88 20 58V22Z" fill="#7fa7d9" stroke="#1d2f4a" stroke-width="7" stroke-linejoin="round"/><path d="M64 20v88C46 98 32 80 32 58V30Z" fill="#ffffff" opacity="0.35"/></svg>`;
}

export function dropIcon() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><path d="M64 8C80 40 104 58 104 84a40 40 0 0 1-80 0C24 58 48 40 64 8Z" fill="#3aa3e0" stroke="#0e2f4a" stroke-width="7" stroke-linejoin="round"/><path d="M48 80c0 12 6 20 16 22" fill="none" stroke="#ffffff" stroke-width="7" stroke-linecap="round" opacity="0.6"/></svg>`;
}

export const art = {
  volcano: () => ({ dataUrl: svgDataUrl(volcanoArt()), width: W, height: H }),
  sea: () => ({ dataUrl: svgDataUrl(seaArt()), width: W, height: H }),
  forest: () => ({ dataUrl: svgDataUrl(forestArt()), width: W, height: H }),
  void: () => ({ dataUrl: svgDataUrl(voidArt()), width: W, height: H }),
  flame: () => ({ dataUrl: svgDataUrl(flameIcon()), width: 128, height: 128 }),
  shield: () => ({ dataUrl: svgDataUrl(shieldIcon()), width: 128, height: 128 }),
  drop: () => ({ dataUrl: svgDataUrl(dropIcon()), width: 128, height: 128 }),
};

// ---------------------------------------------------------------------------
// "Gilded Night" sample: greyscale ornaments meant to be recoloured in the app
// ---------------------------------------------------------------------------

const f1 = (v: number) => v.toFixed(1);

/** Full-card ornate frame in greys, transparent in the middle. Recolour it to gold, silver or rarity. */
export function filigreeFrameSvg(W = 744, H = 1039) {
  const o = 14;
  const band = 20;
  const r = 30;
  const rr = (x: number, y: number, w: number, h: number, rad: number) =>
    `M${x + rad},${y}H${x + w - rad}A${rad},${rad} 0 0 1 ${x + w},${y + rad}V${y + h - rad}A${rad},${rad} 0 0 1 ${x + w - rad},${y + h}H${x + rad}A${rad},${rad} 0 0 1 ${x},${y + h - rad}V${y + rad}A${rad},${rad} 0 0 1 ${x + rad},${y}Z`;
  const bandPath = rr(o, o, W - 2 * o, H - 2 * o, r) + rr(o + band, o + band, W - 2 * (o + band), H - 2 * (o + band), r - band / 2);
  const star = (cx: number, cy: number, s: number) => {
    const k = s * 0.22;
    return `M${cx},${cy - s}L${cx + k},${cy - k}L${cx + s},${cy}L${cx + k},${cy + k}L${cx},${cy + s}L${cx - k},${cy + k}L${cx - s},${cy}L${cx - k},${cy - k}Z`;
  };
  // one corner ornament drawn at the top-left; the others are mirrored copies
  const corner = `
    <path d="M70,46 C120,40 160,54 176,82 C186,100 176,122 156,122 C138,122 132,104 144,96 C152,91 160,98 156,106" fill="none" stroke="url(#metal)" stroke-width="7" stroke-linecap="round"/>
    <path d="M46,70 C40,120 54,160 82,176 C100,186 122,176 122,156 C122,138 104,132 96,144 C91,152 98,160 106,156" fill="none" stroke="url(#metal)" stroke-width="7" stroke-linecap="round"/>
    <path d="M70,46 C120,40 160,54 176,82 C186,100 176,122 156,122 C138,122 132,104 144,96 C152,91 160,98 156,106" fill="none" stroke="#151515" stroke-width="1.5" stroke-linecap="round" opacity="0.7"/>
    <path d="M46,70 C40,120 54,160 82,176 C100,186 122,176 122,156 C122,138 104,132 96,144 C91,152 98,160 106,156" fill="none" stroke="#151515" stroke-width="1.5" stroke-linecap="round" opacity="0.7"/>
    <circle cx="58" cy="58" r="34" fill="url(#metal)" stroke="#161616" stroke-width="3"/>
    <circle cx="58" cy="58" r="25" fill="#3a3a3a" stroke="#e8e8e8" stroke-width="2"/>
    <path d="${star(58, 58, 22)}" fill="url(#metalLight)" stroke="#202020" stroke-width="1.5"/>`;
  const edge = (cx: number, cy: number, rot: number) => `
    <g transform="translate(${cx} ${cy}) rotate(${rot})">
      <path d="M-90,0 C-60,-4 -40,-16 -20,-22 L0,-30 L20,-22 C40,-16 60,-4 90,0 C60,4 40,10 20,12 L0,16 L-20,12 C-40,10 -60,4 -90,0Z" fill="url(#metal)" stroke="#161616" stroke-width="2.5"/>
      <path d="${star(0, -4, 14)}" fill="url(#metalLight)" stroke="#202020" stroke-width="1.2"/>
    </g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="metal" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f4f4f4"/><stop offset="0.3" stop-color="#8c8c8c"/><stop offset="0.5" stop-color="#fafafa"/>
      <stop offset="0.72" stop-color="#5c5c5c"/><stop offset="1" stop-color="#dcdcdc"/>
    </linearGradient>
    <linearGradient id="metalLight" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#b8b8b8"/><stop offset="1" stop-color="#efefef"/>
    </linearGradient>
    <linearGradient id="band" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e6e6e6"/><stop offset="0.25" stop-color="#7d7d7d"/><stop offset="0.5" stop-color="#f2f2f2"/>
      <stop offset="0.75" stop-color="#6a6a6a"/><stop offset="1" stop-color="#d0d0d0"/>
    </linearGradient>
  </defs>
  <path d="${bandPath}" fill="url(#band)" fill-rule="evenodd" stroke="#141414" stroke-width="2.5"/>
  <path d="${rr(o + band + 10, o + band + 10, W - 2 * (o + band + 10), H - 2 * (o + band + 10), r - band)}" fill="none" stroke="#cfcfcf" stroke-width="2.5"/>
  <path d="${rr(o + band + 10, o + band + 10, W - 2 * (o + band + 10), H - 2 * (o + band + 10), r - band)}" fill="none" stroke="#111" stroke-width="1" opacity="0.6" transform="translate(1.5 1.5)"/>
  <g>${corner}</g>
  <g transform="translate(${W} 0) scale(-1 1)">${corner}</g>
  <g transform="translate(0 ${H}) scale(1 -1)">${corner}</g>
  <g transform="translate(${W} ${H}) scale(-1 -1)">${corner}</g>
  ${edge(W / 2, o + band / 2, 0)}
  ${edge(W / 2, H - o - band / 2, 180)}
</svg>`;
}

/** Tileable grey stone texture (recolour it with a texture fill). */
export function slateTextureSvg(size = 512) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <filter id="n" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="0.008 0.014" numOctaves="5" seed="11" stitchTiles="stitch" result="a"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" stitchTiles="stitch" result="b"/>
    <feComposite in="a" in2="b" operator="arithmetic" k1="0" k2="0.85" k3="0.25" k4="-0.05"/>
    <feColorMatrix type="saturate" values="0"/>
    <feComponentTransfer><feFuncR type="linear" slope="1.7" intercept="-0.35"/><feFuncG type="linear" slope="1.7" intercept="-0.35"/><feFuncB type="linear" slope="1.7" intercept="-0.35"/><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer>
  </filter>
  <rect width="${size}" height="${size}" filter="url(#n)"/>
</svg>`;
}

/** White rune ring on transparent, for embossing into a card back. */
export function runeRingSvg(size = 600) {
  const c = size / 2;
  const r = rng(77);
  let glyphs = '';
  const n = 28;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rad = size * 0.36;
    const gx = c + Math.cos(a) * rad;
    const gy = c + Math.sin(a) * rad;
    let d = '';
    const h = size * 0.035;
    d += `M0,${-h}L0,${h}`;
    for (let k = 0; k < 2; k++) {
      const y0 = (r() - 0.5) * h * 1.6;
      const dir = r() < 0.5 ? -1 : 1;
      d += `M0,${f1(y0)}L${f1(dir * h * 0.7)},${f1(y0 + (r() - 0.5) * h)}`;
    }
    glyphs += `<path d="${d}" transform="translate(${f1(gx)} ${f1(gy)}) rotate(${f1((a * 180) / Math.PI + 90)})" stroke="#fff" stroke-width="${f1(size * 0.008)}" stroke-linecap="round" fill="none"/>`;
  }
  let spokes = '';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r1 = size * (i % 2 ? 0.2 : 0.14);
    const r2 = size * 0.3;
    spokes += `<line x1="${f1(c + Math.cos(a) * r1)}" y1="${f1(c + Math.sin(a) * r1)}" x2="${f1(c + Math.cos(a) * r2)}" y2="${f1(c + Math.sin(a) * r2)}" stroke="#fff" stroke-width="${f1(size * 0.005)}"/>`;
  }
  const ring = (rad: number, w: number) => `<circle cx="${c}" cy="${c}" r="${f1(size * rad)}" fill="none" stroke="#fff" stroke-width="${f1(size * w)}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  ${ring(0.46, 0.012)}${ring(0.43, 0.005)}${ring(0.3, 0.008)}${ring(0.2, 0.004)}${ring(0.12, 0.006)}
  ${glyphs}${spokes}
</svg>`;
}

/** Eight-point compass star as path data (for a custom-path shape). */
export function compassStarPath() {
  const pts: string[] = [];
  for (let i = 0; i < 16; i++) {
    const a = ((i * 22.5 - 90) * Math.PI) / 180;
    const rad = i % 4 === 0 ? 100 : i % 2 === 0 ? 58 : 20;
    pts.push(`${f1(100 + Math.cos(a) * rad)},${f1(100 + Math.sin(a) * rad)}`);
  }
  return `M${pts.join('L')}Z`;
}

export const gildedArt = {
  frame: () => ({ dataUrl: svgDataUrl(filigreeFrameSvg()), width: 744, height: 1039 }),
  slate: () => ({ dataUrl: svgDataUrl(slateTextureSvg()), width: 512, height: 512 }),
  runes: () => ({ dataUrl: svgDataUrl(runeRingSvg()), width: 600, height: 600 }),
};

// ---------------------------------------------------------------------------
// Built-in textures (greyscale, meant for texture fills with "Recolour to one colour")
// ---------------------------------------------------------------------------

/** Paper: soft mottling plus fine fibres. Tileable. */
export function paperTextureSvg(size = 512) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <filter id="p" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="4" seed="5" stitchTiles="stitch" result="m"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.9 0.05" numOctaves="2" seed="9" stitchTiles="stitch" result="f"/>
    <feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="1" seed="2" stitchTiles="stitch" result="g"/>
    <feComposite in="m" in2="f" operator="arithmetic" k2="0.6" k3="0.3" result="mf"/>
    <feComposite in="mf" in2="g" operator="arithmetic" k2="0.8" k3="0.25" k4="-0.02"/>
    <feColorMatrix type="saturate" values="0"/>
    <feComponentTransfer><feFuncR type="linear" slope="0.9" intercept="0.06"/><feFuncG type="linear" slope="0.9" intercept="0.06"/><feFuncB type="linear" slope="0.9" intercept="0.06"/><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer>
  </filter>
  <rect width="${size}" height="${size}" filter="url(#p)"/>
</svg>`;
}

/** Woven canvas / linen. Tileable. */
export function canvasTextureSvg(size = 256) {
  const step = 4;
  let lines = '';
  for (let i = 0; i < size; i += step) {
    lines += `<rect x="0" y="${i}" width="${size}" height="${step / 2}" fill="#000" opacity="0.10"/>`;
    lines += `<rect x="${i}" y="0" width="${step / 2}" height="${size}" fill="#fff" opacity="0.12"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <filter id="n" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="0.05 0.8" numOctaves="2" seed="4" stitchTiles="stitch"/>
    <feColorMatrix type="saturate" values="0"/>
    <feComponentTransfer><feFuncR type="linear" slope="0.7" intercept="0.17"/><feFuncG type="linear" slope="0.7" intercept="0.17"/><feFuncB type="linear" slope="0.7" intercept="0.17"/><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer>
  </filter>
  <rect width="${size}" height="${size}" filter="url(#n)"/>
  ${lines}
</svg>`;
}

export const builtinTextures = () => [
  { name: 'Paper texture', dataUrl: svgDataUrl(paperTextureSvg()), width: 512, height: 512 },
  { name: 'Canvas texture', dataUrl: svgDataUrl(canvasTextureSvg()), width: 256, height: 256 },
  { name: 'Slate texture', dataUrl: svgDataUrl(slateTextureSvg()), width: 512, height: 512 },
];
