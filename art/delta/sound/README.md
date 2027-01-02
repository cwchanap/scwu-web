# DELTA voice and sound effects

[HPA-1007](https://linear.app/cwchanap/issue/HPA-1007/sound-delta-voice-and-sound-effects) supplies one-shot WAVs in `../game/sound/`. [HPA-1011](https://linear.app/cwchanap/issue/HPA-1011/placeholder-ticket-236) wired the original 30 onto his moves: the 16 effects ("Where each clip plays") and the 14 voice clips ("Where each voice clip plays"), so none of RYUKO's voice plays for him.

## Voice

The owner chose Kuro — Mature Anime Gentleman (`UUpoAQhpz37lNIWNVLoF`) for all 17 voice clips. ElevenLabs `eleven_v4` generated two takes per prompt.
The [entrance and reactions](https://elevenlabs.io/app/flows/LoiQ6r3kQTHp2Tzvvvyp) use generations `HzRO1GT4PRTLCPaR1z53` (entrance), `6ynBhdeX0yY6StFhqAug` (heavy hit), `vxPYZnWLKZIORkBNYibP` (knockdown) and `vBBBagoar5mLRWGa7sVX` (KO).
The original −16.2 dBFS hit became the flinch. Whole-file RMS is −14 dBFS for the entrance, −13.8 for the flinch, −11.9 for the heavy hit and −11.6 for the knockdown.
The 1.56 s KO cry has a shorter pause before the exhale in the game. Whole-file RMS is −13 dBFS.

DELTA speaks in a low, even register. His pauses before remembering a move and asking his own name give him an uneasy calm. The beam calls and crystal scream break that pattern.

| WAV                          | Cue                        | Take | Prompt                                               |
| ---------------------------- | -------------------------- | ---: | ---------------------------------------------------- |
| `voice-light.wav`            | Light attack               |    2 | `[short exhale] フッ。`                              |
| `voice-medium.wav`           | Medium attack              |    1 | `[breathless] ハッ。`                                |
| `voice-heavy.wav`            | Heavy attack and Hit Up    |    2 | `[strained] フンッ！`                                |
| `voice-riposte.wav`          | Catch into RIPOSTE         |    1 | `[low voice] [deadpan] 見切った。`                   |
| `voice-echo.wav`             | ECHO                       |    2 | `[deep voice] [calm] もう一度。`                     |
| `voice-flashback.wav`        | FLASHBACK                  |    2 | `[low voice] [weary] …思い出した。`                  |
| `voice-full-recall.wav`      | FULL RECALL starts         |    2 | `[deep voice] [matter-of-fact] 全部、覚えてる。`     |
| `voice-payback.wav`          | PAYBACK                    |    2 | `[low voice] [coldly] 返す。`                        |
| `voice-voltekka.wav`         | VOLTEKKA                   |    1 | `[shouting] ボルテッカァー！`                        |
| `voice-blaster-voltekka.wav` | BLASTER VOLTEKKA           |    2 | `[raspy] ブラスター…[shouting] ボルテッカァー！`     |
| `voice-crack.wav`            | Crystal breaks at 30% life |    1 | `[screams in pain] ああああっ！`                     |
| `voice-join.wav`             | Entrance                   |    1 | `[low voice] [resolute] 忘れない。`                  |
| `voice-flinch.wav`           | Flinch                     |    1 | `[grunts] ぐっ！`                                    |
| `voice-hit.wav`              | Heavy hit                  |    1 | `[sharp pained grunt] ぐはっ！`                      |
| `voice-knockdown.wav`        | Launch and sweep           |    2 | `[strained shout of pain] ぐああっ！`                |
| `voice-ko.wav`               | KO                         |    2 | `[strained scream] ぐああああっ！！ [ragged exhale]` |
| `voice-win.wav`              | Round win                  |    1 | `[deep voice] [distant] …僕は、誰だ。`               |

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
| `voltekka-charge.wav`  | BLASTER VOLTEKKA rise                    |                 1 |    2 | Tiny mechanical click then continuous ascending electric capacitor whine, rising in pitch and power for the entire second, cut at apex before firing. |
| `voltekka-beam.wav`    | VOLTEKKA                                 |               1.2 |    1 | Focused laser cannon fires with a bright crack and dense sustained buzzing energy stream, fast decay.                                                 |
| `crack-tone.wav`       | Guard warning at crystal crack           |               0.8 |    1 | Continuous pure crystalline alarm glissando sweeping steadily upward in pitch to the final instant as a ring contracts.                               |
| `burst.wav`            | Daze burst                               |               0.8 |    1 | Crystal ruptures in a sudden concussive shockwave with glass debris and a short hollow resonance.                                                     |
| `blaster-voltekka.wav` | BLASTER VOLTEKKA                         |               1.6 |    1 | Massive simultaneous eruption of multiple roaring laser beams, deep explosive onset, layered searing plasma trails scattering outward.                |

## Where each clip plays

The entrance (17080) reuses `fly-by.wav` at tick 51 for the dive, `lance-slam.wav` at 82 for contact and `join.wav` at 147 as the armour separates. These three cues leave the spoken line clear.

The wiring of the 16 effects is data in `../game/spec.json`: the spec's `cues` put a clip at a tick of a script (`key: tick`, a tick is 10 ms) and replace the cast's stand-in sound that played there, and `memory.chime`, `memory.clang`, `memory.cut` and `memory.burn` name the four clips of the memory rule. The spec's `volumes` lowers the six lance clips (`lance-thrust` 0.7, `lance-slam` 0.65, `lance-split` 0.85, `join` 0.55, `lance-spin` 0.7, `fly-by` 0.75; the WAVs are untouched) so that each plays at the level of the swishes it replaces ("Timing and mix"). A clip is played once from its start (a new cue restarts it); none loops. Sound numbers are 20000 and up, in the order of the spec (`deltaSounds.test.ts` computes them from it); a voice clip that `sounds` maps ("Where each voice clip plays") has the donor number it maps instead.

| WAV                    | Plays at                                                                                                                                                                                                                                      | Replaces                                       |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `lance-thrust.wav`     | THRUST 178:10, OTHER TIP 180:10, DOWNWARD THRUST 182:9, 183:9, 184:9, BUTT-END JAB 185:8, LUNGE 17010:10, PASS 17020:8, BACK 17022:10, RIPOSTE 17060:16, CROSS GUARD 17065:0, SKY BREAK 17181:24, FLASHBACK's three cuts 17120:94, :110, :126 | RYUKO's swishes 37, 38 and 39                  |
| `lance-slam.wav`       | OVERHEAD SLAM 181:16, ROUND 17024:14, SKY BREAK 17181:422, CRASH INTRUDE's dive strike 17032:65                                                                                                                                               | swish 37                                       |
| `lance-split.wav`      | SPLIT 17012:8, LOW CUT 186:4, SKY BREAK 17181:157, :207, :257                                                                                                                                                                                 | swishes 38 and 39                              |
| `join.wav`             | JOIN 17014:16, SMALL JOIN 189:6, CROSS GUARD 17065:12                                                                                                                                                                                         | swish 37 and sound 26                          |
| `lance-spin.wav`       | LANCE WALL, up 17041:4 and walking 17042:4, once for every turn of the loop (60 ticks), SKY BREAK 17181:60                                                                                                                                    | nothing: LANCE WALL had no sound               |
| `fly-by.wav`           | CRASH INTRUDE's passes 17030:75 and 17031:51 and the dive's re-entry 17032:51, PAYBACK's crossing 17140:40, SKY BREAK 17181:116, :143, :193, :243, :390                                                                                       | swish 38 (17032:51 adds, nothing played there) |
| `lane-warning.wav`     | CRASH INTRUDE's lane line as it appears: 17030:24, 17031:0, 17032:0                                                                                                                                                                           | nothing                                        |
| `shards-burn.wav`      | `memory.burn`: shards he holds start to burn, once: VOLTEKKA 17110:0, FLASHBACK 17120:138, 17121:0 or a hit in its wind-up, BLASTER VOLTEKKA 17160:0, ECHO 17170:0, SKY BREAK 17180:0, the crack, PAYBACK's end                               | nothing                                        |
| `voltekka-charge.wav`  | BLASTER VOLTEKKA 17160:70 (1.0 s to the beams), SKY BREAK 17181:286                                                                                                                                                                           | sound 22, the cast's super flash               |
| `voltekka-beam.wav`    | VOLTEKKA 17110:0                                                                                                                                                                                                                              | sound 7                                        |
| `crack-tone.wav`       | THE CRACK 17150:20, as the ring starts to close (0.8 s to the burst)                                                                                                                                                                          | sound 22                                       |
| `burst.wav`            | THE CRACK 17150:100, SKY BREAK 17181:422                                                                                                                                                                                                      | sound 7                                        |
| `blaster-voltekka.wav` | BLASTER VOLTEKKA 17160:170, as the beams fire                                                                                                                                                                                                 | sound 7                                        |
| `shard-learned.wav`    | `memory.chime`: a move is learned (the second meeting)                                                                                                                                                                                        | sound 45 (the intro's name call, now silent)   |
| `catch-clang.wav`      | `memory.clang`: a learned move is caught (the freeze and riposte) or turned aside                                                                                                                                                             | sound 30                                       |
| `shot-cut.wav`         | `memory.cut`: a learned shot, or any object of the opponent's, is cut by the lance (the cut is no catch: no freeze, no riposte)                                                                                                               | sound 30                                       |

Where the ticket and the script disagree the script was followed, and the differences are these.

- `lane-warning.wav` is 0.177 s long, not the 0.5 s asked (the "Seconds requested" column is before editing). It plays when the lane line appears, 51 ticks before each pass, and is over long before the pass.
- VOLTEKKA fires at tick 0. BLASTER VOLTEKKA charges for 100 ticks (1.0 s) from tick 70 until its beams fire at tick 170. SKY BREAK uses the same charge at tick 286 before the dive at tick 390. The crack tone is 0.8 s and the ring takes 80 ticks (20 to 100), so it ends with the burst.
- LANCE WALL's loop was 12 ticks, so a sound at its start would restart every 0.12 s. Both scripts (17041 and 17042) now hold the loop's frames five times over, so the loop is the 60 ticks of one turn of `lance-spin.wav`.
- `shards-burn.wav` is the memory's own sound, not a script's cue: the rule plays it as shards he holds start to burn (every `burn` event, the one a move owes until it ends, and the end of PAYBACK, which burns what FULL RECALL kept), once for a burn, and not when he holds no shard (nothing shows burnt) or they burn already. At the crack (BLASTER begins with a `burn` at 17150:100) the shards he holds burn with the burst, so both play.
- `memory.cut` is new: before, a cut object played the catch's clang, so the rule could not give it its own sound. A cut now plays `shot-cut.wav`; a catch or a move turned aside still plays `catch-clang.wav`.
- His effects play at the level of the cast's sounds around them: the lance's `volumes` bring each clip to the swishes it replaces ("Timing and mix"), and the mixer plays all his sounds that are not voice at 0.35 (`voiceSounds`, below, makes him a voiced fighter), the swishes he keeps too, so the two keep their relation.

SKY BREAK keeps the attacker suspended through its first seven hits. The script plays impact 31 on the thrust, the first and third air passes and both crystal strikes. It plays impact 32 on the lift, second pass and dive. The held fighter alternates their own light and heavy hit sounds. The release plays their knockdown or KO cry.

## Where each voice clip plays

The spec maps RYUKO’s voice numbers to DELTA’s clips. His flinch, hit and knockdown play at 80% volume. The mixer lifts lines and KOs. A new vocal cue interrupts the fighter’s previous one, except that repeated hits let the same cry finish.

Which numbers are RYUKO's voice was worked out from the export, as SHUWA's were (`art/shuwa/sound/README.md`, `docs/evidence.md`): each sound's length, loudness and harmonic stripes, and the script that cues it. Every script and clip he can enter (his command table, chains, reactions, intro and result clips, and what they enter) was listed with the sounds it cues, and `deltaSounds.test.ts` drives the moves and checks that none plays.

| RYUKO's sound     | What it is, where he reaches it                                                                                                                                                               | Plays for him                                                            |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 6                 | punch 3's shout (OVERHEAD SLAM, 181 tick 8)                                                                                                                                                   | `voice-heavy`                                                            |
| 10                | Chuck's shout (PRY's lever, 197 tick 0)                                                                                                                                                       | `voice-heavy`                                                            |
| 12                | Hit Up's shout (VAULT, 200 tick 6); punch 2's and kick 2's too, which his own lack                                                                                                            | `voice-heavy`                                                            |
| 14                | the cry of a heavy hit, a pull, a toss, a launch away (12 reaction scripts, 14 clips)                                                                                                         | `voice-hit`                                                              |
| 15                | Launch down or twist                                                                                                                                                                          | `voice-knockdown`                                                        |
| 1                 | Refused super (250 and 251)                                                                                                                                                                   | `voice-flinch`                                                           |
| 16                | the KO (scripts 60, 60+5, 63 and 63+5, KO Normal, and 133; the clips `ko` and `musicAttack`)                                                                                                  | `voice-ko`                                                               |
| 7                 | the shout that opens her supers (FULL RECALL, 17130 tick 10)                                                                                                                                  | `voice-full-recall`, a cue (his beams and burst had it, and replaced it) |
| 45                | her name call in the entrance (scripts 32, 32+2, 32+3, 33, 34)                                                                                                                                | nothing: a cue silences it                                               |
| 2, 9, 4, 5, 8, 11 | RYUKO's beam supers' shouts (2, 9: 263 to 265, 278 to 280), MUSASHI's cries (4, 5: 257), kick 3's shout (8: 189, which his own lacks), Drill Punch's shout (11: 207, 215, 216, 222, 320, 322) | cued by no script he reaches: left as they are                           |

Sound 22, the flash that opens each of his supers, is an effect, as in SHUWA's table, and stays RYUKO's. The calls and shouts of his own moves, and the round's win line:

| WAV                          | Plays at                                                                            | Why there                                                                                                          |
| ---------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `voice-light.wav`            | THRUST 178:10, LOW CUT 186:4                                                        | the first blow of each chain, as its lance clip plays; RYUKO shouted none there                                    |
| `voice-medium.wav`           | OTHER TIP 180:10, HIGH CUT 188:5                                                    | the second blow, where RYUKO's 12 was                                                                              |
| `voice-heavy.wav`            | OVERHEAD SLAM 181:8, SMALL JOIN 189:6, VAULT 200:6, PRY 197:0, SKY BREAK 17181:390. | Chain finishers and Hit Up replace RYUKO’s 6, 8 and 12. PRY’s lever and SKY BREAK’s dive use the same effort.      |
| `voice-join.wav`             | 54 at 20, 55 at 110, 32 and 32+2 at 25                                              | “I won’t forget.” The two portraits speak in turn.                                                                 |
| `voice-flinch.wav`           | 1, hit, airHit, jumpHit and the light reaction poses                                | Short flinch                                                                                                       |
| `voice-hit.wav`              | 14 and the follow-up poses of 75 and 76                                             | Heavy hit                                                                                                          |
| `voice-knockdown.wav`        | 15, launchUp and sweep                                                              | Knockdown                                                                                                          |
| `voice-ko.wav`               | RYUKO's 16                                                                          | the KO                                                                                                             |
| `voice-win.wav`              | the win clip's frame 1 (`clip:win`), beside RYUKO's swish 39                        | the round win, as SHUWA's and TOPPA's lines                                                                        |
| `voice-riposte.wav`          | RIPOSTE 17060:0, CROSS GUARD 17065:0, SKY BREAK 17181:0                             | as the catch becomes the riposte (`catch-clang` plays at the catch, the tick before, and the thrust at 17060:16)   |
| `voice-voltekka.wav`         | VOLTEKKA 17110:0                                                                    | as the beam fires, where RYUKO's 7 was                                                                             |
| `voice-flashback.wav`        | FLASHBACK 17120:0                                                                   | the move's start, once: its cuts at 94, 110 and 126 and its end (17121) carry no call, so the call plays once      |
| `voice-full-recall.wav`      | FULL RECALL 17130:10 (replaces 7)                                                   | where RYUKO's super shout was                                                                                      |
| `voice-payback.wav`          | PAYBACK 17140:0                                                                     | as the shards flash, 0.4 s before he crosses; FULL RECALL ending, or its command entered again, plays it           |
| `voice-crack.wav`            | THE CRACK 17150:20                                                                  | 0.8 s from the tick the ring starts to close (with `crack-tone`) to the burst                                      |
| `voice-blaster-voltekka.wav` | BLASTER VOLTEKKA 17160:50                                                           | "Blaster" while he rises (ticks 50 to 143), "Voltekka" from about tick 197, 0.27 s into the beams that fire at 170 |
| `voice-echo.wav`             | ECHO 17170:0                                                                        | the move's start; the afterimage that repeats the last move plays its lance clips, not his voice                   |

Choices to know:

- **Entrance.** DELTA says “忘れない。” before the armored projection dives lance first. The spec still silences the donor’s name call (45).
- **Refused supers** keep the short grunt on sound 1.
- **ECHO's afterimage has no voice.** It repeats the move's scripts, sounds included, so it would shout the chain again and its first shout would cut off the call of the ECHO that made it. `match.ts` drops the sound events of a voice line from an afterimage (`isVoiceSound`); the lance clips still play.
- **A call is one cue,** on the tick of the move that begins it, and never on its parts (a chain's blows each have their own shout, as a chain's lance clips are).
- **Voice levels** are set in the WAV files.

## Timing and mix

- LANCE WALL plays a 600 ms one-shot with two passes of the same swish. The second is slightly quieter.
- The crystal warning rises for 800 ms. VOLTEKKA charge layers a lower, time-stretched version of that rise under the mechanical sound for the full 1,000 ms. The lane blip uses a faster fragment over the radar sound.
- The attack breaths and hit use one effort each. A short crossfade inside the sustained scream keeps the onset and release within 800 ms. The beam calls and scream target −14.8 dBFS RMS, the six spoken lines −16.6 and the attack efforts −16.2.
- Loudness (loudest 100 ms, RMS, dBFS; before the mixer). The cast's sounds a clip replaces: RYUKO's swishes 37, 38 and 39 at −14.1, −16.5 and −14.5; sound 7 (her super shout, the one VOLTEKKA's beam, the burst and BLASTER VOLTEKKA replace, which this paragraph first took for her beams) −5.0, 22 (the super flash) −11.4, 26 −9.5, 30 (her clang) −10.2 and 45 (her intro call) −13.1. Six of his clips were louder than the swishes they replace, by 2.4 to 5 dB (`lance-spin` replaces nothing and was as loud); `volumes` in the spec sets the six to the swishes' level, the WAVs untouched:

  | WAV                | as made | volume | with it |
  | ------------------ | ------: | -----: | ------: |
  | `lance-thrust.wav` |   −11.7 |   0.70 |   −14.8 |
  | `lance-slam.wav`   |   −10.8 |   0.65 |   −14.6 |
  | `lance-split.wav`  |   −12.9 |   0.85 |   −14.3 |
  | `join.wav`         |    −9.2 |   0.55 |   −14.4 |
  | `lance-spin.wav`   |   −11.2 |   0.70 |   −14.3 |
  | `fly-by.wav`       |   −12.4 |   0.75 |   −14.9 |

  The other ten are quieter than what they replace, or within 1 dB of it, and play as made: `voltekka-beam` −9.5, `burst` −11.1 and `blaster-voltekka` −8.5 (sound 7 is −5.0), `catch-clang` −10.6 and `shot-cut` −14.1 (sound 30, −10.2), `shard-learned` −12.4 (sound 45, −13.1), `voltekka-charge` −13.8 and `crack-tone` −15.1 (sound 22, −11.4), `lane-warning` −15.9 and `shards-burn` −11.7 replace nothing. `deltaSounds.test.ts` holds the six within 1 dB of the swishes. His voice has made the mixer play all of these, and the swishes he keeps, at 0.35 (below), which lowers them together.

- The loudest 100 ms of each clip in dBFS, compared with the donor reference before mixing.

  | WAV                          | as made | takes the place of (RYUKO's) | difference |
  | ---------------------------- | ------: | ---------------------------- | ---------: |
  | `voice-light.wav`            |   −11.7 | 12 (−5.8)                    |       −5.9 |
  | `voice-medium.wav`           |   −10.4 | 12 (−5.8)                    |       −4.6 |
  | `voice-heavy.wav`            |   −11.0 | 6 (−5.0), 10 and 12 (−5.8)   |       −5.2 |
  | `voice-join.wav`             |   −10.1 | 7 (−5.0)                     |       −5.1 |
  | `voice-flinch.wav`           |    −8.8 | 1 (−10.6)                    |       +1.8 |
  | `voice-hit.wav`              |    −8.2 | 14 (−7.5)                    |       −0.7 |
  | `voice-knockdown.wav`        |    −6.9 | 15 (−7.3)                    |       +0.4 |
  | `voice-ko.wav`               |    −7.8 | 16 (−6.7)                    |       −1.1 |
  | `voice-full-recall.wav`      |    −9.7 | 7 (−5.0)                     |       −4.7 |
  | `voice-riposte.wav`          |    −8.7 | 7 (−5.0)                     |       −3.7 |
  | `voice-echo.wav`             |   −11.3 | 7 (−5.0)                     |       −6.3 |
  | `voice-flashback.wav`        |    −9.8 | 7 (−5.0)                     |       −4.8 |
  | `voice-payback.wav`          |   −10.5 | 7 (−5.0)                     |       −5.5 |
  | `voice-voltekka.wav`         |   −11.2 | 7 (−5.0)                     |       −6.2 |
  | `voice-blaster-voltekka.wav` |    −7.5 | 7 (−5.0)                     |       −2.5 |
  | `voice-crack.wav`            |   −11.9 | 7 (−5.0)                     |       −6.9 |
  | `voice-win.wav`              |    −9.7 | 7 (−5.0)                     |       −4.7 |

  `deltaSounds.test.ts` limits each clip to 2 dB above its quietest donor reference. The lance and swishes keep their relative levels.

- FFmpeg decoded the takes to mono at 22,050 Hz. A 60 Hz high-pass removed rumble. Short fades and a soft limiter keep the 16-bit PCM files below −1 dBFS peak. Most effects target −15.8 dBFS RMS, the two high warnings −16.7, the beam −15 and BLASTER −14.
