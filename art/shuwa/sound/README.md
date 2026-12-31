# SHUWA's voice and sounds

His voice uses ElevenLabs recordings. The original set (HPA-1307) includes nine Japanese move lines. The WAVs live in `../game/sound/`, inside the assets fingerprint, so the exporter can read them (the ticket named
`art/shuwa/sound/`, which only holds this README, outside the fingerprint, so a doc edit never forces an upload).

They are wired in (HPA-1307, second PR): `../game/spec.json` `sounds` maps a donor sound index to a clip, `cues` retargets
or adds one at a tick of one script, and `lamp.beep` is the lamp's. "Where each clip plays" below lists them; the donor's
(RYUKO's) other sounds, hit sparks and the like, still play beside them.

All game clips are mono 16-bit PCM at 22,050 Hz with peaks below −1 dBFS. Most hit and launch clips play at 80% volume. Rapid flinches use the priority channel at full volume. The game boosts quieter syllables in move calls, dialogue and KOs and lowers competing sounds while they play.

## Repeated hits

The alternate `voice-flinch-alt.wav` uses SHUWA v2 goofy in ElevenLabs `eleven_v4`. The prompt was `[sharp strained grunt of pain] ぐっ！` (generation `ymbwzyvOmFPUX0T3D0B0`). The edit keeps the opening 0.374 s grunt and removes the following breath.

Sound supplied the lantern rattle and the kneepad impact. The lantern rattles after a light hit and on landing. The kneepad strikes on the third display of the heavy reaction, six moving ticks after impact when his knee reaches the floor.

Light contacts alternate the two takes while the mixer lets a playing flinch finish. A rapid sequence starts fresh and plays the first take on hit 1, the alternate on hit 7 and the first again on hit 13. The launch and KO keep their own calls.

## Dedicated skill calls

These lines use the **SHUWA v2 goofy** voice and ElevenLabs `eleven_v4` in the same flow as the round dialogue. Each recording keeps the original speed and pitch. Only the outer pauses were trimmed, with short edge fades and levels matched to −14 dBFS RMS.

| Move        | File                      | Prompt                                      | Generation             | Duration | Peak (dBFS) |
| ----------- | ------------------------- | ------------------------------------------- | ---------------------- | -------- | ----------- |
| Specium     | `voice-jp-specium.wav`    | `[shouting] [confident] くらえっ！`         | `tstDtOVcYdNzDHvXCk3E` | 0.936 s  | -2.1        |
| Flash Beam  | `voice-jp-flash-beam.wav` | `[shouting] [excited] フラッシュビームッ！` | `D7FYVj60molH9e0WUvCK` | 1.309 s  | -2.5        |
| Ultra Slash | `voice-jp-ring.wav`       | `[shouting] [dramatic] 真っ二つだ！`        | `Vruwvx0jAa7AV90ysf2O` | 1.155 s  | -2.0        |
| Recharge    | `voice-jp-recharge.wav`   | `[triumphant] 充電完了！`                   | `MEt582BilIPfXftm9fR7` | 1.242 s  | -2.0        |

## Round dialogue

The entrance cues replace the name call only in intro scripts. The dialogue uses the ElevenLabs model, flow and voice profile listed under Arcade reactions.
SHUWA's boast sets up the joke about his three-minute limit. The victory line is fixed, independent of the match clock.

| File             | Prompt                         | Generation             | Duration | RMS / peak (dBFS) |
| ---------------- | ------------------------------ | ---------------------- | -------- | ----------------- |
| `voice-join.wav` | `[confident] 三分で決めるぜ！` | `dRP0PttZ6J5XeuA8Jzfx` | 1.430 s  | -14.0 / -2.0      |
| `voice-win.wav`  | unrecorded                     | unrecorded             | 3.138 s  | -14.0 / -2.0      |

## Arcade reactions

The four reaction clips use separate ElevenLabs `eleven_v4` performances from flow `RRwccpgElvFjtnt0OgcJ`.
Voice profile **SHUWA v2 goofy** (`lkX4EFK6o7aZ1u44oL1D`). The clips retain their original pitch and speed.
The edits trim silence and breaths, apply short edge fades, match levels and limit peaks before export as 22,050 Hz mono 16-bit PCM.

| File                  | Prompt                            | Generation             | Duration | RMS / peak (dBFS) |
| --------------------- | --------------------------------- | ---------------------- | -------- | ----------------- |
| `voice-flinch.wav`    | `[sharp startled grunt] ぐえっ！` | `QDmbKGZR4epB3fY7LMBH` | 0.342 s  | -12.5 / -1.6      |
| `voice-hit.wav`       | unrecorded                        | unrecorded             | 0.869 s  | -12.5 / -1.1      |
| `voice-knockdown.wav` | unrecorded                        | unrecorded             | 0.888 s  | -12.7 / -2.1      |
| `voice-ko.wav`        | unrecorded                        | unrecorded             | 1.598 s  | -13.5 / -2.8      |

Rows marked `unrecorded` measure the exported WAV; their prompt and generation ID were not preserved in the project notes.

## The voice

Voice profile: **`lkX4EFK6o7aZ1u44oL1D`** ("SHUWA v2 goofy (SCWU fighter)"), since 13 Dec 2026.
The first voice (`z2hYA8a6EspcB5AmD2Zg`, designed "cool, calm and quiet") sounded flat: measured with Praat, its
lines swung a median 10 semitones in pitch, among the calmest in the cast (cast median 14; the loudest male voices,
SOU, ASTROMAN, ZOMA and ZAKU, 22 to 26). The owner asked for something more exaggerated and a bit ridiculous, with the
cast as the reference, and picked this one from six designed candidates (`eleven_ttv_v3`, Japanese, loudness 0.8,
each speaking his 16 lines; the candidates and measures are in the project files, `shuwa-voice-v2/`):

> Young adult Japanese man in his twenties, a goofy comedic anime hero from a gag manga. Wildly exaggerated delivery:
> voice cracks from squeaky to booming, cartoonish over-acting, yelps and long stretched vowels on every shout. Loud,
> energetic, cheeky and a bit silly, a hero who shouts his attack names like a kid playing pretend.

Each line is spoken by model `eleven_v4`, `[shouting]` plus one emotion tag; two takes per prompt, one kept (ElevenLabs
flow "SHUWA voice v2, goofy (B2)", `PCeNYmNN3bpyYM9V8Teu`, holds both). **Owner rule: no whisper, no soft tags; game
voice is exaggerated, even for a loss.** The grunts are Japanese kiai now, in the cast's style (どりゃー, うわぁ), and the
KO and win are short lines, as most of the cast's are.

| Clip               | Used for            | Line                    | Prompt                                           | Length |
| ------------------ | ------------------- | ----------------------- | ------------------------------------------------ | ------ |
| `voice-light.wav`  | Light attack shout  | ハッ "Hah!"             | `[shouting] [playful] ハッ！`                    | 0.54 s |
| `voice-medium.wav` | Medium attack shout | とりゃっ "Torya!"       | `[shouting] [excited] とりゃっ！`                | 0.77 s |
| `voice-heavy.wav`  | Heavy attack shout  | どりゃあああ "Doryaaa!" | `[shouting] [dramatically] どりゃあああっ！`     | 1.47 s |
| `voice-shuwa.wav`  | His call, "Shuwa!"  | シュワッ "Shuwa!"       | `[shouting] [excited] シュワッ！`                | 0.93 s |
| `voice-super.wav`  | Long "Shuwaaa!"     | シュワァァァ            | `[shouting] [dramatically] シュワァァァァァッ！` | 1.82 s |

## Japanese lines for the moves

The cast's casting voices were transcribed with ElevenLabs (29 Nov; all 619 are Japanese; the study is in the project
files, `voice-study/`), and nine lines were written in that style for his moves; the owner chose the language and the
set. Since 13 Dec they are spoken by the v2 voice, with stretched endings; SHUWATCH now shouts its own name (シュワッチ,
was とぉーうっ).

