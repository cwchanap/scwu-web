"""Select-screen and HUD art shared by the authored fighters' ui.py (SHUWA's tools/ui.py, HPA-1306; TOPPA's
art/toppa/tools/ui.py, HPA-1263; DELTA's art/delta/tools/ui.py, HPA-1006): the cast's nameplate
lettering, a colour scheme applied to a drawing, and the face tile and HUD face cut from a head close-up.
"""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

# --- Name lettering -------------------------------------------------------------------------------------------
# Squared capitals, 16 px tall with 4 px upright strokes and 2 px bars, like the cast's plates. Each letter then gets a 1 px clear inset
# (the dark edge, wherever it is shown) and a 1 px light grey outline around that, so the plate is 20 px high.
GLYPHS = {
    "S": [".###########.", "#############", "####.....####", "####.....####", "####.........", "####.........",
          "#####........", "#############", "#############", "........#####", ".........####", ".........####",
          "####.....####", "####.....####", "#############", ".###########."],
    "H": ["####.....####"] * 7 + ["#############"] * 2 + ["####.....####"] * 7,
    "U": ["####.....####"] * 13 + ["#####...#####", "#############", ".###########."],
    "W": ["####...........####"] * 8 + ["####...#####...####"] * 6 + ["###################", ".#################."],
    "A": [".###########.", "#############"] + ["####.....####"] * 5 + ["#############"] * 2 + ["####.....####"] * 7,
    "T": ["############"] * 2 + ["....####...."] * 14,
    "O": [".###########.", "#############", "#####...#####"] + ["####.....####"] * 10
         + ["#####...#####", "#############", ".###########."],
    "P": ["############.", "#############"] + ["####.....####"] * 5 + ["#############", "############."]
         + ["####........."] * 7,
    "D": ["############.", "#############"] + ["####.....####"] * 12 + ["#############", "############."],
    "E": ["#############"] * 2 + ["####........."] * 5 + ["###########.."] * 2 + ["####........."] * 5 + ["#############"] * 2,
    "L": ["####........."] * 14 + ["#############"] * 2,
    "I": ["########"] * 2 + ["..####.."] * 12 + ["########"] * 2,
    "B": ["############.", "#############"] + ["####.....####"] * 5
         + ["############.", "############."] + ["####.....####"] * 5
         + ["#############", "############."],
}
FACE, EDGE = (255, 255, 255), (199, 206, 209)  # the cast's plate colours
SPACING = 4  # letter to letter: inset, outline, outline, inset


def lettering(word):
    w = 2 + sum(len(GLYPHS[c][0]) for c in word) + SPACING * (len(word) - 1) + 2
    face = np.zeros((20, w), bool)
    x = 2
    for c in word:
        g = np.array([[ch == "#" for ch in row] for row in GLYPHS[c]])
        face[2:18, x:x + g.shape[1]] |= g
        x += g.shape[1] + SPACING

    def grow(m, diagonal):
        p = np.pad(m, 1)
        out = m | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
        if diagonal:
            out |= p[:-2, :-2] | p[:-2, 2:] | p[2:, :-2] | p[2:, 2:]
        return out

    inset = grow(face, False)  # 4-neighbours: the letters' corners stay cut
    edge = grow(inset, True) & ~inset
    out = np.zeros((20, w, 4), np.uint8)
    out[face] = (*FACE, 255)
    out[edge] = (*EDGE, 255)
    return Image.fromarray(out, "RGBA")


# --- Colour schemes -------------------------------------------------------------------------------------------
def recolour(path, rows, n):
    """The drawing at `path` in scheme n (0 = scheme 1): rows maps each scheme 1 colour (rrggbb) to its colour in all eight."""
    a = np.asarray(Image.open(path).convert("RGBA")).copy()
    key = (a[..., 0].astype(np.int64) << 16) | (a[..., 1].astype(np.int64) << 8) | a[..., 2]
    out = a.copy()
    for old, row in rows.items():
        new = int(row[n], 16)
        hit = key == int(old, 16)
        out[hit, 0], out[hit, 1], out[hit, 2] = new >> 16, (new >> 8) & 255, new & 255
    out[a[..., 3] == 0] = 0
    return Image.fromarray(out, "RGBA")


