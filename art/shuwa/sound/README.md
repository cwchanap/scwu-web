# SHUWA's voice and sounds

His own voice and sound effects (HPA-1307): 24 one-shot clips made with ElevenLabs, so nothing here is cut from the
game, and nine Japanese voice lines for his moves (29 Nov, "Japanese lines" below). The WAVs live in `../game/sound/`, inside the assets fingerprint, so the exporter can read them (the ticket named
`art/shuwa/sound/`, which only holds this README, outside the fingerprint, so a doc edit never forces an upload).

They are wired in (HPA-1307, second PR): `../game/spec.json` `sounds` maps a donor sound index to a clip, `cues` retargets
or adds one at a tick of one script, and `lamp.beep` is the lamp's. "Where each clip plays" below lists them; the donor's
(RYUKO's) other sounds, hit sparks and the like, still play beside them.

Each clip is 22050 Hz, mono, 16-bit PCM, like the game's own sounds, with a peak at or under -1 dBFS (the soft limiter
below keeps the loudest clips there). RYUKO's 46 sounds have a median RMS of -13.4 dBFS, so these sit at about -14 to
-17 dBFS RMS and play at the same level beside hers.

## The voice

One voice for every shout and grunt: **`z2hYA8a6EspcB5AmD2Zg`** ("SHUWA (SCWU fighter)"), picked by the owner from
four designed candidates (the first two, a deep calm man and a mid-pitched heroic man, were turned down for a young
anime style). It was made with ElevenLabs voice design from this description, then saved:

> Young anime-style male, early twenties. Cool, calm and quiet, a stoic anime hero who says little. Soft and smooth
> normally, but his shouts come out sharp, focused and youthful.

Each line is spoken by model `eleven_v4`, whose audio tags set how it is said; two takes per prompt, one kept.

| Clip                  | Used for            | Prompt                                       | Length | RMS / peak (dBFS) |
| --------------------- | ------------------- | -------------------------------------------- | ------ | ----------------- |
| `voice-light.wav`     | Light attack shout  | `[shouting] Hah!`                            | 0.62 s | -14.0 / -2.0      |
| `voice-medium.wav`    | Medium attack shout | `[shouting] Hyah!`                           | 0.71 s | -14.0 / -2.2      |
| `voice-heavy.wav`     | Heavy attack shout  | `[shouting] [intense] Haaaah!`               | 1.24 s | -13.5 / -1.6      |
| `voice-shuwa.wav`     | His call, "Shuwa!"  | `[shouting] Shuwa!`                          | 0.87 s | -14.0 / -2.4      |
| `voice-super.wav`     | Long "Shuwaaa!"     | `[shouting] [intense] Shuwaaaaa!`            | 1.41 s | -13.6 / -1.7      |
| `voice-throw.wav`     | Throw grunt         | `[grunting with effort] Hnngh!` (two grunts) | 1.35 s | -14.1 / -1.6      |
| `voice-hit.wav`       | Hit grunt           | `[pained grunt] Ugh!`                        | 0.75 s | -15.0 / -2.1      |
| `voice-knockdown.wav` | Knockdown cry       | `[pained cry] Aaagh!`                        | 0.93 s | -14.5 / -2.9      |
| `voice-ko.wav`        | KO cry              | `[defeated] [long pained cry] Aaaaaaagh...`  | 1.47 s | -15.0 / -2.0      |
| `voice-win.wav`       | Win line, "Shuwa."  | `[calm] [satisfied] Shuwa.`                  | 0.91 s | -17.0 / -4.8      |

The model gives the throw prompt two separate grunts with a pause between. The pause (digital silence, 0.38 s) is
shortened to 0.1 s, which is the only edit besides the conversion below; the first throw prompt
(`[grunting with effort] Nngh... [shouting] Hah!`) ran three bursts over 2.9 s and was dropped.

## Japanese lines for the moves

