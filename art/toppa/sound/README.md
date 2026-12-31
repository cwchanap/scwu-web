# TOPPA's voice and sounds

Her voice uses ElevenLabs recordings, including eight HEAVEN PIERCER calls. Every clip was generated from the
prompts below, so nothing is cut from the game or from any show (she nods to Gurren Lagann, but no clip imitates or
reuses its audio). The WAVs live in `../game/sound/`, beside where her exported art will sit, like SHUWA's; this folder
only holds the README.

The fighter spec maps all 43 clips to her actions. Her landing, counters, hit reactions and KO use the corresponding
sound numbers. Move-specific cues cover attacks, tools, supers and the victory line. Files prefixed `voice-` get
a separate playback level from effects. The scene plays one line at a time per fighter.

All game clips are mono 16-bit PCM at 22,050 Hz with peaks below −1 dBFS. Most hit and launch clips play at 80% volume. Rapid flinches use the priority channel at full volume. The game boosts quieter syllables in move calls, dialogue and KOs and lowers competing sounds while they play.

## Repeated hits

The alternate `voice-flinch-alt.wav` uses TOPPA in ElevenLabs `eleven_v4`. The prompt was `[high startled squeak of pain] ひゃっ！` (generation `uvGB8MWJcX1S8WKtlE8P`). The 0.441 s edit keeps the first yelp.

Sound supplied the hollow helmet tap and the landing impact. The helmet taps after a light hit and on the last heavy display. Her existing wrench clank accents the twist six moving ticks into a heavy hit. Two staggered copies layered over the new impact make the landing clatter.

Light contacts alternate the two takes while the mixer lets a playing flinch finish. A rapid sequence starts fresh and plays the first take on hit 1, the alternate on hit 7 and the first again on hit 13. The launch and KO keep their own calls.

## HEAVEN PIERCER

Eight performances from the same **TOPPA** voice (`lonyB7dt6JIGe1TbHCor`) use ElevenLabs `eleven_v4` in flow `u3492ovKdjfMWxS94yfz`.
The editor trimmed pauses and held vowels, crossfaded the joins, and adjusted tempo at the original pitch to fit the 100 Hz move clock.
The clips use short edge fades and soft limiting. Each plays on TOPPA's existing voice channel.

Both starts cue the cast after the stock check. The miss plays only if the attempt continues past the grab window.
A duel catch leads into the two halves of her challenge and the name shout. The on-stage lift uses a single shorter line instead.
Both versions cue the salute near the end of her pose after landing.

| File                       | Script and tick            | Prompt                                       | Generation             | Duration | RMS / peak (dBFS) |
| -------------------------- | -------------------------- | -------------------------------------------- | ---------------------- | -------- | ----------------- |
| `voice-piercer-cast.wav`   | 16200 and 16201 at 0       | `[excited] [rapidly] いっくよーっ！`         | `gLr1laXbTJohkKbeifaW` | 0.355 s  | -14.4 / -2.8      |
| `voice-piercer-catch.wav`  | 16202 at 24                | `[playful] [rapidly] 捕まえたっ！`           | `9M5as7uiuaSsKIXkLlso` | 0.436 s  | -14.4 / -2.3      |
| `voice-piercer-path.wav`   | 16202 at 71                | `[serious] [fast] 道がないなら……`            | `Cuxo4Mj7ApGqaVgvIdeu` | 0.608 s  | -14.2 / -2.8      |
| `voice-piercer-dig.wav`    | 16202 at 136               | `[determined] [shouting] あたしが掘るっ！`   | `FFJ5ojJbkCaQc13Qy73b` | 0.636 s  | -14.4 / -2.0      |
| `voice-piercer-shout.wav`  | 16202 at 203               | `[shouting] ヘブン・ピアサァァァーッ！！`    | `tYOVRGk8mek5HOyJyNTt` | 1.105 s  | -14.3 / -3.0      |
| `voice-piercer-salute.wav` | 16204 at 33                | `[cheerful] [playful] 工事完了っ！`          | `S3blAiaRhBOkOhstFv1r` | 0.849 s  | -14.3 / -3.2      |
| `voice-piercer-miss.wav`   | 16200 at 55 or 16201 at 43 | `[surprised] あれっ？！`                     | `tHCz3kwAHPd0RNH74OKa` | 0.499 s  | -14.4 / -2.6      |
| `voice-piercer-crowd.wav`  | 16203 at 20                | `[shouting] [fast] 天までぶち抜けぇーっ！！` | `bNnmrmVLyyEb795SD5bq` | 0.790 s  | -14.4 / -2.5      |

