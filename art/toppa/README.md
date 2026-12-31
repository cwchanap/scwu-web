# TOPPA art

Everything that makes TOPPA's sprites (HPA-1260): the prompts and refs for her drawings, and the clean-up that turns them into
game-size sprites in the cast's style. It runs on SHUWA's pipeline (`art/shuwa/`): his `draw.sh` draws her poses and his
`tools/crisp.py` pixels them, pointed at this folder. Nothing here is cut from the game.

The work goes in five steps (the ticket's): 1 the key drawing, 2 the body set, 3 the basic attacks, 4 the skills and supers,
5 the effects. Each step is a batch in `poses.txt` and is pushed to the draft PR when it is done.

## Make the drawings

```sh
DIR=art/toppa bash art/shuwa/draw.sh body       # a whole batch (key, body)
DIR=art/toppa bash art/shuwa/draw.sh spiral     # or single poses
```

`DIR` makes `draw.sh` read this folder's `poses.txt`, `prompts/<pose>.txt` and `refs/`, run this folder's `tools/donor_data.py`
and `tools/posref.py` for the guides, and write `out/raw/<pose>.png` here (not committed). It needs `OPENAI_API_KEY` (in the cloud
Scwu environment a placeholder will do: the proxy adds the key) and draws with `gpt-image-2.6-sunburst`; `ENGINE=codex` draws
with the codex agent instead, as for SHUWA.

A pose's `form` names the refs sent first, joined by `+`, each `refs/<name>.png` (a name may be a path, such as
`../../shuwa/refs/base`, SHUWA's key drawing). Its `guide`, if any, is CHUNG's sprite for the same pose at her drawing size
(`tools/posref.py`: 6 drawing px per game px, her feet at (512, 1440) on a portrait canvas). CHUNG is her pose and size guide
because his 182 px idle is the cast's closest to her 178. The guides come from your checkout's `public/assets` and
`src/game/generated` (`ASSETS` and `GENERATED` point elsewhere), stay in `out/` and are never committed.

## Clean-up

On a clean clone, run `dvc pull -j 4` before these tools (and `tools/preview.py` below): the PNGs they open under `refs/`,
`sprites/` and `fx/` are DVC-tracked, not Git payloads. Setup: `AGENTS.md` (repo root), "Assets in DVC".

```sh
python3 -I art/toppa/tools/toppa.py key                    # the committed refs/ -> sprites/ (rebuilds the accepted art)
python3 -I art/toppa/tools/toppa.py key out/raw out/key    # new drawings, before any is accepted
```

Needs python3 with numpy, scipy and pillow. The default rebuilds the committed sprites from the committed drawings, so the
accepted art never needs drawing again: `refs/key.png` and `refs/spiral.png` (the pick) become `sprites/idle.png` and
`sprites/spiral.png`, and candidates (`key-*`, `spiral-*`) keep their names. It stops with a message when the folder holds no
such drawing, and when a sprite lacks either lens tone.

`tools/toppa.py` calls SHUWA's `crisp.sprite` with her own ramps (`RAMPS`: the ticket's colour table, plus her black top, gloves,
white cuffs and eye whites, and amber eyes), her own small-detail ramps (eye glints, irises, pupils, lens glints), her iris
ramp and her own background cut (`BG_THR`). Every channel is a multiple of 8. Then her rules:

