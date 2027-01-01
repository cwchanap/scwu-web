# DELTA art

Everything that makes DELTA's sprites (HPA-1005): the prompts and refs for his drawings, and the clean-up that turns them into
game-size sprites in the cast's style. It runs on SHUWA's pipeline (`art/shuwa/`): his `draw.sh` draws DELTA's poses and his
`tools/crisp.py` pixels them, pointed at this folder. Nothing here is cut from the game.

DELTA is Z Corp's escaped test subject, about 19, in a homemade Blade-style cosplay (cosplay approved 4 Dec 2026, his own
look picked 6 Dec, see His look): a long black ponytail with a white streak, amber eyes, a scar across his nose, a black
high-collar bodysuit under a torn white lab coat with the Δ-04 tag, broken cuffs on his wrists, the green crystal on a cord;
for the cosplay an open-face white helmet with long swept side blades and a low centre fin, white shoulder plates with dark
vents, gauntlets, shin guards, armoured boots, and a two-ended lance that comes apart in two. He wears the armour, helmet
and lance only while he attacks, guards or uses a skill (the owner, 5 Dec 2026); the rest of the time he is in his own
clothes, and from the crack at 30% life (BLASTER) the armour stays on.

The work goes in five steps (the ticket's): 1 the key drawing, 2 the body set, 3 the basic attacks, 4 the skills and supers,
5 the effects; step 6 made the body set plain. Each step is a batch in `poses.txt` and is pushed to the draft PR when it is
done. After the review of 6 Dec every drawing was redrawn from taller key drawings; later that day the owner found him
too like SHUWA and RYUKO, picked a new look, and every drawing was redrawn from it (His look).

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
(`tools/posref.py`: 6.5 drawing px per game px, the key drawing's own scale, her feet at (512, 1476) on a portrait canvas
and (768, 960) on a landscape one). RYUKO is his pose and size guide
because her 203 px idle is near his 214 (to the top of his helmet). The guides come from your checkout's
`public/assets` and `src/game/generated` (`ASSETS` and `GENERATED` point elsewhere), stay in `out/` and are never committed.
So does `out/style.png`, the style sheet his look was drawn from (`python3 -I art/delta/tools/style.py`, before the `key0`
and `key1` batches).

## Clean-up

On a clean clone, run `dvc pull -j 4` before these tools: they open DVC-tracked PNGs under `refs/`, `sprites/` and `fx/`,
which a fresh clone holds only as pointers. Setup: `AGENTS.md` (repo root), "Assets in DVC".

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

`tools/delta.py` calls SHUWA's `crisp.sprite` with his own ramps (`RAMPS`: his look's colours: one black for his hair,
bodysuit, trousers and boots, the white for the cosplay and his lab coat, steel for his cuffs and the lance's blades, amber
eyes, and the ticket's red, vents and crystals), his small-detail ramps (eye glints, irises, pupils, the crystals, chain
links), his iris ramp and his own background cut (`BG_THR`). Every channel is a multiple of 8. The key drawing is pixelled to 214 px from the top of the helmet to his feet
(the prompts keep the lance and blades inside that height). Then his rules:

- Background cut: SHUWA's clean-up keeps what differs from the flat background (`28589c`) by more than 40 on some channel.
  Some colours come near it (the old look's suit shadow was 44 from it), so his cut is 20.
- Shoulder vents: the vent colours (`606078`, `383850`) stay only on the vents, because the game swaps exactly those two to
  green light in BLASTER. A dark blob (vent tones, or the black's shadow and line: the model draws the slats in either) of
  6 to 400 px, mostly closed in by the cosplay white, in the upper half of the figure and below his chin, is a vent and takes
  the vent tones. The chin keeps the helmet's dark seams and the gaps round his neck out; the 6 px the specks between his lab
  coat's folds. Vent tones anywhere else go back to the dark material round them.
- Slats: the pixel step merges the vent's slats into one dark block, so inside each vent's rim every other row takes the
  vent's shadow and the rows between its light.
- Crystals: the two crystal colours (`38e068`, `18a048`) are for the brow and cord crystals only; the game swaps exactly those
  two to dark while he cannot catch a move and to white in FULL RECALL. A crystal drawn flat gets the shadow tone on its lower
  rows (or the light tone on its upper rows), so both tones show on every drawing. The plain drawings have no helmet, so
  only the cord crystal, and no vents: none of their blobs becomes one.
- Black and skin (`two_tone()`, every drawing): his black (hair, bodysuit, trousers, boots) and skin are big areas that the
  model draws in two cel tones about halfway between their ramp's two, and lighter or darker from drawing to drawing, so the
  pixel step mottles them. Each pixel nearest one of those ramps (or the colours the model draws them in, `DRAWN`; not the
  irises', the steel's or the vents' tones) takes its light or shadow tone: the lightest share of them light, by their
  lightness smoothed over 4 px so a cel shadow stays one shape. The shares stay the same in every drawing and when the armour
  comes on: 50% of the black, 80% of the skin (review of 6 Dec). The model draws his hair and bodysuit in the same two
  colours, so they are one material, kept apart by their outlines, as TOPPA's jacket and hair are one family. Its shadow is
  drawn nearly as dark as the ink lines, so for the black a pixel only needs 45% of the shadow tone's lightness (not 70%) to
  count.
- Lab coat: the cosplay white's two tones and a third, deeper one (`9890a0`) for the coat's folds, which the model draws
  darker than the armour's shading.

## His look and the key drawings

Steps 1 to 6 drew a teal-haired boy in a grey subject suit. On 6 Dec the owner found him too like SHUWA and RYUKO: our own
step 1 had redrawn his face from SHUWA's key drawing ("eyes like SHUWA's"), and his one-piece suit read like SHUWA's
coverall. Three new looks were drawn from a style sheet of five other fighters (REMU, ZENKA, SIN, SOU, ZOMA; `tools/style.py`)
and described as older and sharper than a kid: A the escaped subject (black ponytail with a white streak, torn lab coat,
broken cuffs), B a rebel pilot (bleached hair, bomber jacket), C a cold prodigy (violet hair, school uniform). The owner
picked **A** (6 Dec). He keeps the scar, the Δ-04 tag, the green crystal on its cord and the approved cosplay, worn over his
own clothes. Every drawing was then redrawn from his two new key drawings.

They are drawn in three passes (batches `key0`, `key1`, `key`):

1. `look-a`: from the brief (`prompts/look-a.txt`), image 1 the style sheet. From the brief alone the model draws him about
   six heads tall.
2. `plain`: that drawing redrawn in the cast's proportions, about 2.8 heads (`prompts/plain.txt`, image 2 the style sheet).
   This is `refs/plain.png`, his plain key drawing, and `sprites/idle.png` (144 x 220, to the top of his ponytail) its
   sprite: a loose low stance, his left hand open in front of him, his right fist by his hip.
3. `key`: the plain key drawing in the cosplay (`prompts/key.txt`), image 2 the old boy's key drawing (`refs/cosplay.png`),
   used only for the armour's pieces and the low guard. This is `refs/key.png`, and `sprites/armed-idle.png` (148 x 214) its
   sprite: the low guard, the lance across his body in both hands. Every armoured drawing is an edit of it, every plain one
   an edit of `refs/plain.png`.

`tools/delta.py key` pixels the key drawing to 214 px and the plain one at the key drawing's scale, so his face is the same
size in both.

### The BLASTER check

`check/blaster-armed-idle.png` shows his armoured stance as the game will make BLASTER from the drawing alone (no drawing of its own): the
vents swapped to green light (`VENT_LIT`), the game's colour tint (`TINT`, offsets on each 5-bit channel as op 0x23's colour
in `scene.ts` `tint()`) and a two-band stand-in for the aura effect; once with both crystals lit and once with both dark
(`CRYSTAL_DARK`), on a light and a dark background. Every swap matches the drawing's own colours, never an earlier swap's
result (`swap()` in `delta.py`), because the vents' lit shadow `38e068` is the crystals' light colour: swapping the crystals
after lighting the vents darkened a quarter of the vent pixels. So the lit vents are the same in both crystal states. The
game's swaps (HPA-1010 part 2) work the same way: `swaps.vents` is the vent pair, and the exporter builds `dark+vents` and
`white+vents` from the original colours of both swaps, one table for the one swap name a fighter can wear a frame. The game's
tint is the check's `TINT = (-5, 4, -5)`, read from `spec.json` `phase.tint`. With it, dark crystals read clearly through the tint, and lit crystals read only by being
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
that factor (searched from 0.5 to 1.25: the new look's key drawing fills the canvas, so a strike drawn across a landscape
canvas has a head about 0.6 of it). Where the match is unsure (score under 0.4: lying, tumbling, eyes shut, hands over his
face), or where the match makes his whole figure over a third bigger or 30% smaller than the idle's (the plain hits and
clutch: his hair fooled it), the factor is the middle of three guesses: the head match, his white's area and his whole
figure's area against the idle sprite's. Otherwise the match alone decides: his lab coat flares out in a strike, so the areas came out about 20% too big
there and, when they had a say, shrank about sixty drawings. The faces now measure the same on every sprite where they show
(eye to chin 22 to 26 px, the idle's 24).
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
timing is a first guess: the whole lance slower than RYUKO's punches (read in the game as slower than her fastest, the jab: see
"In the game"), the halves faster than her kicks. The preview plays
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
| Shot cut             | `cut-1`, `cut-2`: one half flicked down; the swipe he plays (17063) when he cuts a shot or turns a strike aside from a plain stand                                     |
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
`payback-2`), and BLASTER VOLTEKKA's rise and float (`bv-1`, `bv-2`, whose lowest pixel is the lance's tip), are anchored
at the bottom-centre of the whole sprite, like the lying ones. The preview plays each move on the
whole game screen (640 x 480) on stage `gi`, RYUKO standing in as the opponent 300 px ahead. Its timing follows the design
where it names a time (JOIN blocked open 0.6 s, LANCE WALL's 0.2 s raise and 0.15 s drop, the catch's 0.3 s freeze,
FLASHBACK's 0.4 s, PAYBACK's 0.4 s and 0.8 s, BLASTER VOLTEKKA's 1.2 s rise and
0.8 s landing); the rest is a first guess, and the game's timing is HPA-1009's and HPA-1010's.

