# B.R. stages

LONG and CHAOS draw from the same eight stages. Each has a flat 256-colour PNG and its own instrumental theme
in `game/`. The stage key names both files. `game/stages.json` gives the display name and the original stage whose
scripts control when the music starts and stops. `scripts/authored_stages.py` exports them after the 18 originals.

| Stage          | Key           | Size       | Theme                             | BPM |
| -------------- | ------------- | ---------- | --------------------------------- | --- |
| Expo Skybridge | `skybridge`   | 1280 × 960 | Orchestral overture and piano     | 144 |
| Summer Shore   | `beach`       | 1280 × 960 | Surf guitar and samba funk        | 132 |
| Z Carrier Deck | `deck`        | 1920 × 960 | Japanese power metal              | 180 |
| Chaos Rift     | `rift`        | 1280 × 960 | Dark chamber orchestra            | 168 |
| Lantern Ferry  | `hanami`      | 1280 × 960 | Shamisen, shinobue and taiko rock | 144 |
| Petal Line     | `lasttrain`   | 1280 × 960 | Shinobue, koto, strings and taiko | 136 |
| Eclipse Throne | `orrery`      | 1280 × 960 | Symphonic metal and pipe organ    | 152 |
| Thunder Bell   | `thunderbell` | 1280 × 960 | Taiko, shamisen and rock guitar   | 150 |

Keep future themes free of electronic music. Petal Line uses the pace of Sakura Night with an acoustic ensemble and no jazz.

The themes were generated with ElevenLabs Music v2, trimmed to whole bars and crossfaded for looping.
They are peak-limited to about −10.9 LUFS with true peaks below full scale, close to the original loops'
−10.5 LUFS average. DVC tracks each background PNG and stereo MP3 (48 kHz, 160 kbps) separately.
Run `bun run assets:pull` to fetch both files for every stage.
The exporter publishes them as `sounds/<key>.mp3` for on-demand loading.

Every background keeps the game's stage rules: the floor's back edge is one straight line between rows 846 and 870
(fighters' feet are at 904) with nothing standing in front of it, no fighters, HUD, frame or watermark, only the
lettering the design names, a calmer band from row 600 to the floor, and a simpler top half.

## The four night stages

Lantern Ferry and Petal Line take their palette from Sakura Night. Eclipse Throne and Thunder Bell use the red
and gold architecture of Alpha’s ZM Office T2 as inspiration. The artwork was generated with ImageGen and
reframed for the 640 × 480 gameplay camera. The landmarks sit in the lower half of each 1280 × 960 image
so they stay visible during ground combat. The fighting strip starts at row 856 in all four.

## How the first four backgrounds were made

1. **First pass** (1 Dec 2026): `draw.sh` repainted each layout sketch (`refs/<stage>.png`, from the design's flat
   concepts) with two of the game's own backgrounds as style references, two candidates per stage, with codex
   (`ENGINE=codex`) or the OpenAI Images edit API. `tools/finish.py` fits candidates to game size for review. The owner
   picked `skybridge-b`, `beach-a`, `deck-b` and `rift-b`; those four drawings (1536 × 1024, as drawn) are `source/`.
2. **Fix pass** (HPA-1235, codex on 18 Dec 2026): `fix.sh` redraws only what the review asked for, from `source/`
   (inputs by `tools/fixes.py`). `placard`: the 最後尾 placard drawn into a 1024 × 1024 crop of the Skybridge queue
   (`source/placard.png`, variant a). `deck`: Z Carrier Deck repainted at 2:1; codex's image tool made it only 1774 × 887
   (`source/deck.png`), so `deck-left` and `deck-right` also drew it as two overlapping 3:2 tiles, each larger
   than the stage needs (`source/deck-left.png`, `deck-right.png`).
3. **Build**: `tools/build.py` makes `game/<stage>.png` from `source/`: each stage's crop, the placard pasted back over
   its crop (only round the girl and her placard; the rest of the redraw is left out), and calm boxes, where busy detail
   behind the fighters (the Skybridge queue, dimmed as backlit; the Shore crowd and idols, paled) loses contrast and
   saturation. The deck is the two tiles joined at x 1282 above the floor and the 2:1 drawing below the hazard band
   (the tiles cut the bay numbers at the bottom edge); the three line up within a pixel. Chaos Rift is used as drawn,
   10 rows shorter so its floor edge sits at 854.
4. **Review**: `tools/view.py` stands cast sprites in front at the game's feet row (`out/preview/`; needs
   `bun run assets`).

```sh
cd art/stages
ENGINE=codex VARIANTS="a b" bash fix.sh placard deck   # out/fix/<job>-<variant>.png; copy the chosen ones into source/
python3 tools/build.py                                 # game/*.png and out/preview/<stage>.jpg
python3 tools/view.py                                  # out/preview/view-*.png, full-*.png, views.png
```

`source/`, `refs/`, `game/*.png` and `game/*.mp3` are DVC-tracked (`art/README.md`, "Binaries in DVC"); `out/` is scratch.
