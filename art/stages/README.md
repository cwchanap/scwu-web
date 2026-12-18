# B.R. stage backgrounds

Four new backgrounds for B.R. (HPA-1235): two for B.R. LONG, two for B.R. CHAOS. `game/<stage>.png` is what the game
reads: one flat 256-colour palette PNG per stage, at its size in source pixels. `game/stages.json` names each stage and
the original stage whose music it plays; `scripts/authored_stages.py` exports them after the 18 originals (HPA-1236).

| Stage          | File                 | Mode       | Size       |
| -------------- | -------------------- | ---------- | ---------- |
| Expo Skybridge | `game/skybridge.png` | B.R. LONG  | 1280 × 960 |
| Summer Shore   | `game/beach.png`     | B.R. LONG  | 1280 × 960 |
| Z Carrier Deck | `game/deck.png`      | B.R. CHAOS | 1920 × 960 |
| Chaos Rift     | `game/rift.png`      | B.R. CHAOS | 1280 × 960 |

Every background keeps the game's stage rules: the floor's back edge is one straight line between rows 846 and 870
(fighters' feet are at 904) with nothing standing in front of it, no fighters, HUD, frame or watermark, only the
lettering the design names, a calmer band from row 600 to the floor, and a simpler top half.

## How they were made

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

`source/`, `refs/` and `game/*.png` are DVC-tracked (`art/README.md`, "Binaries in DVC"); `out/` is scratch.