## Dedicated skill calls

These lines use the **TOPPA** voice and ElevenLabs `eleven_v4` in the same flow as the round dialogue. Each recording keeps the original speed and pitch. Only the outer pauses were trimmed, with short edge fades and levels matched to −14 dBFS RMS.

| Move             | File                 | Prompt                                     | Generation             | Duration | Peak (dBFS) |
| ---------------- | -------------------- | ------------------------------------------ | ---------------------- | -------- | ----------- |
| Drill Pack Blast | `voice-blast.wav`    | `[shouting] [playful] ぶっ飛べー！`        | `lBeUu8Ay2cAE52jtxYuN` | 1.339 s  | -2.0        |
| Mole Run         | `voice-mole-run.wav` | `[playful] [excited] 下からだよ！`         | `raQ9yemh7pRLeL3WwCVq` | 1.347 s  | -2.0        |
| Fire in the Hole | `voice-fire.wav`     | `[taunting] [shouting] 逃げても無駄だよ！` | `YvrSoOsi0hpeDDP44Yvd` | 1.707 s  | -2.0        |
| Screw In         | `voice-screw-in.wav` | `[playful] [shouting] 埋めちゃうぞ！`      | `lwKIw31xXJUYWsn0WrXh` | 1.291 s  | -2.3        |
| Bore             | `voice-bore.wav`     | `[excited] 掘るよー！`                     | `hacaLzCmNQ0UVzwO3V8v` | 0.86 s   | -2.6        |

## Round dialogue

The entrance cues replace the name call only in intro scripts. The dialogue uses the ElevenLabs model, flow and voice profile listed under Arcade reactions.
TOPPA warns her opponent to watch their step. The short pause was tightened and the tempo raised 9% at the original pitch to finish before SHUWA answers.

| File             | Prompt                                     | Generation             | Duration | RMS / peak (dBFS) |
| ---------------- | ------------------------------------------ | ---------------------- | -------- | ----------------- |
| `voice-join.wav` | `[playful] [excited] 足元、気をつけてね！` | `Dee9HM4I2Y6Ens7Tk5u0` | 1.520 s  | -14.0 / -2.0      |
| `voice-win.wav`  | `[shouting] [excited] 突破完了！`          | unrecorded             | 1.323 s  | -14.0 / -1.1      |

## Arcade reactions

The four reaction clips use separate ElevenLabs `eleven_v4` performances from flow `RRwccpgElvFjtnt0OgcJ`.
Voice profile **TOPPA** (`lonyB7dt6JIGe1TbHCor`). The clips retain their original pitch and speed.
The edits trim silence and breaths, apply short edge fades, match levels and limit peaks before export as 22,050 Hz mono 16-bit PCM.
The flinch keeps the first short yelp. The heavy hit shortens the silence between the two syllables.

| File                  | Prompt                           | Generation             | Duration | RMS / peak (dBFS) |
| --------------------- | -------------------------------- | ---------------------- | -------- | ----------------- |
| `voice-flinch.wav`    | `[sharp startled yelp] あだっ！` | `uLfLR1bUCqw46OK3Mx1e` | 0.274 s  | -12.5 / -1.6      |
| `voice-hit.wav`       | unrecorded                       | unrecorded             | 0.872 s  | -12.5 / -1.1      |
| `voice-knockdown.wav` | unrecorded                       | unrecorded             | 1.021 s  | -12.7 / -1.4      |
| `voice-ko.wav`        | unrecorded                       | unrecorded             | 1.555 s  | -13.5 / -2.3      |

Rows marked `unrecorded` measure the exported WAV; their prompt and generation ID were not preserved in the project notes.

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