The voice clips above mostly say "Shuwa!" or a grunt, which made every move sound the same. The cast's casting
voices were transcribed with ElevenLabs (all 619 are Japanese; the study is in the project files, `voice-study/`), and
nine lines were written in that style for his moves, the same voice and model, flagged `voice-jp-*`. The owner chose the
language and the set, then listened to the previews. **Direction: no whisper, no soft tags. Game voice is exaggerated,
even for a loss** (the first take of three lines, with `[whispers]` and `[softly]`, sounded exhausted once the level was
raised to -14 dBFS, so every line is `[shouting]` plus an intensity tag). SPECIUM RAY and GIANT STEP were approved on
their first take.

| Clip                         | Used for                 | Line                              | Prompt                                     | Length |
| ---------------------------- | ------------------------ | --------------------------------- | ------------------------------------------ | ------ |
| `voice-jp-specium-ray.wav`   | SPECIUM RAY's shout      | スペシウム光線 "Specium Ray"      | `[shouting] [intense] スペシウム光線！`    | 1.33 s |
| `voice-jp-giant-step.wav`    | GIANT STEP's shout       | ジャイアントステップ "Giant Step" | `[firmly] ジャイアントステップ！`          | 1.26 s |
| `voice-jp-three-minutes.wav` | THREE MINUTES' shout     | 三分だ "Three minutes"            | `[shouting] [dramatically] 三分だ！`       | 1.14 s |
| `voice-jp-counter-hit.wav`   | The Hit Up counter (174) | 甘い "Too soft"                   | `[shouting] [cocky] 甘いっ！`              | 0.86 s |
| `voice-jp-ring.wav`          | RING's throw             | いけっ "Go!"                      | `[shouting] [intense] いけーっ！`          | 1.12 s |
| `voice-jp-recharge.wav`      | RECHARGE                 | はぁぁぁぁぁ a power-up cry       | `[shouting] [intense] はぁぁぁぁぁっ！`    | 1.46 s |
| `voice-jp-shuwatch.wav`      | SHUWATCH's take-off      | とぉーうっ a hero's jump cry      | `[shouting] [intense] とぉーうっ！`        | 0.95 s |
| `voice-jp-barrier.wav`       | BARRIER deflecting a hit | させないっ "I won't allow it"     | `[shouting] [fiercely] させないっ！`       | 0.97 s |
| `voice-jp-chuck.wav`         | CHUCK's grab             | つかまえたぁっ "Caught you"       | `[shouting] [triumphant] つかまえたぁっ！` | 1.22 s |

All nine were processed as the section below says (RMS about -14 dBFS, peak at or under -1 dBFS). Two takes per prompt,
the louder and steadier kept, picked by measurement (raw level about -16 to -19 dB, pitch 250 to 420 Hz) because nobody
could listen while generating. The Japanese and its glosses have not been checked by a native speaker. SWING and ULTRA SWING
have no line because the 29 Nov redesign (HPA-1356) removes them.

## The effects

Made with `eleven_text_to_sound_v3`, `loop` off, `prompt_influence` 0.5 (the length asked is in the prompt column), two
takes per prompt, one kept. Lengths below are after the silence is trimmed, so they run a little short of what was asked.