- Background cut: SHUWA's clean-up keeps what differs from the flat background (`28589c`) by more than 40 on some channel. Her
  jacket's shadow (`304098`) is only 24 from it, and the model often draws it closer, so where the jacket's outline had a gap
  the jacket went with the background. Her cut is 14 (the background's own noise is 12 at most). It restored the jacket on
  `dash`, `jab-2`, `dig-2`, `bore-1`, `jump-2`, `screw-2` and `backhand-1`; five other drawings moved by up to 5 px, and the rest
  changed only in a few edge pixels.
- Goggle lenses: the two lens colours (`78d8f0`, `2890c0`) stay only on the goggles: the lens blobs within 6 px of the hard hat,
  and any within 10 px of one of those (the far lens, past the hat's edge), whichever way up she is. Anywhere else they become
  the nearest jacket tone. The game turns exactly those two colours red while SPIRAL ON runs.
- Both lens tones on every drawing: the model draws the glass flat, so a lens (its pieces either side of the glint, joined) with
  under a fifth of its pixels in the shadow tone gets the shadow tone on its lower rows, like every other material's cel shadow.
- Hand drill: the model tends to paint the drill on her cord gold, as on the design sheet. A hat-yellow blob below her face
  that the black top surrounds takes the steel ramp.

The red shades and cape ramp (`SHADES`) is used only for the drawings in her SPIRAL look (`win`, `spiral-on-1` to `-3`).

## Step 1: the key drawing

`prompts/_key.txt` is the brief the three variants shared (each variant's prompt filled in its pose); image 1 is her November design
sheet (`refs/concept.png`), image 2 SHUWA's key drawing for how the cast's art is drawn (flat cel illustration, thin coloured
outlines, long oval three-quarter face, flat blue background), image 3 CHUNG's idle as her size guide.

| Variant | Pose                                                                        |
| ------- | --------------------------------------------------------------------------- |
| A       | Low springy guard, the wrench resting on her rear shoulder, front fist up   |
| B       | Bent-knee guard, the wrench held out at the opponent, rear fist by her chin |
| C       | The design sheet's stance: front fist pumped up, the wrench low by her hip  |

Two passes of each were drawn and the first pass kept for all three (the second had the same poses, with the sheet's cheek
smudge on all three and a gold drill). The owner picked **C** (5 Dec). Its prompt is `prompts/key.txt`, its drawing
`refs/key.png` and its sprite `sprites/idle.png` (96 x 178). `prompts/spiral.txt` redraws it with the red pointed shades and the
cape, the reference for her SPIRAL ON and win poses: `refs/spiral.png`, sprite `sprites/spiral.png`. Every later drawing is
drawn from these two. A and B were removed (they are in git history, PR #55).

## Step 2: the body set

24 drawings (`poses.txt`, batch `body`), plus two idle frames made by code. Every drawing is an edit of her key drawing
(`refs/key.png`); the win pose is an edit of `refs/spiral.png`, so it wears the shades and the cape. Each prompt fills the
`{POSE}` of a shared brief:

- `prompts/_body.txt` when CHUNG's sprite for the same state guides the pose (image 2, at her drawing size): walk, jump, crouch,
  the hits, tumble, fly, down and time over. It says to take only the pose from him, keep her three-quarter face where his is in
  profile (his walk), keep her chunky proportions, the wrench in her right hand and both lenses showing.
- `prompts/_body-edit.txt` when the pose is described instead: fall, the three guards, get-up, KO and the two dashes. CHUNG's
  guards are a comic pose and he has no get-up, KO or dash drawing.
- `prompts/_win.txt` for the win pose.

| Clip          | Drawings                                                     | Timing                     |
| ------------- | ------------------------------------------------------------ | -------------------------- |
| Idle          | `idle` (the key drawing), `idle-2`, `idle-3`: A B C B        | CHUNG's idle               |
| Walk          | `walk-1` to `walk-5` (CHUNG 117 to 121)                      | CHUNG's walk, `walk-3` x 2 |
| Jump, fall    | `jump-1` (take-off), `jump-2` (rise), `jump-3` (top), `fall` | CHUNG's jump               |
| Land, crouch  | `crouch`, `jump-1`                                           | CHUNG's                    |
| Guards        | `guard`, `crouch-guard`, `air-guard`                         | held                       |
| Hits          | `hit` (standing), `air-hit`                                  | CHUNG's, with his shakes   |
| Knocked away  | `air-hit`, `tumble`, `fly`; knockdown `tumble`, `down`       | CHUNG's                    |
| Get up        | `down`, `getup`, `jump-1`                                    | CHUNG's                    |
| KO, time over | `ko` (out cold on her back), `timeover` (sat down, worn out) | held                       |
| Dashes        | `dash` (a low leap forward), `dash-back` (a hop back)        | SHUWA's                    |
| Win           | `win`: pointing at the sky, shades and cape                  | held                       |

```sh
OPENAI_API_KEY=sk-placeholder DIR=art/toppa bash art/shuwa/draw.sh body   # draw (Scwu cloud environment)
python3 -I art/toppa/tools/build.py body                                  # out/raw -> sprites/ + anchors.json
python3 -I art/toppa/tools/preview.py                                     # out/preview.html
```

`tools/build.py body` builds whichever body drawings `out/raw/` holds (a redrawn pose rebuilds alone, pixel for pixel the same as in a
full build) and writes each one's game-size PNG to `sprites/` and its anchor to `sprites/anchors.json`: the point that stands on
her position, the middle of her soles, or the bottom centre of the sprite for `tumble`, `fly`, `down` and `ko`. The drawings
themselves are not committed (about 2 MB each). On top of `tools/toppa.py`'s clean-up:

- One size: every drawing is pixelled at the key drawing's scale, corrected by the size of her head where the head template finds
  it. Where it is unsure (lying, flying, curled up, bowed, her face behind her arms), the drawing is pixelled once at the key
  drawing's scale and then again at the middle of three guesses against the key drawing: the head match, the area of her goggle
  lenses and the area of her whole figure (the SPIRAL pose's for a drawing in the cape). Each guess alone fails on some poses: the
  lenses seen edge-on in a dive, a hard hat seen from above in a bow. A drawing's size never depends on the others built with it.
- Idle is the key drawing breathing: `idle-2` and `idle-3` fold one and two rows out of her chest, so everything above moves down
  and the head stays the same pixels, as the cast's idles do.
- The walk carries the key drawing's head, pixel for pixel, laid where the model drew hers (matched on colours), and its anchor
  sits under that head, so the head walks steadily over the legs.

`tools/preview.py` builds the preview page: every clip at game size between CHUNG's and SHUWA's same clip (from the game's export),
with zoom, speed and a stage behind, and every drawing on a contact sheet with its anchor. It holds their sprites, so it stays in
`out/` and is never committed. It reads only tracked files of hers (`sprites/`, `fx/` and the clips in `tools/clips.py` — DVC-tracked
PNGs, so `dvc pull` first on a clean clone, see Clean-up above), so a
clean checkout with the game's export plays every animation without any drawing in `out/raw/`. The clips are for the preview: the
game's own timing is the code tickets' work.

## Step 3: basic attacks

22 drawings (`poses.txt`, batch `attacks`), all her own moves, described in the prompt (nothing drawn over CHUNG's). Each prompt
fills `prompts/_attack.txt`, which adds to the body brief: the tool or boot at full reach on the strike, hands one size and
limbs one length however far she reaches, and the hand drill silver. A wind-up that matches a body drawing reuses it.

| Attack       | Hers            | Drawings                                                                      |
| ------------ | --------------- | ----------------------------------------------------------------------------- |
| Punch 1      | Wrench tap      | `tap-1` (wrench cocked by her shoulder), `tap-2` (tapped out at full reach)   |
| Punch 2      | Wrench backhand | `backhand-1` (wrench across to her hip), `backhand-2` (swung out high, flat)  |
| Punch 3      | Hand drill jab  | `drill-1` (drill by her hip), `drill-2` (jabbed out, spin lines on the bit)   |
| Kick 1       | Shin kick       | `shin-1` (knee up), `shin-2` (boot out at shin height)                        |
| Kick 2       | Toe stomp       | `stomp-1` (boot raised high), `stomp-2` (stamped down)                        |
| Kick 3       | TOP SPIN        | `spin-1` (drill planted), `spin-2` (first kick, low), `spin-3` (second, high) |
| Crouch punch | Ankle drill     | `crouch`, `ankle` (drill at ankle height, spin lines)                         |
| Crouch kick  | Slide tackle    | `crouch`, `slide`                                                             |
| Air punch    | Wrench overhead | `overhead-1` (raised in both hands), `overhead-2` (swung down)                |
| Air kick     | BOOT BOUNCE     | `jump-3`, `bounce` (both boots stamped down)                                  |
| Hit Up       | HARD HAT        | `crouch`, `hardhat` (rising, hard hat first)                                  |
| Chuck        | SCREW-IN        | `screw-1` (grab), `screw-2` (twist), `screw-3` (drive down)                   |

```sh
OPENAI_API_KEY=sk-placeholder DIR=art/toppa bash art/shuwa/draw.sh attacks
python3 -I art/toppa/tools/build.py attacks
python3 -I art/toppa/tools/preview.py
```

The hand drill: her design sheet, and so the key drawing, painted the drill on her cord gold, and the model copied that gold into
every drill she held. The ticket's drill is steel (`d8d8e0`, `9898a8`), so the pendant on `refs/key.png` and `refs/spiral.png`
was recoloured silver (its gold pixels turned grey at the same lightness), and the drill poses were drawn again from it.
`sprites/idle.png` and `spiral.png` changed only on the pendant. The slide tackle, TOP SPIN's kicks and the lying poses anchor on the bottom centre of the
sprite; every other attack on the middle of her soles. The preview plays each attack beside CHUNG's and SHUWA's own move on the
same button (CHUNG's P, K, crouch, air, Hit Up and Chuck commands and their chain steps), on CHUNG's timing.

## Step 4: skills and supers

34 drawings (`poses.txt`, batch `skills`), all described in the prompt and filled into `prompts/_attack.txt`, except SPIRAL ON:
its shades come from `refs/spiral.png` as a second image (`spiral-on-1`), and its cape and pose are edits of `refs/spiral.png`
through `prompts/_win.txt`. The holes, the stuck bit, the giant drill and the dynamite are step 5's effects, so where the game
puts one in her hands, the prompt says her hands hold nothing.

| Move             | Drawings                                                                                                        |
| ---------------- | --------------------------------------------------------------------------------------------------------------- |
| BORE             | `bore-1` (drill pointed down), `bore-2` (boring, spin lines), `bore-3` (a step back from the hole)              |
| MOLE RUN         | `mole-dive`, `mole-up` (drill first), `mole-pop` (the third pop), `mole-wedged` (blocked), `mole-tap` (no hole) |
| DRILL            | `jab-1`, `jab-2` (two hands on the drill, spin lines)                                                           |
| PACK             | `pack-1`, `pack-2` (the wrench hammered forward)                                                                |
| BLAST            | `blast-1` (back turned), `blast-2` (the snap)                                                                   |
| DIG              | `dig-1`, `dig-2` (a low jab at the shins)                                                                       |
| DIG              | `butt-1`, `butt-2` (a hard hat headbutt)                                                                        |
| TOPPA!           | `toppa-1` (leap), `toppa-2` (bore the floor, spin lines), `toppa-3` (the shout)                                 |
| DIG blocked      | `tug` (the drill stuck in the floor)                                                                            |
| GIGA DRILL       | `giga-1` (raise), `giga-2` (it grows), `giga-3` and `giga-4` (the charge, two steps)                            |
| FIRE IN THE HOLE | `fire-1` (light), `fire-2` (over the hole), `fire-3` (drop), `fire-4` (fingers in her ears), `lob` (no hole)    |
| SPIRAL ON        | `spiral-on-1` (the shades), `spiral-on-2` (the cape), `spiral-on-3` (the pose)                                  |

```sh
OPENAI_API_KEY=sk-placeholder DIR=art/toppa bash art/shuwa/draw.sh skills
python3 -I art/toppa/tools/build.py skills
python3 -I art/toppa/tools/preview.py
```

The size check changed in this step. Until step 3, a drawing the head template was unsure of was sized by her goggle lens area
alone, which made `butt-1` 17% too big (her hard hat tipped back shows less of the lenses) and `mole-wedged` 11% too small. It is
now the middle of three guesses (see step 2), which also put right `fly` and `down` (13% too small: their hard hats were smaller
than the key drawing's) and moved eleven other body and attack drawings by 1 to 5%. Drawings in the red shades (`spiral-on-1` to
`-3`, like `win`) are pixelled with the shades' colours and matched on the SPIRAL pose's head.

`mole-dive` anchors on the bottom centre of the sprite (the drill's tip), every other skill drawing on the middle of her soles.
The preview plays each skill on the stage with CHUNG standing in as her opponent, and cuts her just below the floor line where
she goes under it, behind the hole's near lip (step 5). The skills have no CHUNG move, so their timing in `tools/clips.py` is a
first guess.

`giga-3` was drawn twice: the first had pale lenses that the clean-up read as white, leaving 5 lens pixels, so her red SPIRAL
lenses would have vanished in the charge. Its prompt now names the lens colours, and `tools/build.py` stops on any drawing whose
lenses cover under 40% of the key drawing's (the least of the rest is 61%), before it writes anything, so a rejected redraw
leaves the accepted sprites as they are.

## Step 5: effects

47 sprites in `fx/`, drawn in code by `tools/fx.py` (no image model): flat colours, hard pixel edges, 1 px coloured outlines, no
glow or gradient, every channel a multiple of 8. The same code makes the same pixels every time, so nothing is drawn by hand
and nothing is cut from the game. `fx/anchors.json` gives each one's anchor, the point the game places:

| Effect      | Sprites                                       | Anchor                      | Notes                                                                                                                                                                                                                                                                          |
| ----------- | --------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hole        | `hole-back-1` to `-4`, `hole-front-1` to `-4` | the middle of the hole      | Back: the dark inside and far lip. Front: the near lip, drawn over a fighter in the hole. Opens 1 to 4, closes 4 to 1. Light lip, dark inside, so it reads on any floor                                                                                                        |
| Dirt        | `dirt-1` to `-3`                              | bottom middle               | Thrown up as a hole opens or she comes up                                                                                                                                                                                                                                      |
| Dust puff   | `puff-1` to `-3`                              | bottom middle               | Where she will come up                                                                                                                                                                                                                                                         |
| Stuck bit   | `bit-1` to `-3`, `bit-deep-1` to `-3`         | the end in the opponent     | Spinning; `bit-deep` after PACK                                                                                                                                                                                                                                                |
| Drill       | `drill-N-a` to `-c`, `drill-1-up-a` to `-c`   | the middle of the grip      | N = 1 (her height, 176 px across), 2 (352) and 3 (GIGA DRILL BREAK, 480: screen height). Each size drawn at its size, never scaled. Three spin frames, the hazard collar on all. Her own size also points up, raised before the charge (the bigger two would leave the screen) |
| Dynamite    | `dynamite-1` to `-3`                          | the middle of the stick     | The fuse's sparks change                                                                                                                                                                                                                                                       |
| Blast       | `boom-1` to `-4`                              | its middle                  | BLAST's small blast: flash, fireball, breaking up, smoke                                                                                                                                                                                                                       |
| Column      | `column-1` to `-4`                            | bottom middle, in the hole  | FIRE IN THE HOLE's fire and dirt out of a hole: rising, full, flickering, breaking up                                                                                                                                                                                          |
| SPIRAL aura | `aura-1` to `-4`                              | bottom middle, her position | Green flame round a fighter her size, open in the middle, drawn behind her; loops                                                                                                                                                                                              |

```sh
python3 -I art/toppa/tools/fx.py          # -> fx/*.png, fx/anchors.json
python3 -I art/toppa/tools/preview.py     # the skills with their effects (tools/clips.py)
```

The preview plays each skill and super on the whole game screen (640 x 480 game px) with its effects where they go: holes and
dirt on the floor, the bit in the opponent, the dynamite in her fist and down the hole, the columns, the drill at her fists (the
two big drills on the floor, the biggest screen high) and the aura behind her, plus a looping card of the aura round her idle.
The effect placements in `tools/clips.py` are a guide for the code tickets, not their timing. Her red goggle lenses in SPIRAL
form are the game's colour swap, so the preview does not show them.

## Select and HUD art

Her select portrait, face tile, HUD face, name lettering and colour schemes (HPA-1263) are in `game/ui/`, made by `tools/ui.py`
from the `ui` batch of `poses.txt`. `ui/README.md` has how each piece was drawn and cleaned up, and the schemes.

## The game folder

`game/` is what the game's exporter reads to make TOPPA playable in training (HPA-1265): `spec.json`, `moves.json`,
`anchors.json`, `drawings/` and `ui/` (above). `art/shuwa/README.md`, "The game's spec", is the contract for the spec; what is
TOPPA's own is below. She is the second authored fighter, on CHUNG's export: his command table (jump 2 and its F and B, dash and
back dash, Chuck, Hit Up, P and K), his reactions, his sound effects (her voice and her own effects replace his voice and add to his effects, HPA-1269: `sound/README.md`, "Where each clip plays") and his shared Counter Hit (177,
which shows her backhand drawings, 283 to 285); life 440, three stocks, chip 20, CHUNG’s desperation scale 65, seat 43 (a GATE LOCK cell; VS single and, since HPA-1072, story mode).

```sh
bun run assets                           # first on a clean checkout: game_art.py reads CHUNG's export (generated/chung.json)
python3 -I art/toppa/tools/game_art.py   # sprites/ -> game/drawings/*.png and game/anchors.json
bun run assets                           # the exporter builds src/game/generated/toppa.json from the folder
```

`tools/game_art.py` (its docstring has the details) writes the 144 drawings the folder uses as shared-palette PNGs, the same
pixels as `sprites/` and `fx/` (97 body drawings and, since HPA-1267, 47 effects: the holes, dirt and dust, the bit and its blasts, the dynamite, the columns, the three drills and the aura, which keep their own colours in a palette of their own), and their anchors. Her sprites anchor on the middle of her soles, but CHUNG's air and flight images hover
above his position point (the apex of his jump 50 px, his launch poses 35), so a drawing that stands in for one takes its anchor
moved down by that hover and she lands where he did, hurt boxes and all.

**No EX mode.** The intro's down-held jump into his Change EX (35) is cut (`cutInputs: [35]`), and his EX entry (13, `--TYPE--`)
is not kept (`commands.keep`), so nothing reaches EX mode.

**What the spec maps.** `images` maps each donor image to one drawing, for every clip and script she shares with him. Some
images are shared by two poses, which the spec splits: 131 is his crouch guard and his air guards, 125 his crouch and his get-up,
and 208 his knockdown and his KO's lie. `clipImages` gives the clips of the second role their own drawing: `airGuard`,
`airBlockHeavy`, `airBlockRapid` and `airTimeStopGuard` show her `air-guard` for 131 (the crouch guards keep `crouch-guard`),
`getUp` her `getup` for 125 (the crouch keeps `crouch`), and `down`, the KO's lie, her `ko` for 208 (the knockdown clips keep
`down`). The exporter numbers them 10131, 10125 and 10208, as `scriptImages` does. 123 is shared by the jump's rise and the fall
(one drawing, `fall`), and `jump-2` shows only on its one image (126).

**Hover.** A drawing has one anchor, so the images it stands in for must hover alike (`tools/game_art.py` stops when two differ
by more than 3 px). CHUNG's launch poses 202 and 203 (0 and 20 px) and 205 and 206 (35 and 8 px) do not, so 203 and 206 map to
`air-hit-up` and `fly-low`, the same pixels as `air-hit` and `fly` with the anchor of their own (`COPIES` in `game_art.py`):
203 is the pose she is launched up in (`launchUp`, `uppercut`, `chuckUp`, as a Hit Up does it) and the wall flight, and 206 is in the
twist's spin. Image 202 uses air hit 78 as its placement reference (`placedFirst`), which removes the 62 px shift toward the attacker. Her `tumble` stands in for 204 and 207 (33 and 35 px), which are within the 3.

### Her basic attacks (`moves.json`)

Her own move data, under CHUNG's keys, with the chains, cancels and CPU as the cast's (P and K cross): the first step must hit
or be blocked to open the chain (its contact enters 182 or 193, whose `command` reads the next press), and the second step
(183, 194) reads the press for the third as its strike ends, hit or miss, as SHUWA's do. Each hit box spans her body to the tip of the tool or boot.
Ticks are 10 ms; strike is the ticks into the move the hit box is out; reach is the farthest web px gap from a standing RYUKO a
hit still lands (both facings), measured by `src/game/toppa.test.ts`.

| Key        | Attack                  | Ticks          | Strike, ticks | Damage | Reach | On a hit                                              |
| ---------- | ----------------------- | -------------- | ------------- | ------ | ----- | ----------------------------------------------------- |
| 181 (182)  | WRENCH TAP (P)          | 25             | 6 to 14       | 8      | 236   | her fastest: hit; 182 takes the chain                 |
| 183        | WRENCH BACKHAND         | 53             | 16 to 28      | 12     | 313   | heavy hit                                             |
| 185        | HAND DRILL JAB          | 66             | 13, 20, 27    | 3 x 8  | 376   | rapid hits, then a heavy one; ends the punch chain    |
| 192 (193)  | SHIN KICK (K)           | 33             | 10 to 20      | 8      | 247   | hit; 193 takes the chain                              |
| 194        | TOE STOMP               | 47             | 15 to 27      | 14     | 247   | heavy hit                                             |
| 195        | TOP SPIN                | 60             | 10, 20        | 2 x 12 | 326   | launched away and knocked down; ends the kick chain   |
| 204        | ANKLE DRILL (down P)    | 50             | 15 to 25      | 20     | 196   | heavy hit; every guard works against it               |
| 206        | SLIDE TACKLE (down K)   | 54             | 12 to 34      | 24     | 374   | swept down; she slides about 132 source px forward    |
| 208 to 210 | WRENCH OVERHEAD (air P) | 43, then falls | 18 to 30      | 14     | 184   | air hit; from a jump, an air dash, a double jump      |
| 211 to 213 | BOOT BOUNCE (air K)     | 46, then falls | 16 to 28      | 12     | 113   | air hit; 211 and 212 bounce her up (211+100)          |
| 215 (217)  | HARD HAT (Hit Up)       | 75             | 15 to 25      | 15     | 250   | launched up; 217's window takes the chase (220) on up |
| 221, 222   | SCREW-IN (Chuck)        | 62 (miss)      | grab at 7     | 20     | 200   | a plain throw, even through guard: held, planted      |

The air reaches are for a press 26 ticks (the overhead) or 34 ticks (the boot) into a neutral jump against a standing opponent.

- **BOOT BOUNCE** is a stomp from above: its box sits at her boots, so it connects on the way down, and a press early in the jump
  passes over. A hit (handler slot 2) enters `211+100`, a bounce script of its own: a short upward leap (`motion` vy -1000,
  keeping vx, with gravity back on), the window reopened after 6 ticks so she may attack again before landing, and variable 1 set
  to 10 so the next air attack is the double jump's (210 and 213), which does not bounce, so a bounce cannot chain forever. A
  miss or a block does not bounce.
- **SCREW-IN** is CHUNG's Chuck as 221 and 222: the grab is a kind 168 box with response 30 (grabbed); 222 holds the opponent
  (`hold` poses 7, then 4) and `apply`s CHUNG's flight (response 37) with the 20 damage (HPA-1267 Part 2 replaced the flight with a heavy hit (response 3) and `plant`). The `apply` and `hold` events are
  `MOVE_EVENTS` (`scripts/authored.py`), documented in `art/shuwa/README.md`, "His own moves". His VS branch (223, taken when
  global 3 is above 0, as VS single's select screen leaves it) is left out, so hers stays a plain throw in every mode.
- **HARD HAT** keeps the cast's shared chase rule: the hit enters 217, whose window reads a held jump into 220.
- Her hit reactions are CHUNG's (`styleOf` keys by the donor): the same launch speeds, slides and KO as his.

### Her skills: BORE and MOLE RUN (HPA-1267 Part 1)

The first of the ticket's skills, in the game and playable in free practice. Their rule, a floor mark, is generic (`src/game/rules/marks.ts`, tests in `rules/marks.test.ts` with a test-only fighter, not hers); `docs/gameplay.md` has what a player sees and `docs/evidence.md` the numbers and readings. In `moves.json` (ticks are 10 ms):

| Key            | Move                                          | Ticks   | Notes                                                                                  |
| -------------- | --------------------------------------------- | ------- | -------------------------------------------------------------------------------------- |
| 16001          | BORE (↓↓G, command entry 7)                   | 49      | `mark` at tick 12 (the hole where she stands), steps back 12 ticks from tick 36; free  |
| 16010, 16012   | the hole's back and front layer               | loop    | frames 1 to 4 of `hole-back` and `hole-front` (6, 6, 6, 10), the last looping          |
| 16011, 16013   | their closing scripts (handler slot 6)        | 20      | frames 4 to 1, 5 ticks each                                                            |
| 16014 to 16017 | bore dust, mole dust, pop dirt, tap dust      | 6 to 25 | the dust before a pop is `puff-1` to `-3` (10, 9, 6 ticks), so it shows 25 ticks ahead |
| 16020          | MOLE RUN, step 1 (↓↓H, or the F key, entry 8) | 63      | dive 12, under 28 (blank image, no body), pop at tick 40: 18, heavy hit                |
| 16021, 16024   | after a hit of step 1 or 2                    | 20      | a `command` at tick 8 (window 20, neutral then a fresh H) into the next step           |
| 16023          | step 2: the other hole                        | 53      | pop at tick 30: 18, heavy hit                                                          |
| 16025, 16027   | step 3: the first hole again; its recovery    | 53      | pop at tick 30: 30, launches up; 16027 has no `command`                                |
| 16022          | blocked: the hard hat wedged in the rim       | 60      | `mole-wedged`, a 2 px shake; she can be hit                                            |
| 16026          | no hole to go to: a boot tap                  | 42      | `mole-tap`, dust at ticks 12 and 30; nothing happens                                   |

New in the folder's contract (`art/shuwa/README.md`, "His own moves"): the events `mark`, `pick` and `place`, handler slot 6 (a mark's closing script), and the move flags `loop` and `own`. `tools/game_art.py` now also cuts the effect drawings from `fx/` (`hole-back-N`, `hole-front-N`, `dirt-N`, `puff-N`) into the folder, with an effect palette of their own so the colour schemes leave them alone. She has no EX mode, so nothing here reads it. Her supers come with Part 3, below.

### Her skills: DRILL · PACK · BLAST and DIG · DIG · TOPPA! (HPA-1267 Part 2)

Two combos and a planting throw, on two more generic match rules: the stuck charge (`src/game/rules/charge.ts`) and the planted state (`src/game/rules/stun.ts`, which HPA-1010 shares with DELTA's dazed state), each tested without her (`rules/charge.test.ts`, `rules/stun.test.ts`); her moves are tested in `src/game/toppa-combos.test.ts`. `docs/gameplay.md` has what a player sees and `docs/evidence.md` the numbers and readings. Command entries 4 (DRILL, ↓→G) and 5 (DIG, ↓←H) in `spec.json`, windows 30 (a move longer than its entry window, so a motion typed once is not read again when she is free), level 31. In `moves.json`:

| Key            | Move                                                                                             | Notes                                                                                                          |
| -------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| 16030 to 16032 | DRILL, its hit (`stick`), its guard                                                              | 12, light hit; with her bit in (variable 32), DRILL is BLAST                                                   |
| 16033, 16034   | PACK, its hit (`alter`: the packed bit)                                                          | 14, light hit; G within 20 ticks goes to BLAST                                                                 |
| 16040          | BLAST                                                                                            | `setoff` at tick 10                                                                                            |
| 16070 to 16074 | the bit, the packed bit, their blasts (18; 32 and a launch), the fall                            | objects: handler slot 7 is the going-off script, slot 6 the fall-off; `own` drawings `bit`, `bit-deep`, `boom` |
| 16080          | DRILL TOSS (↓←G, command 9)                                                                      | No stock, level 31, 30-tick window. Releases 16081 on tick 16 of 46.                                           |
| 16081          | Spinning drill                                                                                   | Flies for up to 45 ticks. Deals 18 on hit or 3 on guard. Falls as 16074 on contact.                            |
| 16050 to 16053 | DIG, the headbutt and the window after each                                                      | 12 and 16, light hits; she steps in on each (`motion` vx 600)                                                  |
| 16060 to 16062 | TOPPA!, its hit (`mark` under the opponent, then `plant`), its guard (the stuck drill, 60 ticks) | 24                                                                                                             |
| 222            | SCREW-IN                                                                                         | the final heavy hit and `plant`                                                                                |

New in the folder's contract (`art/shuwa/README.md`, "His own moves"): the events `stick`, `alter`, `setoff` and `plant`, `at` on `mark`, and handler slot 7 (a stuck object's going-off script). `tools/game_art.py` also cuts the effect drawings for the bit and its blast (`bit-N`, `bit-deep-N`, `boom-N` from `fx/`) and her body drawings for the combos (`jab`, `pack`, `blast`, `dig`, `butt`, `toppa`, `tug`). A planted fighter shows his own hit drawing sunk half its height into the floor and cut off there, which needs no art of hers. She has no EX mode, so nothing here reads it.

### Her supers: GIGA DRILL, FIRE IN THE HOLE and SPIRAL ON (HPA-1267 Part 3)

Three supers (level 41, command entries 1 to 3, window 50) and a timed state, on one more generic rule (`src/game/rules/timed.ts`, tested without her in `rules/timed.test.ts`) and a fuse and two events added to the floor marks (`rules/marks.ts`); her moves are tested in `src/game/toppa-supers.test.ts`. `docs/gameplay.md` has what a player sees and `docs/evidence.md` the numbers and readings. Each opens as CHUNG's super does (the darkening, the flash 387 and a freeze of 50 ticks) and reads her stocks with the `stock` op. In `moves.json` (ticks are 10 ms):

| Key            | Move                                                      | Notes                                                                                                                                                        |
| -------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 16100          | GIGA DRILL (↓→↓→G, entry 1), her own size, one stock      | `stock` at least 3 → 16103, at least 2 → 16102, then takes every stock (refusal 276, NO SUPER); 8 hits of 10, a 20: 100; push body `drill-1`                 |
| 16102, 16103   | GIGA DRILL with two stocks; GIGA DRILL BREAK with three   | twice her height, 20 of 7 and a 30: 170; screen height, 26 of 8 and a 42: 250; she moves at 2000, carrying him to the wall; push bodies `drill-2`, `drill-3` |
| 16105 to 16108 | the raised drill; the drill of one, two and three stocks  | objects of hers (`own`, `freeze: "hold"`), the hit boxes of the charge, a rapid hit every 3 ticks and a launching blow                                       |
| 16110          | FIRE IN THE HOLE (↓←↓←H, entry 2)                         | one stock; `pick` of the hole nearest her (none: 16120); `fuse` 100 ticks at tick 0, right after the `pick`, then each hole's column, 90                     |
| 16112 to 16114 | the dynamite in her hand and falling, the column          | the column holds through a freeze and `close`s its hole as it ends                                                                                           |
| 16120 to 16122 | no hole: the lob                                          | she lobs the stick about 150 px ahead, 60                                                                                                                    |
| 16150, 16152   | SPIRAL ON (E or ↓→↓→H, entry 3); free at 30% life or less | one stock; `state` 800 ticks (0: until the round ends); `life` jump to 16152 at 132; the aura object at tick 35                                              |
| 16160 to 16162 | the aura, its end, and none while she is under the floor  | variable 33 (the state) and 36 (under the floor) read each tick                                                                                              |
| 16130 to 16137 | BORE, TOPPA!, BLAST and MOLE RUN with SPIRAL ON           | the four changes, each entered by a `test` of variable 33 at the start of the ordinary move                                                                  |

The frames of the charge (16100, 16102 and 16103 after the raise) carry a push body each, `drill-1` to `-3` in `bodies`: her own standing box and a second one of kind 1 (it pushes and cannot be hit) from her to 110 px (one stock) or 230 px (two and three stocks, grown through 170 on the way) in front of her, centred where hers is. Her standing body holds him 63 px ahead, which left the drill's base (117 px ahead) behind him and, carried to a wall, off the screen; with the box he is held inside the drill's span, and a push only turns the pair round when one's centre passes the other's, which is why the box stays centred on her. The first frame of the charge keeps her standing body for three ticks, so no one is shoved before the first blow lands, and with two and three stocks the box grows by a step a frame (`docs/evidence.md`, Reading 8).

New in the folder's contract (`art/shuwa/README.md`, "His own moves"): the events `life`, `close`, `fuse` and `state`, `pick` with `which` 2 (the mark nearest the fighter itself), the spec's `stateSwap` (a name from `swaps`, shown on every drawing of her while the state runs) and `swaps.spiral` (her two lens colours, `78d8f0` to `e82030` and `2890c0` to `a81020`, which are the same in all eight colour schemes). `tools/game_art.py` cuts her pose drawings (`giga-1` to `-4`, `fire-1` to `-4`, `lob`, `spiral-on-1` to `-3`) and the effects (`drill-N-a` to `-c`, `drill-1-up-a` to `-c`, `dynamite-N`, `column-N`, `aura-N`) into the folder. Her red lenses are not a second drawing set: the scene paints the swap over the drawings she has. She has no EX mode; a CPU TOPPA presses all three supers ("Her CPU", below).

### HEAVEN PIERCER

Entry 6 (↓←↓←G) spends three stocks. 16200 dives or branches to the short grab 16201. A catch enters 16202 in a duel or 16203 for an on-stage lift in a crowd. Both finish with 16204 when the target hits the floor. The cutaway in `src/game/heavenPiercer.ts` uses her existing SPIRAL ON, win, GIGA DRILL and hand drill drawings with the opponent's own held poses. The `power` event's optional `spendMarks` list gives the extra damage for one and two open holes. See `docs/evidence.md` for timings.

### Her CPU (HPA-1269)

A CPU TOPPA plays CHUNG's table for the commands she keeps (`commands.keep`, which the exporter carries over): walking, jumping, dashing, guarding, Chuck, Hit Up, the crouch and air presses, P K P (70 in 100, 30 to 180) and P P P (20 in 100, 10 to 120). Her own entries are in `spec.json`'s `cpu` and `cpuStocks` (the contract is SHUWA's: `art/shuwa/README.md`, "The game's spec"), added after his, so where both match the last one that rolls wins, as each slot draws one roll. A step's `command` is the 1-based number of an entry of her `commands.entries` (`entriesOf(who)[command - 1]`, as `commands.ts` reads it): 1 GIGA DRILL (↓→↓→G), 4 DRILL (↓→G), 5 DIG (↓←H), 6 HEAVEN PIERCER (↓←↓←G), 7 BORE (↓↓G), 8 MOLE RUN (↓↓H), 9 DRILL TOSS (↓←G), 18 G and 19 H. A `direction` of 0 holds nothing. A step lasts its `duration` plus a random 0 to 50 ticks (the CPU's level is 50), and a button step sends its command on every tick it lasts, or, with a `during` (SCWU-81), only on the ticks she is playing one of those scripts, the entry ending as soon as she is out of any script. She has no port key for a CPU command (`CPU_CONTROLS` is empty for her), so `cpu.ts` hands the match the command's number, and the match, which clears her input history first on each tick as the engine does (0x403300), writes the command into it afresh (`record` and `inject` in `match.ts`): a new press every tick, with no release between (the every-other-tick spacing is for Ryuko's port keys, which need one to count again). A long step therefore drives a chain as each of its windows opens: the first press of a chain must hit or be blocked to open it ("Her basic attacks"), so without that no window opens for the next two. The combos' follow-ups are one long step with `during`, so a press lands in each window and none outside: a whiffed DRILL or a finished BLAST leaves no held G to come out as WRENCH TAP.

| Entry            | Distance, source px | In 100 | Steps                                                                       | Stocks, `needs`     |
| ---------------- | ------------------- | ------ | --------------------------------------------------------------------------- | ------------------- |
| H H H chain      | 10 to 150           | 35     | H (19) for 12, H for 1, nothing for 20, H for 1                             | none                |
| BORE             | 200 to 450          | 20     | BORE (7) for 1                                                              | none                |
| DRILL·PACK·BLAST | 30 to 140           | 60     | DRILL (4) for 1; G (18) for 80 during 16031, 16033, 16034                   | none                |
| DIG·DIG·TOPPA!   | 40 to 150           | 30     | DIG (5) for 1; H (19) for 80 during 16051, 16053                            | none                |
| DRILL TOSS       | 200 to 385          | 15     | DRILL TOSS (9) for 1                                                        | none                |
| GIGA DRILL       | 40 to 230           | 15     | GIGA DRILL (1) for 1: 16100, or 16102 or 16103 with two or three stocks     | 1                   |
| MOLE RUN         | 0 to 450            | 40     | MOLE RUN (8) for 1; H (19) for 200 during 16021, 16024, 16133, 16135, 16137 | `hole`              |
| FIRE IN THE HOLE | 0 to 1200           | 35     | FIRE IN THE HOLE (2) for 1                                                  | 1, `hole`           |
| SPIRAL ON        | 150 to 1200         | 40     | SPIRAL ON (3) for 1                                                         | `lowLife`, no stock |
| HEAVEN PIERCER   | 0 to 76             | 12     | HEAVEN PIERCER (6) for 1                                                    | 3 and `piercer`     |

The distance is the CPU's: the gap in source pixels, the arena's web px over 1.5. Her kick chain reaches 165 (SHIN KICK, TOE STOMP) and 217 (TOP SPIN) of them, her punch chain 157 (WRENCH TAP), 209 (BACKHAND) and 251 (HAND DRILL JAB), so the H H H entry starts from inside the first kick's reach. Her G G G chain is the donor's P P P. The `during` scripts are the combos' windows: 16031 (DRILL hit), 16033 (PACK, which leaves BLAST open when it whiffs) and 16034 (PACK hit); 16051 and 16053 (DIG and the headbutt hit); 16021 and 16024 (MOLE RUN's pops) with 16133, 16135 and 16137 (the same with SPIRAL ON). `cpuStocks` is `{ "1": 1, "2": 1, "6": 3 }`: a CPU TOPPA presses GIGA DRILL or FIRE IN THE HOLE only holding a stock, because without one the press plays NO SUPER (276) and wastes the decision; FIRE IN THE HOLE takes a stock GIGA DRILL could have grown on, so GIGA DRILL is rarer for it. SPIRAL ON is left ungated: its entry needs `lowLife`, where the cast is free.

BORE, MOLE RUN, FIRE IN THE HOLE and SPIRAL ON are SCWU-81's. BORE (20 in 100, from 200 to 450, where its 49 ticks are hard to punish) is what digs the holes the next two use. `hole` asks for one within 120 arena px of the opponent, not closing, with no fuse burning (`src/game/rules/needs.ts`): then the column or the pop comes up by them, and MOLE RUN never taps the floor for want of a hole. A second H with only one hole still taps (16026): a step's `during` cannot say how many holes she has. `lowLife` is 30% of her life or less (or the cheats' Low HP line) with SPIRAL ON not running: the cast is free there and lasts to the round's end. `src/game/toppa-cpu.test.ts` plays CPU against CPU to the end of a match and asserts on the moves entered, not on ticks; `docs/evidence.md` (HPA-1269, SCWU-81) has the sweeps behind the numbers.
