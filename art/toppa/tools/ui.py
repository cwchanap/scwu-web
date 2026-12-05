"""TOPPA's select and HUD art (HPA-1263): the pieces the game will read go to art/toppa/game/ui/, the scheme previews to
art/toppa/ui/schemes/. It runs on SHUWA's shared select-art code (art/shuwa/tools/select_art.py) and her own clean-up
(tools/toppa.py).

    python3 -I art/toppa/tools/ui.py variants          # out/raw/{portrait,face}-<v>.png -> out/ui/ (needs draw.sh ui)
    python3 -I art/toppa/tools/ui.py pick a b          # portrait a and face b -> game/ui/portrait.png, tile.png, hud-face.png
    python3 -I art/toppa/tools/ui.py name schemes      # drawn in code (schemes after pick: it previews game/ui/portrait.png)

- name: the "TOPPA" lettering in the cast's nameplate style, 20 px high (game/ui/name.png).
- schemes: the seven alternate colour schemes: game/ui/palettes.json (each of her colours to its colour in all eight) and
  each scheme on her key drawing, SPIRAL pose and portrait, ui/schemes/{key,spiral,portrait}-<n>.png.
- variants: each drawn portrait and face cleaned up like her sprites (toppa.pixel), into out/ui/ (not committed).
  FRAMES holds a face drawing's tile and HUD framing where the default needs moving.
"""
import colorsys
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent.parent / "shuwa" / "tools"))
import toppa  # noqa: E402
from select_art import face_pieces as cut_face, lettering, recolour  # noqa: E402

ART = HERE.parent
UI = ART / "ui"
GAME = ART / "game/ui"
OUT = ART / "out"

# --- Colour schemes -------------------------------------------------------------------------------------------
# Every colour her clean-up paints (toppa.RAMPS, the SPIRAL look's red and PIECE_RAMPS' blacks), so the table covers her
# sprites, portrait, face tile and HUD face. A scheme moves her jacket and her hair, together: their two blues sit 8 to 32
# apart and the drawings mix them (on most sprites part of her hair came out in jacket colours and the jacket's folds in
# hair colours, on some most of it), so a scheme gives all six of their colours one hue and scales their saturation and
# lightness alike, which keeps each mixed pixel next to its neighbours' colour. Everything else stays in all eight:
# - skin and the two goggle lens colours, which the game turns red while SPIRAL ON runs (the ticket's rule),
# - the greys: her shorts, gloves and steel (wrench, hand drill, headlamp, goggle frames) mix the same way (the frames
#   and glove cuffs came out partly in shorts greys, the shorts' shading in glove and steel greys),
# - the hard hat: her amber irises sit close to its yellow, so most of her sprites' iris pixels came out in the hat's
#   two yellows (and a few hat edge pixels in amber); a hat colour would recolour her eyes too,
# - boots: their browns are also her holes, dirt and rubble effects (fx/), which must stay earth whatever she wears,
# - the black top, white cuffs and the red shades and cape.
FAMILY = ("jacket", "hair")
SCHEMES = [  # name, then the family's hue (degrees) and its saturation and lightness factors; scheme 1 is her own colours
    ("Crew blue", None, 1, 1),
    ("Safety orange", 25, 1.7, 1.05),
    ("Forest", 115, 0.9, 0.95),
    ("Night shift", 230, 0.12, 0.85),
    ("Desert", 38, 0.75, 1.15),
    ("Sakura", 335, 1.3, 1.25),
    ("Teal", 178, 1.0, 0.95),
    ("Violet", 268, 1.0, 1.0),
]
LENS = ["78d8f0", "2890c0"]


def hexes(ramp):
    tones, line = ramp
    return ["%02x%02x%02x" % c for c in [*tones, line]]


def shift(c, hue, sat, light):
    """rrggbb c with the scheme's hue, its saturation and lightness scaled, on the cast's multiples of 8."""
    if hue is None:
        return c
    _, lt, st = colorsys.rgb_to_hls(*(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)))
    rgb = colorsys.hls_to_rgb(hue / 360, min(1, lt * light), min(1, st * sat))
    return "".join("%02x" % min(248, round(v * 255 / 8) * 8) for v in rgb)


def scheme_table():
    ramps = dict(toppa.RAMPS, **toppa.SHADES)
    rows = {}
    for ramp in [*ramps.values(), *PIECE_RAMPS.values()]:
        for c in hexes(ramp):
            rows.setdefault(c, [c] * len(SCHEMES))
    for name in FAMILY:
        for c in hexes(ramps[name]):
            rows[c] = [shift(c, *scheme) for _, *scheme in SCHEMES]
    for c in ["%02x%02x%02x" % t for t in toppa.RAMPS["skin"][0]] + LENS:
        assert len(set(rows[c])) == 1, f"{c} must stay the same in every scheme"
    for old, row in rows.items():
        assert all(int(h[i:i + 2], 16) % 8 == 0 for h in row for i in (0, 2, 4)), row
        # only her goggles may show the lens colours, or SPIRAL ON would turn something else red
        assert old in LENS or not set(row) & set(LENS), f"{old} becomes a lens colour in some scheme"
    return rows


