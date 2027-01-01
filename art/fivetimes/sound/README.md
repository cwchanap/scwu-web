# 5-TIMES · Original voice and wake effects

HPA-953 supersedes the generated dialogue in HPA-1077. Both forms use the existing 3-TIMES
performance. HPA-1081 wires the cues below using the donor's exported `times` sound indices.
Keep all other donor cues. The names in the table are labels from `30 3-TIMES.PLAYER`.

## Dialogue

The five steps use escalating attack calls. The numbers are move names and are not spoken.
Keep the original round-start and victory scripts, including their alternate lines.

| Trigger           | Donor index | Archive label      | Linear gain |
| ----------------- | ----------: | ------------------ | ----------: |
| ONE               |           8 | ATT OSOI           |        0.32 |
| TWO               |           3 | ATT AMAINA         |        0.35 |
| THREE             |           5 | ATT JAMAOSURUNA    |        0.39 |
| FOUR              |           6 | ATT JOKUGEKISASERU |        0.45 |
| FIVE!             |           2 | ATT AHHHH          |        0.70 |
| CATCH UP          |           8 | ATT OSOI           |        0.48 |
| FIVE TIMES FASTER |          20 | SUP MEIERUZO       |        0.54 |
| PIN 5             |           4 | ATT IKEI           |        0.54 |
| FIVE-POINT COMET  |           7 | ATT KOREDEOWARI    |        0.58 |
| Round start       |          30 | WIN WADASHI WINME  |        0.54 |
| Victory (default) |          23 | WIN ATTANA         |        0.54 |

Use per-event gains. Index 8 is quieter on ONE than on CATCH UP. Replace competing attack calls
on those steps and let the next step interrupt the previous line. The five isolated calls measure
−20.04, −17.82, −16.92, −15.95 and −10.88 dBFS RMS at these gains. Classify the calls by event
because donor sounds do not have the authored `voice-` filename prefix. Avoid applying an extra
generic effect gain to the dialogue or wake sounds.

## Commander entrance

Action 18130 uses four original Sound effects from the same DVC directory as the wake.
The charge and combat moves keep their old sounds. The five pulses share a single clip
so the next pulse can overlap the previous decay without restarting its channel.
During a mirror entrance the two players share the gain of each simultaneous cue.

| Tick | Clip                    | Event                        | Gain |
| ---: | ----------------------- | ---------------------------- | ---: |
|    0 | `commander-descent.wav` | Thrusters and braking        | 0.57 |
|   60 | `commander-landing.wav` | Metal impact and shockwave   | 0.68 |
|   68 | `commander-star.wav`    | Five pulses, 80 ms apart     | 0.26 |
|   87 | Original voice 30       | Round-start line             | 0.54 |
|  139 | `commander-axe.wav`     | Plasma sweep into the salute | 0.42 |

## Wake effects

Pull `art/fivetimes/game/sound.dvc` with DVC. Alongside the entrance clips it contains these unchanged mono 22,050 Hz
16-bit PCM effects from the [ElevenLabs session](https://elevenlabs.io/app/flows/5raL0CbrVcUWFO8ool7j).

| File              | Trigger         | Seconds | ElevenLabs take        |
| ----------------- | --------------- | ------: | ---------------------- |
| `wake-leave.wav`  | Leave an echo   |   0.450 | `VZubuljrc4s3mK0prJ4X` |
| `wake-return.wav` | Recall the wake |   0.317 | `SMSmafcGbdHF71l9H7mB` |

Play one return per recall. Use **0.50, 0.67, 0.83 or 1.00** for one to four echoes respectively.
Skip the effect for zero. The scene restarts duplicate requests for an owner and key, so set the
gain on each playback even when reusing a cached sound.

At 48 kHz with four echoes starting alongside the call, the combined sample peaks are −2.55 dBFS
for FIVE!, −3.28 for CATCH UP and −2.25 for FIVE-POINT COMET. Across all twelve mixes, the sum
of the individual peak magnitudes measured at 4× oversampling stayed below 0.90. This leaves
headroom for timing differences. The check excludes music, hits and other fighters.
