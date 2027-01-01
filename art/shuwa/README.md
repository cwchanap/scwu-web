# SHUWA art

Everything that makes SHUWA's sprites (the first of the four new fighters planned in Nov 2026): the prompts and
pose guides for the drawings, the script that asks the OpenAI Images API for them, and the builders that turn the
drawings into game-size sprite clips and a preview page.

On a clean clone, run `dvc pull -j 4` before `draw.sh`, `build.sh` or the `tools/` builders: they open DVC-tracked PNGs under
`refs/` and `round7/`, which a fresh clone holds only as pointers. Setup: `AGENTS.md` (repo root), "Assets in DVC".

## Make the drawings

```sh
bash art/shuwa/draw.sh b2            # a whole batch: b1 body, b2 attacks, b3 specials, b4 supers, b5 his own basic attacks, giant
bash art/shuwa/draw.sh p1-33 k1-72   # or single poses
```

The `ui` batch draws his select portrait and face close-ups instead; `ui/README.md` covers those and the rest of
his select and HUD art.

Each pose is one image edit: SHUWA's key drawing (`refs/base.png`, or `refs/hero.png` for the powered form) as
image 1, and, where the pose has one, the donor fighter's sprite for the same move as a pose and size guide.
`poses.txt` lists every pose with its batch, guide, form and canvas; `prompts/<pose>.txt` is its prompt.
Drawings land in `out/raw/<pose>.png` (not committed; about 1.5 MB each).

Nothing cut from the game is committed here. The guides (`out/posrefs/`, made by `tools/posref.py`) are the game's
sprites scaled up, and the donors' frame offsets and move scripts (`out/data/`, copied by `tools/donor_data.py`) come
from its export, so both scripts make them from your checkout's `public/assets` and `src/game/generated`
(`ASSETS` and `GENERATED` point elsewhere). A pose with no guide (`-` in `poses.txt`, such as `timeover` or
`giant-foot`, so all of `b4`) needs neither.

It needs `OPENAI_API_KEY` in the environment and never prints it. The model is `gpt-image-2.6-sunburst`
(`IMAGE_MODEL` overrides it). Four requests run at once; a refused pose prints `FAILED <pose>` and the rest carry on.

`ENGINE=codex bash art/shuwa/draw.sh <poses>` draws with the codex agent instead (`codex exec --model gpt-6-luna -c
model_reasoning_effort=xhigh`, no API key; three at once): it gets the same prompt, key drawing and guide, makes the image with
its own image tool and saves it as `out/raw/<pose>.png`, with its log beside it as `<pose>.codex.log`. It needs Pillow (checked
first). A new drawing replaces the accepted one only if it is a valid image of the size `poses.txt` names; otherwise it prints
`FAILED` and the accepted drawing stays (a wrong-size one is left as `new/<pose>.png` in that folder to look at).

## Build the sprites and the page

```sh
bash art/shuwa/build.sh
```

Needs python3 with numpy, scipy, pillow and opencv-python, every drawing in `out/raw/`, and the game's exported
sprites in `public/assets` (`ASSETS=<dir>` points elsewhere). Steps, each building on the one before:

| Step    | Builder                                  | Adds                                                                       |
| ------- | ---------------------------------------- | -------------------------------------------------------------------------- |
| round 7 | `round7/` (kept, built by `tools/v4.py`) | idle, walk, transform, SPECIUM                                             |
| b1      | `tools/b1.py`                            | jump, land, crouch, guards, hits, knockdown, get-up, KO, time over, dashes |
| b2      | `tools/b2.py`, `tools/b2_poses.py`       | kick 1, air kick, crouch kick, Hit Up, Chuck                               |
| b3      | `tools/b3.py`, `tools/b3_poses.py`       | RING (ULTRA SLASH's throw), SHUWATCH, BARRIER, SWING, RECHARGE             |
| b4      | `tools/b4.py`, `tools/fx.py`             | effect layers, SPECIUM RAY, GIANT STEP, ULTRA SWING                        |
| b5      | `tools/b5.py`, `tools/b5_poses.py`       | his own basic attacks, three drawings each (below)                         |
| giant   | `tools/giant.py`                         | his giant form for THREE MINUTES, nine drawings (below)                    |

`out/giant/` then holds every clip (`frames.json` plus the frames) and `out/shuwa-animations.html` is the preview page.

How a drawing becomes a sprite:

- `tools/crisp.py` pixels it in the cast's style (1 px coloured outlines, two-tone ramps) at one shared scale,
  matched on the head; a drawing whose head can't be matched takes its form's median scale.
- Each clip plays the donor's own script for the move (RYUKO for most; DoraEmon, ALEX and ZOMA for some specials),
  with every donor image swapped for a SHUWA sprite, so timing, reach and travel match the donor.
  `out/data/` holds those scripts, taken from the game's export.
- A sprite's anchor height is its feet plus the donor's offset from feet to position point in the image it was drawn
  from. Its anchor x is where it stands on its drawing canvas: the guide's position point, or the key drawing's
  feet for a pose drawn without a guide (b2; b1 and b3 still use the feet).
- Worker-form action drawings take a 1.1x scale on top of the head match (`BASE_ACTION` in `tools/v4.py`): the model
  draws his hard hat and body about 11% smaller in action poses than in the key drawing.
- Where the donor's drill, sweep, gun or tank tread reaches past SHUWA's fist or foot, the strike frame gets a sweep of
  light out to the donor's front edge (`STRIKES` in `tools/b2.py`, `fx.swoosh`), so he reaches where the hit lands.
- Glows, rings, walls of light and beams are soft-light layers drawn in code (`tools/fx.py`, `tools/b4.py`),
  never part of the fighter drawings.

## His own basic attacks (b5, HPA-1358)

His punches and kicks used to be RYUKO's moves with his body drawn into RYUKO's poses. b5 is seven attacks of his own,
drawn from a description of the move (no guide, no RYUKO frame), three drawings each. The second drawing of each is the strike.
The game plays them from `game/moves.json` with timing and hits of their own (HPA-1359, "His own moves" below), and the 23
batch 2 drawings they replaced are gone. Two of those batch 2 poses stay, because the game shows them elsewhere: `p1-33` when
he is held, and `p3-10` as the wind-up of ULTRA SLASH and SPECIUM. `b2_poses.MEDIAN` keeps batch 2's median head scale at what its
35 drawings gave, so a rebuild cuts the drawings left at the same size.

| Attack (replaces)          | Form   | Drawings (wind-up, strike, recover)              | Holds, ms   |
| -------------------------- | ------ | ------------------------------------------------ | ----------- |
| LANTERN JAB (punch 1)      | worker | `jab-1`, `jab-2`, `jab-3`                        | 80 100 90   |
| ULTRA CHOP (punch 2)       | hero   | `chop-1`, `chop-2`, `chop-3`                     | 150 170 130 |
| FLYING RAM (punch 3)       | hero   | `ram-1` crouch, `ram-2` flight, `ram-3` roll out | 180 340 180 |
| HELMET BUTT (crouch punch) | worker | `butt-1`, `butt-2`, `butt-3`                     | 150 190 150 |
| DIVING CHOP (air punch)    | hero   | `dive-1`, `dive-2`, `dive-3` (in the air)        | 130 200 140 |
| KNEE LIFT (kick 2)         | hero   | `knee-1`, `knee-2`, `knee-3`                     | 140 190 130 |
| DROP KICK (kick 3)         | hero   | `drop-1`, `drop-2` flight, `drop-3` on his back  | 180 340 180 |

`tools/b5_poses.py` is the table (RYUKO beat each replaces, form, canvas, anchor) and the preview clips; the preview page lists
them under "New attacks". The holds are each attack's frames in `moves.json`. `drop-3` ends on his back, and DROP KICK follows
it with his existing get-up drawing (`getup-69`).

Two passes were drawn of every attack and the better one kept, judged at game scale on head size against the key drawing,
reach of the strike, and whether the pose reads as the move: `jab-*` v1, `chop-*` v2, `ram-*` v1, `butt-1` and `butt-2` v2,
`dive-*` v1, `knee-*` v2, `drop-*` v2. Both passes of `butt-3` came out as standing guards, so it was drawn twice more with a
low-crouch prompt and the lower one kept (175 px tall at game scale, against 165 for `butt-1` and 173 for the crouch punch's
recovery `cp-93`, retired since). That moved the worker-form median scale from 0.98 to 0.97, and `butt-1`, whose head the template can't
match, grew from 163 to 165 px with it. The raws are not in git (the prompts are, so a pass can be redrawn); the 21 kept ones are in the
project files at `shuwa/hpa-1358/raw/`. Copy them into `out/raw/` before a rebuild: `game_art.py` stops without writing anything
when a committed drawing has no raw, so a build that lacks them cannot drop their anchors.

Size: a drawing is scaled by the match of his head against the key drawing's (`v4.Ref.find`). The head template fails on a head
turned or tucked into a flight, roll or landing, and the median of the batch used to size those drawings about 20% small (the
model draws the whole figure smaller when he is lying down). For hero drawings whose head does not match, `b5_poses.eye_factor`
sizes them by the area of the larger yellow eye instead (`b5_poses.lost_head`, used by `b5.py` and `game_art.py`; with no eye to measure they take the batch median). `out/b5/report-b5.json` lists
each drawing's head match, the size used, its anchor and its `reach` (the strike's farthest pixel past the anchor, in game px).

Anchors: a drawing's anchor is the pixel the game puts on his position point, as for every other drawing. Its x is the canvas
column he is drawn on: where he stands in his key drawing (`posref.POINT`), or for the four landscape drawings (`ram-2`, `ram-3`,
`drop-2`, `drop-3`: flight, roll, landing, with no feet on the floor) the middle column, where the prompt puts his hips. Its y is
the drawing's lowest row plus RYUKO's feet-to-position offset in the beat the drawing replaces (`b5_poses.POSES`), so it sits on
the position point where today's drawing sits. The flight, roll and landing drawings need their height from the code ticket's own
movement, which no offset of a standing pose can give.

