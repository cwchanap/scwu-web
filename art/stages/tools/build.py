"""Build the game's four stage pictures from the chosen drawings in source/ (HPA-1235).

  build.py   -> game/<stage>.png: 256-colour palette PNG at the stage's size (stages.txt), the file the game reads
                out/preview/<stage>.jpg: that picture as a JPEG for review

Each recipe below names the drawing, the part of it that becomes the stage (in source pixels), the fix drawings pasted
over it (fix.sh, cut back to the crops in tools/fixes.py) and the calm boxes (game pixels): busy detail behind the
fighters that loses contrast and saturation there (smooth sky, sea or wall barely changes, so no box edge shows).
"""
import os
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from fixes import DECK_H, DECK_W, PLACARD_BOX, TILE_W

os.chdir(Path(__file__).resolve().parents[1])  # paths below are relative to art/stages

SIZES = {r[0]: tuple(map(int, r[2].split("x"))) for r in
         (line.split() for line in Path("stages.txt").read_text().splitlines() if line.strip() and not line.startswith("#"))}


def centre(w, h, gw, gh, bottom=0):
    """The middle part of a w x h drawing in the stage's shape, cutting `bottom` rows off its foot first."""
    h -= bottom
    cw = h * gw // gh
    return ((w - cw) // 2, 0, (w - cw) // 2 + cw, h)


def calm(im, boxes, contrast, sat, shift, radius=40, feather=14):
    a = np.asarray(im).astype(np.float32)
    mean = np.asarray(im.filter(ImageFilter.GaussianBlur(radius))).astype(np.float32)
    dev = a - mean
    busy = np.sqrt((dev ** 2).sum(axis=2))
    busy = Image.fromarray(np.clip(busy * 4, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius))
    busy = np.clip(np.asarray(busy).astype(np.float32) / 128, 0, 1)[..., None]
    c = mean + dev * contrast
    grey = c.mean(axis=2, keepdims=True)
    c = c * (1 - busy) + (grey + (c - grey) * sat + shift) * busy
    m = Image.new("L", im.size, 0)
    draw = ImageDraw.Draw(m)
    for b in boxes:
        draw.rounded_rectangle(b, radius=feather, fill=255)
    m = np.asarray(m.filter(ImageFilter.GaussianBlur(feather))).astype(np.float32)[..., None] / 255
    return Image.fromarray(np.clip(a * (1 - m) + c * m + 0.5, 0, 255).astype(np.uint8))


def paste(base, fix, box, shapes, feather=6):
    """Paste the fix drawing (made at any size from the crop `box` of base) back over base, only inside `shapes`
    (ellipses and polygons in box pixels)."""
    x0, y0, x1, y1 = box
    fix = Image.open(fix).convert("RGB").resize((x1 - x0, y1 - y0), Image.LANCZOS)
    m = Image.new("L", fix.size, 0)
    draw = ImageDraw.Draw(m)
    for kind, pts in shapes:
        (draw.ellipse if kind == "ellipse" else draw.polygon)(pts, fill=255)
    base.paste(fix, (x0, y0), m.filter(ImageFilter.GaussianBlur(feather)))
    return base


# The placard drawing changed only the girl at the queue's left end and her 最後尾 placard (box pixels of PLACARD_BOX).
PLACARD_SHAPES = [("polygon", [(-20, 212), (120, 212), (120, 292), (94, 302), (94, 402), (-20, 402)])]


def skybridge(gw, gh):
    im = paste(Image.open("source/skybridge-b.png").convert("RGB"), "source/placard.png", PLACARD_BOX, PLACARD_SHAPES)
    im = im.crop(centre(*im.size, gw, gh)).resize((gw, gh), Image.LANCZOS)
    # The queue is backlit by the sunset: dimmer as well as flatter.
    return calm(im, [(-20, 736, 792, 866)], contrast=0.55, sat=0.65, shift=-14)


def beach(gw, gh):
    im = Image.open("source/beach-a.png").convert("RGB")
    im = im.crop(centre(*im.size, gw, gh)).resize((gw, gh), Image.LANCZOS)
    # Hut keepers, beachgoers and the three idols in the noon haze: flatter and paler.
    return calm(im, [(68, 694, 204, 780), (428, 746, 722, 860), (898, 672, 1150, 804)], contrast=0.6, sat=0.7, shift=0)


DECK_SEAM = 1282  # game x where the tiles join: the gap between the capsules and the right gantry
FLOOR_SEAM = 872  # game row where the floor drawing takes over: the hazard band's dark lower border


def deck(gw, gh):
    """Two fix drawings: the tiles (deck-left and deck-right, each drawn larger than the stage needs) above the floor,
    joined at DECK_SEAM, and the one 2:1 drawing (deck.png, 1774 wide) for the floor below the hazard band, since the
    tiles cut the bay numbers in half at the bottom edge. The three line up within a pixel."""
    left = Image.open("source/deck-left.png").convert("RGB").resize((TILE_W, DECK_H), Image.LANCZOS)
    right = Image.open("source/deck-right.png").convert("RGB").resize((TILE_W, DECK_H), Image.LANCZOS)
    im = Image.new("RGB", (DECK_W, DECK_H))
    im.paste(right, (DECK_W - TILE_W, 0))
    ramp = np.clip((DECK_SEAM + 24 - np.arange(TILE_W)) / 48, 0, 1)
    im.paste(left, (0, 0), Image.fromarray((np.tile(ramp, (DECK_H, 1)) * 255).astype(np.uint8)))
    floor = Image.open("source/deck.png").convert("RGB").resize((DECK_W, DECK_H), Image.LANCZOS)
    ramp = np.clip((np.arange(DECK_H) - FLOOR_SEAM + 2) / 4, 0, 1)
    im.paste(floor, (0, 0), Image.fromarray((np.tile(ramp[:, None], (1, DECK_W)) * 255).astype(np.uint8)))
    return im.resize((gw, gh), Image.LANCZOS)


def rift(gw, gh):
    im = Image.open("source/rift-b.png").convert("RGB")
    # 10 rows off the foot move the floor's back edge from row 846 to 854, inside the 846..870 the game needs.
    return im.crop(centre(*im.size, gw, gh, bottom=10)).resize((gw, gh), Image.LANCZOS)


if __name__ == "__main__":
    for stage, make in (("skybridge", skybridge), ("beach", beach), ("deck", deck), ("rift", rift)):
        gw, gh = SIZES[stage]
        im = make(gw, gh)
        assert im.size == (gw, gh), (stage, im.size)
        Path("game").mkdir(exist_ok=True)
        Path("out/preview").mkdir(parents=True, exist_ok=True)
        # k-means refines the median-cut palette: without it the calmed crowds' muted reds and pinks fall onto sand
        # and sky colours (the Shore's red dresses came out orange).
        pal = im.quantize(256, method=Image.Quantize.MEDIANCUT, kmeans=3, dither=Image.Dither.FLOYDSTEINBERG)
        pal.save(f"game/{stage}.png", optimize=True)
        pal.convert("RGB").save(f"out/preview/{stage}.jpg", quality=90)
        print(f"game/{stage}.png {gw}x{gh}")
