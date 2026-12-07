# Rogue card

`rogue.boosterpack` is a BoosterPack project with one template, **Class Card**, and one card, **Rogue**. It recreates the reference card on a poker-size card (63 × 88 mm, 3 mm bleed).

Open it with **File → Open**, or bring the template into another project with **File → Import templates & cards from file…**. The `rogue-*.png` files are renders made with BoosterPack's own renderer (digital at 1024 px, print at 300 DPI with bleed, and pixel). Re-make them with:

```bash
npm run render -- examples/rogue/rogue.boosterpack --mode vector --width 1024
npm run render -- examples/rogue/rogue.boosterpack --mode print
npm run render -- examples/rogue/rogue.boosterpack --mode pixel
```

## Fields each card sets

| Field | What it is |
|---|---|
| `name` | Title in the banner |
| `art` | Illustration (fills the top panel, drag to reframe) |
| `attack`, `armour`, `energy` | Stat numbers. The badge row draws that many of each icon: `[[attack*{attack}]][[armour*{armour}]][[energy*{energy}]]`. It auto-shrinks if you add more. |
| `ability1Icon` / `ability1Name` / `ability1Text` | First ability row. |
| `ability2Icon` / `ability2Name` / `ability2Text` | Second ability row. |

The two ability rows are one group, **Ability row**, set to repeat. Its field keys use `#` for the row number (`ability#Name` → `ability1Name`, `ability2Name`). A row with no name is skipped and the rows below move up. The icon also hides when a row has a name but no icon. To allow a third ability, select the group, set **Rows** to 3 and tighten the row spacing (two rows fill the space under the divider at the current size). The card will then show `ability3…` fields.

Colours come from the **Dusk** palette (frame, tile purple, divider mauve, cream panel, text), so a new palette gives a new colourway for another class.

## How it's built

* **Divider:** one line element with a diamond ornament. Its colour fades to transparent at both ends.
* **Title sparkles:** 4-point stars with curved sides.
* **Art panel:** a rectangle mask with rounded top corners only (per-corner radius).
* **Paper look:** a grain effect at 18% on multiply, clipped to the card.

## Art

All six images (scene, three stat badges, two ability glyphs) were drawn as Card Art Studio drawings. They live in `card-art-studio/examples/rogue/`. Use **Gallery → Import file** with `rogue-drawings-backup.json` to get all six back as editable drawings.

To keep the card in sync with the drawings, export them as PNGs into one folder, named like the assets (`attack.png`, `armour.png`, `energy.png`…). Then use **Assets → Link an art folder…** in BoosterPack: re-exporting a drawing updates it on the card automatically. For a one-off change, **Assets → Replace from file…** swaps an image and keeps every card using it.
