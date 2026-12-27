# SAIBA select and HUD art · HPA-1048

The built-in image generator drew two paired sheets. The exact prompts are in
[portraits.txt](prompts/portraits.txt) and [faces.txt](prompts/faces.txt).
The sheets and unselected crops stay in the ignored `out/` directory.
The game-facing files live under `game/ui/` relative to `art/saiba/`.

## Portrait and faces

- **Portrait** (220 × 406). The inputs were the six-wing key, the concept
  sheet for Kuro and Shiro, and a reference row of cast portraits for scale.
  A extends her palm. B holds the sword across her shoulder.
  Split the sheet in half, key out the blue with SHUWA's pixel pipeline,
  quantize to SAIBA's colours and centre the crop on the hovering figure.
  The sides clip the outer feathers. Both cats and their wind trails fit.
- **Tile** (24 × 60). The city key supplied the everyday look.
  A has a soft gaze and B dips her head. Reduce each head to 74 px high.
  Retain the nose and mouth strokes from the source before cropping around
  the eyes and feather clasp. Fill exposed corners with the blue backdrop.
- **HUD face** (70 × 21). Use the same face prompt and the left head.
  Scale to 112 px high and take the eye strip from (54, 48). The everyday
  face stays on the life bar throughout the match.
- **Name** (80 × 20). SHUWA's bitmap lettering tool spells SAIBA with
  the shared outline and shadow. The I and B glyphs use the same 16 px cap
  height as the rest of the alphabet.

To repeat the crops with the original paired sheets in `art/saiba/out/raw/`
as `portraits.png` and `faces.png`, run `python3 -I art/saiba/tools/ui.py variants`.
This puts the candidates and HUD face in `out/ui/`. New drawings
need new crop coordinates. The owner selected B for both pieces. Copy `out/ui/portrait-b.png`
to `game/ui/portrait.png`, `out/ui/tile-b.png` to `game/ui/tile.png` and `out/ui/hud-face.png`
to `game/ui/hud-face.png`, then run `python3 -I art/saiba/tools/ui.py bands`.

## Costume colours

[palettes.json](../game/ui/palettes.json) maps each base RGB hex value to
eight values in scheme order, starting with the original. The hand-picked
ramps change only the coat, skirt, boots, robe bands and cuirass described in
[the key colour table](../README.md#game-colours). The halo and sword retain
their separate golds. So does the portrait (HPA-1053): `ui.py bands` gives its robe trim the bands' golds,
so the schemes repaint the trim there too, and its halo, sword, pendant, anklets and cats never change. The nameplate is independent of the
fighter palette.

With both keys pulled, run `python3 -I art/saiba/tools/ui.py name schemes`
to rebuild the name and the seven pairs under `ui/schemes/`. Each pair uses
SHUWA's recolour helper on the original city and six-wing keys.