def schemes():
    rows = scheme_table()
    (UI / "schemes").mkdir(parents=True, exist_ok=True)
    GAME.mkdir(parents=True, exist_ok=True)
    table = {"schemes": [name for name, *_ in SCHEMES], "colors": rows}
    (GAME / "palettes.json").write_text(json.dumps(table, indent=2) + "\n")
    previews = {"key": ART / "sprites/idle.png", "spiral": ART / "sprites/spiral.png", "portrait": GAME / "portrait.png"}
    for n in range(1, len(SCHEMES)):
        for name, src in previews.items():
            recolour(src, rows, n).save(UI / f"schemes/{name}-{n + 1}.png", optimize=True)
    print(f"{len(rows)} colours x {len(SCHEMES)} schemes -> game/ui/palettes.json, ui/schemes/")


def name():
    GAME.mkdir(parents=True, exist_ok=True)
    im = lettering("TOPPA")
    im.save(GAME / "name.png", optimize=True)
    print("game/ui/name.png", im.size)


# --- Portrait, face tile and HUD face ---------------------------------------------------------------------------
# Each drawing goes through her sprites' clean-up (toppa.pixel: her ramps, lens and drill rules). The portrait is
# pixelled at the cast's height; a face drawing twice, for the tile and for the HUD (select_art.face_pieces). Her head
# is bigger here than on her sprites, so the goggle rule's distances grow with it, measured on each drawing
# (toppa.pixel's reach=None), and both lenses must come out as lenses (toppa.check's pair).
# Her sprites' ramps with a black top split nearer the drawings' own two blacks: the model paints the top at about
# 2c2c34 and 1c1c24, right between her sprites' 383840 and 202028, so at these sizes the top came out mottled.
PIECE_RAMPS = {**toppa.RAMPS, "ink": (toppa.hx("303038", "181820"), toppa.hx("101018")[0])}
# The cast's select portraits (FACES in src/instructions/moves.ts) are 219x453 at the median, and the space beside the
# grid is tight, so hers fits inside 220x450: pixelled at 450 high, or lower until it is no wider than 220.
PORTRAIT_W, PORTRAIT_H = 220, 450
TILE_BG = (40, 88, 152)  # the drawings' background, snapped to the cast's multiples of 8, like SHUWA's tile
# Her face framing (select_art.DEFAULT_FRAME's keys): her skin, brow to neck, is 46 px of the tile (SHUWA's 50; hers is
# broader for its height), so her face is about as big in the grid as the cast's close-ups: a little wider than the
# tile, the goggles' lower halves at the top, the eyes halfway down and the chin near the bottom. The HUD is 1.32 times
# the tile's scale (his 1.25), so her eyes fill the strip's height like the cast's. FRAMES moves it for one drawing.
FRAME = dict(face=46, hud=1.32)
FRAMES = {}


def raw(name):
    return np.asarray(Image.open(OUT / f"raw/{name}.png").convert("RGB"))


def pixel(rgb, height, name):
    """rgb pixelled at `height`, checked for both goggle lenses."""
    spr, _, _ = toppa.pixel(rgb, height=height, reach=None, ramps=PIECE_RAMPS)
    toppa.check(spr, f"{name} at {height} px", PIECE_RAMPS, pair=True)
    return spr


def face_pieces(name):
    """Her face tile and HUD face from one head close-up: her skin, and her amber irises split into two eyes."""
    return cut_face(raw(name), lambda rgb, height: pixel(rgb, height, name), toppa.RAMPS["skin"][0],
                    toppa.RAMPS["amber"][0], TILE_BG, {**FRAME, **FRAMES.get(name, {})})


def portrait(rgb, name):
    """The portrait drawing pixelled at PORTRAIT_H high, or lower until it fits PORTRAIT_W."""
    height = PORTRAIT_H
    while (spr := pixel(rgb, height, name)).shape[1] > PORTRAIT_W:
        height = height * PORTRAIT_W // spr.shape[1]
    return spr


def variants():
    (OUT / "ui").mkdir(parents=True, exist_ok=True)
    for f in sorted((OUT / "raw").glob("portrait-*.png")):
        spr = portrait(raw(f.stem), f.stem)
        Image.fromarray(spr, "RGBA").save(OUT / f"ui/{f.stem}.png")
        print(f"out/ui/{f.stem}.png", spr.shape[1::-1])
    for f in sorted((OUT / "raw").glob("face-*.png")):
        v = f.stem.split("-")[1]
        for piece, im in face_pieces(f.stem).items():
            im.save(OUT / f"ui/{piece}-{v}.png")
            print(f"out/ui/{piece}-{v}.png", im.size)


def pick(portrait, face):
    """Copy the owner's picks into game/ui/ (the committed pieces)."""
    GAME.mkdir(parents=True, exist_ok=True)
    Image.open(OUT / f"ui/portrait-{portrait}.png").save(GAME / "portrait.png", optimize=True)
    for piece, out in (("tile", "tile"), ("hud", "hud-face")):
        Image.open(OUT / f"ui/{piece}-{face}.png").save(GAME / f"{out}.png", optimize=True)
    print(f"game/ui/portrait.png <- {portrait}, game/ui/tile.png and game/ui/hud-face.png <- {face}")


if __name__ == "__main__":
    args = sys.argv[1:]
    if args[:1] == ["pick"]:
        pick(*args[1:3])
    else:
        steps = {"name": name, "schemes": schemes, "variants": variants}
        for arg in args:
            steps[arg]()
