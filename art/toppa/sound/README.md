# TOPPA's voice and sounds

Her own voice and sound effects (HPA-1264): 24 one-shot clips made with ElevenLabs. Every clip was generated from the
prompts below, so nothing is cut from the game or from any show (she nods to Gurren Lagann, but no clip imitates or
reuses its audio). The WAVs live in `../game/sound/`, beside where her exported art will sit, like SHUWA's; this folder
only holds the README.

They are wired in (HPA-1269): `../game/spec.json` `sounds` maps one of CHUNG's sound numbers to a clip, `cues` adds or
retargets a clip at a tick of one script. "Where each clip plays" below lists them. Her "Used for" columns here are the
ticket's plan; that section is what the game does. CHUNG's own effects (swishes, impacts, dust) still play beside her
clips, but never his voice.

Each clip is 22050 Hz, mono, 16-bit PCM, like the game's own sounds, with a peak at or under -1 dBFS and an RMS of about
-14 to -17 dBFS, the same as SHUWA's (RYUKO's 46 sounds have a median RMS of -13.4 dBFS), so she is no louder than the
cast.

## The voice

One voice for every shout and grunt: **`lonyB7dt6JIGe1TbHCor`** ("TOPPA (SCWU fighter)"). It was made with ElevenLabs
voice design (`eleven_ttv_v3`) from this description, then saved:

> Young adult woman in her early twenties, anime-style Japanese voice. Bright, hot-blooded and loud: an energetic
> tunnel-crew apprentice who never stands still and shouts everything. Punchy, high-energy battle cries, youthful, clear
> and tomboyish.

The previews read her lines from the ticket in Japanese (はっ！ せいっ！ どりゃああああっ！ 突破ーーっ！！ 爆破ーーっ！！
ギガドリル…………ブレイクーーーーッ！！ スパイラル・オン！！ うぐっ！！ うわあああああああっ！ 突破完了！ 突破ーーーーっ！！).
Two of the three previews went to the owner, who picked **A, lower and tomboyish** over B, higher and brighter, on
4 Dec 2026. The first description asked for a girl in her late teens and was blocked by ElevenLabs' safety filter, so it
describes an adult.

Each line is spoken by model `eleven_v4` (language `ja`), whose audio tags set how it is said; two takes per prompt, one
kept. SHUWA's rule holds: no whisper or soft tags, game voice is exaggerated even for a loss, so every line is
`[shouting]`, most with an intensity tag.

| Clip                   | Used for                                              | Line                                             | Prompt                                                   | Length | RMS / peak (dBFS) |
| ---------------------- | ----------------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------- | ------ | ----------------- |
| `voice-light.wav`      | Light attack shout (chains, Hit Up)                   | はっ "Hah!"                                      | `[shouting] はっ！`                                      | 0.63 s | -14.0 / -1.9      |
| `voice-medium.wav`     | Medium attack shout (chains, Hit Up)                  | せいっ "Sei!"                                    | `[shouting] せいっ！`                                    | 0.70 s | -14.0 / -1.8      |
| `voice-heavy.wav`      | Heavy attack shout (chains, Hit Up)                   | どりゃあああっ "Doryaaa!"                        | `[shouting] [intense] どりゃあああっ！`                  | 1.58 s | -13.5 / -1.7      |
| `voice-toppa.wav`      | Last step of DIG · DIG · TOPPA!, last pop of MOLE RUN | 突破 "Toppa!", her breakthrough yell             | `[shouting] [excited] 突破ーっ！`                        | 1.23 s | -14.0 / -2.8      |
| `voice-bakuha.wav`     | BLAST, FIRE IN THE HOLE                               | 爆破 "Bakuha!" (blast)                           | `[shouting] [intense] 爆破ーっ！`                        | 1.18 s | -14.0 / -2.9      |
| `voice-giga-drill.wav` | GIGA DRILL                                            | ギガドリル…ブレイク "Giga doriru… bureiku!"      | `[shouting] [dramatically] ギガドリル……ブレイクーーッ！` | 2.71 s | -13.5 / -1.5      |
| `voice-spiral-on.wav`  | SPIRAL ON                                             | スパイラル・オン "Supairaru on!"                 | `[shouting] [intense] スパイラル・オン！`                | 1.38 s | -14.0 / -1.2      |
| `voice-hit.wav`        | Taking a hit, knocked down                            | うぐっ "Ugh!"                                    | `[shouting] [pained] うぐっ！`                           | 0.63 s | -15.0 / -1.0      |
| `voice-ko.wav`         | KO                                                    | うわあああ "Uwaaah!"                             | `[shouting] [dramatically] うわあああああっ！`           | 1.88 s | -14.5 / -4.3      |
| `voice-win.wav`        | Winning a round                                       | 突破完了 "Toppa kanryō!" (breakthrough complete) | `[shouting] [excited] 突破完了！`                        | 1.32 s | -14.0 / -1.1      |