| Clip                         | Used for                 | Line                              | Prompt                                               | Length |
| ---------------------------- | ------------------------ | --------------------------------- | ---------------------------------------------------- | ------ |
| `voice-jp-specium-ray.wav`   | SPECIUM RAY's shout      | スペシウム光線 "Specium Ray"      | `[shouting] [dramatically] スペシウム光線ーっ！`     | 1.79 s |
| `voice-jp-giant-step.wav`    | GIANT STEP's shout       | ジャイアントステップ "Giant Step" | `[shouting] [dramatically] ジャイアントステーップ！` | 1.80 s |
| `voice-jp-three-minutes.wav` | THREE MINUTES' shout     | 三分だ "Three minutes"            | `[shouting] [dramatically] 三分だーっ！`             | 1.23 s |
| `voice-jp-counter-hit.wav`   | The Hit Up counter (174) | 甘い "Too soft"                   | `[shouting] [mischievously] 甘いっ！`                | 0.92 s |
| `voice-jp-shuwatch.wav`      | SHUWATCH's take-off      | シュワッチ "Shuwatch!"            | `[shouting] [excited] シュワッチ！`                  | 0.91 s |
| `voice-jp-barrier.wav`       | BARRIER deflecting a hit | させないっ "I won't allow it"     | `[shouting] [angry] させないっ！`                    | 1.00 s |
| `voice-jp-chuck.wav`         | CHUCK's grab             | つかまえたぁっ "Caught you"       | `[shouting] [mischievously] つかまえたぁっ！`        | 1.43 s |