## Step 5: the effects

60 sprites in `fx/` (49 in step 5, the set flash in step 6, eight in the playtest of 22 Dec: `streak-1` to `-3`, `plunge-1` and `-2`, `impact-1` to `-3`), drawn in code by `tools/fx.py` (no image model), as TOPPA's are: flat colours, hard pixel edges, 1 px
coloured outlines, no glow or gradient (a soft band is a checkerboard of one flat colour), every channel a multiple of 8. The
same code makes the same pixels every time, so nothing is drawn by hand and nothing is cut from the game. His effects are one
green (`c8f8d8`, `58e888`, `28b860`, outline `087840`) with white; the LANCE WALL disc uses the lance's own white and red, which his colour schemes repaint with the lance (HPA-1011: the disc's move is no longer `own`, so it follows the scheme; its darker third tone, `686070`, has no row in the schemes and stays).
`fx/anchors.json` gives each one's anchor, the point the game places:

| Effect                | Sprites                                          | Anchor                                 | Notes                                                                                                                      |
| --------------------- | ------------------------------------------------ | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Slash arcs            | `arc-long-1` to `-3`, `arc-short-1` to `-3`      | the swing's centre                     | Radius 150 (the whole lance's reach) and 80 (a half). A front sweep from high to low: the swing, thinning, breaking up     |
| SPLIT's crossed pair  | `arc-cross-1` to `-3`                            | where the two cross                    | Two short arcs crossing in an X, both bowed toward the opponent                                                            |
| JOIN spark            | `spark-join-1` to `-3`                           | its middle                             | Eight points, shrinking and flying apart                                                                                   |
| Catch spark           | `spark-catch-1` to `-3`                          | its middle                             | A hard white and green four-point cross where a caught move stops on the lance                                             |
| Cut mark              | `cutmark-1`, `cutmark-2`                         | its middle                             | Unused: a thin green slash, first tried over a shot as it was cut; the swipe's slash is `arc-short` and the shot just goes |
| LANCE WALL disc       | `disc-1` to `-4`                                 | the middle, his hand                   | Loops: the blades' trails round the rim, the rings' trails, a sparse screen across the disc. The lance is his drawing's    |
| Lane line             | `lane-level`, `lane-dive`                        | left end / lower end, on the line      | Green dashes with a soft band. The level piece is 32 px and tiles across the screen; the dive's is 70 degrees, 380 px      |
| VOLTEKKA beam         | `beam-start-1/2`, `beam-mid-1/2`, `beam-end-1/2` | the flare's middle / left end, on line | The start is 64 px with its flare 30 px in, so the first middle piece goes 34 px after it; middles tile every 32 px        |
| BLASTER VOLTEKKA rays | `rays-1`, `rays-2`                               | his middle                             | A beam every 30 degrees but straight down, from 44 px out to 380 px; two frames flicker                                    |
| Crack ring and burst  | `ring-1` to `-4`, `burst-1` to `-3`              | the middle, his body                   | The ring (a 14 px band) closes from 150 to 50 px over 0.8 s; the burst flashes, reaches 220 px each way, breaks up         |
| BLASTER aura          | `aura-1` to `-4`                                 | bottom middle, his feet                | Green flame round him, open at his feet and in the middle, drawn behind him; loops                                         |
| Daze stars            | `daze-1` to `-4`                                 | the ring's middle, over the head       | Three green stars (16 to 28 px) on a flat ring 88 px across; loops                                                         |
| PAYBACK trail         | `trail-1` to `-3`                                | right end, his back                    | A white and green wedge of speed lines 220 to 250 px long behind him                                                       |
| Set flash (step 6)    | `set-1` to `-3`                                  | his chest crystal, 114 px up           | A crystal outline round his body closing on his chest crystal as the armour comes; played backwards as it goes             |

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
  not the clutch, which only comes before BLASTER) and are his body set then. BLASTER has no guard. The game keeps the armour
  on in BLASTER with the phase rule's `armour` setting (`rules/armour.ts` reads it), and the clutch is plain (`armour.hurt` has
  `clutch-1` and `clutch-2`).