| Clip                   | Used for                             | Line                                             | Prompt                                                   | Length | RMS / peak (dBFS) |
| ---------------------- | ------------------------------------ | ------------------------------------------------ | -------------------------------------------------------- | ------ | ----------------- |
| `voice-light.wav`      | Light attack shout (chains, Hit Up)  | はっ "Hah!"                                      | `[shouting] はっ！`                                      | 0.63 s | -14.0 / -1.9      |
| `voice-medium.wav`     | Medium attack shout (chains, Hit Up) | せいっ "Sei!"                                    | `[shouting] せいっ！`                                    | 0.70 s | -14.0 / -1.8      |
| `voice-heavy.wav`      | Heavy attack shout (chains, Hit Up)  | どりゃあああっ "Doryaaa!"                        | `[shouting] [intense] どりゃあああっ！`                  | 1.58 s | -13.5 / -1.7      |
| `voice-toppa.wav`      | Last step of DIG · DIG · TOPPA!      | 突破 "Toppa!", her breakthrough yell             | `[shouting] [excited] 突破ーっ！`                        | 1.23 s | -14.0 / -2.8      |
| `voice-bakuha.wav`     | DYNAMITE LOB                         | 爆破 "Bakuha!" (blast)                           | `[shouting] [intense] 爆破ーっ！`                        | 1.18 s | -14.0 / -2.9      |
| `voice-giga-drill.wav` | GIGA DRILL                           | ギガドリル…ブレイク "Giga doriru… bureiku!"      | `[shouting] [dramatically] ギガドリル……ブレイクーーッ！` | 2.71 s | -13.5 / -1.5      |
| `voice-spiral-on.wav`  | SPIRAL ON                            | スパイラル・オン "Supairaru on!"                 | `[shouting] [intense] スパイラル・オン！`                | 1.38 s | -14.0 / -1.2      |
| `voice-win.wav`        | Winning a round                      | 突破完了 "Toppa kanryō!" (breakthrough complete) | `[shouting] [excited] 突破完了！`                        | 1.32 s | -14.0 / -1.1      |

