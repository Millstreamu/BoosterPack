# BoosterPack: things that were hard while building the Rogue card

Written while recreating a finished card design (art, stat badges, two ability rows) as a template. These are listed roughly by how much time each cost.

## Workflow / automation

1. **No headless render or CLI.** Rendering a card needs the dev server and a browser. I loaded the project through `window.__store`, which only exists in dev, and dynamic-imported `/src/render/rasterize.ts`. A script such as `npm run render -- file.boosterpack --mode print` (a Playwright wrapper around `rasterizeCard`) would make batch renders, CI checks and visual diffs easy.
2. **No way to import templates or cards into an existing project.** Only whole project files open, so the Rogue arrives as its own project. Your current project lives in the browser's IndexedDB, so nothing outside the browser can add to it. Ideas: **Templates → Import from .boosterpack**, or a merge when opening a file.
3. **Assets have to be uploaded by hand.** There's no link to Card Art Studio exports, so an art change means export, then upload, then pick it again on each card. A watched folder or a "replace asset from file, keep its id" action would help.

## Template features I had to work around

4. **Stats are typed as repeated icons.** The badge row is `[[attack]][[attack]][[armour]]…` in a text field. That works, but the counts can't be numeric table/CSV columns. A repeat syntax like `[[attack*{atk}]]`, or a "repeat icon N times" element, would make stats data-driven.
5. **Inline icon size and spacing are fixed:** 0.95 × and 1.05 × the font size. Font size is the only control, so badge size and gap can't be set separately. An icon scale and gap setting on rich text would fix this.
6. **No groups or repeaters.** Each ability row is six elements (tile, icon, rule, gem, name, text), copied by hand for row 2. A third ability means six more elements and re-spacing. A group or a "row repeated per field set" would help most.
7. **Corner radius applies to all corners.** The art panel needs rounded tops and square bottoms. The `tab` mask happens to do it. Per-corner radius would be more general.
8. **The star shape has a fixed 5 points.** The ✦ sparkles needed a custom path. Spike count and inner radius settings would cover it.
9. **No line element.** The divider is thin rectangles plus a diamond. A line with end caps, or ornaments in the middle, would be cleaner.

## Small things

* `requireField` only takes one field. The ability row hides on `abilityNName`, and an icon with no name can't be hidden on its own.
* The paper grain effect is very subtle at sensible settings. A texture fill is probably the better way to get the reference's paper look.

---

## Status (7 Dec 2026)

All of the above is now in BoosterPack. See the README for details.

1. **Headless render / CLI:** `npm run render -- file.boosterpack --mode print` (also `vector`, `pixel`, `svg`, `pdf`, `atlas`, `pixel-atlas`, `json`, `csv`). It uses the same exporters as the app via headless Chrome, and `--compare <dir>` does pixel diffs for CI (exit code 1 plus diff images).
2. **Import into an existing project:** File → *Import templates & cards from file…* picks templates (and their cards) from any `.boosterpack`. Palettes, images, fonts and rarities are matched or added, and the import can be undone.
3. **Assets:** *Replace from file…* (or drop on the preview) keeps the asset id. *Link an art folder…* (Chrome/Edge) watches a folder and updates same-named assets when files change, so a Card Art Studio export folder can be linked directly.
4. **Data-driven stats:** template **data fields** plus `[[attack*{attack}]]` repeat syntax. Stats are plain number columns in the Table view and CSV.
5. **Inline icon size / gap / vertical offset** per text element.
6. **Groups and repeaters:** ⌘G to group. *Repeat this group as rows* with spacing, `#` in field keys for the row number, skip a row when a field is empty, and collapse the gap. *Number the field keys* converts an `ability1…` row in one click.
7. **Per-corner radius** on rectangles and rectangle image masks.
8. **Star point count, inner radius and curved sides.** A curved 4-point star at inner radius 0.17 is the same shape as the hand-written ✦ path.
9. **Line / divider element** with end caps and a centre ornament (diamond, dot, ring, sparkle).

Small things: **Needs field** takes several fields (hidden if any is empty). **Grain** has a Contrast setting: new grain effects start at 3× so they show at normal opacity, and existing ones keep their old look. Built-in **paper / canvas / slate** textures are one click away in the texture picker.

Tested by rebuilding the Rogue with these features (repeated ability group ×3, stats from `attack`/`armour`/`energy` numbers, one line element for the divider, 4-point stars, top-only art corners). It renders the same as the original, and blanking a row closes the gap.

**The Rogue example now uses these features** (`examples/rogue/rogue.boosterpack`): 18 elements instead of 26. That's one repeated *Ability row* group, `attack`/`armour`/`energy` numbers driving the badge row, a single divider line, curved-star sparkles and a per-corner art mask. Rendered the same way, it matches the previous version to within 0.01% of pixels. The example PNGs were re-rendered with `npm run render`.
