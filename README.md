# BoosterPack: card maker

A local browser app for designing trading/game cards once as a **template**, then filling in each card's text and art.
It exports three ways: **physical print**, **digital (vector/HD)** and **pixel art**.

## Run it

Double-click **`Start BoosterPack.command`**, or run:

```bash
npm install
npm run dev
```

Then open http://localhost:5178. Chrome or Edge is recommended, because **Save** writes straight back to the same `.boosterpack` file there. Other browsers download a copy instead.

To add another project's templates and cards to the open one, use **File → Import templates & cards from file…** (or
**Templates → New → Import from project file…**). Palettes, images, fonts and rarities come along, anything you already
have is reused, and one undo reverses the whole import.

Your work **autosaves in the browser** as you go. Use **File → Save** to keep a `.boosterpack` project file. It's a single file with every image and font embedded, so you can back it up or move it to another computer.

## Publish it on GitHub Pages

The app is a static site, so GitHub Pages can host it. Everything still runs in each visitor's browser and nothing is
uploaded: every visitor gets their own projects, saved in their own browser.

1. Create an empty repository on GitHub (free accounts need it to be public for Pages).
2. Push this folder to its `main` branch.
3. On GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

Every push to `main` then builds and publishes the app (`.github/workflows/deploy-pages.yml`) to
`https://<your-username>.github.io/<repository>/`. The **Actions** tab shows each run. The build uses relative paths, so it also
works from a custom domain or any other static host: upload the `dist` folder that `npm run build` creates.

Projects saved in the browser on the published site are separate from the ones you use locally on `localhost`. To move a project
between them, use **Save** to get a `.boosterpack` file and **Open** it on the other side.

## How it fits together

| Concept | What it does |
|---|---|
| **Template** | The shared layout: text boxes, images, shapes, flares. Edit it in **Template** mode. |
| **Field** | A text or image element marked "Each card sets its own…". Cards fill these in under **Card** mode. |
| **Card** | A template plus its own field values, rarity, palette and print copy count. |
| **Palette** | Named colour slots (Frame, Primary, Accent…). Templates use slots, so each card can pick a different colourway. |
| **Rarity** | Has two colours ("Rarity", "Rarity (light)") any element can use. Elements can be set to **show only for some rarities** (the sample holo foil appears on Epic+ and sparkles on Legendary). |
| **Card back** | A card made from a "back" template. Set one as the project default, or override it per card. |

**Data fields** (Template settings): values cards fill in that aren't drawn by themselves, such as stats. Use them in
text: `[[attack*{attack}]]` draws the attack icon that many times, so stats stay plain numbers in the Table view and CSV.
Inline icon size, gap and vertical offset are set per text element (multiples of the font size).

**Groups and repeaters:** select elements and press **⌘G**. Clicking any member on the canvas selects the whole group
(⌘-click picks one element). Tick **Repeat this group as rows** to draw it N times with a spacing. In field keys, `#` is
the row number: `ability#Name` reads `ability1Name`, `ability2Name`… A row can be skipped when a field is empty, and the
rows below close the gap. *Number the field keys* converts an existing `ability1…` row for you.
"Needs field" visibility rules can list several fields; the element hides if any is empty.

**Text tricks:** `**bold**`, `*italic*`, `[[icon name]]` (any image in Assets, drawn inline) and coloured words:
`[#e0533d]30 damage[/]`, `[$accent]palette colour[/]`, `[@rarity]rarity colour[/]` or `[color=red]…[/color]`.
Placeholders work in any text: `{rarity}`, `{number}`, `{total}`, `{set}` or any field key, e.g. `{attack}/{health}`.
Add `:N` to zero-pad numbers: `{number:2}/{total:2}` → `01/64`.

**Shapes:** rectangle, ellipse, triangle, diamond, hexagon, octagon, star, shield, ribbon banner, pointed banner,
pennant/bookmark, chevron, cut corners, inverted corners, tab, heart, cross, **line / divider** (end caps: dot, diamond,
arrow, bar, round; centre ornament: diamond, dot, ring, sparkle), and **custom path**: paste SVG path data
or load an `.svg` file (its shapes and transforms are flattened into one recolourable shape). Image masks can use any of them.
Rectangles (and rectangle image masks) can have a different radius on each corner, and stars take any number of points,
an inner radius and optional **curved sides** (4 curved points with inner radius ~0.17 makes a ✦ sparkle).

**Fills:** solid, linear/radial gradient, **pattern** (dots, stripes, grid, checker, diamonds, waves) or **texture**
(any image tiled, optionally recoloured to one colour). Built-in **paper**, **canvas** and **slate** textures can be
added from the texture picker in one click.

**Layer effects** (shapes, text and images): drop shadow, outer glow, inner shadow, and bevel & emboss with an optional
metallic shine. A negative bevel depth presses the shape in, for embossed card backs.

**Recolour images:** colourise, 3-colour gradient map (gold/silver/bronze/rarity presets) or solid silhouette. Draw an
ornate frame once in grey, and it can turn gold, silver or the card's rarity colour automatically.

