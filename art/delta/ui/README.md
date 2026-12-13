# DELTA's select and HUD art

His own select-screen, Menu and HUD art (HPA-1006), drawn for him so nothing here is cut from the game. The pieces the game reads
are in `../game/ui/`, laid out like SHUWA's and TOPPA's; only the scheme previews stay here. His spec (`../game/spec.json`, `ui`)
already names them, so they replaced HPA-1008's stand-ins in place.

| File                       | Size    | What it is                                                                         |
| -------------------------- | ------- | ---------------------------------------------------------------------------------- |
| `../game/ui/portrait.png`  | 194×450 | Select portrait, beside the grid while his cell is hovered, and his guide's hero   |
| `../game/ui/tile.png`      | 24×60   | Grid face tile, filled edge to edge (his cell, seat 44; the Menu and summon grids) |
| `../game/ui/hud-face.png`  | 70×21   | HUD face beside his life bar, see-through outside his head                         |
| `../game/ui/name.png`      | 84×20   | "DELTA" name lettering                                                             |
| `../game/ui/palettes.json` |         | His eight colour schemes: each colour his art uses, in all eight                   |
| `schemes/armed-<n>.png`    | 148×214 | Schemes 2 to 8 on his armoured key sprite (`../sprites/armed-idle.png`)            |
| `schemes/plain-<n>.png`    | 144×220 | Schemes 2 to 8 on his plain key sprite (`../sprites/idle.png`)                     |
| `schemes/portrait-<n>.png` | 194×450 | Schemes 2 to 8 on his portrait (`../game/ui/portrait.png`)                         |

All of it is made by `../tools/ui.py` (python3 with numpy, scipy and pillow), on his sprites' clean-up (`../tools/delta.py`) and
the select-art code he shares with SHUWA and TOPPA (`art/shuwa/tools/select_art.py`: the lettering, a scheme applied to a
drawing, and the tile and HUD cut from a drawing of his head):

```sh
dvc pull -j 4 art/delta/refs.dvc               # his key drawings (the faces' source)
# out/raw/armed-win.png and win.png: HPA-1005's drawings (not committed; copies in the project files, delta/hpa-1006/raw/)
python3 -I art/delta/tools/ui.py variants     # every variant cleaned up, into out/ui/, and out/ui/picks.png (not committed)
python3 -I art/delta/tools/ui.py pick a a     # the picked portrait and face, into game/ui/
python3 -I art/delta/tools/ui.py name schemes # the lettering and the colour schemes, drawn in code
dvc add art/delta/game/ui/*.png art/delta/ui/schemes && dvc push   # then commit the pointers
```

## Portrait

The portrait is his win drawing in the cosplay (`armed-win`, HPA-1005's batch `armed`, `../prompts/armed-win.txt`): standing
upright, the lance planted upright in his right hand, his left lifting the crystal on its cord to his chin as he looks down at it,
puzzled, as if he does not know what it is: the ticket's brief, already drawn. The image API had no credit left when new
portraits were to be drawn (HPA-1006, 13 Dec 2026), and his two win drawings, pixelled at the cast's height, came out at the cast's
size and detail, so they were offered as variants A and B: B is his plain win drawing (`win`, the same pose in his own clothes,
no lance). A is in `../game/ui/`, with face A.

Size: the cast's select portraits are 219×453 at the median (`FACES` in `src/instructions/moves.ts`, RYUKO's 195×447), and the
select screen pins a portrait's right edge, so a wider one runs off the screen's left (the 220 px stand-in lost his back arm and
coat tail there). His fits inside 220×450 (`PORTRAIT_W`, `PORTRAIT_H` in `ui.py`): pixelled at 450 px high, or lower until it is
no wider than 220. Standing upright with the lance upright beside him, his win drawing is 194 wide at 450, so it keeps the cast's
full height.

