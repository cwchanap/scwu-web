# SAIBA sprites · HPA-1047, SCWU-79

The two key drawings come first, then [her everyday body and basic attacks](#everyday-body-and-basic-attacks--scwu-79).

## Key drawings

The city idle and six-wing hover are the two proposed references for step 1.
The city idle is 183 × 236 px. The hover is 368 × 277 px including the wings and rays.
Place the hover about 10 px above the floor in the comparison. Keep the cats, wind and transformation effects separate.

### Sources and export

The built-in image generator drew both forms. `refs/concept.png` is the approved
sheet from HPA-1047. `poses.txt` records the order, references and canvas sizes of
the studies that led to `refs/city.png` and `refs/six-wing.png`. The rows use
`prompts/<pose>.txt` and the reference syntax from `art/shuwa/draw.sh`.
The recorded sizes are the generator's outputs. Only the final references
are needed to rebuild the sprites. The intermediate studies and style sheet
stay local. The sheet used the first idle sprites of RYUKO, ZENKA, REMU,
AYA, SIN, SOU and ZOMA from the game packs.

From the repository root, pull the references and review sprites, then
rebuild with Pillow, NumPy and SciPy installed.

```sh
dvc pull art/saiba/refs.dvc art/saiba/sprites/city.png.dvc art/saiba/sprites/six-wing.png.dvc
python3 -I art/saiba/tools/keys.py
dvc status art/saiba/sprites/city.png.dvc art/saiba/sprites/six-wing.png.dvc
```

The script calls SHUWA's shared `crisp.sprite` to remove the blue background,
map colours to flat ramps, downsample to game size by majority vote,
thin contours and retain small facial details. Both drawings
must pass the size and sword checks before the script writes transparent
PNGs in `sprites/`. These review drawings stay outside the game's asset export.
The city scale uses the full cropped drawing height. The angel
scale uses the face and sword, leaving room for the wings and halo.
The export checks the distance from the teal guard centre to the furthest
opaque blade pixel. Both keys must measure 84 ± 1 px. The city blade measures
84.0 px and the raised blade measures 83.2 px.

## Game colours

Each RGB channel is a multiple of eight. The skin ramp comes from SHUWA.
For HPA-1048, swap only Coat, Skirt, Boots, Armour and Bands. The robe trim
has separate golds from the halo and sword. Outside the garment boundaries
in `tools/keys.py`, any matching coat, skirt, boot or armour shade uses a fixed
copy with red reduced by eight. Leave those copies unchanged in all schemes.
The boundaries and sword landmarks belong to these two poses only.

| Material | Light  | Shadow | Outline |
| -------- | ------ | ------ | ------- |
| Skin     | F8D8C0 | E89080 | A85040  |
| Hair     | F0C088 | 986840 | 583828  |
| Ink      | 201828 | 201828 | 101018  |
| White    | F8F8F8 | D0D0E8 | 686888  |
| Gold     | F8C830 | C87808 | 804810  |
| Bands    | F8C030 | C87008 | 804010  |
| Teal     | 28B0B0 | 087078 | 084058  |
| Ruby     | E01828 | 980820 | 580818  |
| Coat     | F8E8D0 | B89880 | 604840  |
| Skirt    | 383860 | 202040 | 101028  |
| Boots    | 905028 | 583018 | 382010  |
| Wings    | F0F0F8 | 90C0D8 | 406088  |
| Armour   | B8B8D0 | 707090 | 404058  |

## Everyday body and basic attacks · SCWU-79

Codex drew every pose as an edit of `refs/city.png`, one prompt each (`prompts/<pose>.txt`, all filled from
`prompts/_pose.txt`). `sprites/` holds the results at game size, one PNG per drawing, and `sprites/anchors.json` the
point that stands on her position (`anchor`: between her boots at the soles, or behind her pendant by the idle's
distance when the boots do not show where she stands, and on the lowest point of her body, not the sword, when she lies)
and the `size` of each. The names are the ones the game reads.

| Set           | Drawings                                                                                                                                                                                                        |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Body          | `idle` to `idle-3`, `walk-1` to `-3`, `jump-1` to `-3`, `fall`, `crouch`, `guard`, `crouch-guard`, `air-guard`, `hit`, `air-hit`, `tumble`, `fly`, `down`, `getup`, `ko`, `timeover`, `dash`, `air-dash`, `win` |
| Basic attacks | `sword1`, `sword2`, `sword3`, `kick1`, `kick2`, `lowcut`, `sweep`, `aircut`, `airheel` (`-1` the wind-up, `-2` the strike), `kick3`, `updraft`, `peace` (`-1` to `-3`)                                          |

To draw poses again and rebuild them (Pillow, NumPy, SciPy and OpenCV installed, `codex` signed in, and `bun run assets`
run once for the pose guides):

```sh
dvc pull art/saiba/refs.dvc art/saiba/sprites/*.png.dvc
DIR=art/saiba ENGINE=codex bash art/shuwa/draw.sh sword1-2 walk-2   # or a batch: body, attacks
python3 -I art/saiba/tools/build.py sword1-2 walk-2                 # or a batch
python3 -I art/saiba/tools/preview.py                               # out/preview.html, her clips beside RYUKO and SHUWA
```

The drawings land in `out/raw/` and are not committed. The pose guides are RYUKO's sprites, cut from the game into
`out/posrefs/`, and are never committed either.

What `tools/build.py` does to each drawing:

- **Size.** Every drawing is pixelled at the key drawing's scale, corrected by the size of her head, which the key
  drawing's head finds. `BY_EYE` holds the corrections made by eye: her size where the head misleads (lying, tumbling, a
  bowed head), and a shorter body on the few drawings that came out too tall for the pose. Each belongs to one drawing.
  When you draw a pose again, the build leaves its old correction out and says so.
