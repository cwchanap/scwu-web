"""DELTA's game drawings: one shared-palette PNG per drawing and its anchor (art/delta/game/, HPA-1008).

usage: python3 -I art/delta/tools/game_art.py

The same code as TOPPA's (art/toppa/tools/game_art.py, which says what it does and why), run on his own folder: his drawings
come from `sprites/` and `fx/`, the ones his `game/spec.json` and `game/moves.json` show (and the twins his armour swaps in),
written to `game/drawings/` with `game/anchors.json`, which gives each body drawing the point of its cord crystal too
(`crystal`, below). The donor is RYUKO, whose export the hover of each donor image is read
from (`src/game/generated/assets.json`, which `bun run assets` writes).
"""
import importlib.util
from pathlib import Path

import numpy as np
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location("shared_game_art", ROOT.parent / "toppa/tools/game_art.py")
shared = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(shared)

# The drawings made from another one's sprite, each with its own anchor: {drawing: sprite}. Each stands in for the donor images
# that hover higher or lower than the ones the original drawing stands in for: the launch pose 102 (10 px where the air hit
# 52 hovers 36), the Counter Hit's first image 304 (20 px where its next two do not), the air dash's back (46: 0 px, 40 for
# the way forward), the double jump's fall (30: 0 px, 31 for the jump's), its air dash's first image (44: 0, 28 for the jump's
# apex) and the bounce of a knockdown (62: 10 px, 30 for the launch's tumble). A body drawing's armour twin
# (spec.json `armour`) hovers as it does, so each of those has a twin copy too.
COPIES = {"air-hit-up": "air-hit", "tip-2-up": "tip-2", "air-dash-back": "air-dash", "armed-air-dash-back": "armed-air-dash",
          "fall-low": "fall", "armed-fall-low": "armed-fall", "jump-3-low": "jump-3", "armed-jump-3-low": "armed-jump-3",
          "tumble-low": "tumble"}
# The most the hovers of the images one drawing stands in for may differ: the crouch's (10 px: the land and the stand-up
# sit 10 px above the crouch proper) and the tumble's (11 px, with its bounce).
MAX_SPREAD = 12
# The two greens of his crystals (the game's colour schemes swap exactly these, game/ui/palettes.json).
CRYSTAL = ((0x38, 0xE0, 0x68), (0x18, 0xA0, 0x48))


def cord_crystal(pixels):
    """The middle of the crystal on his cord, [x, y] from the drawing's top left, or None (an effect has none). A plain
    drawing shows only that crystal; an armoured one shows the one on the helmet's brow too, above it, so it is the lowest of
    the crystal-coloured blobs (grown 2 px, so a crystal a pixel of another colour splits stays one)."""
    mask = np.zeros(pixels.shape[:2], bool)
    for colour in CRYSTAL:
        mask |= (pixels[..., 3] > 0) & np.all(pixels[..., :3] == colour, axis=-1)
    labels, count = ndimage.label(ndimage.binary_dilation(mask, iterations=2))
    blobs = [np.nonzero(mask & (labels == i)) for i in range(1, count + 1)]
    if not blobs:
        return None
    ys, xs = max(blobs, key=lambda b: b[0].mean())
    return [int(round(xs.mean())), int(round(ys.mean()))]


if __name__ == "__main__":
    shared.main(ROOT, COPIES, MAX_SPREAD, cord_crystal)