The ticket names only the use of the three attack shouts, the hit grunt and the KO cry, so those words are mine; the
other lines are the ticket's own. Two
takes were cut, the only edits besides the conversion below:

- `voice-medium`: after the shout the model added a second short burst behind a brief drop to digital silence at
  0.76 s. The clip ends at that silence.
- `voice-hit`: the model voiced the `[pained]` tag as a separate groan, then about 0.17 s of digital silence, then the
  line. Only the line is kept.

The short silences inside 突破 and 突破完了 (the っ, about 0.13 s), before スパイラル's パ (about 0.09 s), and the dramatic
pause in ギガドリル…ブレイク (the ellipsis, about 0.4 s) are part of the line and stay. The Japanese has not been checked by a
native speaker.

## The effects

Made with `eleven_text_to_sound_v3`, `loop` off, `prompt_influence` 0.5 unless the list below says otherwise (the length
asked is in the prompt column), two takes per prompt, one kept. Lengths are after the silence is trimmed, so some run a
little short of what was asked. The ticket gives the three drills one use together (drill jabs, DRILL, the three sizes
of GIGA DRILL); the split in their rows is a suggestion for the wiring ticket.

| Clip               | Used for                                                    | Prompt (length asked)                                                                                                                     | Length | RMS / peak (dBFS) |
| ------------------ | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| `drill-hand.wav`   | Drill whirr, high: drill jabs, the smallest GIGA DRILL      | Small cordless hand drill whirring at a high pitch, a short fast burst of a spinning metal bit with a quick spin-up and spin-down (0.8 s) | 0.80 s | -15.0 / -2.1      |
| `drill-big.wav`    | Drill whirr, mid: DRILL, the middle GIGA DRILL              | Heavy power drill whirring at a mid pitch, a strong grinding motor spin with a metallic rattle (1.2 s)                                    | 1.15 s | -15.0 / -1.0      |
| `drill-giant.wav`  | Drill whirr, low: the biggest GIGA DRILL (GIGA DRILL BREAK) | Giant mining drill roaring at a low pitch, a huge rotating steel drill with deep mechanical grinding and a heavy rumble (2 s)             | 1.40 s | -14.5 / -1.4      |
| `bore.wav`         | BORE, the last step of DIG · DIG · TOPPA!                   | Drill boring fast into the ground, a quick grinding crunch of a spinning bit tearing into dirt and rock (0.6 s)                           | 0.60 s | -14.5 / -1.0      |
| `mole-dive.wav`    | MOLE RUN going down                                         | See below (0.8 s)                                                                                                                         | 0.69 s | -15.0 / -1.0      |
| `mole-burst.wav`   | MOLE RUN coming up                                          | Bursting up out of the ground, a sharp crack of a stone floor breaking open with a spray of dirt and pebbles (0.8 s)                      | 0.80 s | -15.0 / -1.0      |
| `wrench-clank.wav` | Wrench attacks, PACK                                        | Heavy steel wrench striking, a single bright metallic clank with a short ring (0.5 s)                                                     | 0.48 s | -15.0 / -1.0      |
| `hardhat-bonk.wav` | HARD HAT, the headbutt in DIG · DIG · TOPPA!                | See below (0.7 s)                                                                                                                         | 0.19 s | -15.0 / -1.0      |
| `screw-in.wav`     | SCREW-IN, an opponent planted in the floor                  | See below (1 s)                                                                                                                           | 0.84 s | -15.0 / -1.0      |
| `fuse-hiss.wav`    | FIRE IN THE HOLE, before the blast                          | Dynamite fuse burning, a steady crackling hiss with tiny popping sparks (1 s)                                                             | 1.00 s | -17.0 / -1.0      |
| `blast-small.wav`  | BLAST                                                       | Small dynamite blast, a short punchy explosion pop with a crackle of debris (0.8 s)                                                       | 0.62 s | -14.0 / -1.0      |
| `blast-big.wav`    | FIRE IN THE HOLE's columns, GIGA DRILL BREAK                | Big underground explosion, a deep booming blast followed by dirt and rocks raining down (2 s)                                             | 2.00 s | -14.0 / -1.0      |
| `spiral-on.wav`    | SPIRAL ON                                                   | Power-up surge, a rising swirling energy whoosh that builds into a bright powerful burst (1.5 s)                                          | 1.43 s | -15.0 / -1.0      |
| `drill-glance.wav` | DRILL when it is blocked                                    | Spinning drill bit glancing off steel armour, a sharp metallic scrape and skid with a high grinding screech (0.6 s)                       | 0.49 s | -15.0 / -1.0      |

