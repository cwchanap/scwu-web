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

## Step 3: the basic attacks

25 drawings (batch `attacks`), each an edit of the key drawing described in words (RYUKO fights bare-handed, so no sprite of
hers fits a lance move). The punches use the whole lance (`prompts/_attack.txt`), the kicks the lance split in two at its
middle ring, one half in each hand (`prompts/_split.txt`). `prompts/<pose>.txt` are those with the pose filled in.

| Button       | His             | Drawings                                                                    |
| ------------ | --------------- | --------------------------------------------------------------------------- |
| Punch 1      | Thrust          | `thrust-1` wind-up, `thrust-2` strike                                       |
| Punch 2      | Other tip       | `tip-1`, `tip-2`: the rear end driven forward, the lance not turned round   |
| Punch 3      | Overhead slam   | `slam-1` raised, `slam-2` brought down flat                                 |
| Kick 1       | Low cut         | `lowcut-1` the lance pulled apart, `lowcut-2` the cut                       |
| Kick 2       | High cut        | `highcut-1`, `highcut-2`                                                    |
| Kick 3       | Small JOIN      | `join-1` the halves apart, `join-2` shut into one lance                     |
| Crouch punch | Butt-end jab    | the crouch (step 2) as wind-up, `jab`                                       |
| Crouch kick  | Low sweep       | `sweep-1`, `sweep-2`                                                        |
| Air punch    | Downward thrust | `airthrust-1`, `airthrust-2` (the lance straight down under him)            |
| Air kick     | Scissor         | `scissor-1` the halves in a V, `scissor-2` crossed in an X                  |
| Hit Up       | VAULT           | `vault-1` planted, `vault-2` swinging up, `vault-3` feet first over the top |
| Chuck        | PRY             | `pry-1` hooked under, `pry-2` levered up, `pry-3` over and down behind him  |

PRY draws only him: the game draws the opponent. Counter Hit shows `tip-2`.

The lance's length is the hard part: drawn freely, the model makes the whole lance longer in a long strike and each half
shorter than half. Every attack prompt now gives a measure the model can see in its own drawing: the lance is as long as he
is tall standing (from beside his rear foot to his eyes in the key drawing), each half about one and a half times his arm.
Seventeen first drawings were redrawn with it and eleven of those a second time; the three longest strikes (`thrust-2`,
`tip-2`, `jab`) were drawn a fourth time with his wind-up drawing as image 2 (`form` in `poses.txt`), to hold the lance's
length. Measured on the sprites
against the key drawing's 217 px, the whole lance is within about 15% everywhere but `thrust-2` (about 30% long) and `tip-2`
(about 17% long); the halves come out about 80 to 90% of half. Those strikes still put the front tip about 150 px from his
body, as the ticket asks.

`tools/build.py attacks` builds them as it builds the body set. The anchor is the middle of a drawing's lowest rows, so on
`airthrust-2` and the scissor it is the blade tips under his feet, and on `vault-2` and `vault-3` the planted blade;
`tools/clips.py` moves those frames so his feet stay at the jump's top and the planted blade stays on one spot. The attack
timing is a first guess: the whole lance slower than RYUKO's punches, the halves faster than her kicks. The preview plays
each beside RYUKO's and SHUWA's own move on the same button.
