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
`out/` and is never committed. It reads only committed files of hers (`sprites/`, `fx/` and the clips in `tools/clips.py`), so a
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