| Clip                     | Used for                            | Prompt (length asked)                                                                              | Length | RMS / peak (dBFS) |
| ------------------------ | ----------------------------------- | -------------------------------------------------------------------------------------------------- | ------ | ----------------- |
| `specium-shot.wav`       | SPECIUM's shot                      | Short energy beam shot, bright electric zap with a quick rising whine and a crackling tail (1 s)   | 0.64 s | -14.5 / -1.0      |
| `specium-ray.wav`        | SPECIUM RAY                         | Long sustained energy beam, deep humming roar rising in pitch with steady electric crackle (2.5 s) | 2.20 s | -15.0 / -2.6      |
| `ring-spin.wav`          | RING's saw ring in flight           | See below (1 s)                                                                                    | 1.00 s | -15.0 / -1.7      |
| `barrier-rise.wav`       | BARRIER going up                    | Wall of energy rising from the ground, shimmering upward sweep over a low hum (1.2 s)              | 1.20 s | -15.0 / -3.0      |
| `barrier-reflect.wav`    | BARRIER deflecting a hit            | Short bright metallic ping, a hit deflected off an energy shield (0.5 s)                           | 0.44 s | -15.0 / -2.7      |
| `shuwatch-takeoff.wav`   | SHUWATCH taking off                 | Fast take-off whoosh, air rushing upward as something launches into the sky (1 s)                  | 1.00 s | -15.2 / -1.0      |
| `transform.wav`          | Changing into the giant             | Shimmering sparkle sweep, glittering chimes rising with a soft energy swell (1.5 s)                | 1.07 s | -16.0 / -1.1      |
| `giant-fall.wav`         | GIANT STEP's dive                   | Falling whistle, descending pitch, something dropping from a great height (1 s)                    | 1.00 s | -15.0 / -1.9      |
| `giant-stomp.wav`        | GIANT STEP's landing                | Giant stomp, deep heavy boom with a low rumble and scattering gravel (1.5 s)                       | 1.05 s | -13.9 / -1.0      |
| `three-minutes-beam.wav` | THREE MINUTES                       | Long powerful beam, loud roaring energy stream with electric crackle and deep sub bass (3 s)       | 2.52 s | -14.0 / -2.6      |
| `recharge-hum.wav`       | RECHARGE's charge-up                | Rising electric recharge hum, power building up in pitch, steady and smooth (1 s)                  | 0.98 s | -15.0 / -1.7      |
| `lamp-beep.wav`          | Chest lamp, one short two-tone beep | See below (0.5 s)                                                                                  | 0.34 s | -15.0 / -9.5      |
| `chuck-whoosh.wav`       | CHUCK's lift and throw              | Lift and throw whoosh, quick air swish of a heavy body swung forward (0.7 s)                       | 0.37 s | -16.6 / -1.0      |
| `spin-whoosh.wav`        | SWING's spin                        | Fast spinning whoosh, a body swung round in a circle, repeating air swish (1 s)                    | 0.76 s | -16.2 / -1.0      |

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
all of them in the game** (the nine Japanese lines were auditioned as previews, not in the game); a clip that is wrong for its place is one line in `spec.json`. Everything was generated in two
ElevenLabs flows, "SHUWA sound effects (HPA-1307)" (`GQqoA00LHnVgssl5WRSQ`) and "SHUWA voice (HPA-1307)"
(`bMTYJ0DNcUdwOrhMGt0d`), where the other takes are still on the canvas.

## Where each clip plays

`sounds` swaps a donor sound for a clip everywhere that sound is cued (the first part of this table). Where one donor
sound is shared by moves that need different clips, a `cues` entry retargets it at one tick of one script, or adds a clip
there (the second part). Indices above 11000 are the grafts' (donor's number plus 11000 SHUWATCH, 12000 BARRIER, 13000
RECHARGE, 14000 GIANT STEP). The export publishes each as `sounds/shuwa-<index>.wav`, and the cues' and the lamp's as
`sounds/shuwa-2000x.wav` (`OWN_SOUNDS` in the exporter).

