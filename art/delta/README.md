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
OPENAI_API_KEY=sk-placeholder DIR=art/delta bash art/shuwa/draw.sh body       # a whole batch (Scwu cloud environment)
OPENAI_API_KEY=sk-placeholder DIR=art/delta bash art/shuwa/draw.sh fly down   # or single poses
```

`DIR` makes `draw.sh` read this folder's `poses.txt`, `prompts/<pose>.txt` and `refs/`, run this folder's `tools/donor_data.py`
and `tools/posref.py` for the guides, and write `out/raw/<pose>.png` here (not committed). It draws with
`gpt-image-2.6-sunburst` (in the cloud Scwu environment a placeholder key will do: the proxy adds the real one).

A pose's `form` names the refs sent first, joined by `+`, each `refs/<name>.png` (a name may be a path, such as
`../../shuwa/refs/base`, SHUWA's key drawing). Its `guide`, if any, is RYUKO's sprite for the same pose at his drawing size
(`tools/posref.py`: 4.8 drawing px per game px, the key drawing's own scale, her feet at (512, 1440) on a portrait canvas
and (768, 960) on a landscape one). RYUKO is his pose and size guide
because her 203 px idle is the cast's closest to his 200 (to the top of his hair). The guides come from your checkout's
`public/assets` and `src/game/generated` (`ASSETS` and `GENERATED` point elsewhere), stay in `out/` and are never committed.

## Clean-up

```sh
python3 -I art/delta/tools/delta.py key       # the committed refs/key.png -> sprites/idle.png (the key drawing)
python3 -I art/delta/tools/delta.py blaster   # sprites/idle.png -> check/blaster-idle.png, the BLASTER check
python3 -I art/delta/tools/build.py body      # out/raw/ (the body batch) -> sprites/ and sprites/anchors.json
python3 -I art/delta/tools/preview.py         # sprites/ -> out/preview.html, every clip beside RYUKO and SHUWA
```

Needs python3 with numpy, scipy and pillow. `delta.py key` rebuilds the key drawing's sprite from the committed drawing, so
it never needs drawing again; it stops with a message, and writes nothing, when the sprite lacks either crystal tone or the
vents. The other batches' drawings are not committed (about 2 MB each): `build.py` builds whichever drawings of its batch are
in `out/raw/`, so one redrawn pose rebuilds alone, and the accepted sprites are what is kept.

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

The owner picked B, the low guard (5 Dec 2026): `refs/key.png` is its drawing and `sprites/idle.png` (185 x 214) its sprite.
Every later drawing is an edit of it. The three variants were each drawn in two passes:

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

The first drawings are not committed, and A and C went once B was picked. `prompts/key0.txt` and `prompts/key.txt` are B's.

### The BLASTER check

`check/blaster-idle.png` shows him as the game will make BLASTER from the drawing alone (no drawing of its own): the
vents swapped to green light (`VENT_LIT`), the game's colour tint (`TINT`, offsets on each 5-bit channel as op 0x23's colour
in `scene.ts` `tint()`) and a two-band stand-in for the aura effect; once with both crystals lit and once with both dark
(`CRYSTAL_DARK`), on a light and a dark background. The tint strength and the swap colours are the code tickets' to set; the
check uses `TINT = (-5, 4, -5)`. With it, dark crystals read clearly through the tint, and lit crystals read only by being
brighter than the green round them.

## Step 2: the body set

24 drawings (batch `body`), each an edit of the key drawing (image 1) in a pose: walk 1 to 3, jump 1 to 3, fall, crouch,
guard, crouch guard, air guard, hit, air hit, tumble, fly, down, get up, KO, time over, dash, air dash, clutch 1 and 2 (the
BLASTER change at 30% life: hands on his helmet) and win (he lifts the cord crystal and looks at it, puzzled). Where RYUKO has
the pose, her sprite is image 2, the guide (`prompts/_body.txt`); the rest are described in words (`prompts/_body-edit.txt`). Both repeat the same rules,
because the model drifts without them: his face, head and helmet as big as the key drawing's, the lance exactly as long, one
straight piece and in his right hand, both crystals showing and the only green on him, the vents dark. With them no face came
out small, as step 1's first pass did, and every lance is whole. `prompts/<pose>.txt` are made from those two.
Fly, down and KO were drawn twice: the first prompts put his head toward the opponent; he falls backward, head away from
him, as RYUKO does.

`tools/build.py body` pixels each drawing at the key drawing's scale, corrected by how big his head came out in it: the
head of the key drawing is matched in the drawing (SHUWA's `v4.Ref`), and the drawing is pixelled at the key scale divided by
that factor. Where the match is unsure (score under 0.6: lying, tumbling, eyes shut, hands over his face), the factor is the
middle of three guesses: the head match, his cosplay white's area and his whole figure's area against the key sprite's.
Idle is the key sprite breathing (A B C B: the chest above 58% of the height drops one row, then two), as the cast's idles
are one drawing nudged. The walk keeps its own heads (they are edits of the key drawing, so the head barely moves, and the
lance crosses under his chin, where a pasted head would cut it).

`sprites/anchors.json` gives each sprite the point that stands on his position: the middle of his lowest feet, or for
lying, tumbling, flying and the two long dashes the bottom centre of the whole sprite. The build stops, and writes nothing,
when a sprite lacks either crystal tone. It only reports the vents: a turned body can hide them.

`tools/clips.py` times the clips with RYUKO's timing (her clip of the same name); dash, air dash, time over and the BLASTER
clutch have no RYUKO clip, so theirs is a first guess. The game's own timing is the code tickets' work.
`tools/preview.py` plays them at game size, RYUKO | DELTA | SHUWA on one floor, with every sprite on a contact sheet. The page
holds the cast's sprites, so it stays in `out/` and is never committed.
