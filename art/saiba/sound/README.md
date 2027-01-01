# SAIBA voice and effects · HPA-1049

The 38 one-shots in `../game/sound/` are original ElevenLabs recordings.
[Production flow](https://elevenlabs.io/app/flows/cXMwY1TrrhSQYe0LZiPv) · No music or game audio was sampled.
HPA-1053 wired the initial 35 clips. The `cues`, `sounds` and `volumes` of `../game/spec.json` say which tick plays which.
SANCTUS and OVERSHADOW have no line of their own, and her kicks keep the cast's whoosh.

## Voice

The owner chose audition A, **SAIBA (SCWU fighter)**, ID `pjZs79M5Wsd8NebrDY47`.
All 18 voice clips use this voice with `eleven_v4` in Japanese, including the reactions.
The voice design prompt was

> Japanese adult female voice. Calm, warm and a little distant, serene and unhurried, with a choir-soloist clarity. A majestic boss who plays an angel in the cathedral pageant. Her lines sound like lines from the pageant. Supers are announced, never yelled. Never comic, never shouts in anger. Not a little-girl voice and not a villain.

The table includes the audio direction tags. Each line uses one of two takes at
its original pitch and speed. The [entrance and reactions](https://elevenlabs.io/app/flows/LoiQ6r3kQTHp2Tzvvvyp) keep the original hit as a short flinch.
The cut-in line means “Let there be light.” It starts on the portrait in VS and before the gust in the CPU intro.
Whole-file RMS is −14 dBFS for the entrance, −13.8 for the flinch, −11.9 for the heavy hit and −11.6 for the knockdown.
The previous hit measured −15.5 dBFS. The three reactions still play at 80% volume.
The 1.34 s KO cry uses the first take.
Its whole-file RMS is −13 dBFS and its loudest 100 ms measures −7.8 dBFS. It plays at full voice level on slot 16.

| File                       | Cue                          | Source prompt                                       | Generation             |
| -------------------------- | ---------------------------- | --------------------------------------------------- | ---------------------- |
| `voice-light.wav`          | Light attack                 | [short exhale] ふっ                                 | `GU892PqWDsjPYAQCe3bj` |
| `voice-medium.wav`         | Medium attack                | [exhales] はっ                                      | `YLmtGdSjKyb0V5NYBMDh` |
| `voice-heavy.wav`          | Heavy attack and Hit Up      | [sharp exhale] はあっ                               | `HxC6LzIStJ4XOzALw8iq` |
| `voice-cats.wav`           | KURO · SHIRO · BOTH          | [warmly] クロ、シロ。                               | `OxXL4twZfX64DcZAZHfp` |
| `voice-be-still.wav`       | BE STILL                     | [calmly] 静まれ。                                   | `X6j1noi6mfjCTJhnr7vS` |
| `voice-gone.wav`           | CUT · CUT · GONE, final step | [firmly] 去りなさい。                               | `c8YMa9O0KC2aNJnUf6FX` |
| `voice-advent.wav`         | ADVENT                       | [solemnly] 降臨。                                   | `brlTL2jlrtaIRv1kU5ZP` |
| `voice-go-in-peace.wav`    | GO IN PEACE                  | [gently] 安らかに。                                 | `RZBLLhPNoHHLaUBTI9Uy` |
| `voice-cyflash.wav`        | CYFLASH                      | [announcing] サイフラッシュ。                       | `4aspP5J3NBLglxV8Agci` |
| `voice-akashic-buster.wav` | AKASHIC BUSTER               | [announcing] アカシック・バスター。                 | `zxlpokBm4hlvZ6CXhBAT` |
| `voice-fear-not.wav`       | FEAR NOT                     | [reassuringly] 恐れることはありません。             | `HuGtxk209youCCsimkVe` |
| `voice-cosmo-nova.wav`     | COSMO NOVA                   | [solemnly] コスモ・ノヴァ。                         | `nM2oKkqeY8gd48E9vov6` |
| `voice-join.wav`           | Cut-in                       | [solemnly] 光あれ。                                 | `W6myvAwa1Ok5EwZKLpBZ` |
| `voice-flinch.wav`         | Light hit and refused super  | [gasps] あっ                                        | `wzWpM0GA0lKYcpgOOsnz` |
| `voice-hit.wav`            | Heavy hit                    | [sharp cry of pain] あぐっ！                        | `kfDFQn8xb2aPItGjMrfb` |
| `voice-knockdown.wav`      | Launch and sweep             | [cries out in pain] ああっ！                        | `1wBx2GtfVDdkn0ZbO2Vb` |
| `voice-ko.wav`             | KO                           | [cries out in pain] きゃあああっ……！ [breath fades] | `SWlE4qtJas9Pz9Qjg4d8` |
| `voice-win.wav`            | Win                          | [puzzled] …ここは、どこでしょう。                   | `NmByGiWAn1iy1e6OGYOT` |

## Cats and effects

Use `eleven_text_to_sound_v2`. Append this instruction to each source prompt.

> Isolated dry one-shot. Immediate attack, clean release, no music or background ambience.

The generation IDs identify the primary sources. Kuro and Shiro use distinct
takes of the same prompt. The dedicated chirrup takes sounded percussive,
so Shiro uses the brighter meow shortened to 380 ms. The last five prompts
have one take each after rate limiting.

| File                  | Cue                               | Source prompt                                                                                                                                                                                      | Generation             |
| --------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `cat-kuro.wav`        | Kuro runs out                     | One short low-pitched black cat meow, rounded and inquisitive, close and dry.                                                                                                                      | `HvjN8EaLOR760xHg7Ryb` |
| `cat-shiro.wav`       | Shiro leaps                       | One short low-pitched black cat meow, rounded and inquisitive, close and dry.                                                                                                                      | `unR3yoXuGdhFKvSR0v02` |
| `gust.wav`            | Round start and wind turn         | A soft breath of air sweeps sideways, briefly curls back and vanishes.                                                                                                                             | `IY1j4ducgpbsg4EKxuqJ` |
| `gale-howl.wav`       | Gale begins, about 1.5 s          | Strong hollow wind swells into a high whistle over a broad low rush, then falls away.                                                                                                              | `BEBbMpZhIOJyF1RyeK2B` |
| `change.wav`          | Transformation                    | One powerful synchronized wingbeat and a tiny bright metallic sparkle at the attack.                                                                                                               | `4AvOnvbXJnXdVU6VSXml` |
| `feathers.wav`        | Return to human form              | A burst of light dry feather flutters scatters, thinning rapidly to silence.                                                                                                                       | `mqRbuVchJm4MqwMdSaIQ` |
| `sword-cut.wav`       | Sword cuts and thrusts            | One close silver blade swish with a fine steel edge and a very short ringing tail.                                                                                                                 | `vgeaMl1fHDQtkmso6fZq` |
| `gone-rush.wav`       | Cross-screen thrust               | Wind snaps forward, accelerating into a thin blade whistle with an abrupt stop.                                                                                                                    | `nWnFmSNLHZ2v9nP6aEWZ` |
| `shaft-of-light.wav`  | ADVENT, 0.4 s, 8,820 samples      | High clear glass ping with a short airy upward sweep, immediate onset.                                                                                                                             | `pyUgm7PpHiy4JPL1RM2v` |
| `cyflash-ring.wav`    | CYFLASH                           | One expanding bright circular pulse, a sharp airy pop widening into a crystalline shimmer.                                                                                                         | `PiZZpWtjRw8aZCSzSMZ0` |
| `fire-bird.wav`       | AKASHIC BUSTER, launch            | Flame ignites in a low puff, then surges forward in two fiery wingbeats.                                                                                                                           | `7ElCyvToEpMLbqI1BIzK` |
| `silver-bird.wav`     | DIVE                              | A fast diving whistle bends downward into one sharp metallic wing snap.                                                                                                                            | `8cXX30K1WTF7QUvcxLqj` |
| `ring-of-glory.wav`   | FEAR NOT, 0.6 s, 13,230 samples   | A bright narrowing glass resonance winds inward to a single high point, no impact.                                                                                                                 | `odFWcCKIu7joGvpCvxVN` |
| `glory-burst.wav`     | FEAR NOT, burst                   | One bright, wordless major chord from a small choir, sharp onset and a brief luminous decay.                                                                                                       | `KALbFESIkYMzmsOXKUET` |
| `nova-rise.wav`       | COSMO NOVA, 1.0 s, 22,050 samples | Four tiny crystal strikes in ascending succession feed a single sustained bright crescendo.                                                                                                        | `T2aYFUdMyY8UiuVgxO45` |
| `nova-roll.wav`       | COSMO NOVA, floor                 | A dense sphere of charged air rolls over stone with a pulsing low growl and crackling edge.                                                                                                        | `ZcM3jPD5yS5pCOIbxFoo` |
| `sanctus-gust.wav`    | SANCTUS, 0.3 s, 6,615 samples     | One fast low sweep of air skims the floor and snaps inward, no impact.                                                                                                                             | `XxouuOp01EtqK4F7ssrT` |
| `sanctus-chord-1.wav` | First pillar                      | A small mixed choir sings three isolated short wordless ah chords, D major, E major, F sharp major, with clear silence between each. Each rises in force, the final chord fullest. No instruments. | `QBkhVdvCk44yK4lIkZcu` |
| `sanctus-chord-2.wav` | Second pillar                     | Same performance as chord 1                                                                                                                                                                        | `QBkhVdvCk44yK4lIkZcu` |
| `sanctus-chord-3.wav` | Third pillar                      | Same performance as chord 1                                                                                                                                                                        | `QBkhVdvCk44yK4lIkZcu` |

## Editing and levels

- Layer the gust at different speeds for the wind turn and gale. Mix it with
  the transformation sparkle, sword, GONE rush, CYFLASH, bird passes and SANCTUS sweep.
  Stagger five flutter cuts for the feather scatter.
- Use the change sparkle for the steel edge and silver bird snap. Mix the
  nova roll's low attack under the fire bird, with two gusts and feather flutters.
- Overlay the shaft ping on the closing ring. For the nova rise, stagger four
  increasingly fast crystal strikes over a reversed CYFLASH swell.
- The choir delivered a sustained chord. Cut three attacks from the same
  recording at −2, 0 and +2 semitones, with progressively longer releases
  (540, 650 and 910 ms) and rising RMS (−16.8, −15.6 and −14.2 dBFS).
- Downmix to mono at 22,050 Hz, fade the edges, then adjust gain through a
  soft limiter with a ceiling of 0.88 full scale. Measure RMS across each whole
  file. Export 16-bit PCM WAV with no loops. The warnings run for exactly
  8,820 (shaft), 13,230 (ring), 22,050 (rise) and 6,615 (SANCTUS gust) samples.
