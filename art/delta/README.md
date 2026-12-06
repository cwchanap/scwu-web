# DELTA art

Everything that makes DELTA's sprites (HPA-1005): the prompts and refs for his drawings, and the clean-up that turns them into
game-size sprites in the cast's style. It runs on SHUWA's pipeline (`art/shuwa/`): his `draw.sh` draws DELTA's poses and his
`tools/crisp.py` pixels them, pointed at this folder. Nothing here is cut from the game.

DELTA is one boy in a homemade Blade-style cosplay (look approved 4 Dec 2026): a grey subject suit, an open-face white helmet
with long swept side blades and a low centre fin, white shoulder plates with dark vents, gauntlets, shin guards, and a
two-ended lance that comes apart in two. `refs/concept.png` is the approved concept sheet. He wears the armour, helmet and
lance only while he attacks, guards or uses a skill (the owner, 5 Dec 2026); the rest of the time he is the plain boy in the
suit, and from the crack at 30% life (BLASTER) the armour stays on.

The work goes in five steps (the ticket's): 1 the key drawing, 2 the body set, 3 the basic attacks, 4 the skills and supers,
5 the effects; step 6 made the body set plain. Each step is a batch in `poses.txt` and is pushed to the draft PR when it is
done. After the review of 6 Dec every drawing was redrawn from taller key drawings (see the last section).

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
because her 203 px idle is near his 215 (to the top of his hair). The guides come from your checkout's
`public/assets` and `src/game/generated` (`ASSETS` and `GENERATED` point elsewhere), stay in `out/` and are never committed.

## Clean-up

```sh
python3 -I art/delta/tools/delta.py key       # refs/key.png -> sprites/armed-idle.png, refs/plain.png -> sprites/idle.png
python3 -I art/delta/tools/delta.py blaster   # sprites/armed-idle.png -> check/blaster-armed-idle.png, the BLASTER check
python3 -I art/delta/tools/build.py body      # out/raw/ (the body batch) -> sprites/ and sprites/anchors.json
python3 -I art/delta/tools/build.py attacks   # and the same for the attacks (step 3), skills (step 4) and armed (step 6)
python3 -I art/delta/tools/fx.py              # -> fx/*.png and fx/anchors.json, the effects (step 5)
python3 -I art/delta/tools/preview.py         # sprites/ and fx/ -> out/preview.html, every clip with its effects
```

Needs python3 with numpy, scipy and pillow. `delta.py key` rebuilds the two idles' sprites from the committed drawings, so
they never need drawing again; it stops with a message, and writes nothing, when a sprite lacks either crystal tone or (in
the armour) the vents. The other batches' drawings are not committed (about 2 MB each): `build.py` builds whichever drawings of its batch are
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
  rows (or the light tone on its upper rows), so both tones show on every drawing. The plain drawings have no helmet, so
  only the cord crystal, and no vents: none of their blobs becomes one.
- Suit, hair and skin (`two_tone()`, every drawing): the suit and hair are big areas that the model draws in two cel tones
  about halfway between their ramp's two, and lighter or darker from drawing to drawing, so the pixel step mottled them (the
  armoured suit came out 20% to 71% light, the hair near black). Each pixel nearest one of those ramps (not the irises', the
  shaft's or the vents' tones) takes its light or shadow tone: the lightest share of them light, by their lightness smoothed
  over 4 px so a cel shadow stays one shape. The shares are the plain idle's, 65% of the suit and 58% of the hair, so the
  suit keeps one shade in every drawing and when the armour comes on (review of 6 Dec). The taller drawings draw his hair a
  deep blue teal about as near the suit's shadow tone as the hair's light tone, so each ramp also matches the colours the
  model draws it in (`DRAWN`); without that, half his hair took the suit's shadow. The irises are a rival on every drawing,
  or that blue teal pulled them into the hair (second review). The skin too (80% light, the median sprite's): drawn a warm
  peach about halfway between its two tones, it came out nine tenths shadow on `airthrust-1`.

## Step 1: the key drawing

The owner picked B, the low guard (5 Dec 2026). After the review of 6 Dec it was redrawn a little taller (the last
section): `refs/key.png` is that drawing and `sprites/armed-idle.png` (162 x 214) its sprite. Every later drawing is an edit
of it. The three variants were each drawn in two passes:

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

`check/blaster-armed-idle.png` shows his armoured stance as the game will make BLASTER from the drawing alone (no drawing of its own): the
vents swapped to green light (`VENT_LIT`), the game's colour tint (`TINT`, offsets on each 5-bit channel as op 0x23's colour
in `scene.ts` `tint()`) and a two-band stand-in for the aura effect; once with both crystals lit and once with both dark
(`CRYSTAL_DARK`), on a light and a dark background. The tint strength and the swap colours are the code tickets' to set; the
check uses `TINT = (-5, 4, -5)`. With it, dark crystals read clearly through the tint, and lit crystals read only by being
brighter than the green round them.