- **Sword.** The model drew the blade anywhere from 58 to 110 px long. `tools/sword.py` finds the teal star in the guard
  and the tip, and cuts out or repeats a slice of the blade's straight part, so it is 84 px on every sprite, as on the
  key drawing. Only the blade moves, not her hair or hand beside it. The build measures it again afterwards and names
  any drawing that is off by more than 1.5 px.
- **Colours.** The table above, and nothing else. The coat, skirt and boots keep their own shades for the colour
  schemes, and the same shade anywhere else has its red reduced by eight, as in the key drawings.
- **Idle.** `idle` is the key drawing. `idle-2` and `idle-3` lower her head by one and two pixels at the neck, and her
  hand and the planted sword stay still.

`check/preview.png` (DVC) is the preview page's screenshot: her clips between RYUKO's and SHUWA's, then every sprite
with its anchor.

Where each strike lands, in game pixels from the anchor: how far forward, and how high above it. The point is the
blade's tip on a sword strike, the front of the kicking boot on a kick, and the knee on `kick1-2`. SCWU-79 asks for
about 120 px on the sword strikes. On the ground the 84 px blade held out by a bent arm ends further out than that, so
the hit boxes should follow these numbers:

| Strike      | Forward | Height |
| ----------- | ------- | ------ |
| `sword1-2`  | 171     | 60     |
| `sword2-2`  | 169     | 171    |
| `sword3-2`  | 216     | 99     |
| `lowcut-2`  | 181     | 80     |
| `sweep-2`   | 189     | 55     |
| `aircut-2`  | 136     | -4     |
| `updraft-2` | 124     | 289    |
| `updraft-3` | 66      | 369    |
| `kick1-2`   | 78      | 96     |
| `kick2-2`   | 144     | 130    |
| `kick3-3`   | 160     | 138    |
| `airheel-2` | 85      | 44     |

## The game folder

`art/saiba/game/` builds the fighter (HPA-1051): `spec.json` (the contract is `art/shuwa/README.md`,
"The game's spec"), `moves.json`, `ui/` (tile, HUD face, portrait, name and palettes), and `drawings/`
with `anchors.json`, which `tools/game_art.py` writes from `sprites/`:

```sh
dvc pull art/saiba/sprites/*.png.dvc
python3 -I art/saiba/tools/game_art.py
```

It is TOPPA's builder pointed at this folder: it lays each sprite out at its anchor, checks every
colour is in `ui/palettes.json`, and copies a drawing under each of the names that stand in for a
hover or a second use. `moves.json`'s hit boxes and the throw's hold points are written
against these poses: check them when a drawing changes (`saiba.test.ts` pins the reaches).