Every clip was processed as "How a take becomes a clip" says, to about -14 dBFS RMS (peaks -1 to -3.8 dBFS). Takes
were picked by measurement (the louder raw level, the wider pitch swing, more voiced frames), since the picker could
not listen; the owner approves the set by ear. Neither the Japanese nor its glosses have been checked by a native
speaker.

## The effects

Made with `eleven_text_to_sound_v3`, `loop` off, `prompt_influence` 0.5 (the length asked is in the prompt column), two
takes per prompt, one kept. Lengths below are after the silence is trimmed, so they run a little short of what was asked.

| Clip                   | Used for                            | Prompt (length asked)                                                                              | Length | RMS / peak (dBFS) |
| ---------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| `specium-shot.wav`     | SPECIUM's shot                      | Short energy beam shot, bright electric zap with a quick rising whine and a crackling tail (1 s)   | 0.64 s | -14.5 / -1.0      |
| `specium-ray.wav`      | SPECIUM RAY                         | Long sustained energy beam, deep humming roar rising in pitch with steady electric crackle (2.5 s) | 2.20 s | -15.0 / -2.6      |
| `ring-spin.wav`        | ULTRA SLASH's saw ring in flight    | See below (1 s)                                                                                    | 1.00 s | -15.0 / -1.7      |
| `barrier-rise.wav`     | BARRIER going up                    | Wall of energy rising from the ground, shimmering upward sweep over a low hum (1.2 s)              | 1.20 s | -15.0 / -3.0      |
| `barrier-reflect.wav`  | BARRIER deflecting a hit            | Short bright metallic ping, a hit deflected off an energy shield (0.5 s)                           | 0.44 s | -15.0 / -2.7      |
| `shuwatch-takeoff.wav` | SHUWATCH taking off                 | Fast take-off whoosh, air rushing upward as something launches into the sky (1 s)                  | 1.00 s | -15.2 / -1.0      |
| `transform.wav`        | Changing into the giant             | Shimmering sparkle sweep, glittering chimes rising with a soft energy swell (1.5 s)                | 1.07 s | -16.0 / -1.1      |
| `giant-fall.wav`       | GIANT STEP's dive                   | Falling whistle, descending pitch, something dropping from a great height (1 s)                    | 1.00 s | -15.0 / -1.9      |
| `giant-stomp.wav`      | GIANT STEP's landing                | Giant stomp, deep heavy boom with a low rumble and scattering gravel (1.5 s)                       | 1.05 s | -13.9 / -1.0      |
| `recharge-hum.wav`     | RECHARGE's charge-up                | Rising electric recharge hum, power building up in pitch, steady and smooth (1 s)                  | 0.98 s | -15.0 / -1.7      |
| `lamp-beep.wav`        | Chest lamp, one short two-tone beep | See below (0.5 s)                                                                                  | 0.34 s | -15.0 / -9.5      |
| `chuck-whoosh.wav`     | CHUCK's lift and throw              | Lift and throw whoosh, quick air swish of a heavy body swung forward (0.7 s)                       | 0.37 s | -16.6 / -1.0      |

Two prompts had to be redone, because the first takes did not do what the name says (checked by pitch and envelope):

- `ring-spin`: the first takes died away in about 0.2 s, like an impact. The kept take is the steadiest of three from
  "Steady spinning buzz-saw whir, a metal blade rotating fast at constant volume and pitch, continuous mechanical whine, no impact"
  (1 s, `prompt_influence` 0.7). The first prompt was "Spinning saw ring flying through the air, fast metallic whirring
  buzz at a steady pitch".