## Step 2: the body set

Since step 6 these drawings (but the guards) are the `armed-` twins of the plain body set, his body set in BLASTER.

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
So is it when the match is sure but both areas say he came out over 15% bigger or smaller than the idle (since 6 Dec;
only `bv-4`, arms flung wide, came out about a fifth too big).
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
Seventeen first drawings were redrawn with it and eleven of those a second time; `jab` was drawn a fourth time with the
crouch as image 2 (`form` in `poses.txt`). `thrust-2` and `tip-2` still came out about 30% and 17% long, so in step 4 they
were redrawn once more with the fix pass (below, under step 4) and are now within 8%. Measured on the sprites against the key
drawing's 217 px, the whole lance is within about 15% everywhere; the halves come out about 80 to 90% of half. The strikes
put the front tip about 150 px from his body, as the ticket asks.

`tools/build.py attacks` builds them as it builds the body set. The anchor is the middle of a drawing's lowest rows, so on
`airthrust-2` and the scissor it is the blade tips under his feet, and on `vault-2` and `vault-3` the planted blade;
`tools/clips.py` moves those frames so his feet stay at the jump's top and the planted blade stays on one spot. The attack
timing is a first guess: the whole lance slower than RYUKO's punches, the halves faster than her kicks. The preview plays
each beside RYUKO's and SHUWA's own move on the same button.

## Step 4: the skills and supers

53 drawings (batch `skills`), each an edit of the key drawing described in words, with step 3's lance rules (whole lance:
`prompts/_attack.txt`, split: `prompts/_split.txt`). No drawing shows an effect: the sparks, the spinning disc, the beams
and rays, the crack's ring, the aura and CRASH INTRUDE's lane lines are step 5's sprites.

| Move                 | Drawings                                                                                                                                                               |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LUNGE · SPLIT · JOIN | `lunge-1`, `lunge-2`; `split-1` snapped in two, `split-2` the cross cut; `shears-1`..`shears-3`                                                                        |
| JOIN blocked         | `stuck`: the halves jammed together, open 0.6 s                                                                                                                        |
| PASS · BACK · ROUND  | `pass-1`, `pass-2`; `back-1` slipping past, `back-2` the stab behind, `back-3`; `round-1`..`3`; the clip plays `round-2` mirrored for a beat so he faces away mid-spin |
| CRASH INTRUDE        | `crash-1` crouch, `crash-2` leap, `crash-3` flying flat, `crash-4`/`5` the dive, `crash-6`/`7`                                                                         |
| LANCE WALL           | `wall-1` raise; `wall-2` level, `wall-3` slanted, `wall-4` upright; `wall-5` walking, slanted                                                                          |
| RIPOSTE              | `riposte-1` the catch, one eye shut; `riposte-2` turning; `riposte-3` the far end thrust                                                                               |
| Shot cut             | `cut-1`, `cut-2`: one half flicked down                                                                                                                                |
| The crack (30% life) | the clutch (step 2), then `burst`: plates open, a shout                                                                                                                |
| VOLTEKKA             | `volt-1` brace, `volt-2` plates open, `volt-3` firing, `volt-4` plates closing                                                                                         |
| FLASHBACK            | `flash-1` low start, `flash-2` dash, `flash-3` the dashing cut, `flash-4` the stop                                                                                     |
| FULL RECALL          | `recall-1` planting the lance, eyes shut; `recall-2` the memory back                                                                                                   |
| PAYBACK              | `payback-1` wind-up, `payback-2` dash, `payback-3` hit, `payback-4` the miss, holding his head                                                                         |
| BLASTER VOLTEKKA     | `bv-1` rising, `bv-2` curled, `bv-3`/`4` burst open in the air, `bv-5` landing hard                                                                                    |