The medium attack shout ends in the silence before the second burst at 0.76 s.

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
a clip `sounds` already maps plays that number (the first it lists: `voice-light` 9, `voice-heavy` 19, `voice-hit` 24, `voice-toppa` 4, `voice-win` 7), so
no clip is packed twice for a cue. The other 35 clips run from `sounds/toppa-20000.wav` through `-20034.wav`.
The alternate flinch follows the clips in `cues`. The [HEAVEN PIERCER table](#heaven-piercer) lists its eight voice cues.

| Clip              | CHUNG's sound (`sounds`) | Plays on                                                     |
| ----------------- | ------------------------ | ------------------------------------------------------------ |
| `voice-light`     | 9, 20                    | Light attack shouts, HARD HAT (20)                           |
| `voice-medium`    | 28                       | WRENCH BACKHAND, TOE STOMP, BOOT BOUNCE                      |
| `voice-heavy`     | 19, 21                   | Hand drill jab (19), TOP SPIN (21)                           |
| `voice-toppa`     | 4                        | Her entrance in TEAM VS ("Coming now!", not open to her yet) |
| `voice-hit`       | 24, 26                   | Heavy hits, fire launch and refused super                    |
| `voice-knockdown` | 25                       | Launches and knockdowns                                      |
| `voice-ko`        | 27                       | KO                                                           |
| `voice-win`       | 7                        | Her win                                                      |

| Clip               | Cue (script tick or reaction frame)                   | Plays on                                                          |
| ------------------ | ----------------------------------------------------- | ----------------------------------------------------------------- |
| `voice-light`      | 181: 1, 192: 7, 204: 15, 206: 11, 208-210: 16         | WRENCH TAP, SHIN KICK, ANKLE DRILL, SLIDE TACKLE, WRENCH OVERHEAD |
| `voice-heavy`      | 185: 13                                               | HAND DRILL JAB                                                    |
| `voice-flinch`     | First light and rapid frames, replacing 26 on pose 88 | Odd light contacts and rapid hits 1 and 13                        |
| `voice-flinch-alt` | `hitImpact.flinches[1]`                               | Even light contacts and rapid hit 7                               |
| `helmet-tok`       | Frame 1 of `hit`, frame 4 of `hitHeavy` and `79+15`   | Helmet tap on light and heavy hits                                |
| `wrench-drop`      | Frame 0 of `down` and `knockdown`                     | Wrench landing on KO or knockdown                                 |
| `voice-hit`        | Frame 0 of poses `79+15` and `80+16`                  | Heavy reaction poses                                              |
| `voice-join`       | 32, 33                                                | Entrance                                                          |
| `voice-screw-in`   | 222: 0                                                | SCREW-IN                                                          |
| `voice-bore`       | 16001 and 16130: 0                                    | BORE                                                              |
| `voice-mole-run`   | 16025: 24                                             | Final MOLE RUN pop                                                |
| `voice-blast`      | 16040: 0                                              | DRILL · PACK · BLAST                                              |
| `voice-fire`       | 16110: 0                                              | FIRE IN THE HOLE with a hole                                      |
| `wrench-clank`     | 181: 6, 183: 16, 208-210: 18, 16033: 10               | WRENCH TAP, WRENCH BACKHAND, WRENCH OVERHEAD, PACK                |
| `wrench-clank`     | Frame 2 of clip `hitHeavy` and pose `79+15`           | Wrench twist on a heavy hit                                       |
| `drill-hand`       | 185: 13, 204: 15, 16050: 10, 16106: 0                 | HAND DRILL JAB, ANKLE DRILL, DIG, GIGA DRILL (one stock)          |
| `hardhat-bonk`     | 215: 15, 16052: 12                                    | HARD HAT, DIG's headbutt                                          |
| `screw-in`         | 222: 0                                                | SCREW-IN (the plant)                                              |
| `mole-dive`        | 16020: 0                                              | MOLE RUN going down                                               |
| `mole-burst`       | 16020: 40, 16023: 30, 16025: 30, 16134: 30, 16136: 30 | MOLE RUN coming up, each pop (with and without SPIRAL ON)         |
| `voice-toppa`      | 16060: 0                                              | DIG · DIG · TOPPA!                                                |
| `bore`             | 16001: 12, 16130: 6, 16060: 14                        | BORE (with and without SPIRAL ON), TOPPA!                         |
| `drill-big`        | 16030: 0, 16107: 0                                    | DRILL, GIGA DRILL (two stocks)                                    |
| `drill-glance`     | 16032: 0                                              | A blocked DRILL, after `drill-big`                                |
| `voice-bakuha`     | 16120: 0                                              | DYNAMITE LOB                                                      |
| `blast-small`      | 16072: 0, 16073: 0, 16132: 0, 16122: 0                | BLAST (plain, packed, with SPIRAL ON), the lobbed stick           |
| `fuse-hiss`        | 16110: 0                                              | FIRE IN THE HOLE with a hole                                      |
| `blast-big`        | 16114: 4, 16108: 78                                   | FIRE IN THE HOLE's columns, the last blow of GIGA DRILL BREAK     |
| `voice-giga-drill` | 16100: 0, 16102: 0, 16103: 0                          | GIGA DRILL, at its start                                          |
| `drill-giant`      | 16108: 0                                              | GIGA DRILL BREAK (three stocks)                                   |
| `spiral-on`        | 16150: 0, 16152: 0                                    | SPIRAL ON                                                         |
| `voice-spiral-on`  | 16150: 0, 16152: 0                                    | SPIRAL ON                                                         |

All 43 clips are used. `toppa.test.ts` walks every script she can reach, her opening and reactions' twins among them, and fails if one cues a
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
- **GIGA DRILL's shout on every size.** `voice-giga-drill` ("Giga doriru… bureiku!") plays on the one-, two- and
  three-stock drills, but the design names only the three-stock GIGA DRILL BREAK, so whether the smaller sizes keep
  it is the owner's call after listening.
- **Voices at the first tick of a super.** `voice-giga-drill`, `voice-bakuha` and `voice-spiral-on` start with the move,
  not with the pause of its flash.
- **`fuse-hiss` only with a hole.** The lobbed stick has no fuse of its own, so it plays `voice-bakuha` and
  `blast-small` only.
- **Entrance.** The light attack shout stays on her attacks. The opening scripts use a separate line.

## How a take becomes a clip

The original ElevenLabs takes (MP3) were converted the way SHUWA's were (`../../shuwa/sound/README.md`), with a short numpy and
ffmpeg script that is not committed:

1. Decode to mono at 22050 Hz.
2. Trim to the first and last sample above -48 dBFS, keeping 4 ms before and 25 ms after.
3. Fade in over 3 ms and out over 25 ms (60 ms for `drill-hand`, 40 ms for `fuse-hiss`).
4. Gain to the target RMS in the tables (-13.5 to -17 dBFS).
5. A soft knee above 40% of full scale (`0.4 + 0.6 * tanh((|x| - 0.4) / 0.6)`), then scale so the peak is at most
   -1 dBFS. The gain in step 4 is solved so the RMS after the knee and the ceiling lands on the target.
6. Write 16-bit PCM.

## Choosing the original takes

Nobody listened to these clips: the picks were made by measurement (level, envelope, spectrogram and pitch; for the
voice, the louder and steadier take). **Listen to all of them in the game.** Everything was generated in two ElevenLabs
flows, effects `fWKkNU2T1mz71zjHRY8W` and voice `VT8qJwCQzsV7wWHe982J`, where the other takes are still on the
canvas.

## Assets fingerprint

`art/toppa/game` is in the exporter fingerprint, as every `art/*/game` folder is (`art/README.md`), so a change here
makes CI export and upload a new bundle. The exporter builds her only once `art/toppa/game/spec.json` exists (HPA-1265).
