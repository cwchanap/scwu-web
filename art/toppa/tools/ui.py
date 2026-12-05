"""TOPPA's select and HUD art (HPA-1263): the pieces the game will read go to art/toppa/game/ui/, the scheme previews to
art/toppa/ui/schemes/. It runs on SHUWA's shared select-art code (art/shuwa/tools/select_art.py) and her own clean-up
(tools/toppa.py).

    python3 -I art/toppa/tools/ui.py name schemes      # drawn in code, no drawings needed
    python3 -I art/toppa/tools/ui.py variants          # out/raw/{portrait,face}-<v>.png -> out/ui/ (needs draw.sh ui)
    python3 -I art/toppa/tools/ui.py pick a b          # portrait a and face b -> game/ui/portrait.png, tile.png, hud-face.png

- name: the "TOPPA" lettering in the cast's nameplate style, 20 px high (game/ui/name.png).
- schemes: the seven alternate colour schemes: game/ui/palettes.json (each of her colours to its colour in all eight) and
  each scheme on her key drawing and SPIRAL pose, ui/schemes/{key,spiral}-<n>.png.
- variants: each drawn portrait and face cleaned up like her sprites (toppa.pixel), into out/ui/ (not committed).
  FRAMES holds a face drawing's tile and HUD framing where the default needs moving.
"""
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
# sprites, portrait, face tile and HUD face. A scheme recolours whole ramps (light, shadow, line): her jacket, her
# shorts and, in some, her hair. Everything else stays in all eight:
# - skin and the two goggle lens colours, which the game turns red while SPIRAL ON runs (the ticket's rule),
# - the hard hat: her amber irises sit close to its yellow, so most of her sprites' iris pixels came out in the hat's
#   two yellows (and a few hat edge pixels in amber); a hat colour would recolour her eyes too,
# - boots: their browns are also her holes, dirt and rubble effects (fx/), which must stay earth whatever she wears,
# - steel (wrench, hand drill, headlamp, goggle frames), gloves, black top, white cuffs and the red shades and cape.
CHANGES = ("jacket", "shorts", "hair")
SCHEMES = [  # scheme 1 is her own colours; each later scheme lists the ramps it changes (light, shadow, line)
    ("Crew blue", {}),
    ("Safety orange", {"jacket": ["f88028", "c05010", "602008"], "shorts": ["505888", "383868", "181838"]}),
    ("Forest", {"jacket": ["50a840", "307828", "183810"], "shorts": ["b8a070", "887848", "483820"],
                "hair": ["583828", "382018", "201008"]}),
    ("Night shift", {"jacket": ["585868", "383848", "181820"], "shorts": ["586078", "384058", "182030"],
                     "hair": ["484858", "303040", "101020"]}),
    ("Desert", {"jacket": ["d8b878", "a88848", "584020"], "shorts": ["786048", "584030", "302010"]}),
    ("Sakura", {"jacket": ["f888b8", "c85088", "682040"], "shorts": ["a8a0b8", "787088", "403850"],
                "hair": ["503060", "302040", "181028"]}),
    ("Teal", {"jacket": ["30b8b0", "108080", "083838"], "shorts": ["c8b890", "988860", "504828"]}),
    ("Violet", {"jacket": ["8058c8", "583890", "281850"], "shorts": ["585860", "404048", "202028"]}),
]
LENS = ["78d8f0", "2890c0"]


def hexes(ramp):
    tones, line = ramp
    return ["%02x%02x%02x" % c for c in [*tones, line]]


def scheme_table():
    ramps = dict(toppa.RAMPS, **toppa.SHADES)
    rows = {}
    for ramp in [*ramps.values(), *PIECE_RAMPS.values()]:
        for c in hexes(ramp):
            rows.setdefault(c, [c] * len(SCHEMES))
    for n, (_, change) in enumerate(SCHEMES):
        for name, colours in change.items():
            assert name in CHANGES, f"{name} is not a ramp a scheme may change"
            for old, new in zip(hexes(ramps[name]), colours, strict=True):
                rows[old][n] = new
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
    table = {"schemes": [name for name, _ in SCHEMES], "colors": rows}
    (GAME / "palettes.json").write_text(json.dumps(table, indent=2) + "\n")
    for n in range(1, len(SCHEMES)):
        for form in ("idle", "spiral"):
            out = UI / f"schemes/{'key' if form == 'idle' else form}-{n + 1}.png"
            recolour(ART / f"sprites/{form}.png", rows, n).save(out, optimize=True)
    print(f"{len(rows)} colours x {len(SCHEMES)} schemes -> game/ui/palettes.json, ui/schemes/")


def name():
    GAME.mkdir(parents=True, exist_ok=True)
    im = lettering("TOPPA")
    im.save(GAME / "name.png", optimize=True)
    print("game/ui/name.png", im.size)


# --- Portrait, face tile and HUD face ---------------------------------------------------------------------------
# Each drawing goes through her sprites' clean-up (toppa.pixel: her ramps, lens and drill rules). The portrait is
# pixelled at the cast's height; a face drawing twice, for the tile and for the HUD (select_art.face_pieces). Her head
# is bigger here than on her sprites, so the goggle rule's distances grow with it: her head (hard hat to chin) is 40%
# of her sprites' height, a third of a portrait's and about 70% of a face close-up's.
# Her sprites' ramps with a black top split nearer the drawings' own two blacks: the model paints the top at about
# 2c2c34 and 1c1c24, right between her sprites' 383840 and 202028, so at these sizes the top came out mottled.
PIECE_RAMPS = {**toppa.RAMPS, "ink": (toppa.hx("303038", "181820"), toppa.hx("101018")[0])}
PORTRAIT_H = 450
SPRITE_HEAD = 0.4 * toppa.HEIGHT
PORTRAIT_HEAD, FACE_HEAD = 1 / 3, 0.7
TILE_BG = (40, 88, 152)  # the drawings' background, snapped to the cast's multiples of 8, like SHUWA's tile
# Her face framing (select_art.DEFAULT_FRAME's keys): her face is broader than SHUWA's for its height, so brow to neck
# is 38 px of the tile, not his 50; then the face just fills the tile's width, the brim and goggle rims sit at the top,
# the eyes halfway down and the chin near the bottom. The HUD is 1.6 times the tile's scale (his 1.25), so her eyes
# fill the strip's height like the cast's. FRAMES moves it for one drawing.
FRAME = dict(face=38, hud=1.6)
FRAMES = {}


def raw(name):
    return np.asarray(Image.open(OUT / f"raw/{name}.png").convert("RGB"))


def pixel(rgb, height, head):
    """rgb pixelled at `height`, where her head is `head` of the figure's height."""
    spr, _, _ = toppa.pixel(rgb, height=height, reach=height * head / SPRITE_HEAD, ramps=PIECE_RAMPS)
    return spr


def face_pieces(name):
    """Her face tile and HUD face from one head close-up: her skin, and her amber irises split into two eyes."""
    def face(rgb, height):
        return pixel(rgb, height, FACE_HEAD)
    return cut_face(raw(name), face, toppa.RAMPS["skin"][0], toppa.RAMPS["amber"][0], TILE_BG,
                    {**FRAME, **FRAMES.get(name, {})})


def variants():
    (OUT / "ui").mkdir(parents=True, exist_ok=True)
    for f in sorted((OUT / "raw").glob("portrait-*.png")):
        spr = pixel(raw(f.stem), PORTRAIT_H, PORTRAIT_HEAD)
        toppa.check(spr, f.name, toppa.RAMPS)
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