The plain idle is his plain key drawing (His look); `tools/delta.py key` pixels it at the key drawing's scale (220 px to
the top of his ponytail). Until the new look it was an edit of the old key drawing with the armour taken off, picked from
three (the owner picked B, fists up, on 5 Dec). The 21 plain drawings are edits of `refs/plain.png` (form `plain`):
guided by RYUKO where step 2 was, described where it was not, with the same rules minus the armour (no helmet, plates,
gauntlets, shin guards or lance; the cord crystal the only green). `tools/build.py` sizes a plain drawing against the plain
idle (its head template, figure and white areas) and pixels it without vents. Their heights against
the idle match the armoured set's against the key sprite.

The armour comes and goes in the set flash (`fx/set-1` to `-3`): in `tools/clips.py` every attack and skill swaps its body
drawings for their `armed-` twins, shows the flash over its first frames (3 ticks a frame) and ends on the plain drawing with
the flash played backwards. A move's own return to the idle stays plain, so the armour goes as he comes back to the idle:
`armed-idle` (the guard of the key drawing) stood 15 px lower than the old plain idle, and ending on it made his head
pop up after every move (second review). The guards do the same, and the crack's burst brings the armour on for good. When the flash
plays (whether a chain or a cancel keeps the armour on between moves) is the code tickets' to set. The preview's last group
plays the BLASTER body set.

## Review of 6 Dec 2026

An independent review of the draft PR (6 Dec) found eight things. All are fixed here (the numbers below are of the
drawings before the new look; its own are under New look checks):

