"""DELTA's select and HUD art (HPA-1006): the pieces the game reads go to art/delta/game/ui/, the scheme previews to
art/delta/ui/schemes/. It runs on SHUWA's shared select-art code (art/shuwa/tools/select_art.py) and his own clean-up
(tools/delta.py).

    python3 -I art/delta/tools/ui.py variants          # out/raw/{portrait,face}-<v>.png -> out/ui/ (inputs: see art/delta/ui/README.md)
    python3 -I art/delta/tools/ui.py pick k a          # portrait k and face a -> game/ui/portrait.png, tile.png, hud-face.png
    python3 -I art/delta/tools/ui.py name schemes      # drawn in code (schemes after pick: it previews game/ui/portrait.png)

- name: the "DELTA" lettering in the cast's nameplate style, 20 px high (game/ui/name.png).
- schemes: the seven alternate colour schemes: game/ui/palettes.json (each of his colours to its colour in all eight) and
  each scheme on his two key sprites and his portrait, ui/schemes/{armed,plain,portrait}-<n>.png.
- variants: each drawn portrait and face cleaned up like his sprites (delta.pixel), into out/ui/ (not committed), and
  out/ui/picks.png, the sheet the owner picks from. FRAMES holds a face drawing's tile and HUD framing where the default
  needs moving.
"""
import colorsys
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent.parent / "shuwa" / "tools"))
import delta  # noqa: E402
from select_art import face_pieces as cut_face, lettering, recolour  # noqa: E402

ART = HERE.parent
UI = ART / "ui"
GAME = ART / "game/ui"
OUT = ART / "out"

# --- Colour schemes -------------------------------------------------------------------------------------------
# Every colour his clean-up paints (delta.RAMPS), so the table covers his sprites, portrait, face tile and HUD face. A scheme
# moves three families, each as one: his black (hair, bodysuit, trousers and boots: one ramp, the model draws them alike),
# the white (the cosplay, his lab coat, the hair's streak, the tag and the eye whites: one ramp) and the cosplay red. Each
# family's colours take the scheme's hue and saturation and keep their own lightness, scaled, so the ramp's tones stay in
# order and a mixed pixel stays next to its neighbours' colour. The white's light tone stays light in every scheme (its
# lightness factor at least 0.85), so his eye whites and glints still read. Everything else stays in all eight:
# - skin and his amber irises,
# - the two crystal colours, which the game turns dark while he cannot catch a move and white in FULL RECALL, and the two
#   vent colours, which BLASTER lights green: the game swaps exactly those colours, so no scheme may make another colour
#   one of them (checked below), and no scheme is mostly green, because BLASTER tints him green,
# - the steel (his wrist cuffs and chains, the ponytail's ring, the lance's blades) and the ink lines.
FAMILY = ("black", "white", "red")
SCHEMES = [  # name, then per family (hue in degrees, saturation, lightness factor) or None for his own colours
    ("Subject", None, None, None),
    ("Midnight", (222, 0.45, 1.15), (208, 0.30, 1.0), (32, 0.85, 1.25)),
    ("Ash", (0, 0.0, 1.9), (40, 0.10, 0.97), (214, 0.70, 1.1)),
    ("Royal", (276, 0.42, 1.15), (268, 0.28, 1.0), (46, 0.85, 1.3)),
    ("Rust", (24, 0.38, 1.15), (38, 0.38, 0.97), (16, 0.85, 1.15)),
    ("Sakura", (326, 0.30, 1.2), (342, 0.45, 1.0), (318, 0.70, 1.15)),
    ("Shadow", (0, 0.0, 0.75), (222, 0.10, 0.85), (280, 0.60, 1.3)),
    ("Crimson", (350, 0.45, 1.05), (220, 0.06, 0.95), (6, 0.15, 0.55)),
]
FIXED = ("skin", "eye", "crystal", "vent", "steel", "ink")
TELLS = ("crystal", "vent")  # the colours the game swaps: they stay put and nothing else may become one


def hexes(ramp):
    tones, line = ramp
    return ["%02x%02x%02x" % c for c in [*tones, line]]


def shift(c, scheme):
    """rrggbb c in the scheme's hue and saturation, its lightness scaled, on the cast's multiples of 8."""
    if scheme is None:
        return c
    hue, sat, light = scheme
    _, lt, _ = colorsys.rgb_to_hls(*(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)))
    rgb = colorsys.hls_to_rgb(hue / 360, min(0.97, lt * light), sat)
    return "".join("%02x" % min(248, round(v * 255 / 8) * 8) for v in rgb)