No drawings for ECHO (the game draws an afterimage of him), FULL RECALL's look (the crystals go white) or BLASTER (tint, aura
and lit vents), as the ticket says. The open shoulder plates (VOLTEKKA, the crack, BLASTER VOLTEKKA) are drawn hinged up
like hatches with a dark opening inside.

The fix pass: ten long strikes came out with the whole lance 25 to 55% longer than his height, as in step 3 (`lunge-2`,
`pass-2`, `round-1`, `round-3`, `riposte-3`, `flash-3`, `payback-2`, `payback-3`, and step 3's `thrust-2` and `tip-2`). Each
was redrawn once from its own first drawing, sent as image 2 (`form` `key+../out/raw/<pose>` in `poses.txt`), with a `FIX:`
line in its prompt that says how much too long the lance is and asks for it as long as he is tall, keeping his pose. That
worked where every earlier measure did not: all ten are now within about 10% of the key drawing's lance. To redraw one of
them from nothing, draw it with form `key` and the `FIX:` line left out, then once more as it is.

`tools/build.py skills` builds them. The flying, diving and dashing drawings (`crash-3`, `crash-4`, `crash-5`, `flash-2`,
`payback-2`) are anchored at the bottom-centre of the whole sprite, like the lying ones. The preview plays each move on the
whole game screen (640 x 480) on stage `gi`, RYUKO standing in as the opponent 300 px ahead. Its timing follows the design
where it names a time (JOIN blocked open 0.6 s, LANCE WALL's 0.2 s raise and 0.15 s drop, the catch's 0.3 s freeze,
VOLTEKKA's 1.0 s with the plates open, FLASHBACK's 0.4 s, PAYBACK's 0.4 s and 0.8 s, BLASTER VOLTEKKA's 1.2 s rise and
0.8 s landing); the rest is a first guess, and the game's timing is HPA-1009's and HPA-1010's.

## Step 5: the effects

52 sprites in `fx/` (49 in step 5, the set flash in step 6), drawn in code by `tools/fx.py` (no image model), as TOPPA's are: flat colours, hard pixel edges, 1 px
coloured outlines, no glow or gradient (a soft band is a checkerboard of one flat colour), every channel a multiple of 8. The
same code makes the same pixels every time, so nothing is drawn by hand and nothing is cut from the game. His effects are one
green (`c8f8d8`, `58e888`, `28b860`, outline `087840`) with white; the LANCE WALL disc uses the lance's own white and red.
`fx/anchors.json` gives each one's anchor, the point the game places:

| Effect                | Sprites                                          | Anchor                                 | Notes                                                                                                                   |
| --------------------- | ------------------------------------------------ | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Slash arcs            | `arc-long-1` to `-3`, `arc-short-1` to `-3`      | the swing's centre                     | Radius 150 (the whole lance's reach) and 80 (a half). A front sweep from high to low: the swing, thinning, breaking up  |
| SPLIT's crossed pair  | `arc-cross-1` to `-3`                            | where the two cross                    | Two short arcs crossing in an X, both bowed toward the opponent                                                         |
| JOIN spark            | `spark-join-1` to `-3`                           | its middle                             | Eight points, shrinking and flying apart                                                                                |
| Catch spark           | `spark-catch-1` to `-3`                          | its middle                             | A hard white and green four-point cross where a caught move stops on the lance                                          |
| Cut mark              | `cut-1`, `cut-2`                                 | its middle                             | The thin green slash over a shot as it is cut (the game splits the shot's own drawing)                                  |
| LANCE WALL disc       | `disc-1` to `-4`                                 | the middle, his hand                   | Loops: the blades' trails round the rim, the rings' trails, a sparse screen across the disc. The lance is his drawing's |
| Lane line             | `lane-level`, `lane-dive`                        | left end / lower end, on the line      | Green dashes with a soft band. The level piece is 32 px and tiles across the screen; the dive's is 70 degrees, 380 px   |
| VOLTEKKA beam         | `beam-start-1/2`, `beam-mid-1/2`, `beam-end-1/2` | the flare's middle / left end, on line | The start is 64 px with its flare 30 px in, so the first middle piece goes 34 px after it; middles tile every 32 px     |
| BLASTER VOLTEKKA rays | `rays-1`, `rays-2`                               | his middle                             | A beam every 30 degrees but straight down, from 44 px out to 380 px; two frames flicker                                 |
| Crack ring and burst  | `ring-1` to `-4`, `burst-1` to `-3`              | the middle, his body                   | The ring (a 14 px band) closes from 150 to 50 px over 0.8 s; the burst flashes, reaches 220 px each way, breaks up      |
| BLASTER aura          | `aura-1` to `-4`                                 | bottom middle, his feet                | Green flame round him, open at his feet and in the middle, drawn behind him; loops                                      |
| Daze stars            | `daze-1` to `-4`                                 | the ring's middle, over the head       | Three green stars (16 to 28 px) on a flat ring 88 px across; loops                                                      |
| PAYBACK trail         | `trail-1` to `-3`                                | right end, his back                    | A white and green wedge of speed lines 220 to 250 px long behind him                                                    |
| Set flash (step 6)    | `set-1` to `-3`                                  | his chest crystal, 87 px up            | A crystal outline round his body closing on his chest crystal as the armour comes; played backwards as it goes          |

Each clip in `tools/clips.py` lists the effects a frame shows, where they go from where he starts the move, and whether they
are drawn behind the fighters or in front; the preview plays them in place. The slash arcs, JOIN spark and crossed pair also
play on the attacks that use them (Overhead slam, Low cut, High cut, Small JOIN, Scissor). The crack's clip goes on into
BLASTER, the aura behind him and the daze stars over RYUKO; a looping card shows the aura round his idle. The placements are
a guide for the code tickets, not their timing. FULL RECALL's white crystals and glow, BLASTER's tint and lit vents and
ECHO's green afterimage are the game's colour swaps, so the preview does not show them.

## Step 6: the armour only when he fights

The owner, 5 Dec 2026: the armour, helmet and lance show only while he attacks, defends or uses a skill. So:

- Armoured: every attack, skill and super (steps 3 and 4, unchanged), the three guards and the catch.
- Plain: idle, walk, jump, fall, crouch, dash, air dash, hit, air hit, tumble, fly, down, get up, KO, time over, win and the
  clutch at 30% life. 21 drawings redrawn, and the idle.
- BLASTER: from the crack on, the armour stays on (a reading, not the owner's words: the vents that light up are on his
  shoulder plates). The step 2 drawings of the plain poses are kept as their `armed-` twins (batch `armed`, `prompts/armed-*`;
  not the clutch, which only comes before BLASTER) and are his body set then. BLASTER has no guard.

The plain idle was drawn three ways as edits of the key drawing with the armour and lance taken off (batch `plain0`): A
calm, B fists up, C a hand on the crystal. The owner picked **B, fists up** (5 Dec), `refs/plain.png` (`prompts/plain-b.txt`):
his fists are where his hands hold the lance, so the armour comes on without his hands jumping. A and C were removed. `tools/delta.py key` pixels it at the
key drawing's scale (215 px to the top of his hair). The 21 plain drawings are edits of `refs/plain.png` (form `plain`):
guided by RYUKO where step 2 was, described where it was not, with the same rules minus the armour (no helmet, plates,
gauntlets, shin guards or lance; the cord crystal the only green). `tools/build.py` sizes a plain drawing against the plain
idle (its head template, figure and white areas) and pixels it without vents. Their heights against
the idle match the armoured set's against the key sprite.

The armour comes and goes in the set flash (`fx/set-1` to `-3`): in `tools/clips.py` every attack and skill swaps its body
drawings for their `armed-` twins, shows the flash over its first frames (3 ticks a frame) and ends on the plain drawing with
the flash played backwards. A move's own return to the idle stays plain, so the armour goes as he comes back to the idle:
`armed-idle` (the low guard of the key drawing) stands 15 px lower than the plain idle, and ending on it made his head
pop up after every move (second review). The guards do the same, and the crack's burst brings the armour on for good. When the flash
plays (whether a chain or a cancel keeps the armour on between moves) is the code tickets' to set. The preview's last group
plays the BLASTER body set.

## Review of 6 Dec 2026

An independent review of the draft PR (6 Dec) found eight things. All are fixed here:

1. Proportions: he came out about 1.9 heads tall, the cast 2.5 to 2.9. Our own prompts did it: step 1 asked for his chin
   at about 45% of his height, the plain idle for him "exactly as chunky". Both key drawings were redrawn a little taller
   from themselves (batch `tall`, `prompts/key-tall.txt` and `prompts/plain-tall.txt`: a little less chibi, the face
   exactly as big, the figure about 15% taller; asking for more gave about five heads and a small face). The owner picked
   this pair (A) of two, they are now `refs/key.png` and `refs/plain.png`, and every drawing was redrawn from them, the
   prompts saying about 2.8 heads. Both idles keep their height (214 and 215 px): his head is smaller, his legs and torso
   longer.
2. The armoured suit mottled and his hair went near black under the helmet: `two_tone()` now runs on every drawing (see
   Clean-up).
3. The halves reached about as far as the whole lance. The kick prompts keep his front arm bent (`REACH:`), and the
   drawings whose lance came out long, or whose half reached too far, had the fix pass (`FIX:`, redrawn once from their own
   first drawing; the crouch sweep's prompt asked for full reach and was changed, and it was drawn once more). The whole
   lance is now 0.9 to 1.1 of his height in every level strike, its tip 141 to 176 px in front of his anchor; a half's tip
   is 90 to 129 px (low cut 90, high cut 99, SPLIT 92, SHEARS 109, the crouch sweep 129).
4. The walk stood 22 to 35 px taller than the idle. The armoured walks now stand 215 to 217 px against the 214 px idle. The
   plain walks first came out 18 to 36 px low (the new knee line, guided by RYUKO's walk) and were redrawn from themselves
   standing taller: 216 against 215.
5. ROUND did not read as a spin: its middle drawing plays mirrored for a beat (`~round-2`).
6. VOLTEKKA's open plates read grey: the prompts describe them white with the red trim and dark vents inside (`PLATES:`).
7. The armour blinks off between two chained moves: a note on the code tickets (HPA-1008, HPA-1009), which decide when the
   set flash plays.
8. The crack ring and daze stars were too thin: the ring is a 14 px band, the stars 16 to 28 px (Step 5).

A second review (6 Dec) checked those fixes on the new sprites and found four more, fixed too:

- The irises had turned hair teal: `two_tone()` took them for hair. The eye ramp is now a rival on every drawing.
- `airthrust-1`'s face came out nine tenths skin shadow, though the drawing is evenly lit: the skin joins `two_tone()`.
- Every move ended on `armed-idle`, whose low guard stands 15 px lower than the plain idle, so his head popped up after each
  move. A move's own return to the idle now stays plain (Step 6); `armed-idle` shows only in BLASTER, where his face rises 9
  to 13 px as he starts walking, within the cast's range (-8 to +16).
- The crouch kick (129 px) out-reached the crouch punch (114): `jab` was redrawn from itself to jab further and reaches
  184 px.

Left as they are: the armoured face is about a tenth wider than the plain one (both within the cast's range; a fix means
redrawing a key drawing and its batch), and `crash-3` (flying flat) shows few vent pixels.

Specks (blobs of one colour of 4 px or less, per 1000 px) are now 39 to 89, median 65; the cast's are 5 to 52.
