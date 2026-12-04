"""TOPPA's clean-up into the cast's pixel style: her ramps for SHUWA's crisp step (art/shuwa/tools/crisp.py), the goggle
lens rule and the drill colour, and the step 1 build (the key drawing variants as game-size sprites).

usage: python3 -I tools/toppa.py key [RAW_DIR [OUT_DIR]]   # out/raw/key-*.png and spiral-*.png -> out/key/<name>.png (1x)
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "shuwa" / "tools"))
import crisp  # noqa: E402

BG = (40, 88, 156)
HEIGHT = 178  # her idle, game px (CHUNG 182, SHUWA 208)


def hx(*c):
    return [tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) for h in c]


# name: (tones light to dark, line colour); every channel a multiple of 8. The ticket's table, plus the parts it leaves
# to the drawing (black top, gloves, white cuffs and eye whites, amber eyes). "lens" is used for her goggle lenses only:
# the game turns exactly those two colours red while SPIRAL ON runs.
RAMPS = {
    "skin": (hx("f8d8c0", "e89080"), hx("a85040")[0]),
    "hair": (hx("283078", "182058"), hx("101038")[0]),
    "hat": (hx("f8c820", "d89810"), hx("885808")[0]),
    "jacket": (hx("4860c8", "304098"), hx("182060")[0]),
    "shorts": (hx("9898a0", "707078"), hx("404048")[0]),
    "boots": (hx("a06838", "784828"), hx("482818")[0]),
    "steel": (hx("d8d8e0", "9898a8"), hx("505060")[0]),
    "lens": (hx("78d8f0", "2890c0"), hx("885808")[0]),
    "ink": (hx("383840", "202028"), hx("101018")[0]),
    "glove": (hx("606068", "484850"), hx("282830")[0]),
    "white": (hx("f8f8f8", "c8d0e0"), hx("687088")[0]),
    "amber": (hx("e8a028", "a86010"), hx("603008")[0]),
}
SHADES = {"red": (hx("e82030", "a81020"), hx("600818")[0])}  # the red shades and cape: SPIRAL ON and win poses only
KEEP_SMALL = {"white", "ink", "amber", "lens"}  # eye glints, irises, pupils, lens glints


def pixel(rgb, height=HEIGHT, scale=None, spiral=False):
    ramps = dict(RAMPS, **SHADES) if spiral else RAMPS
    spr, s, corner = crisp.sprite(rgb, BG, height=height, scale=scale, ramps=ramps, keep_small=KEEP_SMALL, iris="amber")
    return fix(spr, ramps), s, corner


def tones(ramps, name):
    t, ln = ramps[name]
    return [np.array(c) for c in t] + [np.array(ln)]


def is_col(spr, cols):
    m = np.zeros(spr.shape[:2], bool)
    for c in cols:
        m |= (spr[..., :3] == c).all(-1)
    return m & (spr[..., 3] > 0)


def fix(spr, ramps):
    """Lens colours only on the goggles (blobs on the hat, the top third of the figure); anywhere else they become the
    nearest jacket tone. The hand drill is steel: a yellow blob below the face and away from the jacket edge (the pendant,
    which the model tends to paint gold from the design sheet) takes the steel ramp."""
    spr = spr.copy()
    a = spr[..., 3] > 0
    ys = np.nonzero(a.any(1))[0]
    top, h = ys[0], ys[-1] - ys[0] + 1
    lens = tones(ramps, "lens")[:2]
    lab_, n = ndi.label(is_col(spr, lens))
    jac = tones(ramps, "jacket")
    for i in range(1, n + 1):
        reg = lab_ == i
        if ndi.center_of_mass(reg)[0] - top > h * 0.34:
            for y, x in zip(*np.nonzero(reg)):
                c = spr[y, x, :3].astype(int)
                spr[y, x, :3] = min(jac[:2], key=lambda j: ((j - c) ** 2).sum())
    # the drill pendant: hat-yellow pixels enclosed by the black top
    hat = tones(ramps, "hat")
    ink = is_col(spr, tones(ramps, "ink"))
    lab_, n = ndi.label(is_col(spr, hat), np.ones((3, 3)))
    steel = tones(ramps, "steel")
    for i in range(1, n + 1):
        reg = lab_ == i
        ring = ndi.binary_dilation(reg, np.ones((3, 3))) & ~reg & a
        if ring.sum() and (ink & ring).sum() / ring.sum() > 0.45 and ndi.center_of_mass(reg)[0] - top > h * 0.3:
            for j, c in enumerate(hat):
                spr[reg & (spr[..., :3] == c).all(-1), :3] = steel[j]
    return spr


def load(path):
    return np.asarray(Image.open(path).convert("RGB"))


def key(raw_dir=HERE.parent / "out" / "raw", out=HERE.parent / "out" / "key"):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    for p in sorted(Path(raw_dir).glob("*.png")):
        if not p.stem.startswith(("key-", "spiral-")):
            continue
        spr, s, _ = pixel(load(p), spiral=p.stem.startswith("spiral-"))
        Image.fromarray(spr).save(out / p.name)
        print(p.stem, spr.shape[1], "x", spr.shape[0], "scale %.4f" % s, "specks %.0f" % crisp.specks(spr))


if __name__ == "__main__":
    {"key": key}[sys.argv[1]](*sys.argv[2:])
