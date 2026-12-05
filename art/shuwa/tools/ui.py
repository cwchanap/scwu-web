"""SHUWA's select and HUD art (HPA-1306): the pieces the game reads go to art/shuwa/game/ui/, the scheme previews to
art/shuwa/ui/schemes/.

    python3 art/shuwa/tools/ui.py name schemes      # drawn in code, no drawings needed
    python3 art/shuwa/tools/ui.py variants          # out/raw/{portrait,face}-<v>.png -> out/ui/ (needs draw.sh ui)
    python3 art/shuwa/tools/ui.py pick a b          # portrait a and face b -> game/ui/portrait.png, tile.png, hud-face.png

- name: the "SHUWA" lettering in the cast's nameplate style, 20 px high (game/ui/name.png).
- schemes: the seven alternate colour schemes: game/ui/palettes.json (each current colour to its colour in all eight)
  and each scheme's recoloured key drawings, ui/schemes/{base,giant}-<n>.png.
- variants: each drawn portrait and face cleaned up to the cast's pixel style (crisp.py), into out/ui/ (not committed)
  FRAMES holds each face drawing's tile and HUD framing.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import crisp  # noqa: E402
from select_art import face_pieces as cut_face, lettering, recolour  # noqa: E402
ART = HERE.parent
UI = ART / "ui"
GAME = ART / "game/ui"  # what the exporter reads, so inside the assets fingerprint
OUT = ART / "out"
BG = (40, 88, 156)  # the drawings' flat background (refs/base.png)


# --- Colour schemes -------------------------------------------------------------------------------------------
# Every colour his drawings use (the one palette of game/drawings), grouped by what it paints. A scheme recolours
# whole ramps (light, shadow, line). The chest lamp's blues never change, so its low-life red blink always reads;
# skin, hair, eyes, gloves, boots and the lantern stay too.
RAMPS = {
    "suit": ["f89820", "d85808", "782808"],  # orange coveralls (base form only)
    "stripes": ["e82028", "a81018", "580810"],  # the giant's red (giant only)
    "metal": ["e8e8f0", "b8b8c8", "888898", "404058"],  # hard hat, fin and the giant's silver body
    "body": ["c8d0e0"],  # the giant's main silver, also the reflective bands' shadow
}
SCHEMES = [  # scheme 1 is his current colours; each later scheme lists the ramps it changes
    ("Track orange", {}),
    ("Hi-vis lime", {"suit": ["c8e830", "88b010", "385010"], "stripes": ["30c048", "108830", "084018"]}),
    ("Fire crew", {"suit": ["e84030", "a81818", "500810"], "stripes": ["f8c028", "c07808", "603008"]}),
    ("Midnight", {"suit": ["686878", "404050", "181828"], "metal": ["a0a0b0", "707080", "505060", "202030"],
                  "body": ["8890a0"]}),
    ("Violet", {"suit": ["b868e8", "7830b0", "381060"], "stripes": ["d040d0", "882088", "400840"]}),
    ("Teal", {"suit": ["30c8a0", "108870", "084030"], "stripes": ["f88020", "c04808", "602008"]}),
    ("Rose", {"suit": ["f880b8", "c83880", "601838"], "stripes": ["f860a0", "b82868", "580830"]}),
    ("Black and gold", {"suit": ["484850", "282830", "101018"], "metal": ["f8f0c0", "d8b858", "989080", "584828"],
                        "body": ["f0d870"]}),
]
LAMP = ["68c8f8", "1870d8", "102868"]


def palette_colours():
    """The colours his game drawings use, in palette order (colour 0 is clear)."""
    used, pal = set(), None
    for f in sorted((ART / "game/drawings").glob("*.png")):
        im = Image.open(f)
        pal = im.getpalette()
        used |= {i for _, i in im.getcolors(256)}
    return ["%02x%02x%02x" % tuple(pal[i * 3:i * 3 + 3]) for i in sorted(used - {0})]


def scheme_table():
    rows = {c: [c] * len(SCHEMES) for c in palette_colours()}
    for n, (_, change) in enumerate(SCHEMES):
        for ramp, colours in change.items():
            for old, new in zip(RAMPS[ramp], colours, strict=True):
                rows[old][n] = new
    for c in LAMP:
        assert len(set(rows[c])) == 1, f"the lamp's {c} must not change"
    for row in rows.values():
        assert all(int(h[i:i + 2], 16) % 8 == 0 for h in row for i in (0, 2, 4)), row
    return rows


def schemes():
    rows = scheme_table()
    (UI / "schemes").mkdir(parents=True, exist_ok=True)
    table = {"schemes": [name for name, _ in SCHEMES], "colors": rows}
    (GAME / "palettes.json").write_text(json.dumps(table, indent=2) + "\n")
    for n in range(1, len(SCHEMES)):
        for form, key in (("base", "key-master-base"), ("giant", "key-master-powered")):
            recolour(ART / f"round7/{key}.png", rows, n).save(UI / f"schemes/{form}-{n + 1}.png", optimize=True)
    print(f"{len(rows)} colours x {len(SCHEMES)} schemes -> game/ui/palettes.json, ui/schemes/")


def name():
    im = lettering("SHUWA")
    im.save(GAME / "name.png", optimize=True)
    print("game/ui/name.png", im.size)


# --- Portrait, face tile and HUD face ---------------------------------------------------------------------------
# Each drawing goes through crisp.py like his sprites. The portrait is scaled to the cast's height; a face drawing
# is scaled twice: so his face fills the 60 px tile, and a quarter larger for the 70 px HUD strip across his eyes.
# His sprites' ramps, less the silver's third tone: at these sizes it is the grey's light tone again (136 against
# 144), and the two speckle his gloves and boots.
PIECE_RAMPS = {**crisp.RAMPS, "silver": ([(232, 232, 240), (184, 184, 200)], (64, 64, 88))}
PORTRAIT_H = 450
TILE_BG = (40, 88, 152)  # the drawings' background, snapped to the cast's multiples of 8
# Per face drawing, its tile and HUD framing (select_art.DEFAULT_FRAME's keys), set by eye where a drawing needs it.
FRAMES = {}


def raw(name):
    return np.asarray(Image.open(OUT / f"raw/{name}.png").convert("RGB"))


def face_pieces(name):
    """His face tile and HUD face from one head close-up: his skin, and his navy irises split into two eyes."""
    def pixel(rgb, height):
        return crisp.sprite(rgb, BG, height=height, ramps=PIECE_RAMPS)[0]
    return cut_face(raw(name), pixel, crisp.RAMPS["skin"][0], crisp.RAMPS["navy"][0], TILE_BG, FRAMES.get(name))


def variants():
    (OUT / "ui").mkdir(parents=True, exist_ok=True)
    for f in sorted((OUT / "raw").glob("portrait-*.png")):
        spr, _, _ = crisp.sprite(raw(f.stem), BG, height=PORTRAIT_H, ramps=PIECE_RAMPS)
        Image.fromarray(spr, "RGBA").save(OUT / f"ui/{f.stem}.png")
        print(f"out/ui/{f.stem}.png", spr.shape[1::-1])
    for f in sorted((OUT / "raw").glob("face-*.png")):
        v = f.stem.split("-")[1]
        for piece, im in face_pieces(f.stem).items():
            im.save(OUT / f"ui/{piece}-{v}.png")
            print(f"out/ui/{piece}-{v}.png", im.size)


def pick(portrait, face):
    """Copy the owner's picks into game/ui/ (the committed pieces)."""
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
