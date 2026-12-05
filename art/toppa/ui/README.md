# TOPPA's select and HUD art

Her own select-screen, Menu and HUD art (HPA-1263), drawn for her so nothing here is cut from the game. The pieces the game will
read are in `../game/ui/`, laid out like SHUWA's (`art/shuwa/game/ui/`); only the scheme previews stay here. Putting them in the
game is HPA-1269's work.

| File                       | Size    | What it is                                                                         |
| -------------------------- | ------- | ---------------------------------------------------------------------------------- |
| `../game/ui/portrait.png`  | 230×450 | Select portrait, beside the grid while her cell is hovered, and her guide's hero   |
| `../game/ui/tile.png`      | 24×60   | Grid face tile, filled edge to edge (her cell, seat 43; the Menu and summon grids) |
| `../game/ui/hud-face.png`  | 70×21   | HUD face beside her life bar, see-through outside her head                         |
| `../game/ui/name.png`      | 84×20   | "TOPPA" name lettering                                                             |
| `../game/ui/palettes.json` |         | Her eight colour schemes: each colour her art uses, in all eight                   |
| `schemes/key-<n>.png`      | 96×178  | Schemes 2 to 8 on her key drawing (`../sprites/idle.png`)                          |
| `schemes/spiral-<n>.png`   | 122×178 | Schemes 2 to 8 on her SPIRAL pose (`../sprites/spiral.png`)                        |

All of it is made by `../tools/ui.py` (python3 with numpy, scipy and pillow), on her sprites' clean-up (`../tools/toppa.py`) and
the select-art code she shares with SHUWA (`art/shuwa/tools/select_art.py`: the lettering, a scheme applied to a drawing, and
the tile and HUD cut from a head close-up):

```sh
OPENAI_API_KEY=sk-placeholder DIR=art/toppa bash art/shuwa/draw.sh ui   # the drawings, into out/raw/ (not committed)
python3 -I art/toppa/tools/ui.py variants     # every drawing cleaned up, into out/ui/ (not committed)
python3 -I art/toppa/tools/ui.py pick c a     # the picked portrait and face, into game/ui/
python3 -I art/toppa/tools/ui.py name schemes # the lettering and the colour schemes, drawn in code
```

## Portrait

Drawn as `portrait-c` of three takes (`../prompts/portrait-{a,b,c}.txt`, each filling the pose into `../prompts/_portrait.txt`),
one image edit each with her key drawing (`../refs/key.png`) as image 1, model `gpt-image-2.6-sunburst`, 1024×1536. The brief keeps
her design and asks for a full-body select portrait facing right, about 2.5 to 3 heads tall "exactly as chunky as image 1", as a
flat cel illustration on the key drawing's flat blue. The three poses, all with the hand drill raised and a big grin:

| Take | Pose                                                                       | Size    |
| ---- | -------------------------------------------------------------------------- | ------- |
| A    | The drill held high over her hard hat, the wrench resting on her shoulder  | 270×450 |
| B    | Leaning in, the drill thrust out at chin height, the wrench raised behind  | 293×450 |
| C    | The wrench planted on her hip, her front fist pumped up gripping the drill | 230×450 |

The first take of C also showed the drill hanging on her chest beside the one in her fist; its pose now says the fist holds the
drill from her cord, and the second take is the one here. The model drew her at the cast's proportions this time (SHUWA's came
out about 5 heads tall). Being chunky, she is wider than the cast's portraits (RYUKO's is 195×447); C is the narrowest.

Cleanup: `toppa.pixel` at 450 px high, the same pixel step as her sprites (her ramps, lens and drill rules), with two changes:

- `PIECE_RAMPS`: her black top's two tones are `303038` and `181820` here, not her sprites' `383840` and `202028`. The model
  paints the top at about `2c2c34` and `1c1c24`, right between the sprites' two, so at portrait size the top came out mottled.
- The goggle rule's distances grow with her head (`toppa.pixel`'s `reach`): her head is 40% of her sprites' height, a third of a
  portrait's and about 70% of a face close-up's. With the sprites' 6.5 px, the thicker goggle frames of a portrait kept the
  lenses too far from her hard hat, and the lenses lost their colours.

## Face tile and HUD face

Both come from `face-a` of three head close-ups (`../prompts/face-{a,b,c}.txt`, filling `../prompts/_face.txt`; same reference,
model and canvas): her whole head with the hard hat and goggles, eyes halfway down, chin near the bottom with only her collar
below. The faces: A a wide open grin with her fang, B a cocky smirk with one brow up, C shouting with excitement.

Cleanup: `select_art.face_pieces`, which pixels the drawing twice, framed from the face it finds (her skin, and her amber irises
split into two eyes):

- Tile: her skin, brow to neck, 38 px tall (SHUWA's 50: her face is broader for its height, so at 38 it just fills the tile's
  width); cut 24×60 around her near eye with the eyes halfway down, on the drawings' blue (40,88,152). The goggles' lower rims
  and the hard hat's brim sit at the top, her chin near the bottom.
- HUD: 1.6× the tile's scale (SHUWA's 1.25), so her eyes fill the strip's height like the cast's; cut 70×21 across both eyes with
  the brows above, see-through outside her head.

`FRAME` in `ui.py` holds her framing, and `FRAMES` moves it for one drawing if a redraw needs it.

## Name lettering

Drawn in code, no image model, with SHUWA's lettering (`select_art.lettering`): the cast's nameplate style, squared capitals 16 px
tall with 4 px upright strokes and 2 px bars, white (255,255,255) faces, a 1 px clear inset (the dark edge, wherever the plate is
shown) and a 1 px light grey (199,206,209) outline, 4 px from letter to letter. T, O and P were added to its letters in the
same strokes, after the cast's own (TTRO's plate has T and O, PAC-HELO's P).

## Colour schemes

`palettes.json` is the table the exporter's palettes need, the same shape as SHUWA's: `colors` maps each of the 40 colours her
clean-up can paint (her sprites' ramps, the SPIRAL look's red and the portrait's blacks, as `rrggbb`) to its colour in schemes 1
to 8, and `schemes` names them. Scheme 1 is her own colours. The portrait, tile and HUD face use only those colours, so the table
recolours them too; the tile adds only its background.

| Scheme           | Jacket   | Shorts   | Hair  |
| ---------------- | -------- | -------- | ----- |
| 1. Crew blue     | blue     | grey     | navy  |
| 2. Safety orange | orange   | navy     | navy  |
| 3. Forest        | green    | khaki    | brown |
| 4. Night shift   | charcoal | slate    | black |
| 5. Desert        | tan      | brown    | navy  |
| 6. Sakura        | pink     | lavender | plum  |
| 7. Teal          | teal     | sand     | navy  |
| 8. Violet        | violet   | charcoal | navy  |

A scheme recolours whole ramps (light, shadow, line; `SCHEMES` in `ui.py`). Everything else is the same in all eight, and
`ui.py` stops if a scheme changes any of it:

- Her skin and her two goggle lens colours (`78d8f0`, `2890c0`), which the game turns red while SPIRAL ON runs. No other colour
  becomes a lens colour in any scheme either, so nothing else would turn red.
- Her hard hat. Her amber irises sit close to its yellow, so most of her sprites' iris pixels came out in the hat's two yellows
  (and a few hat edge pixels in amber): a hat colour would recolour her eyes too. The hat's yellow also paints her sleeve
  stripes and pocket buttons.
- Her boots. Their browns are also her holes, dirt and fire column effects (`../fx/`), which must stay earth whatever she wears.
- Steel (wrench, drill, headlamp, goggle frames), gloves, the black top, white cuffs and the red shades and cape.
