"""DELTA's select and HUD art, as a stand-in (HPA-1008): the pieces the game reads go to art/delta/game/ui/.

    python3 -I art/delta/tools/ui.py          # name, portrait, tile and HUD face, colour schemes

The real select art, colour schemes and sounds are HPA-1011's. Until then everything here is cut from his own drawings by
this script, the same pixels every run:

- name: "DELTA" in the cast's nameplate lettering (art/shuwa/tools/select_art.py), 20 px high.
- portrait: his idle drawing at twice its size (nearest neighbour), 440 high as the cast's (RYUKO 447), cut to the 220 px
  width the select screen has room for: the 68 px cut is his back arm and coat tail, at the screen's left edge.
- tile and HUD face: his idle drawing's face, enlarged by whole pixels (none for the tile, twice for the HUD strip) and
  cut to 24 x 60 on the tile background and 70 x 21 across the eyes, framed by TILE_AT and HUD_AT below.
- palettes.json: every colour of the drawings the game uses, in eight schemes that are all his own colours (HPA-1011 gives him
  real ones). The drawings and the portrait take the table, so a rebuild of either must not change a colour it lacks.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "shuwa" / "tools"))
from select_art import lettering  # noqa: E402

sys.path.insert(0, str(HERE))
import game_art  # noqa: E402

ART = HERE.parent
GAME = ART / "game"
UI = GAME / "ui"
TILE, HUD = (24, 60), (70, 21)
TILE_BG = (40, 88, 152)  # the cast's tile background: SHUWA's and TOPPA's drawings', on multiples of 8
# Where the face is in the idle drawing (source px from its top left): the tile's window starts at TILE_AT and is
# TILE px of the drawing big (hair, brow, eye and cheek), the HUD strip's starts at HUD_AT and is HUD / 2 px big.
TILE_AT, TILE_SCALE = (74, 30), 1
HUD_AT, HUD_SCALE = (64, 52), 2
PORTRAIT_AT, PORTRAIT_SCALE, PORTRAIT = (34, 0), 2, (220, 440)
SCHEMES = ["Plain"] + [f"Plain {n}" for n in range(2, 9)]


def sprite(name):
    return Image.open(ART / "sprites" / f"{name}.png").convert("RGBA")


def scaled(im, k):
    return im.resize((round(im.width * k), round(im.height * k)), Image.NEAREST)


def window(im, at, scale, size):
    """The size-pixel window of im enlarged by `scale` whole pixels whose top left is the drawing's pixel `at`."""
    big = scaled(im, scale)
    return big.crop((at[0] * scale, at[1] * scale, at[0] * scale + size[0], at[1] * scale + size[1]))


def schemes():
    spec = json.loads((GAME / "spec.json").read_text(encoding="utf8"))
    colours = set()
    sprite_anchors = json.loads((ART / "sprites/anchors.json").read_text(encoding="utf8"))
    fx_anchors = json.loads((ART / "fx/anchors.json").read_text(encoding="utf8"))
    for name in game_art.shared.used(spec, GAME):
        sprite = game_art.COPIES.get(name, name)
        path = ART / "sprites" / f"{sprite}.png"
        # game_art's own test for an effect drawing (fx/), not his body's.
        effect = sprite not in sprite_anchors and name in fx_anchors
        if path.exists() and not effect:
            a = np.asarray(Image.open(path).convert("RGBA"))
            colours |= {"%02x%02x%02x" % tuple(int(v) for v in c) for c in a[a[..., 3] > 0][:, :3]}
    table = {"schemes": SCHEMES, "colors": {c: [c] * len(SCHEMES) for c in sorted(colours)}}
    (UI).mkdir(parents=True, exist_ok=True)
    (UI / "palettes.json").write_text(json.dumps(table, indent=2) + "\n")
    print(f"{len(colours)} colours x {len(SCHEMES)} schemes -> game/ui/palettes.json")


def pieces():
    UI.mkdir(parents=True, exist_ok=True)
    idle = sprite("idle")
    lettering("DELTA").save(UI / "name.png", optimize=True)
    window(idle, PORTRAIT_AT, PORTRAIT_SCALE, PORTRAIT).save(UI / "portrait.png", optimize=True)
    tile = Image.alpha_composite(Image.new("RGBA", TILE, (*TILE_BG, 255)), window(idle, TILE_AT, TILE_SCALE, TILE))
    tile.save(UI / "tile.png", optimize=True)
    window(idle, HUD_AT, HUD_SCALE, HUD).save(UI / "hud-face.png", optimize=True)
    print("game/ui/name.png, portrait.png, tile.png, hud-face.png")


if __name__ == "__main__":
    pieces()
    schemes()