# --- Face tile and HUD face ---------------------------------------------------------------------------------------
# A head close-up is pixelled twice: so the face fills the 60 px tile, and a quarter larger for the 70 px HUD strip
# across the eyes. A frame says, per drawing: the skin's height in the tile (brow to neck), the tile's centre as a share
# of the face's width (0 = the face's left edge), the eye line's share of the tile's height, the HUD's scale against
# the tile's (the cast's HUD eyes are about 12 px tall) and the eye line's share of the HUD strip's height (raised to show
# more above the eyes, as DELTA's brow crystal).
TILE, HUD = (24, 60), (70, 21)
DEFAULT_FRAME = dict(face=50, left=0.42, eyes=0.5, hud=1.25, hud_eyes=0.6)


def skin_and_eyes(rgba, skin, iris):
    """Bounding box of the skin (the face under the brim, down to the neck) and the centres of the two irises: the
    pixels of `iris` colours on the face, split into two eyes at the widest gap between their columns."""
    rgb, a = rgba[..., :3].astype(int), rgba[..., 3] > 0
    on_skin = a & np.any([np.all(rgb == t, -1) for t in skin], 0)
    lab_, n = ndi.label(on_skin)
    big = np.argmax(ndi.sum(on_skin, lab_, range(1, n + 1))) + 1
    ys, xs = np.nonzero(lab_ == big)
    box = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    eye = a & np.any([np.all(rgb == t, -1) for t in iris], 0)
    eye[: box[1]] = eye[box[3]:] = False
    eye[:, : box[0]] = eye[:, box[2]:] = False
    ys, xs = np.nonzero(eye)
    if len(np.unique(xs)) < 2:
        raise SystemExit("no two irises found on the face: redraw it (the frame only moves the crop)")
    order = np.sort(np.unique(xs))
    cut = order[np.argmax(np.diff(order))]
    eyes = [(ys[side].mean(), xs[side].mean()) for side in (xs <= cut, xs > cut)]
    return box, eyes


def face_pieces(rgb, pixel, skin, iris, tile_bg, frame=None):
    """The face tile (24x60, filled with tile_bg) and HUD face (70x21, see-through outside the head) from one head
    close-up. pixel(rgb, height) cleans the drawing up at that height and returns the RGBA sprite."""
    f = {**DEFAULT_FRAME, **(frame or {})}
    # A first pass at a fixed scale finds the face, then each piece is drawn at its own scale.
    probe = pixel(rgb, 240)
    (x0, y0, x1, y1), eyes = skin_and_eyes(probe, skin, iris)
    eye_y = sum(e[0] for e in eyes) / 2
    pieces = {}
    tile = f["face"] / (y1 - y0)
    for piece, scale in (("tile", tile), ("hud", tile * f["hud"])):
        spr = pixel(rgb, round(probe.shape[0] * scale))
        k = spr.shape[0] / probe.shape[0]
        if piece == "tile":
            w, h = TILE
            left = round((x0 + (x1 - x0) * f["left"]) * k - w / 2)
            top = round(eye_y * k - h * f["eyes"])
        else:
            w, h = HUD
            left = round(sum(e[1] for e in eyes) / 2 * k - w / 2)
            top = round(eye_y * k - h * f["hud_eyes"])
        cut = Image.fromarray(spr, "RGBA").crop((left, top, left + w, top + h))
        if piece == "tile":  # on the background after the cut, so a window past the drawing's edge is filled too
            cut = Image.alpha_composite(Image.new("RGBA", TILE, (*tile_bg, 255)), cut)
        pieces[piece] = cut
    return pieces