**Sample:** new projects include *Gilded Night*, a dark-and-gold front and back built only from these features.
Add it to an existing project from **Templates → New → Gilded Night**.
"Needs field" hides an element when a field is empty, e.g. stat badges on spells.

**Flares/effects:** glow, sparkles, light rays, shine streak, holo foil, vignette, grain (with a contrast setting; new grain
starts at 3× so it shows at normal opacity, older projects keep their look), bokeh, halftone dots (with a fade), plus any
blend mode. Effects can be clipped to any shape.

**Foil / spot UV:** set any element's *Foil role* to **Foil** (optionally only for some rarities). Elements drawn on top block the foil
beneath them unless set to *Ignored* (effects are ignored by default). Each card can also follow the template, have **no foil**, or be
**whole-card foil**. The ✦ **Foil** button on the canvas shows foil areas with an animated shimmer. Masks export as:
* print: black-on-white (or white-on-black) PNGs at print DPI with bleed, or mask pages in the PDF that line up with each fronts page;
* digital/pixel: white-on-transparent `.foil.png` / `.foil.svg` per card, and `sheet.foil.png` matching the sprite sheet, ready to drive a shader.

## The three outputs

* **Print:** shows bleed, trim and safe-area guides. Exports PDF sheets (A4/Letter/A3, crop marks, mirrored back pages for double-sided printing, copy counts) or one PNG per card at 300/600 DPI with bleed, tagged with its DPI for online print services.
* **Digital:** SVG (fonts and images embedded) or PNG at any width with transparent rounded corners, or a sprite sheet plus JSON frame map.
* **Pixel:** the same layout re-rendered at a low resolution (default 256×358) with a pixel font, hard edges and optional palette reduction and dithering. In pixel preview, moving, resizing or changing font size **only affects the pixel version**, so you can tidy it without touching the HD design. Exports as PNGs or a sprite sheet at 1–8× nearest-neighbour scale.
* **Data:** `cards.json` (included with every image export) or CSV. The **Table** view edits many cards at once and imports CSV/TSV, including rows pasted from a spreadsheet.

## Assets that stay up to date

* **Replace from file…** (or drop an image on the preview) in the Assets panel swaps the picture but keeps the asset, so
  every card using it updates.
* **Link an art folder…** (Chrome/Edge): images in that folder update assets with the same name (ignoring the extension)
  within a couple of seconds of being saved. Re-export `attack.png` from your art tool and every attack badge updates.
  **Import N new** adds images that aren't in the project yet. The link is remembered per project; after a restart the
  browser asks once to allow reading the folder again.

## Command-line rendering

`npm run render` renders a `.boosterpack` file with the app's own renderer in headless Chrome. No app window or open
project is needed, so it suits batch renders and CI.

```bash
npm run render -- examples/rogue/rogue.boosterpack --mode vector --width 1024
```

Modes: `vector` (PNG), `print` (PNG at `--dpi`, with bleed), `pixel` (`--scale`), `svg`, `pdf` (print sheets), `atlas`,
`pixel-atlas`, `json`, `csv`. Other options: `--out <dir>` (default `renders/<project>-<mode>`), `--cards "A,B"`,
`--template <name>`, `--foil`, `--backs`, `--no-bleed`, `--page a4|letter|a3`. Run with `--help` for the full list.

Visual diffs: `--compare <dir>` compares each PNG with the same file in another folder, writes red-highlighted diff
images to `<out>/_diff`, and exits with code 1 if more than `--tolerance` percent of pixels changed (default 0.1).

```bash
npm run render -- my.boosterpack --out renders/new --compare renders/baseline
```

It uses your installed Google Chrome; set `BOOSTERPACK_CHROME=/path/to/browser` to use another Chromium browser.

## Shortcuts

| Key | Action |
|---|---|
| ⌘Z / ⇧⌘Z | Undo / redo |
| ⌘S / ⇧⌘S | Save / save as |
| ⌘E | Export |
| T | Toggle Card / Template mode |
| 1 / 2 / 3 | Print / Digital / Pixel preview |
| ⌘D | Duplicate element (template) or card |
| ⌘G / ⇧⌘G | Group / ungroup |
| ⌘C / ⌘V | Copy / paste elements (works across templates) |
| Arrows (+⇧) | Nudge 1px (10px) |
| ⌫ | Delete element |
| Alt-click | Select the element underneath |
| ⌘-click | Select one element inside a group |
| Space-drag, scroll | Pan · ⌘-scroll to zoom |

## Notes

* Design units are pixels at 300 DPI (63×88 mm poker card = 744×1039).
* Print files are RGB. Most print-on-demand shops accept RGB PNG/PDF; if yours needs CMYK, convert the PDF in their tool or in Acrobat/Affinity.
* Built with Vite, React, TypeScript, jsPDF and JSZip. Fonts are bundled locally from Fontsource (OFL), so no internet is needed.