1. Proportions: he came out about 1.9 heads tall, the cast 2.5 to 2.9. Our own prompts did it: step 1 asked for his chin
   at about 45% of his height, the plain idle for him "exactly as chunky". Both key drawings were redrawn a little taller
   from themselves (batch `tall`, prompts since removed for the new look: a little less chibi, the face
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

Left then: the armoured face about a tenth wider than the plain one. The new look's key drawings match (30 and 29 px).

## New look checks (6 Dec)

The rules above, measured again on the new look's sprites:

- Faces: eye to chin 22 to 26 px and face 27 to 30 px wide wherever both eyes show (the idles 24 and 30). The size guess
  needed two changes for the lab coat (Step 2) and three drawings sized by hand (`SIZE` in `tools/build.py`: PRY's lever
  and two of BLASTER VOLTEKKA's roar, where every guess failed).
- Lance: the first drawings drew it 1.3 to 1.6 times his height in 18 strikes (the long thrusts, ROUND, RIPOSTE, FLASH,
  PAYBACK, the armed air dash, the jab, CRASH INTRUDE's dive and lift, PRY's lever, VOLTEKKA's stance). They had the fix
  pass (`FIX:` in their prompts, image 2 their first drawing) and are now 0.85 to 1.25 of his height; the key drawing's
  lance, held diagonally, is about 0.85. Halves reach 81 to 129 px from his anchor, whole-lance thrusts about 155 to 160.
- Crouch: the plain crouch first came out barely lower than the idle and was redrawn deeper (`FIX:`): eyes 126 px above
  his feet against the idle's 159 (cast drops 21 to 44). The armoured crouch is 24 px lower than `armed-idle`.
- The crouch punch reaches 132 px, the crouch kick 129 (redrawn once: its half first reached 157).
- Walks: plain +4 to +10 px at the eyes against the idle, armoured +9 to +18 against `armed-idle` (BLASTER only; the cast
  -8 to +16).
- Idles: `armed-idle`'s eyes are 5 px lower than the plain idle's (154 and 159), so the armour coming and going barely moves
  his head. The set flash sits on the new chest crystal (`CHEST` in `tools/clips.py`, and each guard's own).
- Crystals: both on every armoured sprite, the cord crystal on every plain one (the build checks). Vents: on the shoulder
  plates only; a turned or lying body hides them on about a dozen drawings.
- Specks: 38 to 92 per 1000 px, median 69 (cast 5 to 52), about as before.

## In the game (HPA-1008)

`game/` is what the game's exporter reads to make DELTA playable in free practice: `spec.json`, `moves.json`, `anchors.json`,
`drawings/` and `ui/`. `art/shuwa/README.md`, "The game's spec", is the contract for the spec, with `armour` (below) added
for him. He is the third authored fighter and the first new boss, on RYUKO's export as SHUWA is: her command table
(jump 2 and its F and B, dash and back dash, Chuck, Hit Up, P and K), her reactions as a victim, her walk, jumps, guards,
knockdown and get-up on his drawings, the sounds of the moves he keeps (his own effects and voice are HPA-1007's, `sound/`, wired in HPA-1011, below) and her shared Counter Hit (174), which shows his
`tip-2` drawings (images 304 to 306). Life 550, five stocks, desperation scale 25, guard chip 40 (percent, as every fighter's), walk 230 and the
double jump and air dash she has: all through the spec's `stats` or her export, nothing new in the engine. Seat 44, the last
GATE LOCK cell. He opened in VS single alone; since 25 Dec 2026 he is the fifth boss (`modes: ["single", "story"]`, `"story":
"boss"`), offered by story mode and B.R. as the other bosses are (`docs/gameplay.md`).

```sh
bun run assets:pull                      # first on a clean checkout: the hand-off and every game/ pointer
bun run assets                           # game_art.py reads RYUKO's export (generated/assets.json)
python3 -I art/delta/tools/game_art.py   # sprites/ and fx/ -> game/drawings/*.png and game/anchors.json
python3 -I art/delta/tools/ui.py name schemes   # the lettering and colour schemes -> game/ui/ (portrait, tile, HUD: ui/README.md)
bun run assets                           # the exporter builds src/game/generated/delta.json from the folder
dvc add art/delta/game/drawings art/delta/game/ui/*.png art/delta/ui/schemes && dvc push   # after a redraw: the PNGs live in DVC, commit the pointers
```

The PNGs of `game/` are DVC payloads, as every fighter's (`art/README.md`, "Binaries in DVC"): `drawings/` is one directory
target (`game/drawings.dvc`) and each `ui/*.png` its own file target; the JSON stays in Git.

`tools/game_art.py` is TOPPA's tool (`art/toppa/tools/game_art.py`) with DELTA's `COPIES` and hover spread, and his `cord_crystal`
(the armour's flash goes on his cord crystal, which moves with the pose): for each body drawing it finds the point of the crystal's
green (`38e068` and `18a048`; the lowest cluster, since an armoured drawing has the brow crystal above it) and writes it as
`crystal` in `anchors.json`, from the drawing's top left. Its docstring has the details. It writes the 76 drawings the folder uses (the body set, the attacks and the three effect frames of the set
flash) as shared-palette PNGs, the same pixels as `sprites/` and `fx/`, and their anchors. RYUKO's air and flight images hover
above her position point, so a drawing that stands in for one takes its anchor lifted by that hover. Where the images one
drawing stands in for hover more than 12 px apart, a copy with its own anchor stands in for the others (`air-hit-up`,
`tip-2-up`, `air-dash-back`, `fall-low`, `jump-3-low`, `tumble-low`, and the `armed-` twins of the last four).

**No EX mode.** The intro's down-held jump into Chage Character (37) is cut (`cutInputs: [37]`), RYUKO's EX entry is not kept,
and nothing of hers that spends a stock is kept either (the specials and supers are HPA-1009 and HPA-1010): `commands.keep` is
the dashes (13, 14), Hit Up (17, VAULT), Chuck (18, PRY), P (19) and K (20). Jump 2 moves to entries 21–23 to make room for the counters ahead of the shorter H motions. `lowLifeSupers` is empty.

**What the spec maps.** `images` maps each of 68 RYUKO images to a drawing; image 63 is shared by her knockdown's lie and her
KO's, so `clipImages` gives `down` (the KO's lie) his `ko`, numbered 10063 (the knockdown clips keep `down`). His `dash` and
`armed-dash` drawings stay unused: RYUKO's ground dash is a short hop, shown with her jump drawings.

### His basic attacks (`moves.json`)

His own move data, under RYUKO's keys, with the chains, cancels and CPU as the cast's (P and K cross). Ticks are 10 ms. Strike
is the tick the hit box comes out and the ticks it stays; recovery is what follows, up to the move's length (a whiff). Reach is
the farthest web px gap from a standing RYUKO a hit still lands, both facings (`src/game/delta.test.ts` measures it). Each
hit box spans his body to the tip of the lance or boot, measured from the drawings (source px, drawn at 1.5).

| Key        | Attack                  | Ticks          | Strike, ticks | Recovery | Damage | Reach | On a hit                                                             |
| ---------- | ----------------------- | -------------- | ------------- | -------- | ------ | ----- | -------------------------------------------------------------------- |
| 178 (179)  | THRUST (P)              | 38             | 10, for 6     | 22       | 14     | 293   | hit; 179 takes the chain                                             |
| 180        | OTHER TIP               | 38             | 10, for 6     | 22       | 14     | 338   | steps in (400 for 8 ticks); hit; on contact `180+100`, one tick more |
| 181        | OVERHEAD SLAM           | 54             | 16, for 8     | 30       | 24     | 308   | launched down behind his lance; ends the punch chain                 |
| 186 (187)  | LOW CUT (K)             | 23             | 4, for 5      | 14       | 10     | 214   | hit; 187 takes the chain                                             |
| 188        | HIGH CUT                | 24             | 5, for 5      | 14       | 10     | 194   | hit; 189 takes the chain; on contact `188+100`, one tick more        |
| 189        | SMALL JOIN              | 26             | 6, for 6      | 14       | 16     | 197   | ends the kick chain                                                  |
| 185        | BUTT-END JAB (down P)   | 28 (+2)        | 8, for 6      | 14       | 20     | 257   | heavy hit; every guard works against it                              |
| 194        | LOW SWEEP (down K)      | 27 (+2)        | 5, for 6      | 16       | 24     | 253   | swept down                                                           |
| 182 to 184 | DOWNWARD THRUST (air P) | 36, then falls | 16, for 12    | 8        | 16     | 166   | air hit; from a jump, an air dash, a double jump                     |
| 191 to 193 | SCISSOR (air K)         | 34, then falls | 12, for 14    | 8        | 14     | 181   | air hit; from a jump, an air dash, a double jump                     |
| 200 (201)  | VAULT (Hit Up)          | 67             | 6, for 10     | 51       | 15     | 275   | launched up; carries him forward; 201's window takes the chase (202) |
| 196, 197   | PRY (Chuck)             | 47 (miss)      | grab at 7     | n/a      | 36     | 211   | a plain throw, even through guard: levered over, put down behind him |

The air reaches are for a press 26 ticks into a neutral jump against a standing opponent; the crouching moves start two ticks
in (the crouch). Hits to a standing RYUKO: the punch chain is 14, 14 and 24, 52 in all; the kick chain 10, 10 and 16, 36 in all.

- **The chain** has the cast's shape: the first step must hit or be blocked to open it (its contact enters 179 or 187, whose
  `command` reads the next press), and the second step does the same for the third: its strike's handlers (slots 2 and 3)
  enter its own contact stage, `180+100` for OTHER TIP and `188+100` for HIGH CUT, the rest of the move with a gate for
  the third step (so the press is read from the tick the strike lands, and a hit's pause is inside it). One press plays one
  step: a `command` reads the presses of the last `window` ticks, counted in match ticks (a hit's pause too), so a window that
  reaches back past its step's entry counts the press that began the step before and plays the next step on its own. RYUKO's
  windows did that to his quicker strikes (one press of H played LOW CUT, HIGH CUT and SMALL JOIN), so his are the longest that
  played no step a press did not ask for: the contact stages 179 from tick 6 for 20 and 187 from 5 for 19, and the second
  steps' stages 180+100 from 5 for 19 and 188+100 from 4 for 21. The second steps' own gates, which read the third press
  when the strike misses and no stage is entered, are 180 from 16 for 16 and 188 from 10 for 10. A gate's jump leaves the
  handlers the strike armed (a `command` jump is no action change, which is what clears them), so each gate first lets go of
  slots 2 and 3: left armed, they sent the third step's own strike, when it landed where the second had passed over, into
  the stage (OTHER TIP's `180+100`) and its gate played the third step a second time. A press 14 and 50 ticks
  into the punch chain, or 10 and 40 into the kick chain, reaches all three steps, hit or blocked; one press plays only the
  first (THRUST, LOW CUT) and its contact stage, then he stands.
  Third presses, in ticks from the second step's contact (c): punches c-2 to c+15 (18 ticks), hit or blocked; kicks c to c+19
  on a hit and c-5 to c+14 on a block (20 ticks); a miss takes the strike's own gate, 29 to 43 ticks after the first press for
  punches and 22 to 30 for kicks. The cast's third steps take 29 ticks, c-4 to c+24 on a hit and c-9 to c+19 on a block.
  HIGH CUT's 21 is the only window that fits both its pauses (15 on a hit, 10 on a block): one tick longer reads the press that
  began HIGH CUT on a block, one tick shorter leaves the contact tick of a hit out.
- **Script keys.** His own scripts replace RYUKO's under her numbers (his basic attacks, 178 to 201) or take a number her
  export lacks: a contact stage is its step's number +100 (180+100, 188+100; her offsets stay under 100, +54 at most, and SHUWA's `181+100`,
  `227+100` and TOPPA's `211+100` are the same kind of key), and the armour's flash is 17001 and 17002. His skills (HPA-1009,
  HPA-1010) number from 17010. `src/exporter.test.ts` checks that none replaces a script of hers by mistake.
- **Speed.** Every punch strikes later than the kick of its place (THRUST 10 against LOW CUT 4, OTHER TIP 10 against 5, SLAM 16
  against 6, BUTT-END JAB 8 against LOW SWEEP 5, DOWNWARD THRUST 16 against SCISSOR 12) and than RYUKO's jab (7). Her other
  punches strike at 14 (crouching), 18 (second, air) and later (third), so the ticket's "the whole lance slower than RYUKO's
  punches" is read as slower than her fastest punch, the jab. The timings stand.
- **Reach.** The hit boxes follow the drawn tips (their positions are in `delta.test.ts`, which checks each against its box):
  LOW CUT's blade reaches 107 art px from his anchor, against the ticket's "about 80" for a half of the lance, and THRUST's
  lance 160, against "about 150" for the whole one; the drawings set both. HIGH CUT's box (and the body extension it shows with
  it) is x 56, y -165, w 38, h 20, the height of the raised blade: it reaches 194 from a standing RYUKO and 185 from a crouching
  one, so it lands on both. LOW SWEEP's is y -32, h 30, DOWNWARD THRUST's y -10, h 70 and SCISSOR's x 34, y -29, w 51, h 61 (the
  front blade's tip at (48, 31) and back to just behind his centre: the rear blade is drawn but does not hit past his back, so an
  opponent an air dash carries him past is not struck, nor pulled after him).
- **PRY** is RYUKO's Chuck written for him: the grab (a kind 168 box, response 30 for all six postures) and the lever (`hold`
  poses and an `apply` of 36 damage at tick 40 with response 77, which drops the opponent right behind him). The sides are
  swapped when he lands, and he turns to face the opponent (`turn`).
- **VAULT** drives forward (vx 250 over 40 ticks) with the lance planted; the chase is the cast's shared rule.
- His hit reactions are RYUKO's (`styleOf` keys by the donor).

### The armour (HPA-1008)

The spec's `armour` block turns the armour of Step 6 into a rule the match runs (`src/game/rules/armour.ts`; the contract in
`art/shuwa/README.md`). The owner's words (5 Dec 2026) are that the armour shows while he attacks, defends or uses a skill;
the readings the rule makes of them, authored and not recovered:

- **On** while he shows an armoured drawing: any drawing but a plain body drawing (`armour.twins`: idle, walk, jump, fall,
  crouch, get-up, dash, win and time over) or a hurt one (`armour.hurt`: the hit, air hit, launch, tumble, fly and down
  drawings and the KO's lie). So his attacks, his three guards, his blocks and his Counter Hit are armoured.
- **Off to on** plays the set flash forward (`fx/set-1`, `-2`, `-3`, 3 ticks each), the tick after he first shows an armoured
  drawing: tick 1 of an attack from idle. It is on the cord crystal of the drawing he shows then (`crystal` in `anchors.json`),
  in front of him and held still with him in a hit pause. THRUST puts it at (-17, -151) from his anchor, a crouching JAB at
  (6, -90), an air punch at (44, -141) and the idle's crystal, where it goes off, at (3, -116): source px, x along his facing.
- **Chaining** one move into the next keeps it on, with no flash between them: the armour counts as on through every step.
- **While it is on**, each plain drawing with an `armed-` twin is drawn as the twin, at the same place (the exporter works out
  the shift that puts the twin's anchors on the plain drawing's, `authored.py` `armour_data`): his idle, his walk, the rest.
  An attack that ends on his idle drawing draws the armed one.
- **Linger.** After his last armoured drawing the armour stays on for 40 ticks (`linger`), then goes off with the flash
  played backward (`set-3`, `-2`, `-1`).
- **A hit** (a KO too) turns it off at once: the tick after his hit drawing shows, with the backward flash over the plain hit
  drawing. Blocking keeps it on: the guard and the blocks are armoured drawings.
- **A decided round** does not stop the count: the rule runs on every tick the fighters step, so after a blow that wins the
  round he is plain 41 ticks after his last armoured drawing, in his win.
- **Only the picture changes.** Nothing of the match depends on it, the flash included: it is no object of the match's, only
  state on the fighter that the scene draws, so no slot or object order changes (`delta.test.ts` plays whole CPU rounds, with DELTA
  as the CPU, both ways and compares every tick). The afterimages and the KO's corpse draw what the screen does.
- **BLASTER** (the crack at 30% life, with the armour on for good): the phase rule's `armour` setting (HPA-1010 part 2) keeps it on
  after any plain drawing, past the linger, until the round is decided; a hit takes it off for the reaction only, and it
  comes back as he stands; a decided round starts the usual count, so the win pose is plain.

The match keeps two values for it (`Fighter.armour`: 0 off, else 1 plus the ticks of linger left, and `Fighter.armourFlash`, the
flash that plays) and steps them at the top of every tick the fighters step in, reading the drawing each showed at the end of
the last (so it runs after the hit that turned a drawing, not in it). The flash is two moves of his (`own` 17001 and 17002) read
only for their drawings and times; `armour.flash.x` and `y` are the fixed point a drawing with no crystal (or a held pose) takes.

### His lance skills (`moves.json`, HPA-1009 part 1)

The round entrance uses 17080 and its projection 17081. The armoured projection dives lance first through a ring of light. It lands on one knee, then stands and lifts away as DELTA emerges underneath. See `docs/evidence.md`, “DELTA’s walk-in and first-phase attacks”, for timings.

Scripts 17010 up, each its own move; the numbers, windows and readings are `docs/evidence.md`, "DELTA's lance skills", and the rules
`docs/gameplay.md`, "DELTA". LUNGE, SPLIT and JOIN are 17010, 17012 and 17014 (ticks 38, 36, 44; strikes at 10, 8, 16) and their contact stages
17011 (17017 on guard) and 17013, which read the next G; JOIN blocked is 17015. PASS, BACK and ROUND are 17020, 17022, 17024 (36, 40, 42; strikes at 8,
10, 14), stages 17021 (17026 on guard) and 17023, ROUND blocked 17025. Entry 8 (↓↓G) can also open 17024 directly. This starts a fresh ECHO recording, while the jump from BACK keeps all three steps. REAP is 17016 (entry 11), a sliding low sweep (56 ticks, strike at 18). CRASH INTRUDE is 17030 to 17032 (175, 151 and 115 ticks), and 17033 its landing (63), which 17031 and 17032 enter on their first tick once the round is decided, with the lane line's
objects 17050 (a tile, 20 across the screen) and 17052 (the dive's column, which closes its mark), both `freeze: "hold"`; LANCE WALL is 17040 (raise), 17041
(up), 17042 (walking) and 17043 (drop), with the spinning disc 17051. The drawings (`game_art.py` copies them from `sprites/` and
`fx/`, the same pixels): `lunge-1`/`-2`, `split-1`/`-2`, `shears-1` to `-3` (JOIN), `stuck`, `pass-1`/`-2`, `back-1` to `-3`,
`round-1` to `-3`, `crash-1` to `-7`, `lane-level`, `lane-dive`, `wall-1` to `-5` and `disc-1` to `-4`. `spec.json` adds
`commands.new` entries 6, 8, 9, 11, 15 and 16, `game.keys` for F (CRASH INTRUDE) and E (LANCE WALL, held), their `levels` and the `guardWalk` block
(`art/shuwa/README.md`, "The game's spec"). His CPU's tables are below ("Seat, home stage, colours, CPU and guide", HPA-1011).

### His memory, the catch and the tell (`moves.json` and `spec.json`, HPA-1009 part 2)

The rule is `src/game/rules/memory.ts`, written for any fighter, and its readings and numbers are `docs/evidence.md`, "DELTA's move
memory"; the spec contract is `art/shuwa/README.md`, "The game's spec". His `memory` block names four scripts: RIPOSTE 17060
(44 ticks: `riposte-1` and `-2` 8 each, `riposte-3` 16, `idle` 12; the lance box, kind 0x43, 35 damage, opens at tick 16 and is gone
at 26), the spark where a catch met 17061 (`spark-catch-1` to `-3`, 3 ticks each) and the swipe 17063 (his `cut-1`, 5 ticks, and
`cut-2`, 13, which he plays after a shot is cut or a strike is turned aside, from a plain stand: standing, walking or turning, not crouching,
guarding, behind LANCE WALL or in the swipe already) and the slash 17062 that the rule spawns at the contact for each cut (`arc-short-1` to
`-3`, 5, 5 and 6 ticks); the spark and the slash are `own` objects so they draw from his own pack. The tell is `swaps.dark`, which maps the cord crystal
`38e068` to `2a4838` and the brow crystal `18a048` to `182c20`: neither is in any drawing of his or in any of his eight schemes, and
both greens map to themselves in every scheme, so the swap touches the crystals alone. A name that is both a sprite and an fx
resolves to the sprite in `game_art.py` (the thin cut mark was first called `cut-1` and showed his pose), so a new effect needs a name
that is in one folder only.

### His supers, the burn, FULL RECALL and PAYBACK (`moves.json` and `spec.json`, HPA-1010 part 1)

Three supers, `commands.new` entries 1 to 3 (VOLTEKKA ↓→↓→G, FLASHBACK ↓←↓←H, FULL RECALL ↓→↓→H; `levels` 41 and window 50 as the cast's,
17110/17120/17130 each for near, far and crouching) and the moves they enter, all authored (`docs/evidence.md`, "DELTA's supers"):

- No refusal move: a command that cannot start is refused by the `veto` events its move opens with (`match.ts`, `command`): VOLTEKKA and
  FLASHBACK while a recall runs (variable 100 above 0), FLASHBACK with no learned shard (99 below 1), FULL RECALL when it does nothing
  (101 below 1: out of time, at or below its life mark), LANCE WALL while a recall runs or in BLASTER. A refused command enters nothing.
- 17110 VOLTEKKA fires on tick 0 for one stock. The 15 guardable pulses span x 0–728 and fire every two ticks from 0 through 28 for 10 each or 4 through guard. The beam ends on tick 30. The fighter clock keeps the beam attached to the chest crystal even through a first-tick block that pauses the spawned flare, tiles and tip (17111–17113) before their first frame. The firing pose protects him through tick 44. The plates then close over 40 vulnerable ticks.
- 17120 FLASHBACK spends learned shards and no stock. After the flash and 40 ticks of preparation, each learned shard adds a cut for 50 damage or 20 through guard. Each cut turns to the target, shows the shard name and dashes through. 17121 ends the move after one or two cuts. Three cuts is the limit.
- 17180 SKY BREAK (entry 10, →↓→H) spends one stock and burns held shards. Delta crouches, spins the lance, plants it and raises the tip. The stance catches a melee strike on ticks 0–59 and recovers for 32 ticks on a miss. A catch enters 17181, a 500-tick invulnerable hold. The thrust, launch, three passes, two crystal strikes and final dive deal 20 each on ticks 24, 70, 157, 207, 257, 300, 342 and 422.
- 17064 CROSS GUARD (entry 7, →↓←H) needs no stock or shards. He crouches, splits his lance and crosses the blades at his grip. `memory.parry` names the stance, its 24 active ticks and the immediate 45-damage answer (17065). Only the caught attacker takes the hit on tick 0. He thrusts with both halves, opens his arms and snaps the lance together. The afterimage holds the crossed pose during hit-stop. The contact spark drives both curved cuts, so their intersection follows the actual hit at either facing. FULL RECALL uses the same answer for melee strikes beyond RIPOSTE’s reach. When time expires during a knockdown, automatic PAYBACK waits for the opponent to rise.
- 17130 FULL RECALL: `recall-1` 20 ticks and `recall-2` 30 with no body box (invulnerable); the donor's super flash (`spawn` 374 and the
  two freezes), then `recall` start 1 at tick 49. 17140 PAYBACK deals 150 plus 50 per counter, up to 400. It opens with `payback-1` 40 ticks with no body box (the shards flash), `payback-2`
  the dash 18, `payback-4` the open pose 80 (0.8 s); 17141 the tail after a hit (`payback-3`, 25) and 17142 the skid after a guard (`payback-4`, 80);
  17143 the trail object (`trail-1` to `-3`, two loops, 6 frames of 3 ticks = 18: the dash's own ticks, 40 to 58, so it is gone as `payback-2` is, and not behind him as he skids to a stop in `payback-4`).

`spec.json` adds `swaps.white` (the recall's crystals) and `memory.recall` (`ticks` 500, `above` 165, `payback` 17140, `flash` 40, `bonus` 50,
`max` 5, `swap` white, `glow`), the contract of `art/shuwa/README.md`, "The game's spec". The scripts are written by a throwaway generator and
kept as data; the rule they use is `src/game/rules/memory.ts`.

### The crack, BLASTER and BLASTER VOLTEKKA (`moves.json` and `spec.json`, HPA-1010 part 2)

All authored (`docs/evidence.md`, "DELTA's crack at 30% life"). The `phase` block of `spec.json` (the contract is `art/shuwa/README.md`,
"The game's spec") names the crack, 17150, at 165 life, with the settings of BLASTER: `stocks` 3, the green `tint`, the `vents` swap,
`aura` 17155, `memory` five slots learned at the first landing, no `guard`, `walk` 350 and `armour`; `commands.new` entry 4 is
BLASTER VOLTEKKA (↓←↓→G).

- 17150 THE CRACK: `clutch-1` 20 ticks, `clutch-2` 80, `burst` 40. At tick 20 the ring object 17151 (`ring-1` to `-4`, 20 ticks each,
  follows him) and the clip `crack-tone`; at 100 the `phase` event (BLASTER begins), `burn`, the clip `burst`, the burst object 17152 (`burst-1` to `-3`,
  10 each) and a one-tick box (centred 110 above his feet, 183 half wide and 150 half high, so 300 high, in source px; no damage, no reaction) whose hit and guard handlers both enter 17153 for a
  target it meets (the burst pose, 40 ticks, with the `daze` event and the stars 17154, `daze-1` to `-4`): the event dazes each fighter
  the box landed on unguarded, which the match records for the handler, and nobody else (an object the box meets enters the handler
  too, and dazes no one). 17153 has the same `burst` drawing and his body; a guarding target meets the box as a guarded hit, and one
  in the air is skipped (kind 0x20), so for them the move plays out the same `burst` frame (40 ticks) and nobody is dazed.
- 17155 the aura (`aura-1` to `-4`, 6 ticks each, loops, behind his feet).
- 17160 BLASTER VOLTEKKA: `bv-1` 40 ticks and `bv-2` 80 rising (no body: he cannot be hit), then ten 13-tick frames (`bv-3`, `bv-4`),
  each with three hits of 10 (two boxes, one each side of him, 281 half wide, from 97 source px out to 659: his feet are the safe place), the
  rays object 17161 (`rays-1`, `rays-2`, 5 ticks each, loops) at tick 170 and a jump at 299 to 17162, the landing (`bv-1` 10 ticks and
  `bv-5` 80 with his body: open for 0.8 s). The move opens with a `veto` outside BLASTER (the variable 38) and the stock test (fewer than
  three stocks: the donor's 251, as the cast's supers).
  With the 50-tick super flash, 17161 appears at tick 170. The renderer sweeps the rays from each pose’s chest crystal to the screen edges, leaving the gap under him clear. Each hit briefly lights a line to its contact point.
- Drawings: `art/delta/game/drawings/` gained the drawings of these moves and the effects (the `check/` and `prompts/` of the earlier
  steps made them); `game_art.py` places them (`anchors.json`: `burst`, `bv-*` and `clutch-*` have a `crystal` point for the armour's
  flash).

### ECHO (`moves.json` and `spec.json`, HPA-1010 part 3)

No drawing: the afterimage is his own drawings in a flat green, the `echo.tint` of `spec.json` (an op 0x23 colour: red -10, green -4,
blue -12, which turns white to a sage and red to a dark olive and keeps every line, as the mock's camouflage green does). The contract
of the `echo` block and of the `echo` event is `art/shuwa/README.md`, "The game's spec"; the rule is `src/game/rules/echo.ts`, and
`docs/evidence.md`, "ECHO (HPA-1010, part 3)", has the numbers and the readings. A new move he may repeat is a new entry in `echo.moves`.

- 17170 ECHO (`commands.new` entry 5, ↓←↓←G, `levels` 41, a super of the cast): one 4-tick frame (`volt-1`, his body) with the usual
  moves of a super at tick 0: two `veto`s (a FULL RECALL running or paying, selector 100; or the echo variable 103 below 1, which is 0
  with nothing recorded, with the window past, with an afterimage on the stage or off the screen in CRASH INTRUDE), the stock test (a
  `stock` with `refuse`: with none the command is refused as a `veto` refuses, and the cast's NO SUPER, 251, is not entered), `burn` (which plays `shards-burn`, `memory.burn`, only as he holds shards to burn: silent with none), `window`, the in-a-super `variable 2`, then the `echo` event, sound 22 (the cast's flash, kept) and the flag cleared at tick 3.
  A refused command is a `veto`'s: the presses are used up and nothing changes.
- The five moves' scripts (17010 to 17015, 17020 to 17025, 17030 to 17032) opened with a `window` that cleared the cancel window; it
  is now `{mode 2, type 1, action 17170}`, so ECHO (and nothing else) may be entered at any time during them. The Lance and Split chains'
  first two steps (178, 180, 186, 188) already take a level-41 super after a blow, which is ECHO's "during" for them; the third steps
  (181, 189) cleared theirs, and now open the same ECHO-only `mode 2` window (their boxes have kind 0, so a `mode 1` window, which waits for
  contact, would never open). ECHO uses its recording up as it makes the afterimage, and a command of his with a button in it that is none of
  the five ends it (`echoLose`).
- `spec.json` `echo`: `window` 100, `damage` 70, the `tint`, and four `moves`: the Lance and Split chains as one group (`starts` 178 and
  186; a chain mixes them: LOW CUT into OTHER TIP, and the kick's steps follow the press), LUNGE, PASS and CRASH INTRUDE, each with its
  `steps` and `variants` (the hit and guard branches, 179/187, 17011, 17013, 17015 ...). CRASH INTRUDE's `ready` says when it is back
  on the screen (tick 111 of 17030, 87 of 17031, 51 of 17032: its landing frames).

### His effects (`moves.json`, playtest of 22 Dec)

The effects of `fx/` that his moves draw, each an `own` object with no box: the slashes 17070 (whole lance), 17071 (the same,
behind him), 17072 (the halves crossed) and 17073 (one half), the join's spark 17074, the streaks 17075 and 17076 (behind him),
CRASH INTRUDE's trails 17053 and 17054, its speed lines 17055 and its landing 17056 and ECHO's ring 17171.
A slash is placed (`flags` 5, or 4 to draw it behind him) on the strike's first tick, not made to follow him (37, 36): one that
follows waits out the hit pause and shows late. VOLTEKKA, ECHO and SKY BREAK spawn RYUKO’s flash 371 behind both fighters on the stock payment. The stage fades back with the flash, so even ECHO’s four-tick pose shows the full effect without stopping play. FLASHBACK and BLASTER VOLTEKKA open with the cast's super flash,
50 ticks, so every tick of theirs after the first is 50 later than the times in `docs/evidence.md`, "DELTA's supers".

### The shards on the HUD (HPA-1009 part 3)

No art: the row of shards under his name is drawn by the game (`src/game/hud.ts`, `shardTexture`), one shard for each of the `memory.slots`
in his spec (three), and `docs/evidence.md`, "DELTA's shards on the HUD", has its numbers and readings. A new `slots` is a new row length,
up to five. A move's name is its entry's name in capitals, cut to seven letters, and `hud.ts` squeezes a wider one (a Japanese name) to fit.

### Select and HUD art

His own, drawn for him (HPA-1006): `ui/README.md` has the pieces, how each was made and his eight colour schemes. They replaced
HPA-1008's stand-ins (cut from his idle drawing) in place: the spec names the same files.

### Seat, home stage, colours, CPU and guide (HPA-1011, `spec.json`)

- **Seat 44 and the home stage.** `seat: 44` and `game.modes: ["single"]` were set in HPA-1008: he opens in VS single (as the 1P or the 2P) and free practice, and was locked in story, TEAM VS and B.R. (story and B.R. opened on 25 Dec 2026, when `modes` gained `story`). `game.stage: "spacenight"` (a new optional key of the game block, `art/shuwa/README.md`, "The game's spec") is the stage a non-story select-screen pick of him opens the match on (and its restarts); a story selection and TEAM VS bypass it, and the Menu's own stage choice is left as it was and plays again for the next pair (with Street Night chosen, his match plays Space Night, the next pair with no home stage Street Night); the exporter checks it against the stages it exported.
- **Colours.** The eight schemes reach his drawings, portrait and the LANCE WALL disc. The crystals' tell and BLASTER's lit vents (`swaps.dark`, `white`, `vents`) are made from the colours a drawing shows after its scheme, and `src/game/deltaColours.test.ts` checks, over all eight, that every swap key comes through every scheme as it is and that no scheme paints a key or a swap's own colour onto a drawing.
- **CPU.** Two tables in `spec.json`. `cpu` follows RYUKO's rows for the commands he keeps and is the calm table: ordinary steps or LANCE WALL’s walk-in from 150 source pixels, the lance and split chains, LUNGE · SPLIT · JOIN, PASS · BACK · ROUND, PRY to 100, CRASH INTRUDE from 200, VOLTEKKA from 225, FULL RECALL, and ECHO after LUNGE or PASS. Both tables can play REAP, CROSS GUARD and SKY BREAK and require a learned shard for FLASHBACK. Every CRASH INTRUDE row writes CRASH INTRUDE's own command (15) three more times after its first step, 40 ticks and up to 50 more each: a CPU's command step is written into its input history afresh every tick, so the H its motion ends in is a fresh press on every tick it lasts and opens pass 2 (the H window of ticks 91 to 110 of the leap) and then the dive (ticks 67 to 86 of pass 2); a row of CRASH INTRUDE alone reached them only when the next row's presses happened to fall in the windows (4 of 169 calm starts in 72 matches reached pass 2, none the dive). The steps are not H (command 20), his kick's too: the CPU rolls a row while he is busy, the first step is then dropped, and H steps played the split chain once he was free (181 of 226 rows that never leapt in the 72 matches); command 15 leaps instead. `phase.cpu` is BLASTER's, whole: a walk-in that always rolls, the chains and skills, PRY, VAULT against a jumper, CRASH INTRUDE often from 200 (all three passes), BLASTER VOLTEKKA, FLASHBACK (5 in 100: it is the last row, so it overrides every other when it rolls, and it rolls only with a learned shard) and ECHO after LUNGE, PASS and CRASH INTRUDE (50 ticks after the last press, as the dive lands). A CPU's forward is toward its opponent and the guard never turns, so a walk-in's step that holds back (she jumped over him) holds no guard (`rules/guardwalk.ts` `guardKeyHeld`): the wall drops and the table raises it again, facing her. `cpuStocks` (`{"1": 1, "3": 3, "4": 3, "5": 1, "10": 1}`) gates every row that presses a super on the stocks it pays. `docs/evidence.md`, "DELTA's seat, home stage, colours, CPU and guide", has the odds, the measure and the readings.
- **B.R.** The extra pre-Blaster PASS roll is limited to fights outside B.R. The B.R. rows in both tables let him leap at close range and spin with ROUND when another enemy is present. In BLASTER he spends three stocks on BLASTER VOLTEKKA at the next grounded decision against multiple enemies.
- **Guide.** `src/instructions/moves.ts`, the `delta` entry.

### His sounds (HPA-1011, `spec.json` and `sound/`)

The 33 clips (`game/sound/`: 16 effects and 17 voice clips; `sound/README.md` has the prompts, "Where each clip plays" and "Where each voice clip plays") are wired by the spec alone: `cues` put a clip at a tick of a script, in place of the cast's stand-in sound where one played there, and `memory.chime`, `memory.clang`, `memory.cut` and `memory.burn` name the clips of the memory rule (the first two were the sound numbers 45 and 30). The exporter numbers every clip that `sounds` does not map from 20000 and puts each in his pack, `fighter-delta.bin`. `src/game/deltaSounds.test.ts` drives a duel and reads what plays at which tick; `src/exporter.test.ts` pins the pack and the memory clips.

- **LANCE WALL's loop.** 17041 and 17042 had a loop of three 4-tick frames, so a sound at its start would have restarted every 0.12 s. They now hold the loop's frames five times (16 frames, 64 ticks, `loop` 1), so the loop is the 60 ticks of one turn of `lance-spin.wav` and its cue at tick 4 plays once for each turn.
- **The cut.** A learned shot or any object cut by the lance plays `shot-cut` (`memory.cut`, new in the memory rule), no longer the catch's clang; a catch and a move turned aside still play `catch-clang`.
- **The burn.** `shards-burn` is `memory.burn`, which the rule plays as the shards he holds start to burn (`memoryBurn`, whichever way it is reached: a `burn` event, the one a move owes until it ends, PAYBACK's end), once, and with no shard held, or shards that burn already, none. It was five cues at the `burn` events, which played with no shard held and stayed silent for a FLASHBACK hit in its wind-up and for PAYBACK.
- **The lance's volume.** His lance clips were 2.4 to 5 dB louder than the RYUKO swishes they replace; the spec's `volumes` (`{clip: 0 to 1}`, the exporter's `soundVolumes`, applied by `scene.ts`) sets `lance-thrust`, `lance-slam`, `lance-split`, `join`, `lance-spin` and `fly-by` to their level, the WAVs untouched (`sound/README.md`, "Timing and mix", has the numbers).
- **His voice.** DELTA says “忘れない。” on the VS portrait and in the normal CPU entrance. His flinch, heavy hit and knockdown use separate recordings. The donor’s name call stays silent. ECHO repeats the lance sounds alone. See `sound/README.md` for the cue table and levels.
- **Kept from the cast.** The swishes of the moves he keeps (HIGH CUT, LOW SWEEP, SCISSOR, VAULT, PRY, the shared Counter Hit), the super flash (sound 22) at the start of his supers, and the hit sounds of the cast.

### Limitations

His voice and effects are his own ("His sounds" above); TEAM VS is a later ticket (story mode and B.R. came on 25 Dec 2026, with the fifth boss). His skills, supers (VOLTEKKA, FLASHBACK, FULL RECALL with the burn and PAYBACK), the crack, BLASTER, BLASTER VOLTEKKA and ECHO are in, and so are his CPU, his seat, his home stage and his guide page (HPA-1011, above).
