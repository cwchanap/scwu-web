# TOPPA's select and HUD art

Her own select-screen, Menu and HUD art (HPA-1263), drawn for her so nothing here is cut from the game. The pieces the game will
read are in `../game/ui/`, laid out like SHUWA's (`art/shuwa/game/ui/`); only the scheme previews stay here. Putting them in the
game is HPA-1269's work.

| File                       | Size    | What it is                                                                         |
| -------------------------- | ------- | ---------------------------------------------------------------------------------- |
| `../game/ui/portrait.png`  | 220×366 | Select portrait, beside the grid while her cell is hovered, and her guide's hero   |
| `../game/ui/tile.png`      | 24×60   | Grid face tile, filled edge to edge (her cell, seat 43; the Menu and summon grids) |
| `../game/ui/hud-face.png`  | 70×21   | HUD face beside her life bar, see-through outside her head                         |
| `../game/ui/name.png`      | 84×20   | "TOPPA" name lettering                                                             |
| `../game/ui/palettes.json` |         | Her eight colour schemes: each colour her art uses, in all eight                   |
| `schemes/key-<n>.png`      | 96×178  | Schemes 2 to 8 on her key drawing (`../sprites/idle.png`)                          |
| `schemes/spiral-<n>.png`   | 122×178 | Schemes 2 to 8 on her SPIRAL pose (`../sprites/spiral.png`)                        |
| `schemes/portrait-<n>.png` | 220×366 | Schemes 2 to 8 on her portrait (`../game/ui/portrait.png`)                         |

All of it is made by `../tools/ui.py` (python3 with numpy, scipy and pillow), on her sprites' clean-up (`../tools/toppa.py`) and
the select-art code she shares with SHUWA (`art/shuwa/tools/select_art.py`: the lettering, a scheme applied to a drawing, and
the tile and HUD cut from a head close-up):

```sh
OPENAI_API_KEY=sk-placeholder DIR=art/toppa bash art/shuwa/draw.sh ui   # the drawings, into out/raw/ (not committed)
python3 -I art/toppa/tools/ui.py variants     # every drawing cleaned up, into out/ui/ (not committed)
python3 -I art/toppa/tools/ui.py pick a a     # the picked portrait and face, into game/ui/
python3 -I art/toppa/tools/ui.py name schemes # the lettering and the colour schemes, drawn in code
```

## Portrait

Drawn as `portrait-a`, the owner's pick of three takes (`../prompts/portrait-{a,b,c}.txt`, each filling the pose into `../prompts/_portrait.txt`),
one image edit each with her key drawing (`../refs/key.png`) as image 1, model `gpt-image-2.6-sunburst`, 1024×1536. The brief keeps
her design and asks for a full-body select portrait facing right, about 2.5 to 3 heads tall "exactly as chunky as image 1", as a
flat cel illustration on the key drawing's flat blue. The three poses, all with the hand drill raised and a big grin:

| Take | Pose                                                                       | Fitted  |
| ---- | -------------------------------------------------------------------------- | ------- |
| A    | The drill held high over her hard hat, the wrench resting on her shoulder  | 220×366 |
| B    | Leaning in, the drill thrust out at chin height, the wrench raised behind  | 219×337 |
| C    | The wrench planted on her hip, her front fist pumped up gripping the drill | 220×430 |

The first take of C also showed the drill hanging on her chest beside the one in her fist; its pose now says the fist holds the
drill from her cord, and the second take is the one here. The model drew her at the cast's proportions this time (SHUWA's came
out about 5 heads tall).

Size: the cast's select portraits are 219×453 at the median (`FACES` in `src/instructions/moves.ts`) and the room beside the
grid is tight, so hers fits inside 220×450 (`PORTRAIT_W`, `PORTRAIT_H` in `ui.py`): pixelled at 450 px high, or lower until it is
no wider than 220. A's raised drill and shouldered wrench make it 270 wide at 450, so it is 366 high: she stands shorter than
the cast beside the grid, her head about as big as theirs.

Cleanup: `toppa.pixel` at that height, the same pixel step as her sprites (her ramps, lens and drill rules), with two changes:

- `PIECE_RAMPS`: her black top's two tones are `303038` and `181820` here, not her sprites' `383840` and `202028`. The model
  paints the top at about `2c2c34` and `1c1c24`, right between the sprites' two, so at portrait size the top came out mottled.
