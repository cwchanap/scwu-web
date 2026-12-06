"""Make a pose guide (out/posrefs/<donor>-<n>.png): a donor sprite scaled to DELTA's drawing size on the drawing canvas.

usage: python3 -I tools/posref.py SPRITE_DIR DONOR N FORM CANVAS   (draw.sh runs it with DIR=art/delta)
SPRITE_DIR holds the donor's exported sprites (public/assets/<donor>); CANVAS is 1024x1536 or 1536x1024. FORM is not used: he has one
body. Guides are cut from the game's sprites, so they stay in out/ and are never committed.
The donor's offsets come from out/data/<donor>.json (tools/donor_data.py). Her position point lands on POINT, where he
stands on his drawing canvas, at SCALE drawing px per game px, so a guide shows the donor at the game size she has beside him.
"""
import json
import sys
from pathlib import Path

from PIL import Image

BG = (40, 88, 156)
SCALE = 6.5  # his drawings: drawing px per game px (his key drawing is 214 px, helmet included, over 1389 px of canvas)
POINT = {"1024x1536": (512, 1476), "1536x1024": (768, 960)}  # his key drawing's feet are at y 1476
MARGIN = 8
OUT = Path(__file__).parent.parent / "out"


def corner(frame, canvas, s=SCALE):
    """Top-left corner of the scaled donor sprite on the canvas. frame: the donor's [dx, dy, w, h]."""
    dx, dy, w, h = frame
    cx, cy = POINT[canvas]
    x0, y0 = round(cx - (w // 2 - dx) * s), round(cy - (h - dy) * s)
    return max(MARGIN, min(x0, int(canvas.split("x")[0]) - MARGIN - round(w * s))), y0


def main(sprites, donor, n, form, canvas):
    frame = json.loads((OUT / "data" / f"{donor}.json").read_text())["frames"][str(n)]
    im = Image.open(Path(sprites) / f"{n}.png").convert("RGBA")
    big = im.resize((round(im.width * SCALE), round(im.height * SCALE)), Image.NEAREST)
    out = Image.new("RGB", tuple(map(int, canvas.split("x"))), BG)
    out.paste(big, corner(frame, canvas), big)
    (OUT / "posrefs").mkdir(parents=True, exist_ok=True)
    out.save(OUT / "posrefs" / f"{donor}-{n}.png")


if __name__ == "__main__":
    main(*sys.argv[1:6])
