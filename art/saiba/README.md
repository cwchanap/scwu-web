# SAIBA sprites · HPA-1047, SCWU-79

The two key drawings come first, then [her everyday body and basic attacks](#everyday-body-and-basic-attacks--scwu-79), then
[her six-wing skills, cats and effects](#six-wing-skills-cats-and-effects--scwu-80).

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

## Six-wing skills, cats and effects · SCWU-80

Her skills and supers are drawn in the six-wing form, so the wings are the sign that one is coming. Codex drew each one as
an edit of `refs/six-wing.png` (`prompts/<pose>.txt`, all filled from `prompts/_wings.txt`), and the cats and birds from
`refs/kuro.png`, `refs/shiro.png` and the key drawing. The second and third drawings of a cat or bird are edits of its first.

| Set              | Drawings                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| BE STILL         | `still-1`, `-2`                                                                                                    |
| CUT · CUT · GONE | `cut1-1`, `-2`, `cut2-1`, `-2`, `gone-1` to `-3`                                                                   |
| KURO · SHIRO     | `kuro-1`, `-2`, `shiro-1`, `-2`; the cats: `kuro-run`, `kuro-cling`, `shiro-leap`, `shiro-cling` (`-1`, `-2` each) |
| ADVENT           | `advent-1` to `-6`                                                                                                 |
| OVERSHADOW       | `shadow-1` to `-5`                                                                                                 |
| CYFLASH          | `cyflash-1` to `-3`                                                                                                |
| AKASHIC BUSTER   | `circle-1` to `-3`, `bird-1`, `-2`, `dive-1` to `-5`; the birds, in `fx/`: `fire-1` to `-3`, `silver-1`, `-2`      |
| FEAR NOT         | `fear-1` to `-4`                                                                                                   |
| COSMO NOVA       | `nova-1` to `-6`                                                                                                   |
| SANCTUS          | `sanctus-1` to `-9`                                                                                                |

```sh
dvc pull art/saiba/refs.dvc art/saiba/sprites/*.png.dvc art/saiba/fx/*.png.dvc
DIR=art/saiba ENGINE=codex bash art/shuwa/draw.sh gone-2 fire-1   # or a batch: skills, then beasts, then beasts2
python3 -I art/saiba/tools/build.py gone-2                        # or skills: her drawings -> sprites/
python3 -I art/saiba/tools/beasts.py fire-1                       # or no name: cats -> sprites/, birds -> fx/
python3 -I art/saiba/tools/effects.py                             # the plain effects, drawn in code -> fx/
python3 -I art/saiba/tools/preview.py                             # each skill with its effects on a stage
```

`check/skills.png` (DVC) shows three moments of each skill as the preview page plays it.

What differs from the everyday drawings:

- **Size.** The scale is the six-wing key's (0.286). Where her head cannot be matched (a bowed head, a face behind her
  wings), the drawing keeps the key's own size, because codex keeps it when it edits.
- **Anchor.** She hovers, so a skill drawing's anchor is a fixed step below her red gem: 145 px down and 16 px back, 10 px
  under her toes in the key drawing. Her body then stays in place from one drawing to the next, whatever her legs do. The
  drawings where she has landed (`LANDED` in `tools/build.py`) stand on the lowest point of her robe and boots. The game
  lifts her for the ones in the air: `SKILLS` in `tools/clips.py` has a first guess of each height.
- **Colours.** The cuirass keeps the Armour shades within 28 px of her gem, and gold sewn on the robe takes the Bands
  shades; everything else is fixed. The cats and birds use fixed shades only.
- **Sword hand.** It is in her front hand for the strikes, and in the other one, out of the way, where the front hand gives
  a sign, calls a cat or catches. It also trails in the other hand on `advent-2`, `shadow-2`, `shadow-3` and `dive-5`, where
  codex would not draw it across her body.
- **Corrections.** `BY_EYE` in `tools/build.py` also paints over small faults: two wings too many on `bird-1`, a wing that
  ended short of her on `advent-2`, a loose fleck of hair on `nova-5`. The heads `build.py` names at the end were all checked.
- **Folded wings.** `sanctus-5` and `-6` hide her face behind two wings and her feet behind two, as the seraphs do.

### How far the strikes reach

Measured on the drawings, in game pixels from the anchor, for SCWU-31's hit boxes. The height is above the anchor.

| Strike                | Drawing     | Sword's tip, forward | Height   |
| --------------------- | ----------- | -------------------- | -------- |
| CUT, downward         | `cut1-2`    | 180                  | 87       |
| CUT, backhand         | `cut2-2`    | 170                  | 250      |
| GONE                  | `gone-2`    | 190                  | 157      |
| ADVENT, the plunge    | `advent-4`  | 18                   | 32 below |
| OVERSHADOW            | `shadow-5`  | 197                  | 125      |
| AKASHIC, the thrust   | `bird-2`    | 201                  | 155      |
| AKASHIC, the fly-past | `dive-4`    | 180                  | 212      |
| SANCTUS, the catch    | `sanctus-3` | 93, her open hand    | 184      |

### Effects

`tools/effects.py` draws them in code: flat colours from the table above, hard pixel edges, no glow or gradient. The same
code makes the same pixels every time. Every one is drawn for a wind that blows to the right, and `fx/anchors.json` gives
the point the game places:

| Effect            | Sprites                                            | Anchor                                   | Notes                                                                                                                 |
| ----------------- | -------------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| The change        | `change-1` to `-3`                                 | her middle, 118 px up                    | The flash into the six-wing form. `change-2` covers her body: swap the drawing under it                               |
| Back to human     | `back-1` to `-3`                                   | the same                                 | A burst of feathers, as a skill ends or she is hit out of it                                                          |
| Feather           | `feather-1` to `-4`                                | its middle                               | Loops: it turns over as it falls                                                                                      |
| Wind, gale        | `wind`, `gale`                                     | top left corner                          | 320 x 300 px, tiles from side to side; slide it downwind                                                              |
| Gale halo         | `halo-1`, `-2`                                     | its middle, above her head               | Over her everyday head from the gale until the round ends                                                             |
| Cat's wind        | `cloud-1` to `-3`                                  | its middle, under the cat                | Loops                                                                                                                 |
| Slash arcs        | `arc-short`, `arc-rise`, `arc-long` (`-1` to `-3`) | the swing's centre, her shoulder         | Radius 118 (down, and up for the backhand cut) and 156 (OVERSHADOW)                                                   |
| GONE's trail      | `trail-tail`, `trail-1` to `-3`                    | right end; left end, on the blade's line | The tail where she started, then a 32 px piece that tiles; `-2`, `-3` are the same piece fading                       |
| ADVENT's shaft    | `shaft-1` to `-4`                                  | the floor in its middle                  | 440 px tall. Thin, full (two that flicker), broken up                                                                 |
| CYFLASH           | `ring-1` to `-3`, `ring-fly-1` to `-3`             | its middle, her middle                   | It bursts to 70 px each way (her reach upwind), then a tall ring flies downwind, a loop                               |
| AKASHIC's circle  | `seal-1` to `-5`                                   | its middle                               | Cut a third, two thirds, whole; then two that turn                                                                    |
| Fire bird         | `fire-1` to `-3`                                   | its middle                               | Drawn by codex, 180 px wide; loops                                                                                    |
| Silver bird       | `silver-1`, `-2`                                   | its middle                               | Drawn by codex: her, on the way to the fire bird                                                                      |
| FEAR NOT          | `glory-1` to `-4`, `glory-burst-1` to `-3`         | the floor under her                      | The ring closes on her over 0.6 s from its reach, 150 px upwind and 300 downwind; the burst fills the same floor      |
| COSMO NOVA        | `light-1` to `-3`, `ball-1` to `-6`                | its middle                               | Four lights gather; the ball grows (80, 150 px), then `ball-3` to `-6` roll, 220 px wide, a loop                      |
| SANCTUS's gust    | `gust-1`, `-2`, `gust-curl-1`, `-2`                | left end, on the floor                   | A 64 px piece that tiles from the upwind edge of the screen, and its curl at her arms. He stands upwind, so mirror it |
| SANCTUS's pillars | `pillar-1` to `pillar-3` (`-1` to `-3` each)       | the floor in its middle                  | One for each chord, each wider: thin, full, broken up                                                                 |

## The game folder

The entrance (19060) follows her walk to the starting mark. She raises her hand, opens her wings and lands with the gust. The hover uses drawing offsets so her feet stay on the same mark. The feathers, flash and wind reuse her existing effects.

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

HPA-1052 uses the existing skill poses and effects directly. Their entries in `game/anchors.json`
point to the original DVC files in `sprites/` and `fx/`. A gameplay edit only needs
`bun run assets:pull`. A full drawing rebuild with the tool above also needs
`dvc pull art/saiba/fx/*.png.dvc` and repacks those shared drawings into `game/drawings/`.

Keep the head pivots and expressions in `game/spec.json` so rebuilding `game/anchors.json`
preserves them. Each `headPivots` entry gives the crown’s x and y in the drawing and an
optional collar lift in source pixels. Check these points when a pose changes.
