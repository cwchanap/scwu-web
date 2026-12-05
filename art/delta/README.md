# DELTA art

Everything that makes DELTA's sprites (HPA-1005): the prompts and refs for his drawings, and the clean-up that turns them into
game-size sprites in the cast's style. It runs on SHUWA's pipeline (`art/shuwa/`): his `draw.sh` draws DELTA's poses and his
`tools/crisp.py` pixels them, pointed at this folder. Nothing here is cut from the game.

DELTA is one boy in a homemade Blade-style cosplay (look approved 4 Dec 2026): a grey subject suit, an open-face white helmet
with long swept side blades and a low centre fin, white shoulder plates with dark vents, gauntlets, shin guards, and a
two-ended lance that comes apart in two. `refs/concept.png` is the approved concept sheet.

The work goes in five steps (the ticket's): 1 the key drawing, 2 the body set, 3 the basic attacks, 4 the skills and supers,
5 the effects. Each step is a batch in `poses.txt` and is pushed to the draft PR when it is done.

## Make the drawings

```sh
OPENAI_API_KEY=sk-placeholder DIR=art/delta bash art/shuwa/draw.sh key0 key   # a whole batch (Scwu cloud environment)
OPENAI_API_KEY=sk-placeholder DIR=art/delta bash art/shuwa/draw.sh key-b      # or single poses
```

`DIR` makes `draw.sh` read this folder's `poses.txt`, `prompts/<pose>.txt` and `refs/`, run this folder's `tools/donor_data.py`
and `tools/posref.py` for the guides, and write `out/raw/<pose>.png` here (not committed). It draws with
`gpt-image-2.6-sunburst` (in the cloud Scwu environment a placeholder key will do: the proxy adds the real one).

A pose's `form` names the refs sent first, joined by `+`, each `refs/<name>.png` (a name may be a path, such as
`../../shuwa/refs/base`, SHUWA's key drawing). Its `guide`, if any, is RYUKO's sprite for the same pose at his drawing size
(`tools/posref.py`: 5 drawing px per game px, her feet at (512, 1440) on a portrait canvas). RYUKO is his pose and size guide
because her 203 px idle is the cast's closest to his 200 (to the top of his hair). The guides come from your checkout's
`public/assets` and `src/game/generated` (`ASSETS` and `GENERATED` point elsewhere), stay in `out/` and are never committed.

## Clean-up

```sh
python3 -I art/delta/tools/delta.py key                  # the committed refs/ -> sprites/ (rebuilds the accepted art)
python3 -I art/delta/tools/delta.py key out/raw out/key  # new drawings, before any is accepted
python3 -I art/delta/tools/delta.py blaster              # sprites/ -> check/, the BLASTER check
```

Needs python3 with numpy, scipy and pillow. The default rebuilds the committed sprites from the committed drawings, so the
accepted art never needs drawing again: `refs/key.png` (the pick) becomes `sprites/idle.png`, and candidates (`key-*`) keep
their names. It stops with a message, and writes nothing, when a sprite lacks either crystal tone or the vents.

`tools/delta.py` calls SHUWA's `crisp.sprite` with his own ramps (`RAMPS`: the ticket's colour table, plus steel-blue eyes and
black lashes), his small-detail ramps (eye glints, irises, pupils, the crystals), his iris ramp and his own background cut
(`BG_THR`). Every channel is a multiple of 8. The key drawing is pixelled to 214 px from the top of the helmet to his feet
(the prompts keep the lance and blades inside that height). Then his rules:

- Background cut: SHUWA's clean-up keeps what differs from the flat background (`28589c`) by more than 40 on some channel.
  The suit's shadow (`505870`) is only 44 from it, so his cut is 20.
- Shoulder vents: the vent colours (`303848`, `202838`) stay only on the vents, because the game swaps exactly those two to
  green light in BLASTER. A dark grey-blue blob (vent or shaft tones, or the suit's shadow and line: the model draws the
  slats in either) of at most 400 px, mostly closed in by the cosplay white and in the upper half of the figure, is a vent and
  takes the vent tones. Vent tones anywhere else (often in his hair's shadow) go back to the dark material round them.
- Slats: the pixel step merges the vent's slats into one dark block, so inside each vent's rim every other row takes the
  vent's shadow and the rows between its light.
- Crystals: the two crystal colours (`38e068`, `18a048`) are for the brow and cord crystals only; the game swaps exactly those
  two to dark while he cannot catch a move and to white in FULL RECALL. A crystal drawn flat gets the shadow tone on its lower
  rows (or the light tone on its upper rows), so both tones show on every drawing.

## Step 1: the key drawing

Three variants for the owner to pick from, each drawn in two passes:

1. `key-a0` to `key-c0` (batch `key0`): from the brief, `prompts/_key.txt` with the pose filled in. Image 1 is the approved
   concept sheet, image 2 SHUWA's key drawing for how the cast's art is drawn, image 3 RYUKO's idle as his size guide. Drawn
   from the brief, the model gives him a head and face too small for the cast (about two thirds of SHUWA's face, a three-head
   figure).
2. `key-a` to `key-c` (batch `key`): each first drawing redrawn with `prompts/_bigger.txt`: the head and face a quarter
   bigger, the eyes like SHUWA's, the body shorter so his height and feet stay. The faces now match SHUWA's and RYUKO's size.

| Variant | Pose                                                                                       |
| ------- | ------------------------------------------------------------------------------------------ |
| A       | The design sheet's stance: upright, the lance planted on end in his front hand             |
| B       | A low guard: the lance in both hands across his body, the front blade up at the opponent   |
| C       | Waiting: the lance resting back on his rear shoulder, front hand open, inviting the attack |

The first drawings are not committed.
The variants' drawings are `refs/key-a.png` to `refs/key-c.png`, their sprites `sprites/key-a.png` to `sprites/key-c.png`
(134, 185 and 148 x 214). Once the owner picks, the pick becomes `refs/key.png` and `sprites/idle.png` and the others go.

### The BLASTER check

`check/blaster-key-*.png` show each variant as the game will make BLASTER from the drawing alone (no drawing of its own): the
vents swapped to green light (`VENT_LIT`), the game's colour tint (`TINT`, offsets on each 5-bit channel as op 0x23's colour
in `scene.ts` `tint()`) and a two-band stand-in for the aura effect; once with both crystals lit and once with both dark
(`CRYSTAL_DARK`), on a light and a dark background. The tint strength and the swap colours are the code tickets' to set; the
check uses `TINT = (-5, 4, -5)`. With it, dark crystals read clearly through the tint, and lit crystals read only by being
brighter than the green round them.