| Clip                     | Donor sound (`sounds`)                              | Plays on                                                                  |
| ------------------------ | --------------------------------------------------- | ------------------------------------------------------------------------- |
| `voice-light`            | 12                                                  | Punch 2, kick 2, Hit Up, IORI and ULTRA SWING's hits                      |
| `voice-medium`           | 6                                                   | Punch 3 and a few specials                                                |
| `voice-heavy`            | 8                                                   | Kick 3                                                                    |
| `voice-super`            | 7, 11                                               | The shout of ULTRA SWING and the moves RYUKO's 7 and 11 cue that he keeps |
| `voice-throw`            | 10                                                  | SWING (CHUCK has its own line, below)                                     |
| `voice-hit`              | 1, 14                                               | Every hit reaction, and a refused super (1, no stock)                     |
| `voice-knockdown`        | 15                                                  | Knocked down or launched                                                  |
| `voice-ko`               | 16                                                  | KO                                                                        |
| `voice-shuwa`            | `cues`: adds it at 231 tick 18                      | SPECIUM's "Shuwa!"                                                        |
| `voice-win`              | `cues`: the win clip, frame 1 (was 39)              | His win                                                                   |
| `transform`              | 22, 14056                                           | The sparkle opening every super, GIANT STEP's change                      |
| `three-minutes-beam`     | 13                                                  | THREE MINUTES' beam                                                       |
| `shuwatch-takeoff`       | 11021                                               | SHUWATCH's take-off                                                       |
| `barrier-rise`           | 12038                                               | BARRIER going up                                                          |
| `barrier-reflect`        | 12041                                               | BARRIER deflecting                                                        |
| `recharge-hum`           | 13009                                               | RECHARGE                                                                  |
| `giant-fall`             | 14051                                               | GIANT STEP's dive                                                         |
| `giant-stomp`            | 14062                                               | GIANT STEP's landing                                                      |
| `ring-spin`              | `cues`: replaces 41 at 226 tick 16                  | RING's throw                                                              |
| `specium-shot`           | `cues`: replaces 26 at 231 tick 18                  | SPECIUM's shot                                                            |
| `specium-ray`            | `cues`: replaces 20 at 263, 264, 265, 278, 279, 280 | SPECIUM RAY's beam                                                        |
| `chuck-whoosh`           | `cues`: replaces 37 at 197 and 198 tick 5           | CHUCK's throw                                                             |
| `spin-whoosh`            | `cues`: replaces 37 at 215, 222 and 320 tick 5      | SWING and ULTRA SWING's spin                                              |
| `lamp-beep`              | `lamp.beep`                                         | The lamp turning red at 30% life or less, once a blink (`Match.step`)     |
| `voice-jp-specium-ray`   | 2, 9                                                | SPECIUM RAY's shout (scripts 263 to 265, 278 to 280)                      |
| `voice-jp-giant-step`    | 14014                                               | GIANT STEP's shout                                                        |
| `voice-jp-shuwatch`      | 11008                                               | SHUWATCH's take-off                                                       |
| `voice-jp-barrier`       | 12021                                               | BARRIER deflecting a hit (script 12267)                                   |
| `voice-jp-three-minutes` | `cues`: replaces 7 at 292 tick 90                   | THREE MINUTES' shout, as the beam opens                                   |
| `voice-jp-chuck`         | `cues`: replaces 10 at 197 and 198 tick 0           | CHUCK's grab                                                              |
| `voice-jp-ring`          | `cues`: adds it at 226 tick 16                      | RING's throw                                                              |
| `voice-jp-recharge`      | `cues`: adds it at 13229 tick 0                     | RECHARGE (the hum follows at tick 13)                                     |
| `voice-jp-counter-hit`   | `cues`: adds it at 174 tick 0                       | The Hit Up counter, after the sparkle (`transform`)                       |

His own voice is on every move he shares with RYUKO. RYUKO's MUSASHI cries (4 and 5) are unreachable in his table.

### Doubtful

- **`transform` on every super.** RYUKO's 22 is a flash that opens each of her supers (and her Hit Up counter, 174), not
  only the giant's change, so the sparkle plays at the start of SPECIUM RAY, THREE MINUTES and the rest. If it is wrong
  there, point 22 at nothing and keep `14056`.
- **`voice-super` still serves ULTRA SWING.** RYUKO's 7 and 11 (the shouts outside SPECIUM RAY, THREE MINUTES and GIANT
  STEP) keep the long "Shuwaaa!". The 7 is cued by moves that RYUKO shares (BLACK RUSH, her EFS), so THREE MINUTES takes
  its line by a cue at one tick, not by the sound.
- **A refused super grunts `voice-hit`.** RYUKO's 1 plays when a super is pressed with no stock; it only sounds like a hit
  because there is one voice for pain.
- **Layered, not replaced.** The beams still play the donor's hum (`ryuko-32`) and spark sounds beside `specium-ray` and
  `three-minutes-beam`; I could not tell which one is the beam's own, so they stack. RYUKO's other effects (impacts, the
  stomps) play unchanged beside his clips.
- **No select voice.** RYUKO's select programs (66 and 67) cue no sound, so there is nothing to fill on the select screen.

## After this lands

- The WAVs and the exporter changed the assets fingerprint, so `bun run upload:r2` has to run once after the merge (README,
  "Deploy to Cloudflare"), or Workers Builds on main refuses the old R2 bundle.
