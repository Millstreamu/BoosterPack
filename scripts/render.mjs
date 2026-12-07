#!/usr/bin/env node
/**
 * Render a .boosterpack project from the command line, using the app's own renderer in headless Chrome.
 *
 *   npm run render -- path/to/project.boosterpack [--mode vector] [--out dir] [options]
 *
 * Run with --help for every option.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODES = ['vector', 'print', 'pixel', 'svg', 'pdf', 'atlas', 'pixel-atlas', 'json', 'csv'];

const HELP = `Render a BoosterPack project without opening the app.

Usage:
  npm run render -- <project.boosterpack> [options]

Modes (--mode):
  vector       PNG per card at --width px (default)          pdf     print sheets PDF (crop marks)
  print        PNG per card at --dpi with bleed, for printers svg     standalone SVG per card
  pixel        pixel-art PNG per card, --scale ×N             atlas / pixel-atlas   sprite sheet + JSON
  json         card data                                      csv     one CSV per template

Options:
  --out <dir>          output folder (default: renders/<project>-<mode>)
  --cards "A,B"        only these cards (names or ids)
  --template <name>    only cards using templates whose name contains this
  --width <px>         vector width (default: project setting)
  --dpi <n>            print resolution (default: project setting)
  --scale <n>          pixel-art upscale (default 1)
  --foil               also write foil / spot-UV masks
  --backs              include card backs
  --no-bleed           print without bleed
  --page a4|letter|a3  PDF page size
  --compare <dir>      compare each PNG with the same file in <dir>; exit 1 if any differ
  --tolerance <pct>    share of pixels allowed to differ in --compare (default 0.1)

Uses your installed Google Chrome. Set BOOSTERPACK_CHROME=/path/to/chrome to use another Chromium browser.`;

function parseArgs(argv) {
  const o = { mode: 'vector', file: null, tolerance: 0.1 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${a} needs a value`);
      return v;
    };
    switch (a) {
      case '-h':
      case '--help':
        o.help = true;
        break;
      case '--mode':
      case '-m':
        o.mode = next();
        break;
      case '--out':
      case '-o':
        o.out = next();
        break;
      case '--cards':
        o.cards = next().split(',').map((s) => s.trim());
        break;
      case '--template':
        o.template = next();
        break;
      case '--width':
        o.width = Number(next());
        break;
      case '--dpi':
        o.dpi = Number(next());
        break;
      case '--scale':
        o.scale = Number(next());
        break;
      case '--page':
        o.page = next();
        break;
      case '--foil':
        o.foil = true;
        break;
      case '--backs':
        o.backs = true;
        break;
      case '--no-bleed':
        o.bleed = false;
        break;
      case '--compare':
        o.compare = next();
        break;
      case '--tolerance':
        o.tolerance = Number(next());
        break;
      default:
        if (a.startsWith('-')) throw new Error(`Unknown option ${a} (see --help)`);
        if (o.file) throw new Error(`Only one project file, got "${o.file}" and "${a}"`);
        o.file = a;
    }
  }
  return o;
}

async function launchChrome(chromium) {
  const exe = process.env.BOOSTERPACK_CHROME;
  const tries = exe ? [{ executablePath: exe }] : [{ channel: 'chrome' }, { channel: 'msedge' }, { channel: 'chromium' }];
  let last;
  for (const t of tries) {
    try {
      return await chromium.launch({ headless: true, ...t });
    } catch (e) {
      last = e;
    }
  }
  throw new Error(`Couldn't start Chrome. Install Google Chrome or set BOOSTERPACK_CHROME.\n${last?.message?.split('\n')[0] ?? ''}`);
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(e.message);
    return 2;
  }
  if (opts.help || !opts.file) {
    console.log(HELP);
    return opts.help ? 0 : 2;
  }
  if (!MODES.includes(opts.mode)) {
    console.error(`Unknown mode "${opts.mode}". One of: ${MODES.join(', ')}`);
    return 2;
  }
  const file = path.resolve(opts.file);
  const json = await fs.readFile(file, 'utf8').catch(() => null);
  if (json === null) {
    console.error(`Can't read ${file}`);
    return 2;
  }
  const outDir = path.resolve(opts.out ?? path.join('renders', `${path.basename(file).replace(/\.boosterpack$/i, '')}-${opts.mode}`));

  const { createServer } = await import('vite');
  const { chromium } = await import('playwright-core');
  const started = Date.now();
  const server = await createServer({ root, logLevel: 'error', clearScreen: false, server: { port: 0, strictPort: false, hmr: false } });
  let browser;
  try {
    await server.listen();
    const url = server.resolvedUrls?.local?.[0];
    if (!url) throw new Error('Vite did not start');
    browser = await launchChrome(chromium);
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error('page error:', e.message));
    await page.goto(new URL('render.html', url).href);
    await page.waitForFunction(() => window.__headless?.ready === true, null, { timeout: 120000 });

    const run = { mode: opts.mode, cards: opts.cards, template: opts.template, backs: opts.backs, width: opts.width, dpi: opts.dpi, scale: opts.scale, foil: opts.foil, bleed: opts.bleed, page: opts.page };
    const res = await page.evaluate(({ json, run }) => window.__headless.run(json, run), { json, run });

    await fs.mkdir(outDir, { recursive: true });
    for (const f of res.files) {
      const dest = path.join(outDir, f.path);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.writeFile(dest, Buffer.from(f.base64, 'base64'));
    }
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    console.log(`Rendered ${res.cards.length} card${res.cards.length === 1 ? '' : 's'} (${opts.mode}) → ${res.files.length} file${res.files.length === 1 ? '' : 's'} in ${path.relative(process.cwd(), outDir) || '.'} (${secs}s)`);

    if (opts.compare) {
      const base = path.resolve(opts.compare);
      let failed = 0;
      for (const f of res.files.filter((x) => x.path.endsWith('.png'))) {
        const baseline = await fs.readFile(path.join(base, f.path)).catch(() => null);
        if (!baseline) {
          console.log(`  new      ${f.path}`);
          continue;
        }
        const cmp = await page.evaluate(({ a, b }) => window.__headless.compare(a, b), { a: f.base64, b: baseline.toString('base64') });
        const pct = cmp.ratio * 100;
        const bad = cmp.sizeMismatch || pct > opts.tolerance;
        if (bad) {
          failed++;
          if (cmp.diff) {
            const dest = path.join(outDir, '_diff', f.path);
            await fs.mkdir(path.dirname(dest), { recursive: true });
            await fs.writeFile(dest, Buffer.from(cmp.diff, 'base64'));
          }
        }
        console.log(`  ${bad ? 'CHANGED ' : 'same    '} ${f.path}${cmp.sizeMismatch ? `  (size ${cmp.sizeMismatch})` : pct > 0 ? `  (${pct.toFixed(3)}% pixels)` : ''}`);
      }
      if (failed) {
        console.log(`${failed} image${failed === 1 ? '' : 's'} changed. Diff images are in ${path.relative(process.cwd(), path.join(outDir, '_diff'))}`);
        return 1;
      }
      console.log('No visual changes.');
    }
    return 0;
  } catch (e) {
    // keep the message, drop Playwright's call log and stack lines
    const msg = String(e?.message ?? e)
      .replace(/^page\.evaluate: (Error: )?/, '')
      .split('\n')
      .filter((l) => l.trim() && !/^\s*at\s/.test(l) && !/^={3,}/.test(l))[0];
    console.error(msg);
    return 1;
  } finally {
    await browser?.close().catch(() => undefined);
    await server.close().catch(() => undefined);
  }
}

main().then((code) => process.exit(code));