- `lamp-beep`: the model gave one repeated pitch, never two notes. It is two ElevenLabs takes of "Retro electronic
  alert, two notes in a row: a short high beep immediately followed by a short lower beep, then silence" (0.5 s,
  `prompt_influence` 0.8), joined: the first 150 ms of the take with the high tone (about 880 Hz), a 20 ms gap, then the
  first 170 ms of the take with the low tone (about 554 Hz), each with 8 ms fades. Its peak is low (-9.5 dBFS) because a
  short pure tone has no peaks above its own level; its RMS matches the others.

## How a take becomes a clip

Every ElevenLabs take (an mp3) was converted the same way, with a short numpy and ffmpeg script that is not committed:

1. Decode to mono at 22050 Hz.
2. Trim to the first and last sample above -48 dBFS, keeping 4 ms before and 25 ms after.
3. Fade in over 3 ms and out over 25 ms.
4. Gain to the target RMS in the tables (-13.5 to -17 dBFS; the softer lines, the win line and the KO cry, sit lower).
5. A soft knee above 40% of full scale (`0.4 + 0.6 * tanh((|x| - 0.4) / 0.6)`), then scale so the peak is at most
   -1 dBFS. Without it the whooshes, which are mostly spikes, came out 6 to 8 dB under the others.
6. Write 16-bit PCM.

## Choosing the takes

Nobody listened to these clips before they were wired: the picks were made by measurement, and the wiring below is from
RYUKO's own cues (which move plays which sound) and each sound's spectrogram (harmonic stripes are a voice). **Listen to
all of them in the game**; a clip that is wrong for its place is one line in `spec.json`. The effects come from the
ElevenLabs flow "SHUWA sound effects (HPA-1307)" (`GQqoA00LHnVgssl5WRSQ`) and every voice clip, the nine Japanese lines
included, from "SHUWA voice v2, goofy (B2)" (`PCeNYmNN3bpyYM9V8Teu`); the other takes are still on both canvases.

## Where each clip plays

The original BARRIER recordings remain in the source archive. The exporter no longer packs them.

`sounds` swaps a donor sound for a clip everywhere that sound is cued (the first part of this table). Where one donor
sound is shared by moves that need different clips, a `cues` entry retargets it at one tick of one script, or adds a clip
there (the second part). Indices above 11000 are the grafts' (donor's number plus 11000 SHUWATCH, 13000
RECHARGE, 14000 GIANT STEP). The export publishes each as `sounds/shuwa-<index>.wav`, and the additional clips as
`sounds/shuwa-20000.wav` through `-20017.wav` (`OWN_SOUNDS` in the exporter). A cue that reuses a mapped clip keeps its sound number.

