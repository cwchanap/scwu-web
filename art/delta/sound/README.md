# DELTA voice and sound effects

[HPA-1007](https://linear.app/cwchanap/issue/HPA-1007/sound-delta-voice-and-sound-effects) supplies one-shot WAVs in `../game/sound/`. [HPA-1011](https://linear.app/cwchanap/issue/HPA-1011/placeholder-ticket-236) maps them to moves.

## Voice

The owner chose Kuro — Mature Anime Gentleman (`UUpoAQhpz37lNIWNVLoF`) for all 14 clips. ElevenLabs `eleven_v4` generated two takes per prompt in the same flow as the effects.

DELTA sounds oddly pleased to recognize an attack. He sings the request for another try, loses the smile halfway through FULL RECALL and sounds curious about his own name after a win. The beam calls and the crystal scream are the loud exceptions.

| WAV                          | Cue                        | Take | Prompt                                           |
| ---------------------------- | -------------------------- | ---: | ------------------------------------------------ |
| `voice-light.wav`            | Light attack               |    2 | `[short exhale] フッ。`                          |
| `voice-medium.wav`           | Medium attack              |    1 | `[breathless] ハッ。`                            |
| `voice-heavy.wav`            | Heavy attack and Hit Up    |    2 | `[strained] フンッ！`                            |
| `voice-riposte.wav`          | Catch into RIPOSTE         |    2 | `[smug] [deadpan] 見切った。`                    |
| `voice-echo.wav`             | ECHO                       |    1 | `[eager] [sing-song] もう一度。`                 |
| `voice-flashback.wav`        | FLASHBACK                  |    2 | `[amused] …思い出した。`                         |
| `voice-full-recall.wav`      | FULL RECALL starts         |    1 | `[gleeful] 全部、[deadpan] 覚えてる。`           |
| `voice-payback.wav`          | PAYBACK                    |    1 | `[mischievous] 返す！`                           |
| `voice-voltekka.wav`         | VOLTEKKA                   |    1 | `[shouting] ボルテッカァー！`                    |
| `voice-blaster-voltekka.wav` | BLASTER VOLTEKKA           |    2 | `[raspy] ブラスター…[shouting] ボルテッカァー！` |
| `voice-crack.wav`            | Crystal breaks at 30% life |    1 | `[screams in pain] ああああっ！`                 |
| `voice-hit.wav`              | Hit or knockdown           |    1 | `[grunts] ぐっ！`                                |
| `voice-ko.wav`               | KO                         |    2 | `[strained] うあぁっ…！`                         |
| `voice-win.wav`              | Round win                  |    1 | `[curious] …僕は、[confused] 誰だ？`             |

## Effects

[ElevenLabs flow](https://elevenlabs.io/app/flows/bT8TECDksePYZ5ZIeQ4m) · `eleven_text_to_sound_v2` · two takes per prompt, looping off.
Each prompt ends with “Isolated arcade fighting game one-shot, dry, no voices or music.” The requested duration is before editing.

| WAV                    | Cue                                      | Seconds requested | Take | Prompt                                                                                                                                                |
| ---------------------- | ---------------------------------------- | ----------------: | ---: | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lance-thrust.wav`     | Whole lance thrust                       |               0.5 |    1 | Needle-fast thrust of a steel spear, tight cutting swish with a bright metal tip.                                                                     |
| `lance-slam.wav`       | Overhead slam and ROUND                  |              0.65 |    2 | Heavy steel pole slams down onto stone, low thump and short metallic bounce.                                                                          |
| `lance-split.wav`      | Lance separates                          |               0.5 |    1 | Sharp metal snap as a steel shaft unlocks in two, tiny spring recoil.                                                                                 |
| `join.wav`             | JOIN                                     |               0.5 |    1 | Heavy shears closing hard in a single loud steel clang.                                                                                               |
| `lance-spin.wav`       | LANCE WALL, one turn                     |               0.6 |    1 | Fast spinning double-ended lance, two even whipping air pulses over a metallic whirr.                                                                 |
| `fly-by.wav`           | CRASH INTRUDE pass and PAYBACK           |              0.65 |    2 | Supersonic jet flyby, sharp Doppler rush from high to low, compressed air wake.                                                                       |
| `lane-warning.wav`     | Lane appears half a second before a pass |               0.5 |    1 | Single short rising electronic radar blip, crisp and immediately silent.                                                                              |
| `shard-learned.wav`    | Shard lights on learning                 |              0.65 |    1 | Single clear cold crystal chime with a faint icy harmonic shimmer.                                                                                    |
| `catch-clang.wav`      | Stop a learned attack                    |               0.5 |    1 | Sudden bright steel parry against a lance, hard stop with a high ringing ping.                                                                        |
| `shards-burn.wav`      | Spend shards on a super                  |              0.75 |    1 | Thin glass cracking rapidly into sparkling electric fizz that extinguishes.                                                                           |
| `shot-cut.wav`         | Slice a projectile                       |               0.5 |    2 | Quick razor slash cutting through a plasma bolt with a small electric pop.                                                                            |
| `voltekka-charge.wav`  | Shoulder plates open before VOLTEKKA     |                 1 |    2 | Tiny mechanical click then continuous ascending electric capacitor whine, rising in pitch and power for the entire second, cut at apex before firing. |
| `voltekka-beam.wav`    | VOLTEKKA                                 |               1.2 |    1 | Focused laser cannon fires with a bright crack and dense sustained buzzing energy stream, fast decay.                                                 |
| `crack-tone.wav`       | Guard warning at crystal crack           |               0.8 |    1 | Continuous pure crystalline alarm glissando sweeping steadily upward in pitch to the final instant as a ring contracts.                               |
| `burst.wav`            | Daze burst                               |               0.8 |    1 | Crystal ruptures in a sudden concussive shockwave with glass debris and a short hollow resonance.                                                     |
| `blaster-voltekka.wav` | BLASTER VOLTEKKA                         |               1.6 |    1 | Massive simultaneous eruption of multiple roaring laser beams, deep explosive onset, layered searing plasma trails scattering outward.                |

## Timing and mix

- LANCE WALL plays a 600 ms one-shot with two passes of the same swish. The second is slightly quieter.
- The crystal warning rises for 800 ms. VOLTEKKA charge layers a lower, time-stretched version of that rise under the mechanical sound for the full 1,000 ms. The lane blip uses a faster fragment over the radar sound.
- The attack breaths and hit use one effort each. A short crossfade inside the sustained scream keeps the onset and release within 800 ms. The beam calls and scream target −14.8 dBFS RMS, the rest of the voice set −16.2.
- FFmpeg decoded the takes to mono at 22,050 Hz. A 60 Hz high-pass removed rumble. Short fades and a soft limiter keep the 16-bit PCM files below −1 dBFS peak. Most effects target −15.8 dBFS RMS, the two high warnings −16.7, the beam −15 and BLASTER −14.