def scheme_table():
    rows = {}
    for ramp in delta.RAMPS.values():
        for c in hexes(ramp):
            rows.setdefault(c, [c] * len(SCHEMES))
    for f, name in enumerate(FAMILY):
        for c in hexes(delta.RAMPS[name]):
            rows[c] = [shift(c, scheme[f]) for _, *scheme in SCHEMES]
    tells = {c for name in TELLS for c in hexes(delta.RAMPS[name])}
    for name in FIXED:
        for c in hexes(delta.RAMPS[name]):
            assert len(set(rows[c])) == 1, f"{c} ({name}) must stay the same in every scheme"
    for old, row in rows.items():
        assert all(int(h[i:i + 2], 16) % 8 == 0 for h in row for i in (0, 2, 4)), row
        assert old in tells or not set(row) & tells, f"{old} becomes a crystal or vent colour in some scheme"
    for name in FAMILY:  # each family's tones keep their order in every scheme, so its shading still reads
        for n in range(len(SCHEMES)):
            lum = [sum(int(rows[c][n][i:i + 2], 16) * w for i, w in ((0, .299), (2, .587), (4, .114)))
                   for c in hexes(delta.RAMPS[name])]
            assert lum == sorted(lum, reverse=True), (name, SCHEMES[n][0], lum)
    return rows


def schemes():
    rows = scheme_table()
    (UI / "schemes").mkdir(parents=True, exist_ok=True)
    GAME.mkdir(parents=True, exist_ok=True)
    table = {"schemes": [name for name, *_ in SCHEMES], "colors": rows}
    (GAME / "palettes.json").write_text(json.dumps(table, indent=2) + "\n")
    previews = {"armed": ART / "sprites/armed-idle.png", "plain": ART / "sprites/idle.png", "portrait": GAME / "portrait.png"}
    for n in range(1, len(SCHEMES)):
        for name, src in previews.items():
            recolour(src, rows, n).save(UI / f"schemes/{name}-{n + 1}.png", optimize=True)
    print(f"{len(rows)} colours x {len(SCHEMES)} schemes -> game/ui/palettes.json, ui/schemes/")


def name():
    GAME.mkdir(parents=True, exist_ok=True)
    im = lettering("DELTA")
    im.save(GAME / "name.png", optimize=True)
    print("game/ui/name.png", im.size)


# --- Portrait, face tile and HUD face ---------------------------------------------------------------------------
# Each drawing goes through his sprites' clean-up (delta.pixel: his ramps, two_tone(), the vent and crystal rules). A
# portrait is pixelled at the cast's height, its vents' blob sizes grown by its area against his sprites'; a face drawing
# twice, for the tile and for the HUD (select_art.face_pieces). Drawings in the cosplay must show both crystal tones and,
# with his shoulders in them, the vents; the plain ones show the cord crystal.
# The cast's select portraits (FACES in src/instructions/moves.ts) are 219x453 at the median (RYUKO's 195x447), and the
# select screen pins a portrait's right edge, so a wider one runs off the screen's left: his fits inside 220x450, pixelled
# at 450 high, or lower until it is no wider than 220. The prompts ask for a figure under half as wide as it is tall, so it
# keeps the full height. FULL_HEIGHT portraits skip the fit: the owner picked his key fighting stance (13 Dec, "he is a
# boss") at the full 450 high, 312 wide, so the screen cuts his rear hand, ponytail and back blade at its left edge.
PORTRAIT_W, PORTRAIT_H = 220, 450
TILE_BG = (40, 88, 152)  # the drawings' background, snapped to the cast's multiples of 8, like SHUWA's and TOPPA's tiles
# The variants drawn before (no new drawing): his win drawings of HPA-1005 (out/raw/, which tools/build.py reads too) are
# full-height portraits as they are, lance and crystal in hand, and his two key drawings hold his face large enough for the
# tile and the HUD. Any new drawing saved as out/raw/{portrait,face}-<v>.png joins them, and wins over a built-in source of
# the same name.
SOURCES = {"portrait-a": OUT / "raw/armed-win.png", "portrait-b": OUT / "raw/win.png", "portrait-k": ART / "refs/key.png",
           "face-a": ART / "refs/key.png", "face-b": ART / "refs/plain.png"}
PLAIN = {"portrait-b", "face-b"}  # in his own clothes, no helmet
FULL_HEIGHT = {"portrait-k"}  # kept at PORTRAIT_H however wide
# His face framing (select_art.DEFAULT_FRAME's keys): his skin, brow to neck, is 38 px of the tile (SHUWA's 50, TOPPA's 46:
# his face is long and narrow), centred halfway across it so the scar on his nose shows, the eyes halfway down. In the
# helmet the HUD strip is at the tile's scale with the eyes 85% down it, so the brow crystal (one of the colours the game
# swaps) shows above them; plain, it is the cast's (1.25 times the tile, the eyes 60% down). FRAMES moves it for one drawing.
FRAME = dict(face=38, left=0.5, hud=1.0, hud_eyes=0.85)
FRAMES = {"face-b": dict(hud=1.25, hud_eyes=0.6)}


