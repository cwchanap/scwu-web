# TOPPA art

Everything that makes TOPPA's sprites (HPA-1260): the prompts and refs for her drawings, and the clean-up that turns them into
game-size sprites in the cast's style. It runs on SHUWA's pipeline (`art/shuwa/`): his `draw.sh` draws her poses and his
`tools/crisp.py` pixels them, pointed at this folder. Nothing here is cut from the game.

The work goes in five steps (the ticket's): 1 the key drawing, 2 the body set, 3 the basic attacks, 4 the skills and supers,
5 the effects. Each step is a batch in `poses.txt` and is pushed to the draft PR when it is done.

## Make the drawings

```sh
DIR=art/toppa bash art/shuwa/draw.sh key        # a whole batch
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
white cuffs and eye whites, and amber eyes), her own small-detail ramps (eye glints, irises, pupils, lens glints) and her iris
ramp. Every channel is a multiple of 8. Then her rules:

- Goggle lenses: the two lens colours (`78d8f0`, `2890c0`) stay only on the goggles (blobs in the top third of the figure, on
  the hat). Anywhere else they become the nearest jacket tone. The game turns exactly those two colours red while SPIRAL ON runs.
- Both lens tones on every drawing: the model draws the glass flat, so a lens (its pieces either side of the glint, joined) with
  under a fifth of its pixels in the shadow tone gets the shadow tone on its lower rows, like every other material's cel shadow.
- Hand drill: the model tends to paint the drill on her cord gold, as on the design sheet. A hat-yellow blob below her face
  that the black top surrounds takes the steel ramp.

The red shades and cape ramp (`SHADES`) is used only for the SPIRAL ON and win poses.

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