- The goggle rule's distances grow with her head (`toppa.pixel`'s `reach=None`), measured on each drawing: her hard hat's top to
  her chin over the same on her key sprite (58 px). With her sprites' distances the thicker goggle frames and the wider gap
  between the lenses of a portrait or close-up kept the far lens off her goggles, and it came out in jacket blue.
  `toppa.check` now also stops if a portrait or face drawing shows only one lens (`pair`).

## Face tile and HUD face

Both come from `face-a` of three head close-ups (`../prompts/face-{a,b,c}.txt`, filling `../prompts/_face.txt`; same reference,
model and canvas): her whole head with the hard hat and goggles, eyes halfway down, chin near the bottom with only her collar
below. The faces: A a wide open grin with her fang, B a cocky smirk with one brow up, C shouting with excitement.

Cleanup: `select_art.face_pieces`, which pixels the drawing twice, framed from the face it finds (her skin, and her amber irises
split into two eyes):

- Tile: her skin, brow to neck, 46 px tall (SHUWA's 50: her face is broader for its height), so her face is about as big in the
  grid as the cast's close-ups, a little wider than the tile; cut 24×60 around her near eye with the eyes halfway down, on the
  drawings' blue (40,88,152). The goggles' lower halves sit at the top, her chin near the bottom.
- HUD: 1.32× the tile's scale (SHUWA's 1.25), so her eyes fill the strip's height like the cast's; cut 70×21 across both eyes
  with the brows above, see-through outside her head.

`FRAME` in `ui.py` holds her framing, and `FRAMES` moves it for one drawing if a redraw needs it.

## Name lettering

Drawn in code, no image model, with SHUWA's lettering (`select_art.lettering`): the cast's nameplate style, squared capitals 16 px
tall with 4 px upright strokes and 2 px bars, white (255,255,255) faces, a 1 px clear inset (the dark edge, wherever the plate is
shown) and a 1 px light grey (199,206,209) outline, 4 px from letter to letter. T, O and P were added to its letters in
SHUWA's strokes.

## Colour schemes

`palettes.json` is the table the exporter's palettes need, the same shape as SHUWA's: `colors` maps each of the 40 colours her
clean-up can paint (her sprites' ramps, the SPIRAL look's red and the portrait's blacks, as `rrggbb`) to its colour in schemes 1
to 8, and `schemes` names them. Scheme 1 is her own colours. In game only the portrait (419) takes the schemes, like the cast's:
the tile is baked into the grid sheet and the HUD face is drawn without a palette, so both always show scheme 1. Her hair
moves with the schemes, so in Safety orange she fights with orange hair beside a navy-haired HUD face.

A scheme recolours her jacket and her hair, together (`SCHEMES` in `ui.py`): one hue for all six of their colours (light,
shadow and line of each), with their saturation and lightness scaled alike, so her hair is always a darker shade of her jacket.
Their blues sit 8 to 32 apart and the drawings mix them: on most sprites part of her hair came out in jacket colours and the
jacket's folds in hair colours. Moved together, each mixed pixel stays next to its neighbours' colour in every scheme.

| Scheme           | Jacket and hair     |
| ---------------- | ------------------- |
| 1. Crew blue     | blue, navy hair     |
| 2. Safety orange | orange, auburn hair |
| 3. Forest        | green               |
| 4. Night shift   | charcoal, black     |
| 5. Desert        | khaki               |
| 6. Sakura        | pink, magenta hair  |
| 7. Teal          | teal                |
| 8. Violet        | violet              |

Everything else is the same in all eight, and `ui.py` stops if a scheme changes skin or the lenses:

- Her skin and her two goggle lens colours (`78d8f0`, `2890c0`), which the game turns red while SPIRAL ON runs. No other colour
  becomes a lens colour in any scheme either, so nothing else would turn red.
- The greys: her shorts, gloves and steel (wrench, hand drill, headlamp, goggle frames). They mix like the blues: her goggle
  frames and glove cuffs came out partly in the shorts' greys (`9898a0` is 8 from steel's `9898a8`, `404048` 8 from the glove's
  `484850`) and the shorts' shading partly in glove and steel greys, so a shorts colour would patch all of them.
- Her hard hat. Her amber irises sit close to its yellow, so most of her sprites' iris pixels came out in the hat's two yellows
  (and a few hat edge pixels in amber): a hat colour would recolour her eyes too. The hat's yellow also paints her sleeve
  stripes and pocket buttons.
- Her boots. Their browns are also her holes, dirt and fire column effects (`../fx/`), which must stay earth whatever she wears.
- The black top, white cuffs and the red shades and cape.