Cleanup: `delta.pixel` at that height, the same pixel step as his sprites (his ramps, `two_tone()`, the vent and crystal rules),
with the vent rule's blob sizes grown by the portrait's area against his sprites' (`area`, about four): with his sprites' 400 px
limit, a portrait's bigger shoulder vents went back to black. `delta.check` stops if the crystals' two tones or the vents are
missing.

## Face tile and HUD face

Both are cut from his armoured key drawing (`../refs/key.png`, the picked variant A), which holds his face large enough at the
tile's scale; variant B was cut from his plain key drawing (`../refs/plain.png`). `select_art.face_pieces` pixels the drawing
twice, framed from the face it finds (his skin, and his amber irises split into two eyes), as a head close-up would be:

- Tile: his skin, brow to neck, 38 px tall (SHUWA's 50, TOPPA's 46: his face is long and narrow), centred halfway across it, so
  the scar on his nose shows, the eyes halfway down; cut 24×60 on the drawings' blue (40,88,152). The helmet's brow band and
  crystal are at the top, his chin and collar near the bottom.
- HUD: at the tile's scale with his eyes 85% down the 70×21 strip (`hud_eyes`; the cast's are 1.25 times the tile with the eyes
  60% down), so the helmet's brow band and the top of its crystal show above them: the crystal is one of the two colours the
  game swaps (dark while he cannot catch a move, white in FULL RECALL). See-through outside his head.

`FRAME` in `ui.py` holds his framing, and `FRAMES` moves it for one drawing (the plain face B takes the cast's HUD framing).

## Name lettering

Drawn in code, no image model, with SHUWA's lettering (`select_art.lettering`): the cast's nameplate style, squared capitals 16 px
tall with 4 px upright strokes and 2 px bars, white (255,255,255) faces, a 1 px clear inset and a 1 px light grey (199,206,209)
outline. The same plate HPA-1008's stand-in had.

## Colour schemes

`palettes.json` is the table the exporter's palettes need, the same shape as SHUWA's and TOPPA's: `colors` maps each of the 27
colours his clean-up paints (`RAMPS` in `../tools/delta.py`, as `rrggbb`) to its colour in schemes 1 to 8, and `schemes` names
them. Scheme 1 is his own colours. In game his drawings and his portrait take the scheme his side picked with (the select
screen's buttons are the palettes); the tile is baked into the grid sheet and the HUD face is drawn without a palette, so both
always show scheme 1.

A scheme moves three families, each as one (`SCHEMES` in `ui.py`): his black (hair, bodysuit, trousers and boots: one ramp, since
the model draws hair and bodysuit alike), the white (the cosplay, his lab coat, the hair's streak, the tag and the eye whites: one
ramp) and the cosplay red. Each family's colours take the scheme's hue and saturation and keep their own lightness, scaled, so a
ramp's tones stay in order (checked) and the cosplay still reads as a costume over his clothes. The white's light tone keeps at
least 85% of its lightness, so his eye whites and glints still read.

| Scheme      | Black (hair, clothes) | White (cosplay, coat) | Red (trim) |
| ----------- | --------------------- | --------------------- | ---------- |
| 1. Subject  | black                 | white                 | red        |
| 2. Midnight | navy                  | ice blue              | orange     |
| 3. Ash      | grey                  | cream                 | blue       |
| 4. Royal    | purple                | lavender              | gold       |
| 5. Rust     | brown                 | sand                  | orange-red |
| 6. Sakura   | plum                  | pink                  | magenta    |
| 7. Shadow   | charcoal              | silver                | violet     |
| 8. Crimson  | maroon                | grey-white            | near black |

Everything else is the same in all eight, and `ui.py` stops if a scheme changes one of them:

- His skin and his amber irises.
- The two crystal colours (`38e068`, `18a048`), which the game turns dark while he cannot catch a move and white in FULL RECALL,
  and the two vent colours (`606078`, `383850`), which BLASTER lights green. The game swaps exactly those colours, so no other
  colour becomes one of them in any scheme either. No scheme is green: BLASTER tints him green.
- The steel (his wrist cuffs and chains, the ponytail's ring, the lance's blades) and the ink lines.