| Clip                     | Donor sound or cue                                                                                        | Plays on                                              |
| ------------------------ | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `voice-light`            | 12                                                                                                        | Punch 2, kick 2 and Hit Up                            |
| `voice-medium`           | 6                                                                                                         | Punch 3 and a few specials                            |
| `voice-heavy`            | 8 and `16011` tick 5                                                                                      | Kick 3 and ULTRA CATCH’s lift                         |
| `voice-super`            | 7                                                                                                         | The shout of the moves RYUKO's 7 cues that he keeps   |
| `voice-hit`              | 1, 14; `cues`: adds it at frame 0 of poses `75+16` and `76+17`                                            | Heavy and launched hit reactions, a refused super (1) |
| `voice-knockdown`        | 15; `cues`: adds it at frame 0 of the clips `launchUp` and `sweep` (RYUKO cues nothing there)             | Knocked down, launched or swept                       |
| `voice-ko`               | 16                                                                                                        | KO                                                    |
| `voice-shuwa`            | 45                                                                                                        | Original call                                         |
| `voice-jp-specium`       | 231 tick 18                                                                                               | SPECIUM                                               |
| `voice-join`             | Opening scripts 32–34                                                                                     | Entrance                                              |
| `voice-win`              | `cues`: the win clip, frame 1 (was 39)                                                                    | His win                                               |
| `transform`              | 22, 14056                                                                                                 | The sparkle opening every super, GIANT STEP's change  |
| `shuwatch-takeoff`       | 11021                                                                                                     | SHUWATCH's take-off                                   |
| `recharge-hum`           | 13009                                                                                                     | RECHARGE                                              |
| `giant-fall`             | 14051                                                                                                     | GIANT STEP's dive                                     |
| `giant-stomp`            | 14062 and `16011` tick 38 (70% gain)                                                                      | GIANT STEP, giant steps and stomp, ULTRA CATCH slam   |
| `ring-spin`              | `cues`: replaces 41 at 226 tick 16                                                                        | ULTRA SLASH's throw                                   |
| `specium-shot`           | `cues` replaces 26 at 231 tick 18 and 16000 tick 53                                                       | SPECIUM and FLASH BEAM firing                         |
| `voice-jp-flash-beam`    | `cues` adds it at 16000 tick 0                                                                            | FLASH BEAM's charge                                   |
| `specium-ray`            | `cues`: replaces 20 at 263, 264, 265, 278, 279, 280                                                       | SPECIUM RAY's beam                                    |
| `chuck-whoosh`           | Replaces 37 at tick 5 of `197` and `198`. Also plays at tick 8 of `16010`.                                | CHUCK’s throw and ULTRA CATCH’s step                  |
| `lamp-beep`              | `lamp.beep`                                                                                               | The lamp blinking red, once a blink (`clockStep`)     |
| `voice-jp-specium-ray`   | 2, 9                                                                                                      | SPECIUM RAY's shout (scripts 263 to 265, 278 to 280)  |
| `voice-jp-giant-step`    | 14014                                                                                                     | GIANT STEP's shout                                    |
| `voice-jp-shuwatch`      | 11008                                                                                                     | SHUWATCH's take-off                                   |
| `voice-jp-three-minutes` | `cues`: replaces 7 at 292 tick 10                                                                         | THREE MINUTES' shout, as the giant grows              |
| `voice-jp-chuck`         | `cues`: replaces 10 at 197 and 198 tick 0                                                                 | CHUCK's grab                                          |
| `voice-jp-ring`          | `cues`: adds it at 226 tick 16                                                                            | ULTRA SLASH's throw                                   |
| `voice-jp-recharge`      | `cues`: adds it at 13229 tick 0                                                                           | RECHARGE (the hum follows at tick 13)                 |
| `voice-jp-counter-hit`   | `cues`: adds it at 174 tick 0                                                                             | The Hit Up counter, after the sparkle (`transform`)   |
| `voice-flinch`           | `cues`: adds it at frame 0 of the clips `hit`, `airHit`, `jumpHit` and poses `83`, `83+18`, `84`, `84+18` | Odd light contacts and rapid hits 1 and 13            |
| `voice-flinch-alt`       | `hitImpact.flinches[1]`                                                                                   | Even light contacts and rapid hit 7                   |
| `lantern-rattle`         | Frame 1 of `hit` and frame 0 of `down` and `knockdown`                                                    | Light hit, KO and knockdown                           |
| `knee-clunk`             | Frame 2 of clip `hitHeavy` and pose `75+16`                                                               | Knee impact on a heavy hit                            |

His own voice is on every move he shares with RYUKO. RYUKO's MUSASHI cries (4 and 5) are unreachable in his table.

### Doubtful

- **`transform` on every super.** RYUKO's 22 is a flash that opens each of her supers (and her Hit Up counter, 174), not
  only the giant's change, so the sparkle plays at the start of SPECIUM RAY, THREE MINUTES and the rest. If it is wrong
  there, point 22 at nothing and keep `14056`.
- **`voice-super` on RYUKO's 7.** Her 7 (the shout outside SPECIUM RAY, THREE MINUTES and GIANT STEP) keeps the long
  "Shuwaaa!". Her 11, which it also took until HPA-1356, now plays only in scripts he never reaches. The 7 is cued by moves that RYUKO shares (BLACK RUSH, her EFS), so THREE MINUTES takes
  its line by a cue at one tick, not by the sound.
- **A refused super grunts `voice-hit`.** RYUKO's 1 plays when a super is pressed with no stock; it only sounds like a hit
  because there is one voice for pain.
- **Layered, not replaced.** SPECIUM RAY still plays the donor's hum (`ryuko-32`) and spark sounds beside `specium-ray`;
  I could not tell which one is the beam's own, so they stack. RYUKO's other effects (impacts, the
  stomps) play unchanged beside his clips.
- **No select voice.** RYUKO's select programs (66 and 67) cue no sound, so there is nothing to fill on the select screen.

## After this lands

- The WAVs and the exporter changed the assets fingerprint, so `bun run upload:r2` has to run once after the merge (README,
  "Deploy to Cloudflare"), or Workers Builds on main refuses the old R2 bundle.