Reach and travel: the hit boxes in `moves.json` follow the part of the drawing that strikes (hand, lantern, helmet, knee, boots),
from his body out to its tip, and need no reach effect or oversized box, so how far an attack reaches is what the drawing shows
plus how far the move carries him forward. A strike's reach is its drawing's farthest pixel past the anchor, in game px; the target is about 100 to 125 px ahead of
where he stood (today's punch 1 reaches about 105, the crouch punch about 125). Where the drawing falls short, the move needs
this much forward travel:

| Strike drawing | Reach | Forward travel the move needs                                 | In `moves.json`                         |
| -------------- | ----- | ------------------------------------------------------------- | --------------------------------------- |
| `jab-2`        | 88    | about 12 px: a short lunge on the thrust                      | 12 px on the thrust                     |
| `chop-2`       | 100   | none                                                          | 60 px step in on the wind-up (below)    |
| `ram-2`        | 106   | his whole body flies forward                                  | flies about 240 px, 45 px off the floor |
| `butt-2`       | 102   | none: the lunge is in the drawing                             | none                                    |
| `dive-2`       | 72    | about 30 px, which the dive's own forward fall gives          | 30 px while it strikes, plus the jump's |
| `knee-2`       | 40    | about 150 px: the step in, and BOOT's slide to follow (below) | 161 px step in from tick 0 (below)      |
| `drop-2`       | 90    | his whole body flies forward                                  | flies about 220 px, 55 px off the floor |

ULTRA CHOP steps in too, though its drawing reaches far enough: LANTERN JAB pushes a victim about 55 px back, and without the
step the chop missed after a jab at the jab's longer ranges, so the punch chain broke apart. RYUKO's punch 2 steps in the same way.

KNEE LIFT steps in much further (HPA-1114), because BOOT slides a standing victim back about 84 arena px as it hits (56 source px) and the
knee's box opens at tick 14: the step is `motion` vx 1150 from tick 0 to 14, 14 ticks of 11.5 (0 to 13), 161 px, where it was vx 600 from tick 4
(10 ticks of 6, 60 px), short of BOOT's hits from 150 arena px out, so the chain landed BOOT and DROP KICK and not the knee between them. The box
itself stays what the drawing gives (x -4 to 48 from his anchor (centre 22, half 26), 70 to 130 above the floor, 20 damage, active from tick 14 to 24), not an oversized one: the
chain's three hits (8, 20, 30) now land at every distance BOOT hits a standing opponent, out to 278 arena px.

## His giant form (HPA-1355, HPA-1357)

THREE MINUTES makes him a giant who fights on the stage for one clock (HPA-1357, "In the game" below). The giant
is the hero he already is, only bigger: nine drawings at `GIANT` times his hero size, each cut from a full-size drawing
at that scale by `tools/giant.py` (the same `crisp.py` step as every drawing), never an enlarged game drawing, so his pixels and
his 1 px outline are the cast's size. They take the shared palette's colours and keep the chest lamp's three blues, which the
game recolours when the lamp blinks red.

| Drawing                | Cut from                   | Pose                                                  |
| ---------------------- | -------------------------- | ----------------------------------------------------- |
| `giant-stance`         | `rc-117`                   | his hero stance                                       |
| `giant-walk-1`         | `giant-walk-1` (new)       | a heavy step: on his back leg, the front leg lifted   |
| `giant-walk-2`         | `giant-walk-2` (new)       | the other step: on his front leg, the back leg lifted |
| `giant-stomp-1`        | `giant-stomp-1` (new)      | the stomp's lift: front knee up, arms out for balance |
| `giant-stomp-2`        | `giant-stomp-2` (new)      | the stomp's impact: a wide, low stance                |
| `giant-chop-1` to `-3` | `chop-1` to `chop-3`       | ULTRA CHOP's wind-up, strike and follow-through       |
| `giant-grow`           | `p-fistup` (round 7's raw) | the fist-up pose he grows and shrinks on              |

Size: as big as he can stand under the HUD, which draws over the fighters (`GIANT` in `tools/giant.py`; the comment there
gives the screen's numbers). The ticket asked for about 1.8 from a sketch that drew the fighters 20% small for its screen.
`GIANT` is the only number to change for another size: every drawing, anchor and the page follow it, and no pose needs
drawing again. Each drawing is sized by his head against the hero key drawing, as every hero drawing is, or by his eye where
the head template misses (`b5_poses.lost_head`); `rc-117` keeps the head scale the game cuts it at (batch 3's median,
`giant.FIXED`), so the giant stance is exactly that drawing at `GIANT` times. At 1.6 the stance's top is at source y 74,
under the HUD, but `giant-grow` (393 px) reaches y 31, so its raised fist, about 36 px, is drawn behind the life bars: fine
for a pose he passes through while he grows.

Anchor: the point on the floor under him. Its x is the canvas column he is drawn on (`posref.POINT`, where his key drawing
stands and the model keeps him), so he stands in one place from pose to pose. ULTRA CHOP's drawings are placed by that column
today too (b5), and on the stance and the fist-up pose it is within 3 px of the middle of his feet. A pose on one foot
(`giant.PLANT`: both walk steps and the stomp's lift) is placed instead so that foot stands where the stance has it, so the
planted foot does not slide and his body shifts over it: on the column the stomp's back foot slid 45 px forward and back.
The walk steps are drawn upright over his wide stance, so on the planted foot his head stays within 8 px of the stance's
(and dips 22 px); on the stomp's lift it moves about 50 px back, his weight going onto the back foot. Its y is the row under
his lowest pixel, the foot he stands on. The build's `report-giant.json` gives each pose's soles in px from the anchor, for
HPA-1357's boxes.

Outline: `crisp.py` treats an ink line as drawn line by its width at the output scale, so at giant size the raw's outline
would count as solid ink and ring him in black. `giant.py` passes his hero scale as `line_scale`, so the giant's outline is
coloured like every hero drawing (10 to 19% of its edge is ink, as on `rc-117`).

The four new poses were drawn in passes and one of each kept, judged at game size on head size, on whether the two walk
steps stand on different legs, and on keeping his three-quarter facing. `giant-walk-*` is the third walk pass: the first came
back with the same leg forward in both steps, so the prompts name the leg by its side of the picture; the second leaned his
body back and forward, so his head swayed about 70 px between steps, and the prompts now keep him upright over his wide
stance and change only the lifted leg. Both steps keep the right-hand leg in front, so the walk is a heavy march (lift the
front foot, then the back one) rather than legs passing, as meant for a slow giant. `giant-stomp-*` is the second pass. The raws are not in git; the kept ones are in the project files in `shuwa/hpa-1355/raw/giant-sources.tar`, with
`rc-117` and `p-fistup` (round 7's drawing), and the ULTRA CHOP raws are in `shuwa/hpa-1358/raw/`.

`python3 -I tools/game_art.py --giant out/raw refs game` cuts only the giant into `game/` from those nine source drawings,
keeping every other drawing as committed (a full `build.sh` needs every raw). `game_art.py` leaves a drawing file alone when
its pixels and palette are unchanged, so either run rewrites only what changed. The preview page's Giant group plays them
at game size with his worker stance beside him; the holds there are for looking only, the game's timings are `moves.json`'s.

### In the game (HPA-1357)

THREE MINUTES (↓→↓→H, script 292) no longer fires RYUKO's beam. It is the grow: he raises his fist (`p-fistup`, 30 ticks) and
stands up as the giant (`giant-grow`, 45 ticks), the opponent held through it and the screen flashing and shaking. It spends three
stocks (with fewer, `stock` jumps to 251, the refused super, as before). As its 75 ticks run out the form starts: the lamp is lit
in full (red under the low-life line, as always) and the clock starts again, so he stays a giant for one clock (3 × 400 ticks)
with the lamp's reds and its dark. His body boxes are the `giant` body in `moves.json`, two of them (kind 3, so they push and are
hit; a box is its centre and half sizes from his feet): the worker's `stand` 1.6 times over, `[-2, -147, 59, 163]` (x -61 to 57,
y -310 to 16), and the front leg `[58, -32, 56, 48]` (x 2 to 114, y -80 to 16: his feet to the toe, up to the shin) (HPA-1114: the sole's floor row
ends 113 in front of the anchor on `giant-stance`; the box to 114). A standing opponent walked or pushed into him stops at the front
foot (RYUKO 148.6 source px from his feet, each fighter by the width of its body), not inside the leg as it did with the body alone
(91.6), and the chop and stomp reach it there. The leg is kind 3, not push-only, so a blow of the opponent's that reaches the toe
hits him as it did before. The box goes up to the shin, 80 above the floor, so every blow of the cast that reached his body at the
old stop reaches the leg (`docs/evidence.md`).

The match plays the form by the rules in `src/game/rules/giant.ts`; the scripts and numbers are his data, `spec.json`'s `form`
(passed through the export to `shuwa.json`, which refuses a form that lacks a field, has not two scripts in `walk` or `back`, names a script he lacks, or has a blow with no box with a width):

| Key         | Script           | Ticks   | What it does                                                                          |
| ----------- | ---------------- | ------- | ------------------------------------------------------------------------------------- |
| `grow`      | 292              | 75      | the grow above                                                                        |
| `stance`    | 15001            | 1       | stands; the form picks the next script as each one runs out                           |
| `walk`      | 15002, 15003     | 30 each | a step forward on each leg in turn: 20 ticks at 1.5 source px (2.25 px), 10 held      |
| `back`      | 15004, 15005     | 30 each | a step back, 20 ticks at 1.1 source px                                                |
| `punch` (G) | 15006, the chop  | 62      | hits at tick 22: a box in front of him, floor to head, 60 damage, knocks the foe away |
| `kick` (H)  | 15007, the stomp | 74      | hits at tick 26: a box at his feet, 80 damage, slams the foe down                     |
| `shrink`    | 15008            | 30      | `giant-grow` for 16 ticks, then `p-fistup` for 14, as he shrinks                      |

- Each step ends with a small screen shake and GIANT STEP's landing sound (`14062`); the stomp's shake is stronger. The
  `responses` of the chop (17, 17, 18) and the stomp (77) are the cast's own; blocked, both push back (25 to 27) and chip (kind 4).
- The stomp is the one blow that hits a lying fighter: its box reaches the hurt box of one on the floor (y 53 to 64 below the
  floor), which the chop's does not.
- The chop's box (`x` 80, `y` -160, half sizes 95 and 170) sweeps the space in front of him: from inside his body (which spans -61
  to 57 from his feet) to 175, past the arm's tip at 161 on `giant-chop-2` (anchor 134 of 295), and from the floor, 10 below his
  feet, up to 330, about his head (the pose is 307 tall, his stance 350). It does not reach behind him or above his head.
- A hit he takes loses life but plays no reaction, never turns him to the striker and gives him no stop of his own (nor does it
  clear the stop of his own blow, if a shot hits him in it); the striker's stop and both fighters' power are those of the reaction
  the hit would have queued, or of the victim's own timeline where the response plays one (RARIO's 1UP gives him its 100 power) and
  its life (the grow's 31, YARA's 29 and the 1UP's 50, as a worker's reaction takes them, KO included). Nothing holds him: a grab whiffs (its response
  a hold, or ZENKA's Clothes off), a super's too, and so does a hold that a hit's handler makes (RYUKO's air drill, Z-MEGA's and
  SHIN-Z's throws): only the hit's own damage lands and he stands on, and the thrower's move ends at the hold as a whiffed throw's
  does (on foot it runs out into neutral, in the air it falls), so the throw never plays and the damage it would have done never
  lands.
  A super that hits him ends the form that tick, so he takes it as the worker: a super is every script entered by a command of
  level 40 or more (his skills are 31), and the fighter keeps that mark through the script's jumps, so the EX-mode and IORI-stage
  variants that the super jumps to at its first tick count, as do the objects it throws (the command marks him before the move's
  first tick runs, so those of the first tick too). A KO ends the form before he falls (as
  the worker), the clock running out plays `shrink` with the lamp dark, and the round being decided plays it before the win pose
  (a round decided as the grow runs out sends him from the grow to the shrink, never standing as the giant). Under the low-life
  line the lamp reads red and never dark, but the form is measured from the clock's ticks (`clockOut`), so it still ends one clock
  after it started.
- A CPU SHUWA with three stocks and a lit lamp presses THREE MINUTES (the spec's `cpuStocks` keeps his entries for it out of the
  pick until he holds three, so the press never plays NO SUPER; `cpuStocks` below) like any other super and, as a giant, walks at his
  target and swings (the stomp at one lying down, `knockdown` or `bounceDown`, the chop otherwise). The table's own keys are not used
  inside the form. His CPU also stamps with GIANT STEP now and then (SCWU-81: his own entry, 12 in 100 from 60 to 230 source px, one
  stock), which spends a stock he could have saved for this: he grows less often for it.
- Worth: RYUKO's beam did 240 to a standing fighter from three stocks. The giant's chop does 60 (four of them make 240) and the
  stomp 80 (three), over a clock, with him open to every hit that is not a super.

## The game's drawings

`build.sh` ends with `tools/game_art.py`, which cuts the drawings the game uses into `game/` (committed, so the exporter
can read them without the raw drawings or the game's files):

- `game/drawings/<name>.png`: one cropped 8-bit palette PNG per drawing, all on one palette (colour 0 is clear), cut the
  same way as the preview sprites (same head match and scale), the giant's nine included (`giant.py`). `game/anchors.json` gives each one's anchor, the pixel the
  game puts on the fighter's position: the donor's position point as it lands on the drawing (the guide's point for
  x on a guided pose, his feet plus the donor's feet-to-position offset for y).
- `game/fx/<donor image>.png`: his effects (saw ring, beam, muzzle bloom), drawn in
  code by `tools/game_fx.py` at the size of the donor image each one replaces.
- `game/ui/`: his select portrait, select-sheet face tile, HUD face, name lettering and colour schemes (HPA-1306, made by
  `tools/ui.py`; see `ui/README.md`).
- `game/spec.json`: his stats, command table, the settings the game's code reads (`game`: keys, back dash, labels, select modes, low-life supers), the route his story mode runs (`story`), which drawing stands in for each donor image, the images he shows as
  nothing, his chest lamp's clock and colour swaps, and the moves grafted from other fighters. The exporter (`export_authored` in `scripts/authored.py`, which builds every
  folder with a `game/spec.json`, `art/README.md`) builds `generated/shuwa.json` and the `fighter-shuwa` pack from it and the donor's own export.

Nothing here is cut from the game: the anchors are numbers about his drawings, and the donor's offsets only decided them.
Run `bun run format` after, since `game/*.json` follow the repo's prettier layout. The contract the exporter reads
(`spec.json`'s keys, how a drawing is placed, what the exporter checks) is the last section below; it lives here and not in
`game/` because every file under `game/` is part of the assets fingerprint, and a doc edit must not force an upload.

`tools/lineup.py` puts SHUWA's sprites beside the donor's at the same scale, for checking a pose's size and reach.
`tools/posref.py` makes one pose guide from a donor sprite (`python3 -I tools/posref.py <sprites> ryuko 34 base 1024x1536`);
draw.sh runs it for every guide it needs.

## The game's spec

What `scripts/authored.py` reads to build SHUWA, a fighter with no original file (an authored fighter). Any folder
`art/<key>/game/` with a `spec.json` is built the same way, from the keys below (`art/README.md`). A spec must have
`name`, `donor`, `seat`, `player`, `game`, `stats`, `commands.keep`, `images` and `ui` (`portrait`, `name`, `tile`, `hudFace`,
`hudFaceImages`, `palettes`), with `anchors.json` beside it; every other key may be left out, and its fighter then has none
of that. Everything
here is his own and committed; the donor's data is read from the game's files at export time. Nothing under `art/` may be
cut from the game.

| File               | What it is                                                                                                      |
| ------------------ | --------------------------------------------------------------------------------------------------------------- |
| `drawings/<n>.png` | His drawings: 8-bit palette PNGs on one shared palette (colour 0 is clear), cropped to the figure               |
| `anchors.json`     | `{drawing: {anchor: [x, y], size: [w, h]}}`: the pixel of the drawing the game puts on the fighter              |
| `fx/<id>.png`      | His effects, one per donor image they replace, the donor image's exact size (palette PNGs)                      |
| `ui/portrait.png`  | His select portrait (donor image 419) and guide hero                                                            |
| `ui/name.png`      | His name lettering (donor image 464): select screen, HUD, Menu and guide                                        |
| `ui/tile.png`      | His 24 x 60 face, painted over his seat's cell (42) of the select sheets                                        |
| `ui/hud-face.png`  | The HUD face (donor images 2000 to 2002 show it)                                                                |
| `ui/palettes.json` | His eight colour schemes                                                                                        |
| `sound/<clip>`     | His 31 sounds (HPA-1307; `art/shuwa/sound/README.md`), which `spec.json` `sounds`, `cues` and `lamp.beep` place |
| `spec.json`        | Stats, command table, which drawing stands in for each donor image (below)                                      |
| `moves.json`       | His own moves: frames, timing, hits and movement written for him (below)                                        |

`tools/game_art.py` and `tools/game_fx.py` make the PNGs and `anchors.json` from the raw drawings; `spec.json` is written by hand.

### `spec.json`

- `donor`: `ryuko`, one of the donors `main()` registers (`donors`; the others are `chung`, TOPPA's, and `times`, 5-TIMES's). The donor's own export (for RYUKO `assets.json`'s data,
  built in `main()`) supplies every script, clip, box, response, CPU and held table, the sounds, the idle program, the
  palettes and the twins. His data is that export with the changes below.
- `seat`: his cell on the CHAR SELECT grid, 42 (eight cells a row from 0, so row 5, column 2): a free GATE LOCK cell (33, 42,
  43 or 44), where the exporter paints `ui.tile` over the grid sheets, or a cell that takes a second form (29, 3-TIMES's),
  where he stands behind its fighter and `ui.tile` goes on the forms sheet (`select/8000.png`). `grid.ts` seats him there from
  `authored.json` (below), and the select screens, the guide and the Menu read it.
- `player`: 50, his own player number, a whole number from 50 up that no other spec has (the originals are 0 to 49). Story
  and B.R. data hold it, so it never moves with his `seat`.
- `game`: what the game's code reads of him, every setting required (the exporter refuses a spec that lacks one, naming it,
  and one it does not know). They go to `generated/authored.json` with his `name`, `seat`, `player` and `donor` and the lettering image
  the exporter finds in the donor's select programs (`nameImage`: RYUKO's 464). The exporter is the one check of them:
  `src/game/authored.ts` reads the file as it is.
  - `keys`: `[[control, command entry]]`, the port's command keys in the order one is taken when several are pressed together
    (`KEYS` in `commands.ts`), each writing its entry's steps. His are the donor's keys for the same numbers, ULTRA CATCH (15) on
    F (her IORI key) and RECHARGE (16) on E (her EX key); SPECIUM (9) and FLASH BEAM (5) are motion only. The exporter checks every entry enters an action.
  - `backDash`: the command entry of his back dash (DASH B), taken for the dash key while back is held (`BACK_DASH`).
  - `labels`: `{control: label}`, the touch buttons' labels where they differ from the control's own (`iori` Ultra Catch, `ex`
    Recharge).
  - `modes`: the select screens his seat opens in: `["single"]` (VS single), and `["single", "story"]` when the spec has a
    `story` (below: a block, or `"boss"`), which the exporter then requires. It refuses `team`: TEAM VS needs a card of his
    (the exporter cuts the donor's) and a tile on its grid (which keeps his cell GATE LOCK). A spec with a `story` and
    `["single"]`, or `["single", "story"]` and no `story`, is refused, naming the modes it must have.
  - `lowLifeSupers`: the scripts of his supers whose op 0x11 jumps into the desperation form at his desperation mark, 30% of
    his life (`desperationOf`, 144 of 480), where the Low HP line and the cheats' at-any-HP bypass act on them
    (`SUPER_GATES`). His are SPECIUM RAY's three (263, 264, 265). The exporter checks each holds that one jump at that mark.
  - `stage` (optional, HPA-1011): the fighter's home stage, a key of the stage catalog (`generated/stage-catalog.json`;
    DELTA's is `spacenight`). It applies to non-story selections only (VS single, free practice, 2P versus): a pick of him
    on the select screen, as the 1P or else as the 2P, opens the match on it, and the Menu's stage display shows the stage
    being played. A story selection bypasses the home-stage lookup (and clears a home stage an earlier pick left): each
    battle plays its route's stage. It does not change the Menu's saved Stage choice: with Street Night chosen, a pick of
    him plays Space Night, while the next pair with no home stage and the Menu's own fighter and opponent pickers play Street
    Night again. The exporter refuses a key that is no stage once it has exported them. SHUWA and TOPPA have none.
  - `wind` (optional, HPA-1051): `true` for a fighter who brings the wind, SAIBA's alone so far. In free practice, Vs. CPU
    and 2P versus, a match with such a fighter starts each round with the wind blowing from behind the first of them, 1P
    first (`rules/wind.ts` `roundWind`; a free-practice Menu wind other than Off wins; story and B.R. have none, and a
    fighter summoned mid-round brings none).
  - Not set here, because the exporter or the game knows it: the lettering image (`nameImage`, from the donor's select
    programs) and the styles he follows. His reactions are the donor's, so `match.ts` looks up the tables it keys by the
    fighter taking a hit (guard slides, launch speeds, reaction power, KO shapes, the bounce after HISA Down) as his
    `donor` (`styleOf`; RYUKO's, for the bounce). It does not look EX mode up so: an authored fighter has none, so a
    donor's entry jumps into EX mode must be cut (`cutInputs`, as his Chage Character 37 is).
- `story`: the route his story mode runs (HPA-1072), required when `game.modes` has `story` and read by the exporter alone:
  `"boss"` or `{route, partner, skipDemos}`. `"boss"` (owner, 25 Dec 2026; DELTA's) is a boss's story, which the game's own
  code builds (`story.ts`, as it does DoraEmon's): the exporter writes an empty `scenario` and derives nothing, and any other
  string is refused. From a block, the exporter builds his `scenario` (the story the game's runner plays, which is empty
  without this block) from the export of the fighter named by `route`, SHUWA's RYUKO, which it copies step by step, with three
  changes. The route must be a regular fighter's (never MASA, 3-TIMES, Z-MEGA, RARIO, YINAN or AYA, whose B.R. steps the game
  finds by the fighter's own key, not by the route he runs). `partner`, the authored fighter (TOPPA, a fighter with a seat of its
  own), takes the seat of that fighter's own partner (ZOMA's 1 for RYUKO: the ally of its finale, step 65, which the exporter
  reads) in every slot that seats it: the brawls' allies, B.R. ZERO's, ANOTHER's and LONG's usual partner, and the partner duel
  (step 54). A delayed ally's entry mark stays the route fighter's in the export: the ANOTHER, LONG and CHAOS routes rebuild it
  at his own desperation mark (`delayedAlly`) and never read it. The `skipDemos` of the route fighter's own endings (RYUKO's 30
  and 31) become demo 0, which the runner skips (so every other step keeps its offset); the staff roll (25) and DoraEmon's
  secret battle stay. And every jump on the 1P's life (condition 2) moves by his life less the route fighter's: steps 1 to 3
  read the life the Chii sign leaves (the 1P's less 1 and the sign's take, 100, 346, 347 or 348) against 162, 163 and 250, which
  tell the signs apart at RYUKO's 510 and, left alone, would send three of the four signs of a fighter 30 life lighter to
  B.R. ANOTHER (his are 132, 133 and 220). The B.R. ANOTHER, LONG and CHAOS routes read this scenario's steps too
  (`br-another.ts`), and each of his own seatings is a row of `br-lineups.ts`.
- `placedFirst`: the scripts whose frames place a donor image first (`ref(m)`, "Placing a drawing" below), the moves his
  drawings were drawn against (`tools/donor_data.py`'s order).
- `stats`: `life`, `stocks`, `chip` and, when his desperation damage share differs from the donor's, `scale` (the share of damage he still takes at low life, a whole number from 1 to 100: 40 is a 60% cut). `perStock`, `decay`, `start` and `charge` stay the donor's.
- `opening` (optional): `{script, en}`, the EN his gauge charges to as a round opens, in place of the donor's. `script` is the
  donor's opening charge (RYUKO's is 39, 3-TIMES's 71) and `en` an even share of its steps, up to his full gauge. DELTA's is
  400, as the bosses'. It charges only where the donor's script does: not in VS single from CHAR SELECT.
- `commands`: his command table. Entries keep the donor's numbering unless `renumber` moves one, because the CPU table and the
  shortcut keys (`commands.ts` `CONTROLS`) name entries by number. `keep` lists the donor entries he has. Every other entry becomes the inert entry
  (`INERT_COMMAND`: `name "--------"`, window 10, no actions, `steps [0x2000]`, RYUKO's own entry 21), except the `swallow` entries: a removed move's entry keeps the
  donor's motion and window but no actions, and in the stances the donor's move played it ends the scan with nothing and uses the
  motion up, so the shorter motions inside it do nothing too (1 ULTRA SWING and 7 SWING, HPA-1356). `names` renames entries; `steps` replaces an entry's steps
  (the steps are the donor's raw words: `commands.ts` documents the bits). `near` stays the donor's.
  `renumber` (optional) is `{donor entry: entry}` for a donor move placed in a `new` entry, so the donor's CPU rows for it follow
  it there; the donor entry must leave `keep`, and the target must be one of `new`. Keys, `cpu` and `cpuStocks` name the final entries.
  `new` fills entries he does not keep: `{entry: fields}` over the inert entry (its `name` from `names`), with `window`, the `near`,
  `far`, `air` and `crouch` actions and the `steps`. His are 3 GIANT STEP, 5 FLASH BEAM, 6 ULTRA SLASH, 8 SHUWATCH, 9 SPECIUM, 15 ULTRA CATCH and
  16 RECHARGE; their actions are his own (226, 16000 and 16010, "His own moves" below), the donor's (231, her EX Fire) or a graft's (11278,
  13229, 14347, below). ULTRA SLASH takes the ticket's input: the donor's axe entry is down, forward, P, his is down, back, G
  (G is the P button, H the K button), standing near or far and crouching (HPA-1360). The shortcut keys of those entries
  (`game.keys`) are the donor's keys for the same numbers, ULTRA CATCH on F (her IORI) and RECHARGE on E (her EX).
- `keepDrawings` (optional, HPA-1080): the name of an accents file in this folder (`accents.json`), for a fighter who keeps his
  donor's drawings and needs none of his own (see "Keeping the donor's drawings" below).
- `patch` (optional, HPA-1080): changes to the donor's scripts, in the donor's terms, for what a fighter changes of a move he
  otherwise keeps: a walk's speed, a shot's, a cancel window. It is a graft's `patch` (under "Grafts") applied to his own export:
  `[{script, op, ...match, set | drop}]`, or `{script, add}`, which puts the event `add` after the events of its tick. With
  `variants` `true` the script's `+offset` timelines take it too. A patch that finds nothing to change stops the export.
- `images`: donor image id -> drawing name. Every image a fighter-owned script, clip, held or idle record shows must be here (or in
  `fx`, `scriptImages` or `clipImages`, unless `keepDrawings` files it). Objects' images (hit sparks, dust, the super flash) are not listed and stay the donor's.
  An image he shows is exported as his own: `filename shuwa/<id>.png` (the drawing's bytes), the drawing's width and height.
  His drawings and portrait take his colour schemes; effects, the HUD face and the name are `own: true` (so no palette
  swap touches them).
- `scriptImages`: `{script key: {donor image id: drawing}}`. The donor shows one image in two roles (image 10 is her walk step and the
  wind-up of SPECIUM and of her EX-mode G BEAM, 331 and 332); in the listed scripts (and the scripts they reach) the frames show a new image id (10000 + the donor id, one per
  drawing) that maps to the drawing instead.
- `clipImages`: `{clip name: {donor image id: drawing}}`, the same for the donor's clips (the ones `animations.ts` plays: air
  guards, get-up, the KO's lie). TOPPA's donor CHUNG, for example, shows image 131 as his crouch guard and in his air guards,
  125 as his crouch and in his get-up, 208 as his knockdown and in his KO's lie (the clip `down`; `knockdown` keeps the lie).
  In each listed clip the frames show the image's other id (10000 + the donor id, as `scriptImages`' are, one per drawing).
  The exporter refuses a clip the donor lacks, an image the clip does not show, and an image the swaps (`scriptImages`,
  `clipImages`) give two drawings.
- `blockImpact` names the `images` IDs for standing, low and airborne contact (`stand`, `low`, `air`). The held guard
  stays separate. The block keeps its boxes, events and timing as it returns to that guard.
- `hitImpact` gives grounded hits their own drawings and sounds. `flinches` names two alternating voice clips.
  Each light contact plays the next sequence in `chain`, cycling back to the first. Heavy hits play `heavy`.
  Each sequence contains one or more `[image, ticks]` pairs using an `images` ID and a positive whole tick count.
- `results` supplies `winStand`, `win` and `draw` as sequences of `[image, ticks]` pairs. The shared lead-in
  `winStand` plays once. The scene holds the last pose. Add voice lines with `cues` on the chosen frame. A donor's result pose
  that plays from a script instead (3-TIMES's rolling win) stays unless `results` replaces it.
- `cutSpawns` lists donor object actions to omit from the fighter's scripts, including branches at offsets.
- The eight new SHUWA drawings (lantern, block, exhaustion and KO) are game-size originals under `game/drawings/`.
  The raw art builder keeps them on rebuild. TOPPA's counterparts live in her `sprites/` folder.
- `fx`: donor image ids he redraws; the file is `fx/<id>.png` and it has the donor image's exact size (the exporter checks), so the
  donor's frame offsets and boxes stay true. Exported as `shuwa/<id>.png`, `own: true`.
- `drop`: `{action: [image ids]}`. From every script the closure of that action reaches (the fighter's own timeline, not objects), remove the
  frames that show those images together with the events on them. The scripts must still end. He drops nothing since SWING went (HPA-1356).
- `moves`: `moves.json`, his own moves (HPA-1359, "His own moves" below).
- `cutInputs`: donor actions his input checks may not jump to. The exporter removes every op 0x16 (`input` event) of his scripts
  that jumps to one, and refuses if his own timeline still reaches one. Her intros (30 to 34, 36) jump to Chage Character (37)
  while down is held, which sets variable 0 to 10, her EX mode; he has none, so 37 is cut. Her EX Fire (231, his SPECIUM)
  enters its forward-held charge (its check at age 18 into 237 and 238); SPECIUM is one shot a press, so both are cut.
- `ui`: his select and HUD art. `portrait` replaces the donor's 419 and `name` her 464 (the select programs' face and
  lettering, found from the donor's select programs; the exporter refuses if they show any other image). `portraitAt` (optional,
  HPA-1080), `{image, dy}`, is for a donor whose face shows no close-up (3-TIMES's small figure, moving in place): the face
  stays that figure, in the fighter's `keepDrawings`, and the portrait stands on his VS card instead of the donor's image
  `image`, `dy` from its bottom (at most 216 x 236, inside the card's frame). `aura` (optional, HPA-1080)
  burns behind the select face: the drawings of the folder `drawings` (`0.png` on), as images from `image`, `ticks` each in a
  ring, `dy` from the face's spot. `tile` is painted over his `seat`'s cell of the CHAR SELECT sheets
  (`select/13.png`, `select/30.png`), or of the forms sheet for a second form. `hudFaceImages` take `hudFace` (their own width and height). `palettes` is his eight
  schemes: his rows replace the donor's rows for the same colours, and his drawings and portrait take them.
- Files beginning with `voice-` in `sounds` and `cues` produce the exported `voiceSounds` map. The mixer treats hit and knockdown cries as reactions and the other vocals as lines.
- `sounds`: `{donor sound index: clip}`, a clip under `sound/` that the export publishes as `sounds/shuwa-<index>.wav` in
  place of the donor's sound, wherever it is cued (HPA-1307). The exporter refuses an index he has no sound for.
- `cues`: `[{clip?, index?, at: {target: tick}, replace?: index, gain?, voice?}]`, for a donor sound that more than one move shares. `target` is a script key
  (`"226"`, `"319+5"`) and `tick` the tick of its sound event, or `clip:<name>` and a frame of that clip. With `replace` the event of
  that sound at that tick plays the clip instead (the exporter refuses a tick with no such event). Otherwise the clip is added there.
  A cue with `replace` and no `clip` silences that sound at those ticks (HPA-1011: DELTA's entrance, whose name call he has no clip for); one with neither is refused.
  `index` (HPA-1081) plays one of the donor's own sounds there in place of a `clip` (not both), as 5-TIMES's round-start and victory lines do.
  `gain` (a number from 0 to 1) multiplies that playback's volume (`volumes` below) and `voice: true` makes it one of the fighter's lines, for a donor sound that
  no `voice-` clip name marks: it ducks the other sounds and his next line cuts it, but it skips the lift the mixer gives `voice-`
  lines, so `gain` is what is heard, and the same number played without it stays as it was. A `sound` event of `moves.json` takes both
  the same way, and a silence takes neither.
  For a reaction that reads the displays of a script directly, `pose:<script key>` addresses its frame number. This includes alternate branches such as `pose:75+16`.
  Each clip is published as `sounds/shuwa-<n>.wav`, `n` counted from 20000 (`OWN_SOUNDS`), clear of the donor's 1 to 47 and the grafts'.
- `volumes`: `{clip: volume}`, optional (HPA-1011), how loud the mixer plays a clip of `sounds`, `cues`, the memory or the lamp against the cast's
  sounds, a number from 0 to 1 that multiplies the volume the clip has (1, or the voiced mix of the fighter's effects,
  `scene.ts`); a clip not named plays as it is. The exporter passes it as `soundVolumes` (`{sound number: volume}`, under every number the clip
  has, the donor numbers `sounds` maps to it or else its own, the files themselves untouched) and refuses a clip nothing plays, a volume that is not a number from 0 to 1 and a map that is not an object.
  DELTA's lance clips are set to the level of the swishes they replace.
- `levels`: `{action: level}` over the donor's (the header byte a cancel window tests). The donor's 231 has none, since she enters it
  only in EX mode; SPECIUM gives it 31, her fire's (226) level, which ULTRA SLASH keeps.
- `cpu`: CPU entries (the export's `cpu` shape) added to the donor's table, after the donor's entries for commands he does not `keep`
  are dropped. His are FLASH BEAM (180 to 700 px), RECHARGE (250 to 700 px with a dark lamp),
  ULTRA SLASH (from 200 to 450 px: throw it, wait 40 ticks, then walk forward 90 behind it) and SPECIUM
  (400 to 700 px), both 55 in 100 (they cost no stock, so waiting for the stocks is spent on them), GIANT STEP (60 to 230 px,
  12 in 100, SCWU-81) and, after it so that with three stocks he grows rather than stamps, THREE MINUTES (0 to 450 px, 80 in 100).
  The grafts add their donors' entries too (`grafts[].cpu`; REMU's GIANT STEP maps none, so his entry for it is this one).
  The last entry that matches wins and each slot takes one roll, as the donor's does. An entry carries no gate of its own: it gets
  its `stocks`, the stocks he must hold before the CPU may pick it, from `cpuStocks` (an entry without one needs none, and an
  original fighter's has none).
  Authored CPU tables can limit choices by state and time follow-up commands.
  An entry's `needs` names a condition checked after its roll, like `stocks`, so later rolls stay in sequence.
  SHUWA uses `dark` to recharge when his lamp goes out.
  TOPPA uses `piercer` for Heaven Piercer range, `hole` for a usable floor mark within 120 arena px of the target
  with no fuse burning, and `lowLife` when alive at or below the life line with no timed state active.
  5-TIMES uses `untimed` when his timed state is inactive and `wake` when two afterimages wait beyond the target
  (HPA-1081, FIVE TIMES FASTER and CATCH UP). DELTA uses `learned` when he has a learned shard available,
  `br` on B.R. routes, `brCrowd` with at least two living, visible enemies in B.R., and `outsideBr` elsewhere.
  SAIBA uses `downwind` and `upwind`, the side of her the opponent stands on by the stage's wind (HPA-1053). Exactly one holds,
  so her rows are two tables that swap as the opponent crosses or the wind turns.
  A step's `during` lists scripts of the fighter (their keys without "+offset", the moves only a rule enters included): the step presses its command only while the
  fighter plays one of them, and ends the entry as soon as the fighter is out of any script (the move is over, or it was hit),
  so a follow-up press waits for its move's window and never comes out as a plain attack. The step still lasts its `duration`
  plus the usual random delay. An entry with `fixedTiming: true` skips that delay for each step. Each step then runs
  for `duration + 1` CPU inputs. The decision timer and random draws stay in place.
- `cpuStocks`: `{command: stocks}`, optional (HPA-1114), the one way to gate an entry on stocks: every CPU entry that presses the command, the
  donor's, a graft's or his own, takes that many stocks as its `stocks` (the highest, when it presses two), which `src/game/cpu.ts`
  tests at the pick: below it the entry is skipped, and its slot's roll is still drawn, so no later roll moves. An entry already
  picked ends its press once he pays stocks (SCWU-81), so a super paid for and cut short is not pressed again, and goes on only to a
  next step with `during`, the super's own follow-up (HPA-1053). His are
  `{"2": 3, "3": 1, "4": 1}`: each move's own cost, so the CPU never presses THREE MINUTES below three stocks, or GIANT STEP or SPECIUM RAY below one, where
  the press would only play NO SUPER (251) and waste the decision. A gate banks nothing: SPECIUM RAY is not banked and still fires
  from one stock, and the gate on THREE MINUTES only keeps his entries for it out of the pick until he holds three. What lets a CPU
  SHUWA reach three is the rest of the table: his free moves, ULTRA SLASH and SPECIUM,
  which cost no stock, went from 20 to 55 in 100: they come after SPECIUM RAY's entries and the last matching entry wins, so they
  take decisions that would have spent a stock (`docs/evidence.md`, HPA-1114). GIANT STEP's entry (SCWU-81, 12 in 100) takes a
  few of those decisions back and costs growth (`docs/evidence.md`, SCWU-81); stocks themselves
  come from power, mostly from being hit. Over the ticket's 176 swept rounds he grew in none before and in 6 after. A gate is a
  whole number (not `true`) from 1 to his stocks (`stats.stocks`, else the donor's), on a command of his (`keep` or `new`); the
  exporter refuses any other, a key that is no command number, a `cpuStocks` that is not an object (`null` too) and a CPU entry
  that carries `stocks` itself.
- `form`: his giant form (HPA-1357, "In the game" above; `src/game/rules/giant.ts`): `grow`, the script that enters it (the form
  starts as its timeline runs out), `stance`, `walk` and `back` (two steps each, taken in turn), `punch` and `kick` (what G and H
  play) and `shrink` (what plays as the form ends on the clock or the round). The form lasts one clock, the fighter's `lamp`'s, so
  a `form` needs a `lamp`: the exporter refuses one without, as no other clock would end it (DELTA's second body, HPA-1010, is
  meant to reuse this switch). It passes the block into `shuwa.json` once it is whole, and the match reads it through `formOf`: every key
  present, `walk` and `back` of two scripts each, each key one of his scripts, and a box with a width in `punch` and in `kick` (the reach
  a CPU giant swings at); the exporter refuses a form that is not.
- `lamp`: his chest lamp, a three-minute clock that the match runs (`src/game/rules/clock.ts`, HPA-1356). `minutes` minutes of
  `minute` ticks; the clock starts on the first of the `skills` (script keys) a command enters, and runs on its own. Player variable
  `variable` (10, which RYUKO never uses) reads as the minutes gone × `step` in the scripts' tests, worked out at the read, 20 at his
  low-life line (`lifeLineMark`) whatever the clock. At `step × minutes` (dark), skills keep working at `darkPercent` of their normal damage.
  Only manual RECHARGE sets variable 10 to 0 to stop the clock at full. Each `strong` script (SPECIUM RAY's) gets a test
  before its one low-life jump (op 0x11): at `step × (minutes − 1)` (red), take that jump. Each `refund` script (`{action: age}`, a
  landed Chuck) gets an add of `-step` there, first in its tick, which takes a minute off a running clock. `boost` is
  `{object clip: percent}`, the damage of that object's boxes while the lamp is red (SPECIUM and FLASH BEAM, 130).
  `beep` is a clip under `sound/`: the engine plays it each time the red blink begins (every 50 ticks while red; not from a fighter at 0 life, knocked out, e.g. a downed story or B.R. ally).
- `swaps`: `{set: {from: to}}` (hex RGB), the colour sets the scene paints over his drawings: `red` (the blink) and `dark` (out),
  each from the lamp's three blues. The export lists his own drawings (not the donor's effects) as `swaps.images`, the images the
  scene recolours; `rules/index.ts` picks the set each frame (`colorSwap`).
  A spec may also name one of them in `stateSwap` (TOPPA's `spiral`): the set shown on the fighter's drawings that the swaps recolour
  (`swaps.images`: not its `own` effects, as her aura) while its timed state runs (`state` events, HPA-1267 Part 3), which the clock's sets take precedence over.
- `armour`: the armour a fighter wears while he fights, a match rule (`src/game/rules/armour.ts`, DELTA's, HPA-1008):
  `{twins, hurt, linger, flash}`. A drawing he shows is plain if it is a key of `twins` (`{plain drawing: its armed twin}`:
  his body drawings), hurt if it is in `hurt` (the reactions to a hit), and armoured otherwise (his attacks, guards and the
  rest). The armour is on while he shows an armoured drawing and for `linger` ticks after, and each plain drawing is drawn as
  its twin while it is on; a hurt drawing turns it off at once. `flash` is `{on, off, x, y}`: two moves of his `moves.json`
  (keys the exporter checks against it: it refuses a flash that names others), the flash as it goes on and as it goes off, which
  the scene plays on him and the match never sees (no object, no slot); only their drawings and times are read. `x` and `y`
  are the fixed point, source px from his position, a flash takes when the drawing he shows has no crystal (or is a held pose).
  A drawing's own point is its `crystal` in `anchors.json`, `[x, y]` pixels from its top left (the game-art tool of DELTA finds
  it); the flash starts on it, placed as the drawing is. The exporter numbers the twin drawings no move shows after the moves'
  own (from 20000) and writes the block as
  `{twins: {image: [twin image, dx, dy, dxFlipped, width, height]}, hurt: [images], linger, flash, crystals: {image: [x, y]}}`:
  the three numbers a draw adds to the frame's placement so the twin's anchors land on the plain drawing's, unflipped and flipped.
  The rule only changes what the screen shows.
- `guardWalk`: a guard that walks, a match rule (`src/game/rules/guardwalk.ts`, DELTA's LANCE WALL, HPA-1009): `{key, raise, stance, walk, drop}`.
  `key` is the control that holds it up, one of the spec's `game.keys`, whose command entry enters `raise` (the exporter refuses a key
  that does not); `raise`, `stance`, `walk` and `drop` are moves of his `moves.json`. Pressing the key plays `raise`; once it has
  played out the rule picks `stance` (a loop) while the key is held, `walk` (a loop whose motion is the walk) while forward is held,
  and `drop` when the key is let go or the round is decided. In `stance` and `walk` a strike or shot from in front is guarded at any
  height, with the striker's chip and no reaction; a throw and anything from behind get through and end the guard. The export
  passes the block as written, and the engine reads it from `CHARACTERS[who].guardWalk` (`guardWalkOf`).
- `memory`: a move memory, a match rule (`src/game/rules/memory.ts`, DELTA's, HPA-1009), written for any fighter whose spec asks:
  `{slots, learnAt, riposte, spark, slash, swipe, chime, clang, cut, burn, tell?}`, whole numbers from 1 except `chime`, `clang`, `cut`, `burn` (clip names, below) and `tell`, and `slots` from 1 to 5. It keeps `slots` of the moves
  that open on him and learns one the `learnAt`-th time (the second, with three slots). A learned move that reaches him while he is
  free (standing, walking, crouching, guarding, behind a guard that walks) does nothing to him: `riposte` is the move he answers
  with and the far edge of its first box is how far it reaches, along the floor from him to the attacker (a learned strike from beyond it is turned aside instead), `spark` the effect shown
  at a catch, `slash` the one shown where a learned object is cut or a strike is turned aside, at the contact, and `swipe` the move he plays
  there from a plain stand (standing, walking, turning: not crouching, guarding, behind a guard that walks or in the swipe already; these four are scripts of his
  `moves.json`; the spark and the slash with `own: true`, the swipe spawns nothing), `chime` the sound played when a move is learned, `clang` the one at a catch or a
  turned-aside move, `cut` the one where an object of the attacker's is cut and `burn` the one as the shards he holds start to burn (HPA-1011: once for a burn, whichever way it
  comes, and none when he holds no shard or they burn already). The four are clips of the fighter's `sound/`
  folder, by file name (`"shard-learned.wav"`), numbered from 20000 like a cue's clips, so a fighter's own sounds need no donor sound to
  stand in for (a number of the donor's, as these once were, would replace it wherever the move is cued): the exporter refuses a clip
  its folder lacks, as it refuses any script it does not find, a riposte with no box, a number that is not a whole number from 1 and a
  key that is none of these. `tell`, if
  there, names one of the fighter's `swaps`, which the scene paints over his drawings while he is not free (DELTA's crystals); the
  swap maps the drawings' own colours, so it must not use a colour that any other swap or colour scheme of his produces. The
  export passes the block as written, and the engine reads it from `CHARACTERS[who].memory` (`memoryOf`); a fighter whose spec
  has none remembers nothing and is never caught or cut. `slots` is also the number of shards of the row under his name on the HUD
  (`hud.ts`, up to five); nothing else in the spec asks for it. An optional `recall` (HPA-1010) gives it a full recall that ends in
  a payback: `{ticks, above, payback, flash, bonus, max, swap, glow}`. The recall lasts `ticks` active ticks and starts only above `above`
  life (the move reads it with `memoryRead` 37), the `payback` script is entered when it ends (or at once by a move that calls
  `payback`) and flashes the shards for `flash` ticks, each move caught adds `bonus` to its damage up to `max` of them, `swap` is the
  one of the fighter's `swaps` that paints him while it runs and `glow` the fader (`mode`, `r`, `g`, `b`, `fade`) over his drawings. All
  but `swap` and `glow` are whole numbers from 1; `payback` must be one of his scripts. A fighter with none has no full recall.
- `phase`: a phase at a life mark, a match rule (`src/game/rules/phase.ts`, DELTA's crack and BLASTER, HPA-1010), written for any fighter
  whose spec asks: `{at, move, stocks?, tint?, swap?, aura?, memory?, guard?, walk?, armour?, cpu?}`; `at` and `move` are required. The
  first hit that takes his life from above `at` to it or below (not a hit that knocks him out; never his own moves' cost) starts it,
  once a round: from that hit nothing hits him until `move` (one of his scripts) is over, and it is entered when he is on his feet
  and free (after a launch, a reaction, a throw). The move's own `phase` event puts him in the phase, which lasts to the end of the
  round (a decided round fades the look out over 0.3 s; the next round has none). The settings are read by the rules that own what
  they change, while it is on: `stocks` (whole number, at most his stocks) tops the gauge up if it is lower; `tint` (`mode`, `r`, `g`,
  `b`, `fade`, whole numbers) is the fader over his drawings; `swap` names one of his `swaps` that is not his tell's or his
  recall's, worn next to those as one table `<that>+<swap>`, which the exporter builds from the originals' colours (two swaps that
  recolour the same colour cannot be worn together); `aura` is the object (one of his scripts) that loops behind his feet, shown over
  the phase and faded out as it ends; `memory` `{slots, learnAt}` replaces his move memory's two numbers (slots from his own to 5, so the row only
  grows, learnAt from 1; needs a `memory`); `guard` false means no guard of any kind; `walk` (whole number, source units a tick) is the walk speed, as a ratio on
  his plain walk, forward and back; `armour` true keeps his armour on (needs an `armour` block); `cpu` is a list of CPU entries, as
  the spec's `cpu` rows are written, a second table a CPU plays instead of the first (the CPU's own is back for the next round). A
  move tests the variable 38 (selector 102, below) to refuse itself in the phase or to run only in it. The export passes the block
  as written, and the engine reads it from `CHARACTERS[who].phase` (`phaseOf`); a fighter whose spec has none is never put in a phase.
- `echo`: an afterimage, a match rule (`src/game/rules/echo.ts`, DELTA's ECHO, HPA-1010 part 3), written for any fighter whose spec asks:
  `{window, damage, tint, moves}`, all four required. `window` (a whole number of ticks from 1) is how long after the last tick he
  played one of the `moves` he may still make the afterimage (the command is also allowed while he plays one); `damage` (a whole percent
  from 1 to 100) is the share of the damage of each of its boxes the afterimage's blows do, a spawned object's too (at least 1 for a box
  that hurts); `tint` (`mode`, `r`, `g`, `b`, `fade`, whole numbers) is the fader its drawings wear. Each of `moves` is `{starts, steps,
variants?, ready?}`: `steps` the scripts of it in the order he plays them (a list of his scripts, whole numbers), `starts` the steps one
  may begin with (each also a step), `variants` the other scripts of it he may be playing (a step's hit and guard branches), and `ready`
  `{script: tick}` the tick into a script (a step or a variant) before which the command is refused (a move that takes him off the
  screen, CRASH INTRUDE: it may be made only from its landing). Moves that mix in one chain (DELTA's Lance and Split chains) are one
  entry. As a script of one of the steps begins (a command entry, or a `command` event's jump into the next), the rule records where he
  stood, which way he faced and the step with the tick it began on; `starts` begins a new recording. A command of his whose last step has a
  button in it and whose script is none of the steps, `starts` or `variants` ends the recording (his last move is his last move; walking,
  jumping, guarding, being hit and a dash do not, and guarding includes the move that raises the spec's `guardWalk`, which `echoLose` leaves alone), and the `echo` event of a move uses it up as it makes the afterimage from it. It plays the recorded steps at the ticks he took them and, from each script, only its `spawn`,
  `motion`, `sound`, `box`, `responses`, `handler`, `mark`, `pick`, `place`, `close` and `bind` events, with the percent on every box (the
  `handler` so that a blow of it that lands or is guarded takes the script's hit or guard branch as his did); a window, a
  variable, a command, a test, a power, a screen or stop, or a colour of the script's are the fighter's and are skipped. It is
  an object of his that no blow, throw, catch or clash reaches and nothing targets, drawn in the colour of the `tint`; he is free to
  act the whole time, and one afterimage at a time can be on the stage. The export checks the block (an omitted key is none; `{}` or a
  non-object is refused): all four fields and no other; every script it names is one of his; `starts` are steps; `ready` keys are
  steps or variants and its ticks whole from 0; and a move with an `echo` event needs the block. The engine reads it from
  `CHARACTERS[who].echo` (`echoOf`); a fighter whose spec has none makes none.
- `wake`: still afterimages a fighter leaves behind him and calls to him, a match rule (`src/game/rules/wake.ts`, 5-TIMES's
  wake, HPA-1080), written for any fighter whose spec asks: `{most, ticks, gap, speed, spacing, fade, tint, box, dash, streak}`,
  all required, with `faster` and `sounds` optional (HPA-1081, below). A `wake` event of his (below) leaves one where he stands, in the drawing he shows and the way he faces. At most
  `most` wait, a further one taking the oldest one's place; each waits `ticks` ticks, fading over the last `fade`; `gap` is the
  least time between two left by events that ask for it. They are drawn still, with `tint` (an op 0x23 colour `{mode, r, g, b,
fade}`), and do nothing: nothing meets them and they block nothing. His being hit leaves them; the round's end takes them. A
  `rally` event calls all that wait: each becomes an object of his that dashes in a straight line, in the air at an angle, at
  `speed` (source velocity) to the spot he stood on at the call, the nearest first and `spacing` ticks apart, holding its own
  drawing until it sets off and then drawn by the script `dash`, with the script `streak` behind it, turned to point the way it
  goes (its drawing's head faces right). Each hits every opponent it crosses once, with `box` (`{x, y, w, h, kind}`, as a `box`
  event's) and the call's damage; guard is judged from his side, not the afterimage's (hold away from him). Nothing strikes,
  clashes with or reflects one, it stops no one but its victim, and its blow is no move of his (it opens no cancel and is none a
  memory learns). A super's freeze holds the waiting and the called. HUD: beside his name, a pip for him and one for each of
  `most`, and the count `most + 1`, lit while all wait. The engine reads the block from `CHARACTERS[who].wake` (`wakeOf`).
  `faster` `{scale, scripts}` quickens him while his timed state runs (a `state` event: FIVE TIMES FASTER's): every command of his that
  starts a move leaves an afterimage where he starts it, in place of that move's own next `wake` (one that costs stocks as it pays them, so a refused super leaves none; a move that calls, one with a `rally`,
  leaves none), the horizontal `motion` of `scripts` is multiplied by `scale`, and he trails the `tint` where no script of his gives him a
  trail. `sounds` `{leave, return}` are clips of the fighter's `sound/` folder, numbered like a cue's: `leave` plays as an afterimage
  is left, and `return` once for a call, at 0.50, 0.67, 0.83 or 1.00 of its level for one to four called.
- `grafts`: moves taken from other fighters, each `{move, donor, base, actions, ...}` (see "Grafts" below).

The donor's op 0x11 life thresholds (native HP of the fighter's own bar) are scaled from the donor's life to his
(`scale_life`): RYUKO's 153 of 510 is his 144 of 480, both 30%.

#### Grafts

A graft copies one move from another fighter's export (`src/game/generated/<donor>.json`, or a body donor's export as the exporter
holds it, so RYUKO, written as `assets.json`, can be one) into his. From its `actions` (the move's
roots), the exporter follows every script the move reaches (its next script, jumps, calls, handlers and the objects it spawns, as
`script_edges` lists them) and renumbers each by
`base` + the donor's number, together with the images, sound indexes and variables they use, so nothing clashes with RYUKO's tables
(DoraEmon 11000, ALEX 12000, ZOMA 13000, REMU 14000).

- `host`: `{donor action: his action}`. The walk stops there and jumps go to his own script instead (a landing, the super flash,
  dust). The target must be one of his scripts or engine states.
- `cut`: donor actions the move may not reach; events that jump to or spawn one are removed (ALEX's REFLACT's follow-up 274).
- `variables`: `{donor variable: his}` for the move's own counters (ALEX's variable 2 is his 11; ZOMA's ammo, variable 0, is his
  lamp, 10).
- `images`: `{donor image: drawing}`, placed as above against the donor's own image and reference placement. Every other image the
  move shows (its effects and objects) stays the donor's picture, exported as `own` under the donor's filename.
- `level`: the roots' cancel level, else the donor's.
- `cpu`: `{donor command: his}`, optional. The donor's CPU entries whose commands are all listed are added with his numbers (none for
  REMU's GIANT STEP: his CPU's entry for it is his own, in `cpu`).
- `patch`: `[{script, op, ...match, set | drop}]`. Each changes (`set`) or removes (`drop`) the donor events of `script` that match
  every other field (`t`, `slot`, `action`, ...); a patch that matches nothing stops the export. GIANT STEP's patches spend one stock
  (REMU spends three), spawn his foot, make the dive a straight stamp down about 250 px ahead and set its box at the sole, for 100.

Grafted scripts may not use op 0x07's held poses (the exporter refuses them), and their life thresholds are scaled like his own.

#### Keeping the donor's drawings

A fighter who is the donor in other colours (HPA-1080, 5-TIMES) sets `keepDrawings` and draws no body. Each of the donor's images
his body shows (in a script, clip, held or idle record) or the accents file places, and that `images` does not map, is filed as
`<fighter>/<image>.png` under the donor's own number, so every placement, offset and box of the donor's holds unchanged. The
pixels are the donor's with the accents painted on (`scripts/authored_accents.py`; the file's format and the algorithm are
`art/fivetimes/README.md`, "Shared drawings"), written as RGBA; his colour schemes and `swaps` then recolour them as they do a
drawing. An image the donor draws in a palette of its own (`own`: a cameo's, an effect's) is copied as it is, unless the file
places it. A pose that names an image the donor lacks stops the export.

#### His own moves

`moves.json` holds moves written for him rather than taken from a donor (HPA-1359: his ten basic attacks; HPA-1360: ULTRA SLASH
and its ring; HPA-1357: THREE MINUTES' grow and the giant's moves). The exporter makes
each one a script under its key, in place of the donor's script with that key, so the donor's command table, chains, cancels
and CPU reach it as they reached hers. Nothing in it is the donor's: frames, timing, hits and movement are his.

- `bodies`: named lists of body boxes, `[x, y, w, h, kind, taken]` as op 0x19 gives them: centre and half sizes in source px
  from his position point (x forward, y down), kind 3 pushes and can be hit, kind 2 can only be hit, `taken` the percent of
  damage he takes.
- `moves`: `{script key: move}`. A move has a `name` (for people), `frames` and `events`; `end: "hold"` marks one that holds its
  last frame until a landing ends it (the air attacks, whose last frame has 0 ticks), and `freeze: "hold"` an object that holds
  still through a super's freeze, as the cast's shots do (`src/game/rules/freeze.ts`; ULTRA SLASH's ring). `placed: true` (HPA-1081)
  marks an object set down rather than shot (PIN 5's grenade): no clash and no object's body uses up its box.
  A move's `loop` (HPA-1267) is the index of the frame it repeats from once it has played through (`end` is then `"loop"`), for
  an object that lasts as long as its owner makes it (the hole), and `own: true` keeps its drawings' own colours and leaves
  them out of the colour-scheme swap (an effect, not a body).
  - A frame: `draw` (a drawing in `anchors.json`, placed by its anchor), `ticks` (10 ms each), `body` (names from `bodies`,
    and boxes of its own: the striking limb is a kind 2 box) and `at`, `[x, y]` that moves the anchor off his position point
    (source px, x forward, y down: the ram and the drop kick fly 45 and 55 px off the floor) and `flip: true` (HPA-1009) to draw it
    mirrored about its anchor: the image flips and is placed so its anchor stays where it would stand unmirrored, and `at` is
    not mirrored (x is forward either way; DELTA's second pass of CRASH INTRUDE comes back the other way). An object's frame (the ring)
    shows an effect image instead: `image` (one of the donor's images, the ring's 424 to 428, which `fx` redraws) with the
    donor's `dx` and `dy` and no `draw` or `at`. With `keepDrawings` a body's frame may be written the same way: the donor's
    body image at the donor's `dx` and `dy`, in the fighter's colours.
  - An event: `t`, the tick of the move it runs on (from 0), and `op` with the fields the export's events have (`MOVE_EVENTS`
    in the exporter: window, variable, handler, sound, responses, box, motion, power, spawn, screen, command, test, stock,
    freeze, stop, apply, hold, mark, pick, place, stick, alter, setoff, plant, life, close, fuse, state). A field left out takes its default in `MOVE_EVENTS` (0 or `false`, except `life`'s `below`, which is `true`). Events on one tick run in the order written.
    - A throw writes `apply` and `hold` (HPA-1265, TOPPA's SCREW-IN, `art/toppa/README.md`): `apply` puts the opponent in the
      reaction numbered `response` (its own response table's, as op 0x14 does) and `hold` keeps it in the held pose `pose`
      (its own held table's, op 0x07), each at `x`, `y` from the holder, with the op's `flags`. The grab is a `box` of kind 168
      with the grab's `responses` (30), the throw a script of its own the grab's `handler` (slot 2) enters, which holds the
      opponent each tick it matters and `apply`s the flight (37) with a `power` event for the damage. The grafts cannot
      carry a `hold` (`graft` refuses it). Give the displays it holds through no `body`, as the cast's throws have none:
      a holder struck out of a hold never lets its victim go.
    - A floor mark (HPA-1267, TOPPA's holes, `art/toppa/README.md`; the rule is `src/game/rules/marks.ts`) is made by three more
      events: `mark` (`action`, `offset`, `z`) marks the floor where the move's fighter stands and spawns the drawing
      object `action` (its own scripts and every object they spawn are the mark's; a closing script goes in handler slot 6,
      and an object with none ends when the mark closes), `pick` (`which` 0 the mark nearest the opponent, 1 the other than the
      one it took last; `action` and `offset` where the move jumps when there is none) and `place` (stands the fighter at the
      mark `pick` took, facing the opponent). A fighter keeps two marks, and a third closes the oldest. A mark beyond the walls (it
      may be off screen in the Vs. modes) is still used: `place` keeps the fighter's x inside the walls as of the first `place`
      after a `pick` and the same at each later one, so what the move draws there and where the fighter stands are one point.
      With the opponent exactly on the mark the fighter keeps its facing and stands behind it (`TIE_BEHIND`).
      `mark` with `at` 1 digs it where the opponent the move met stands, not the fighter (TOPPA!, which plants him in it).
    - A stuck charge (HPA-1267 Part 2, TOPPA's bit; the rule is `src/game/rules/charge.ts`) is four more events: `stick`
      (`action`, `offset`, `x`, `y`, `z`) spawns the object `action` on the opponent the move met, following it at `x`, `y`
      from it, and makes it the fighter's charge (one at a time: with one in, `stick` does nothing), `alter` (`action`,
      `offset`) makes the charge enter another script of its own, and `setoff` sets it off from wherever the fighter stands:
      the object enters its handler of slot 7. A charge nobody sets off lets go after 3 s and enters its handler of slot 6
      (an object with none ends). A move reads whether it has a charge in with a `test` of selector 96 (variable 32).
    - A planting (HPA-1267 Part 2; the rule is `src/game/rules/stun.ts`, which a daze shares since HPA-1010) is one more: `plant`
      (`ticks`, 0 for the 1 s default) plants the opponent the move met in the floor, which takes any hit but the plant's own out
      of it. `daze` (`ticks`, 0 for the 1.2 s default; `stars`, the object the move names, drawn over his head by the scene from the
      pack of the fighter who dazed him, looping) is the other look of the same state: each fighter the move's own boxes landed on
      unguarded in the hit test just before it (an event of the hit or guard handler the box queues; an object the box meets is
      no one's contact) stands in the shock drawing, not sunk. Both leave him at once with a hit and are refused in the air,
      lying down, in a giant form, on a KO, in a decided round and within 3 s of the last plant or daze (one clock for both).
    - A fuse and a timed state (HPA-1267 Part 3; the rules are `src/game/rules/marks.ts` and `timed.ts`): `fuse` (`ticks`,
      `action`, `offset`, `z`) starts the object `action` on every mark the fighter has when `ticks` ticks have gone, whatever
      it does meanwhile (a move tests variable 34, which reads 1 while one burns); `close` closes the mark of the object that
      runs it (a move's own `close` closes none); `pick` with `which` 2 takes the mark nearest the fighter itself;
      `state` (`ticks`, 0 until the round ends) puts the fighter in its timed state, which a move reads as variable 33 (0 off,
      1 running, 2 lasting) and the scene shows by the spec's `stateSwap`, the name of one of its `swaps`, on the drawings of
      the fighter's that the swaps recolour (not its `own` effects), blinking over a counted state's last second, until it ends (its ticks run out, the fighter is out of life or the round is decided); `life` (`below`,
      `value`, `target`) jumps when the fighter's life is at or below `value` (a spec's `game.lowLifeSupers` names the
      moves whose one such jump is at its 30% mark).
    - A bound object (HPA-1267 Part 3, `src/game/rules/bound.ts`): `bind`, in the script of an object, ties it to what its
      owner is doing as it spawns, and it is gone from its first step once the owner no longer is: with `state` 0 the move
      the owner is playing (GIGA DRILL's drill: a reaction or KO of the owner ends it), with `state` 1 (HPA-1269, SPIRAL ON's
      aura) the owner's timed state, which also ends it through a freeze that holds the object's own tests still
      and hides it in the dark half of the blinks over a counted state's last second.

How the ten are written, for the next moves of his (ULTRA SLASH and the giant's moves below):

- Tick 0 opens the cancel window (`window` mode 1, levels 30 to 50: his skills, once a hit has connected; the chain ends close
  it with an empty `window`) and sets variable 2 (attacking), which the strike's end clears.
- Each attack hits once: on the strike tick, `responses` (the victim's reaction standing, crouching, in the air, and guarding
  in each) and a `box` (op 0x18: centre and half sizes as above, from his body out to the tip of the striking part; `kind` bit 1
  arms the cancel on contact, bit 2 lets him strike again after an earlier hit, and the chain ends use 0, as RYUKO's do, so
  they cancel into nothing; `damage`), and an empty `box` when the strike ends.
- The chains are the cast's: punch 1 and kick 1 jump on contact (`handler` slots 2 hit and 3 guard) to 179 and 187, whose
  `command` events take a press into punch 2 or kick 2 (180, 188), and those into punch 3 or kick 3 (181, 189). G and H cross.
- `motion` `vx` is in hundredths of a source px a tick, its `flags` as op 0x01 (bit 0 adds to the current value, bits 1 to 4
  keep vx, vy, ax, ay). A step in runs until an empty `motion` stops it. DIVING CHOP adds 200 to the jump's vx while it
  strikes (flags 29: add, keep vy, ax and ay) and takes it off again, so it falls 30 px forward from any jump, a straight-up
  one too, and keeps the jump's own arc and travel.
- The chain ends knock down: FLYING RAM with response 77 (launched down), DROP KICK with 17 (launched away); blocked, they push
  back hard (25 to 27). On a hit FLYING RAM's `handler` (slot 2) enters `181+100`, which drops him out of the flight where it
  struck, so he does not fly on over the opponent he knocked down.
- The steps and flights puff RYUKO's dust (`spawn` 395), as her punch 2, punch 3 and kick 2 did. Kick 3's spark at each of its
  eight hits (380) went with those hits.
- Sound indexes are the ones each attack played before, so his voice and hit sounds stay (`sounds` in `spec.json`).
- An air attack has three keys, as RYUKO's: from a jump (182, 191), an air dash (183, 192) and a double jump (184, 193). The first tests variable 1, which the air dash and the double jump set, and jumps to the others, which keep their own fall.

| Key        | Attack               | Ticks          | Strike, ticks | Damage | On a hit                 |
| ---------- | -------------------- | -------------- | ------------- | ------ | ------------------------ |
| 178 (179)  | LANTERN JAB (G)      | 27             | 8 to 16       | 10     | hit; 179 takes the chain |
| 180        | ULTRA CHOP           | 45             | 15 to 25      | 15     | heavy hit                |
| 181 (+100) | FLYING RAM           | 70             | 18 to 44      | 35     | knocked down; +100 lands |
| 185        | HELMET BUTT (down G) | 49             | 15 to 25      | 30     | heavy hit                |
| 182 to 184 | DIVING CHOP (air G)  | 47, then falls | 13 to 28      | 15     | air hit                  |
| 186 (187)  | BOOT (H)             | 27             | 7 to 12       | 8      | hit; 187 takes the chain |
| 188        | KNEE LIFT            | 46             | 14 to 24      | 20     | heavy hit                |
| 189        | DROP KICK            | 70             | 15 to 37      | 30     | knocked away             |
| 194        | SWEEP (down H)       | 53             | 18 to 28      | 30     | swept off his feet       |
| 191 to 193 | FLYING KICK (air H)  | 54, then falls | 15 to 39      | 12     | air hit                  |

ULTRA SLASH (226, ↓←G, HPA-1360) throws a slow saw ring (227) that grinds what it meets:

- 226 is the throw, 55 ticks, on the wind-up `p3-10` and RYUKO's throw poses as he draws them. At tick 0 it spawns into slot 1
  with `busy` 225: while his ring lives there, a press plays 225 (a stand) instead, so one ring is out at a time. SPECIUM uses
  slot 6, so it fires while the ring is out. At tick 16 it spawns 227 into slot 1, 6 px behind and 102 px up (chest height), with
  RYUKO's fire sound 41 (the cues play `ring-spin` and `voice-jp-ring` there).
- 227 is the ring in flight: 14 turns of the four ring images (3 ticks each), then an 8-tick fade, 176 ticks in all. `motion`
  vx 200 (about 3 web px a tick) makes it the slowest shot in the cast and slower than his walk (230), so he can walk in behind
  it; it fades about two thirds of the screen out. Its `box` (kind 4, chip on guard) deals 6 and empties at 168.
- On a hit or a guard (`handler` slots 2 and 3) the ring enters `227+100` and grinds as it drifts on (the branch keeps its vx): the box re-arms (kind 6, bit 2)
  every 12 ticks, so it lands four more hits, five in all (30), then fades. Each hit is `hitRapid` (20) or `airHitRapid` (21);
  guarded, each is `timeStopGuard`, `crouchTimeStopGuard` or `airTimeStopGuard` (78, 79, 80), which hold the guard in place
  with no push and no hit stop, so a guarding opponent must guard all five and is held where they stand. ANMC in EX mode
  is the exception: his own `crouchTimeStopGuard` slides (`EX_SLIDES`, -650 from age 9), so a crouching guard is pushed
  about 329 px over the five. Not `blockStop` (28, 29) or `airBlock` (24): their `stop self 10 other 10` pauses every
  other fighter, so each guarded hit froze SHUWA 10 ticks too. A jump clears its chest-height box.
- Its body boxes (`ring` in `bodies`) are RYUKO's axe's, kind 2 at y 2003 and 5003 as her data gives them, which only
  objects meet: an opponent's shot that meets the ring breaks. It has no box at y 2003 (her axe's slot 1), so nothing
  breaks it: it flies on through every shot. A reflector (ALEX's REFLACT) plays its catch,
  but the ring flies on and grinds it.
- Both its moves say `freeze: "hold"`: through a super's freeze it holds still with no box, then flies or grinds on.

The giant's moves (HPA-1357: 292, the grow, and 15001 to 15008) use three more events, the donor's own ops:

- `stock` (op 0x10): with `min` stocks or fewer it jumps to `target` (+ `offset`), else it adds `add` stocks. 292 spends three
  (`min` 2, `add` -3) and refuses to 251, the refused super. With `refuse` (HPA-1010, on a move's first tick only, never with `atLeast`) the event instead makes the command that enters the move refuse itself, as a `veto` does, when `stock <= min` (nothing entered, nothing spent, the press used up): DELTA's ECHO, which is also entered in windows where the cast's NO SUPER pose would throw away the move he is in. The exporter refuses a `refuse` or a `veto` after tick 0, which the match ignores.
- `freeze` (the donor's global 6, the super freeze) adds `add` ticks to it, and `stop` (op 0x1a) holds `self` and `other` fighters
  that many ticks. 292 freezes 10 ticks, then 65 more from tick 5, and holds the opponent as long, as every super does.
- A step is a `motion` at tick 0 (`vx` 150 forward, -110 back) that a `motion` stop ends at tick 20, with the landing sound and
  the small `screen` shake there; 10 more ticks hold the stance. The chop and the stomp hit once, as the basic attacks do, with
  a `box` of `kind` 4 (chip on a guard, no cancel) at the strike tick and an empty one eight ticks on.
- No cancel window opens in the form's moves (292 closes it with an empty `window`): the form picks each next script itself.

Five more events (HPA-1010; `MOVE_EVENTS` in `scripts/authored.py`, the rule is `rules/memory.ts`) are the rule's, for any fighter whose
spec has a `memory`, and only the fighter's own moves run them (an object that carries one ignores it):

- `burn` (`later` optional): burns what he holds (`memoryBurn`); with `later` 1 the burn is owed until the move he plays is over, however it ends. As
  the shards he holds start to burn, by this event, by that debt or by a payback's end, the memory's `burn` clip plays once, and none with no shard to burn.
- `recall` (`start` optional): begins his full recall, the shards and the white look at once and the clock waiting; with `start` 1 the clock runs.
- `payback`: begins the payback of a full recall (`recallPayback`): the shards flash, the recall's clock stops and the burn is owed.
- `name` (`index`, `x`, `y`): flashes the label of his `index`-th learned shard on the stage at `x` and `y` from him (as a `spawn`'s, in the donor's units).

Two more are for any fighter (HPA-1010; `match.ts`): `veto` (`selector`, `compare`, `value`, as a `test`'s) at a move's tick 0 makes the
command that enters the move refuse itself while the variable passes (`compare` 1 ==, 2 >, 3 <): nothing is entered, spent or cancelled
(a cancel window keeps its contact too), and the press is used up (the history keeps only the buttons held now, as SHUWA's SWING does), so
it does not fall through to a shorter command or enter again from its window. It is read as the command enters, never as the move plays.
`turn` turns the fighter to the opponent he fights; with `downwind` 1 (HPA-1051) it turns him to where the wind blows instead,
and with no wind he keeps his facing.

One more is the phase rule's (HPA-1010, part 2; `rules/phase.ts`): `phase` (no fields) begins the phase the fighter's spec names, at the
tick of the move it is written on (the crack's burst); it does nothing for a fighter with no `phase`, or in a decided round.

The afterimage's (HPA-1010, part 3; `rules/echo.ts`): `echo` (no fields) makes it, at the tick of the move it is written on, from the
fighter's last recording; it does nothing without a recording, or for a fighter with no `echo` block. It does not look for another
afterimage on the stage: the move guards itself with a `veto` on selector 103 (below). It uses the recording up, so a second `echo` needs a
new move.

The wake's (HPA-1080; `rules/wake.ts`): `wake` `{gap}` leaves a still afterimage where the fighter stands (with `gap` true, none
sooner than the spec's `wake.gap` after the last left that way: a run's and a back dash's, which share it). `rally`
`{damage, ids, last}` calls the waiting ones: `damage` is each one's hit, `ids` the responses (the six `[stand, crouch, air,
guard stand, guard crouch, guard air]`), and `last`, six more or `null`, those of the call's last contact with each opponent
when all `most` were waiting at the call. Both are written on his moves, or added to a donor script by `patch`, and do nothing in
a decided round or for a fighter with no `wake`. A move that calls holds itself in its pose by testing how many are still on the
way (selector 105, below). `spend` `{action, offset, z}` (HPA-1081) takes every one that waits, without calling: each becomes the
object `action` (priority `z`) where it stood, or with `action` 0 is only gone (PIN 5's grenades; FIVE-POINT COMET clears the wake
with it).

The leap's (HPA-1080; `rules/vault.ts`): `vault` `{ticks, rise, past, wake}`, written on a move, leaps the fighter over the opponent he
fights to `past` source pixels beyond it, `ticks` ticks long and `rise` source pixels high. It steers each tick to where the
opponent is, so he comes down behind one that is knocked about; against a wall it moves the opponent out to make the room. A blow
that takes him out of the script, or the opponent's KO, ends it. With `wake` (`false` by default) he leaves an afterimage at its
top, whichever script he has gone on to by then. The move's `onLand` handler is what reads the landing.

A move of his own may also write the donor's `color` (op 0x23, `{mode, r, g, b, fade}`) and `trail` (op 0x25, `{count, interval,
mode, tint, r, g, b, fade}`) events, as an exported script carries them (5-TIMES's second crescent).

A move reads the rule through `test` selectors 99 (the number of learned shards, 0 while burnt or in a recall), 100 (the recall: 0 off, 1
running, 2 out of time or in its payback, which reads 0 once the payback's script is over) and 101 (1 when the recall's command does anything: one running, which it fires early, or none and life above `above`, which it starts): the donor's
variables 35 to 37 with the 0x40 bit, as the exporter's `test` selectors are written. The phase rule adds selector 102 (variable 38, `PHASE_ON`:
1 while the phase is on, else 0), which a move tests to refuse itself in the phase (DELTA's LANCE WALL) or only in it (BLASTER VOLTEKKA).
The afterimage adds selector 103 (variable 39, `ECHO_MAY`: 1 while he may make one: he plays a recorded move (from its `ready` tick) or left it
within `window` ticks, and no afterimage of his is on the stage; else 0), which the move that makes it tests with a `veto`.
The wake adds selectors 104 (variable 40, `WAKE_OUT`: how many of his wait) and 105 (variable 41, `WAKE_CALLED`: how many he
called are still on the way).

#### Placing a drawing

A donor frame carries `dx, dy, width, height`; the engine's position point sits at `(width // 2 - dx, height - dy)` inside the image.
Let `ref(m)` be donor image `m`'s own first placement (`dx_ref, dy_ref`, taken in `tools/donor_data.py frames()` order: the scripts he
follows (`placedFirst`), the other scripts, the clips). A frame of his that shows drawing `d` in place of donor image `m`, where the donor's frame has `dx_f, dy_f`, gets

    dx = (w_d // 2 - ax_d) + (dx_f - dx_ref(m))
    dy = (h_d - ay_d)      + (dy_f - dy_ref(m))
    width, height = w_d, h_d      (flip_x, duration, events and boxes stay the donor's)

so his anchor lands where the donor's position point would, moved by whatever the script itself shifts that image. `(ax_d, ay_d)` and
`(w_d, h_d)` come from `anchors.json`. The donor's body boxes (op 0x19) are untouched.

A frame the game draws flipped (`flip_x`, `flip_y`) mirrors the image about its own centre, and the point on it, so the landing is
solved again for the flipped axis, with `(w_m, h_m)` the donor image's size and `rx = dx_ref(m)`, `ry = dy_ref(m)`:

    flip_x:  dx = dx_f + rx + ax_d + (w_m % 2) - (w_d - w_d // 2)
    flip_y:  dy = dy_f + ry + ay_d - h_m

Either facing then puts his anchor on the same point of the donor image (the exporter test checks it through `placement()` for both).

Held poses (op 0x07's table, the export's `held`) draw from the image's top-left corner instead (`heldPlacement`: `left = x + dx`,
mirrored by the holder's facing XOR `flip_x`, negated with `flip_y`). They keep the donor's corner offsets and move by the anchor:

    dx = dx_f + (ax_m - ax_d)
    dy = dy_f + (ay_m - ay_d)
    width, height = w_d, h_d

where `(ax_m, ay_m)` is the donor point his normal frames put the anchor on, `(w_m // 2 - dx_ref(m), h_m - dy_ref(m))`, or the donor
image's bottom centre `(w_m // 2, h_m)` when the donor shows `m` only held. Held records never set `ref`.

#### What the exporter checks

- every action in `commands` exists in the donor's scripts;
- nothing of his reaches a `cutInputs` action once its checks are cut;
- every `patch`, his own or a graft's, finds an event, every `host` target is his, no graft action or image clashes with his or
  another graft's; `ui.portraitAt`'s image is one the donor's scripts show; every `keepDrawings` pose names a donor image;
- every fighter-shown image of every script those actions reach maps to a drawing, is an effect or kept (list the exceptions);
- every `images`/`scriptImages`/`clipImages` drawing and every `fx` file exists and has an anchor; each `fx` file has the donor
  image's size; every `clipImages` clip is the donor's and shows the image, and no image gets two drawings from the swaps;
- every `moves.json` drawing has an anchor, only a held last frame has 0 ticks, every event is an op and fields it knows on a
  tick inside its move, and every action a move jumps to, enters or spawns is his;
- `game.modes` is `["single", "story"]` with a `story` (a block or `"boss"`) and `["single"]` without one (never `team`); a block's `route`
  is a recovered fighter's key (`FIGHTERS` or `ryuko`, checked before any file is read) and a regular fighter whose export
  has a story, with an ally at its finale (step 65; not MASA, 3-TIMES, Z-MEGA, RARIO, YINAN or AYA), its `partner` another
  authored fighter with a seat and every `skipDemos` entry a demo the route plays, and none of its keys is unknown or of the
  wrong type;
- `cpuStocks` is an object (not `null`), each key a command of his (`keep` or `new`) and its gate a whole number (not a boolean) from 1 to his stocks, and no
  CPU entry carries `stocks` of its own;
- a `cpu` or `phase.cpu` entry's `needs` is one of the values in `src/game/rules/needs.ts`, `fixedTiming` is boolean, and a step's `during` is a non-empty list of whole numbers
  that are scripts of his, on a step that presses a command;
- a `form` has a `lamp`, every key, two scripts in each of `walk` and `back`, a script of his for each key, and a box with a width in
  `punch` and `kick`;
- an `armour` names only drawings with an anchor, none both plain and hurt, and a flash that is two of his own moves
  (`moves.json` keys);
- a `memory` (only an omitted key is none: `{}` or a non-object is refused) has all ten fields (`slots`, `learnAt`, `riposte`, `spark`, `slash`, `swipe`, `chime`,
  `clang`, `cut`, `burn`), the first six as whole numbers from 1, `slots` at most 5, names only scripts of his (the riposte with a box that has a width)
  and clips of its `sound/` folder (the last four), a `tell` (optional) that is one of its `swaps`, a `recall` (optional) with all eight of its fields, six whole numbers from
  1, a `swap` that is one of its `swaps`, a `payback` that is a script of his and a `glow` of five whole numbers, and no other setting;
- a `phase` (only an omitted key is none: `{}` or a non-object is refused) has `at` and `move` as whole numbers from 1, a `move` and an `aura` that are
  scripts of his, `stocks` and `walk` whole numbers from 1 (`stocks` at most his own), a `tint` of five whole numbers, a `swap` that is one of
  his `swaps` and not his tell's, recall's or state swap, `guard` and `armour` booleans (`armour` only with an `armour` block), a `memory`
  `{slots, learnAt}` of whole numbers from 1, `slots` from his own memory's to 5 (his spec needs a `memory`), a `cpu` list of entries that press only commands
  of his, and no other setting;
- an `echo` (only an omitted key is none: `{}` or a non-object is refused) has `window`, `damage`, `tint` and `moves`, no other setting, `window` and `damage` whole numbers (`window` from 1, `damage` from 1 to 100), a `tint` of five whole numbers, `moves` a list of moves each with whole-number lists `starts` and `steps` (and `variants`) of scripts of his, `starts` among the steps, `ready` keys among the steps and variants with ticks from 0, and no other setting; a script with an `echo` event needs the block;
- a `wake` (likewise) has all ten of its fields and no setting but `faster` and `sounds`: `most`, `ticks`, `speed` and `fade` whole
  numbers from 1, `gap` and `spacing` from 0, a `tint` of five whole numbers, a `box` of five with a width and a height, and `dash` and
  `streak` scripts of his; `faster` has a `scale` above 0 and a list of his `scripts`, and `sounds` has `leave` and `return`, files of
  `sound/`; a script with a `wake`, `rally` or `spend` event needs the block;
- a `guardWalk` (likewise) has all five fields, its four moves whole numbers, names only moves of his, and its `key` is a `game.keys` control whose command entry enters its `raise`; `flip` is only for a frame that shows a `draw`;
- nothing under `art/` is a file of the game (the test compares hashes with `public/assets`).