Three prompts had to be redone, because the first takes did not do what the name says (checked by level, envelope and
spectrogram):

- `hardhat-bonk`: two rounds came out almost silent (about -55 to -62 dBFS RMS, no clear hit): "Hard plastic hard hat
  headbutt, a single hollow cartoon bonk" and "Single hollow plastic knock, a hard plastic helmet hitting something
  solid, one short dull bonk, close-mic" (`prompt_influence` 0.6). The third round tried two prompts at
  `prompt_influence` 0.4, both usable; the kept take, a single short knock, is from "Single loud hollow knock, like
  knocking hard on a coconut shell, short dull impact with a brief ring". The other was "Loud hollow thunk of a hard
  plastic construction helmet knocked hard against something, a single punchy impact".
- `screw-in`: the first takes, from "Screwing something heavy down into the ground, a quick twisting grind of dirt that
  ends in a deep heavy thud", sat at about -39 to -45 dBFS RMS with no clear thud. The kept take is from "Loud twisting
  grind into packed dirt, a short rough screwing crunch followed by a deep heavy thud as something is driven into the
  ground, close-mic" (`prompt_influence` 0.6): grinding, then the thud at about 0.55 s.
- `mole-dive`: the first takes, from "Quick dive down into a hole in the ground, a fast downward whoosh ending in a soft
  muffled dirt thump", were only a thump. The kept take is from "Fast downward whoosh into the ground, a quick swish of
  air that ends in a muffled thump and trickling dirt" (`prompt_influence` 0.6).

Notes on the others:

- **The three drills are not a clean high, mid, low ladder.** The giant drill is clearly low (65% of its energy under
  500 Hz, strongest line about 220 Hz). The hand and big drills both sit high (about 1% under 500 Hz, strongest lines
  near 3 kHz); the hand drill adds a line at about 1.1 kHz, the big drill a denser rattle. Listen to those two side by
  side before wiring; if they sound too alike, the big drill is the one to redo.
- `drill-hand` stops mid-whirr at the end of the take, so it fades out over 60 ms instead of 25 ms.
- `fuse-hiss` came out quiet (about -46 dBFS RMS) but steady, so the gain raises it about 29 dB and it fades out over 40
  ms. It sits at -17 dBFS so the hiss stays under the blast that follows.

## Where each clip plays

`sounds` swaps one of CHUNG's sounds for a clip everywhere that sound is cued (the first table). A `cues` entry puts a
clip at one tick of one script, keeping or replacing what was there (the second). Her own scripts (16000 and up) have
no sound of CHUNG's to swap, so they only use cues. The export publishes the first as `sounds/toppa-<number>.wav`. A cue of
a clip `sounds` already maps plays that number (the first it lists: `voice-light` 9, `voice-heavy` 19, `voice-hit` 24, `voice-toppa` 4), so
no clip is packed twice for a cue; the other 17 cues' clips are published as `sounds/toppa-20000.wav` to `-20016.wav`,
in the order they first appear in `cues`.

