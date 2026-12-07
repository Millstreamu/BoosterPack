# Shared card creation workflow

Card Art Studio is the editable artwork source; BoosterPack is the card assembly source. Keep both originals in GitHub.

1. Agree on class name, equipment capacity (weapon, shield, armour, quick, magic), two abilities and art direction.
2. Save editable Card Art Studio JSON and exported SVG/PNG under `examples/<class>/` in Millstreamu/card-art-studio. Equipment icons are under `examples/equipment/`. Use consistent asset names. Import JSON via Gallery > Import file. Artwork can also be exported on iPad and imported or replaced in BoosterPack.
3. Build a `.boosterpack` JSON project with embedded images, a reusable Class Card template, 63 x 88 mm card and 3 mm bleed. Use the existing equipment trial as a starting point. Preserve original projects. Use a unique project ID for each published revision so local edits are not overwritten. Use lowercase letters, numbers and hyphens for path segments.
4. Commit the project under `examples/<project>/<card>.boosterpack` in this repository. The Pages workflow publishes all such project files. Example: `https://millstreamu.github.io/BoosterPack/?project=equipment-trial/rogue`.
5. Verify Actions build/deploy succeeds and open the direct link in a real browser. Inspect artwork, badge quantities, ability text, crop, print bleed and export. Do not mark visual review complete without seeing the rendered card.
6. Browser changes are local. To share them, use File > Save as and commit or upload the resulting project file. Do not put secrets or unpublished private assets into the public repositories. New revisions should use distinct filenames and project IDs; existing browser copies remain intact.

Artwork app: https://millstreamu.github.io/card-art-studio/index.html?v=2

The Rogue trial retains example abilities, not final game rules. Automatic writeback from browser to GitHub is not implemented.
