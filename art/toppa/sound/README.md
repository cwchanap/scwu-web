# TOPPA's voice and sounds

Her own voice and sound effects (HPA-1264): 24 one-shot clips made with ElevenLabs. Every clip was generated from the
prompts below, so nothing is cut from the game or from any show (she nods to Gurren Lagann, but no clip imitates or
reuses its audio). The WAVs live in `../game/sound/`, beside where her exported art will sit, like SHUWA's; this folder
only holds the README.

Nothing plays them yet. The select screen and voice ticket (HPA-1269) maps her moves to clips by file name; the "Used
for" columns below are the ticket's.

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
voice, the louder and steadier take). **Listen to all of them before wiring.** Everything was generated in two ElevenLabs
flows, effects `fWKkNU2T1mz71zjHRY8W` and voice `VT8qJwCQzsV7wWHe982J`, where the other takes are still on the
canvas.

## Assets fingerprint

`scripts/fingerprint.sh` reads `art/shuwa/game` and `art/signs`, not `art/toppa`, so these files do not change the
assets bundle and need no R2 upload yet. Once her export (HPA-1265) adds `art/toppa/game` to the fingerprint, CI uploads
the new bundle as it does for SHUWA's.