| Clip           | CHUNG's sound (`sounds`) | Plays on                                                                                                                  |
| -------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `voice-light`  | 9, 20                    | Her intro's shout (9), HARD HAT (20)                                                                                      |
| `voice-medium` | 28                       | WRENCH BACKHAND, TOE STOMP, BOOT BOUNCE                                                                                   |
| `voice-heavy`  | 19, 21                   | SCREW-IN's throw (19), TOP SPIN (21)                                                                                      |
| `voice-toppa`  | 4                        | Her entrance in TEAM VS ("Coming now!", not open to her yet)                                                              |
| `voice-hit`    | 24, 25, 26               | His heavy hit reactions, every launch (his launch up included), the fire launch (24) and the refused super (NO SUPER, 26) |
| `voice-ko`     | 27                       | KO                                                                                                                        |
| `voice-win`    | 7                        | Her win                                                                                                                   |

| Clip               | Cue (script, tick)                                    | Plays on                                                          |
| ------------------ | ----------------------------------------------------- | ----------------------------------------------------------------- |
| `voice-light`      | 181: 1, 192: 7, 204: 15, 206: 11, 208-210: 16         | WRENCH TAP, SHIN KICK, ANKLE DRILL, SLIDE TACKLE, WRENCH OVERHEAD |
| `voice-heavy`      | 185: 13                                               | HAND DRILL JAB                                                    |
| `voice-hit`        | `clip:hit`, `clip:airHit`, `clip:jumpHit`: frame 0    | Her light hit reactions, which CHUNG leaves silent (plays 24)     |
| `wrench-clank`     | 181: 6, 183: 16, 208-210: 18, 16033: 10               | WRENCH TAP, WRENCH BACKHAND, WRENCH OVERHEAD, PACK                |
| `drill-hand`       | 185: 13, 204: 15, 16050: 10, 16106: 0                 | HAND DRILL JAB, ANKLE DRILL, DIG, GIGA DRILL (one stock)          |
| `hardhat-bonk`     | 215: 15, 16052: 12                                    | HARD HAT, DIG's headbutt                                          |
| `screw-in`         | 222: 0                                                | SCREW-IN (the plant)                                              |
| `mole-dive`        | 16020: 0                                              | MOLE RUN going down                                               |
| `mole-burst`       | 16020: 40, 16023: 30, 16025: 30, 16134: 30, 16136: 30 | MOLE RUN coming up, each pop (with and without SPIRAL ON)         |
| `voice-toppa`      | 16025: 0, 16060: 0                                    | The last pop of MOLE RUN, TOPPA!                                  |
| `bore`             | 16001: 12, 16130: 6, 16060: 14                        | BORE (with and without SPIRAL ON), TOPPA!                         |
| `drill-big`        | 16030: 0, 16107: 0                                    | DRILL, GIGA DRILL (two stocks)                                    |
| `drill-glance`     | 16032: 0                                              | A blocked DRILL, after `drill-big`                                |
| `voice-bakuha`     | 16040: 0, 16110: 0, 16120: 0                          | BLAST, FIRE IN THE HOLE (with and without a hole)                 |
| `blast-small`      | 16072: 0, 16073: 0, 16132: 0, 16122: 0                | BLAST (plain, packed, with SPIRAL ON), the lobbed stick           |
| `fuse-hiss`        | 16110: 0                                              | FIRE IN THE HOLE with a hole                                      |
| `blast-big`        | 16114: 4, 16108: 78                                   | FIRE IN THE HOLE's columns, the last blow of GIGA DRILL BREAK     |
| `voice-giga-drill` | 16100: 0, 16102: 0, 16103: 0                          | GIGA DRILL, at its start                                          |
| `drill-giant`      | 16108: 0                                              | GIGA DRILL BREAK (three stocks)                                   |
| `spiral-on`        | 16150: 0, 16152: 0                                    | SPIRAL ON                                                         |
| `voice-spiral-on`  | 16150: 0, 16152: 0                                    | SPIRAL ON                                                         |

