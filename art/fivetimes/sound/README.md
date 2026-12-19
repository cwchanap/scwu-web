# 5-TIMES · Voice and effects

HPA-1077 supplies 13 one-shots for HPA-1081. Pull the WAVs with `dvc pull art/fivetimes/game/sound.dvc`.
Keep the other 3-TIMES cues. No music or game wiring is included.

## Cue sheet

| WAV                           | Trigger                                                | Voice direction or effect                                | Seconds | RMS / peak (dBFS) | ElevenLabs take        |
| ----------------------------- | ------------------------------------------------------ | -------------------------------------------------------- | ------: | ----------------: | ---------------------- |
| `voice-one.wav`               | ONE                                                    | [shouting] ワンッ！                                      |   0.539 |     -11.5 / -1.59 | `ofY0JubLS3V0OEYR2jNI` |
| `voice-two.wav`               | TWO                                                    | [shouting] ツーッ！                                      |   0.643 |       -11 / -2.16 | `TlhUtIaeofyqQSZ2iWwp` |
| `voice-three.wav`             | THREE                                                  | [shouting] [intense] スリーッ！                          |   0.777 |     -10.5 / -1.82 | `4qh3zKYBVVzg2PQlZHZ1` |
| `voice-four.wav`              | FOUR                                                   | [shouting] [intense] フォーッ！                          |   0.737 |       -10 / -2.56 | `V1qHE8uZriqKPZeQu7Dd` |
| `voice-five.wav`              | FIVE! / recall                                         | [shouting] [furious] ファイヴーーッ！！                  |   1.319 |      -8.6 / -1.38 | `5AhdyvabG6Z3wyolXAyw` |
| `voice-catch-up.wav`          | CATCH UP                                               | [shouting] キャッチアップ！                              |   0.874 |      -9.8 / -1.25 | `S6WO0LYvZ586EYCikv5b` |
| `voice-five-times-faster.wav` | FIVE TIMES FASTER                                      | [shouting] [intense] ファイブ・タイムズ・ファスター！    |   1.471 |      -9.9 / -1.33 | `dxpC5uXG370IhCHw7QXY` |
| `voice-pin-5.wav`             | PIN 5                                                  | [shouting] ピン・ファイブ！                              |   0.837 |       -9.8 / -1.6 | `YYdcJa9MquhuJWVxCUjy` |
| `voice-five-point-comet.wav`  | FIVE-POINT COMET                                       | [shouting] [dramatic] ファイブポイント・コメットォッ！！ |   1.950 |      -9.5 / -1.38 | `s6ykcciU1Rzl40pWlPoX` |
| `voice-start.wav`             | Round start · Can you keep up with my speed?           | [confident] 私の速さに、ついてこられるか？               |   2.374 |      -10.5 / -1.3 | `zmw5FS8DL3kig0bjqlCG` |
| `voice-win.wav`               | Round win · Looks like you were chasing an afterimage. | [smug] 残像を追っていたようだな。                        |   2.017 |      -10.5 / -1.3 | `YBH3KvIBnrvhlMnKnLAm` |
| `wake-leave.wav`              | Leave one echo                                         | Soft, airy dash with a thin shimmer                      |   0.450 |       -22 / -6.78 | `VZubuljrc4s3mK0prJ4X` |
| `wake-return.wav`             | Recall one echo                                        | Short rising reverse whoosh ending in a hard stop        |   0.317 |    -24.5 / -14.08 | `SMSmafcGbdHF71l9H7mB` |

## Sound and mix

The [ElevenLabs session](https://elevenlabs.io/app/flows/5raL0CbrVcUWFO8ool7j) uses Takayuki Ito
(`ScPQKLRUjviCkw0qP47u`, `eleven_v4`) for all eleven Japanese readings. The performance approximates
3-TIMES's register and sharpens the commands. No original voice recording went into generation.
The two effects use `eleven_text_to_sound_v2`. The count and move names use Japanese pronunciations of
their English names. The round lines are new.

The game files are mono 22,050 Hz, 16-bit PCM. After trimming silence, the voice pitch was lowered by
about 1.6 semitones, the attacks tightened and the levels compressed with a soft peak limit.
The median voice RMS is −10.0 dBFS against −8.7 dBFS for a sample of 3-TIMES's 24 kHz calls.
The count builds from −11.5 to −8.6 dBFS. Play one return per recalled afterimage at the same gain.
Four simultaneous copies peak at −2.04 dBFS before other game sounds.