def raw(name):
    path = OUT / f"raw/{name}.png"
    return np.asarray(Image.open(path if path.exists() else SOURCES[name]).convert("RGB"))


def drawn(kind):
    """The names of every variant of `kind` (portrait or face) there is a drawing for."""
    names = {n for n, path in SOURCES.items() if n.startswith(kind) and path.exists()}
    return sorted(names | {f.stem for f in (OUT / "raw").glob(f"{kind}-*.png")})


def pixel(rgb, height, name, body):
    """rgb pixelled at `height`; body: a full figure (the portraits), whose vents' blob sizes grow with its area."""
    armour = name not in PLAIN
    area = (height / delta.HEIGHT) ** 2 if body else 1.0
    # no blob of a head close-up is a vent (they sit on his shoulders), so it is cleaned up as a plain drawing
    spr, _, _ = delta.pixel(rgb, height=height, armour=armour and body, area=area)
    if body or armour:  # the brow crystal on a face in the helmet; on a plain face the cord crystal is under the cut
        delta.check(spr, f"{name} at {height} px", armour=armour and body)
    return spr


def face_pieces(name):
    """His face tile and HUD face from one head close-up: his skin, and his amber irises split into two eyes."""
    return cut_face(raw(name), lambda rgb, height: pixel(rgb, height, name, False), delta.RAMPS["skin"][0],
                    delta.RAMPS["eye"][0], TILE_BG, {**FRAME, **FRAMES.get(name, {})})


def portrait(rgb, name):
    """The portrait drawing pixelled at PORTRAIT_H high, or lower until it fits PORTRAIT_W (FULL_HEIGHT ones never shrink)."""
    height = PORTRAIT_H
    while (spr := pixel(rgb, height, name, True)).shape[1] > PORTRAIT_W and name not in FULL_HEIGHT:
        height = height * PORTRAIT_W // spr.shape[1]
    return spr


def variants():
    (OUT / "ui").mkdir(parents=True, exist_ok=True)
    for name in drawn("portrait"):
        spr = portrait(raw(name), name)
        Image.fromarray(spr, "RGBA").save(OUT / f"ui/{name}.png")
        print(f"out/ui/{name}.png", spr.shape[1::-1])
    for name in drawn("face"):
        v = name.split("-", 1)[1]
        for piece, im in face_pieces(name).items():
            im.save(OUT / f"ui/{piece}-{v}.png")
            print(f"out/ui/{piece}-{v}.png", im.size)
    sheet()


def sheet(zoom=2, face_zoom=3):
    """out/ui/picks.png: each portrait in its 220x450 slot, right edge pinned as the select screen does, and each face's
    tile and HUD strip `face_zoom` times bigger, all at `zoom`, on the tile blue."""
    ports = drawn("portrait")
    faces = [n.split("-", 1)[1] for n in drawn("face")]
    pad, label, fw = 12, 14, (24 + 6 + 70) * face_zoom
    w = max(len(ports) * (PORTRAIT_W + pad), len(faces) * (fw + pad)) + pad
    h = label + PORTRAIT_H + pad + label + 60 * face_zoom + pad
    out = Image.new("RGBA", (w, h), (*TILE_BG, 255))
    draw = ImageDraw.Draw(out)
    for i, name in enumerate(ports):
        x = pad + i * (PORTRAIT_W + pad)
        draw.rectangle((x, label, x + PORTRAIT_W - 1, label + PORTRAIT_H - 1), outline=(24, 40, 80, 255))
        im = Image.open(OUT / f"ui/{name}.png")
        cut = max(0, im.width - PORTRAIT_W)  # the screen cuts a wider one at its left edge
        out.alpha_composite(im.crop((cut, 0, im.width, im.height)), (x + PORTRAIT_W - im.width + cut, label + PORTRAIT_H - im.height))
        draw.text((x + 2, 1), f"portrait {name.split('-', 1)[1].upper()}  {im.width}x{im.height}", fill=(255, 255, 255, 255))
    y = label + PORTRAIT_H + pad
    big = lambda im: im.resize((im.width * face_zoom, im.height * face_zoom), Image.NEAREST)
    for i, v in enumerate(faces):
        x = pad + i * (fw + pad)
        draw.text((x + 2, y), f"face {v.upper()}: tile, HUD", fill=(255, 255, 255, 255))
        out.alpha_composite(big(Image.open(OUT / f"ui/tile-{v}.png")), (x, y + label))
        out.alpha_composite(big(Image.open(OUT / f"ui/hud-{v}.png")), (x + 30 * face_zoom, y + label))
    out.resize((w * zoom, h * zoom), Image.NEAREST).save(OUT / "ui/picks.png")
    print("out/ui/picks.png")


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
        steps = {"name": name, "schemes": schemes, "variants": variants, "sheet": sheet}
        for arg in args:
            steps[arg]()