All 24 clips are used. She never plays CHUNG's male voice: 18 of his sounds are voice (3, 4, 7, 8, 9, 11, 15, 17,
19 to 28), and every one she can reach is swapped for a clip above: 4, 7, 9, 19, 20, 21 and 24 to 28. The others (3, 8,
11, 15, 17, 22 and 23) only belong to moves she lacks. The two the round's opening cues are CHUNG's "Haa" (9, at tick 50
of the intro scripts 33, VS single's, and 32, the Menu's Vs. CPU's) and his "Coming now!" (4, script 34, TEAM VS's), so
they take her "Hah!" (`voice-light`, the same shout) and her "Toppa!" (`voice-toppa`, a breakthrough for an entrance).
`toppa.test.ts` walks every script she can reach, her opening and reactions' twins among them, and fails if one cues a
CHUNG voice she has no clip for; it also plays a round of VS single and of the Menu's Vs. CPU from tick 0 and fails if
her intro or anything after plays a file of CHUNG's voice.

What she keeps of CHUNG's: the swishes of her attacks (30, 32, 33, 38), his impact sound (41), the dust and landing
sounds of her jumps, dashes and knockdowns (40, 42 to 45), the thump of a grab (36), a crumble in SCREW-IN (51), COUNTER
HIT's sparkle (14) and one more sound of a reaction (6). A clip of hers replaces one of these only where it plays
exactly that role.

### Doubtful

- **No clip for some moves.** The jumps, dashes and COUNTER HIT, the boot tap of a MOLE RUN with no hole to go to, the
  hat wedged in the rim after a blocked MOLE RUN pop and the drill stuck in the floor after a blocked TOPPA! have no
  clip of hers, only CHUNG's effects beside them, and no voice. The ticket names no clip for them.
- **Each move has one whirr.** DRILL plays `drill-big`, the hand jabs `drill-hand`, GIGA DRILL one of the three by its
  size. The ticket gave the three drills one use together, so the split by sound is a suggestion; `drill-hand` and
  `drill-big` are the pair that sound alike.
- **`voice-heavy` on SCREW-IN and TOP SPIN.** CHUNG's 19 is the shout of his Chuck throw and his 21 that of his third
  kick; both are shouts of effort, so they take her heavy cry ("Doryaa!"). The grind in `screw-in` has its thud at about 0.55 s,
  so it lands about 15 ticks after the plant, since a cue cannot start before the throw's first tick.
- **GIGA DRILL's shout on every size.** `voice-giga-drill` ("Giga doriru… bureiku!") plays on the one-, two- and
  three-stock drills, but the design names only the three-stock GIGA DRILL BREAK, so whether the smaller sizes keep
  it is the owner's call after listening.
- **Voices at the first tick of a super.** `voice-giga-drill`, `voice-bakuha` and `voice-spiral-on` start with the move,
  not with the pause of its flash.
- **`fuse-hiss` only with a hole.** The lobbed stick has no fuse of its own, so it plays `voice-bakuha` and
  `blast-small` only.
- **Listen to them in the game.** No clip was heard in play before it was wired.

## How a take becomes a clip

Every ElevenLabs take (an mp3) was converted the way SHUWA's were (`../../shuwa/sound/README.md`), with a short numpy and
ffmpeg script that is not committed:

1. Decode to mono at 22050 Hz.
2. Trim to the first and last sample above -48 dBFS, keeping 4 ms before and 25 ms after.
3. Fade in over 3 ms and out over 25 ms (60 ms for `drill-hand`, 40 ms for `fuse-hiss`).
4. Gain to the target RMS in the tables (-13.5 to -17 dBFS).
5. A soft knee above 40% of full scale (`0.4 + 0.6 * tanh((|x| - 0.4) / 0.6)`), then scale so the peak is at most
   -1 dBFS. The gain in step 4 is solved so the RMS after the knee and the ceiling lands on the target.
6. Write 16-bit PCM.

## Choosing the takes

Nobody listened to these clips: the picks were made by measurement (level, envelope, spectrogram and pitch; for the
voice, the louder and steadier take). **Listen to all of them in the game.** Everything was generated in two ElevenLabs
flows, effects `fWKkNU2T1mz71zjHRY8W` and voice `VT8qJwCQzsV7wWHe982J`, where the other takes are still on the
canvas.

## Assets fingerprint

`art/toppa/game` is in the exporter fingerprint, as every `art/*/game` folder is (`art/README.md`), so a change here
makes CI export and upload a new bundle. The exporter builds her only once `art/toppa/game/spec.json` exists (HPA-1265).
