"""SAIBA's game drawings: one shared-palette PNG per drawing and its anchor (art/saiba/game/, HPA-1051).

usage: python3 -I art/saiba/tools/game_art.py

The same code as TOPPA's (art/toppa/tools/game_art.py, which says what it does and why), run on her own folder: her
drawings come from `sprites/` (with `sprites/anchors.json`), the ones her `game/spec.json` and `game/moves.json` show,
written to `game/drawings/` with `game/anchors.json`. A full rebuild also packs the shared sprites and effects from `fx/`. The donor is RYUKO, whose export
the hover of each donor image is read from (`src/game/generated/assets.json`, which `bun run assets` writes).
"""
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location("shared_game_art", ROOT.parent / "toppa/tools/game_art.py")
shared = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(shared)

# The drawings made from another one's sprite, each with its own anchor: {drawing: sprite}. Each stands in for the donor
# images that hover higher or lower than the ones the original drawing stands in for: the launch pose 102, the Counter Hit's
# first image 304, the air dash's back (46), the double jump's fall (30), its air dash's first image (44), the bounce of a
# knockdown (62) and the ground dash's later images (14 to 16, above the first, 12).
COPIES = {"air-hit-up": "air-hit", "sword2-2-up": "sword2-2", "air-dash-back": "air-dash", "fall-low": "fall",
          "jump-3-low": "jump-3", "tumble-low": "tumble", "dash-up": "dash"}
# The most the hovers of the images one drawing stands in for may differ, DELTA's on the same donor.
MAX_SPREAD = 12

if __name__ == "__main__":
    shared.main(ROOT, COPIES, MAX_SPREAD)
