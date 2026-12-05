"""TOPPA's clean-up into the cast's pixel style: her ramps for SHUWA's crisp step (art/shuwa/tools/crisp.py), the goggle
lens rules and the drill colour, and the step 1 build (the key drawing and its SPIRAL pose reference as game-size sprites).

usage: python3 -I tools/toppa.py key [IN_DIR [OUT_DIR]]
  Default: the committed refs/ -> sprites/, so the accepted art rebuilds without drawing again. refs/key.png and
  refs/spiral.png (the pick) become sprites/idle.png and sprites/spiral.png; key-*.png and spiral-*.png (candidates) keep
  their names. New drawings: tools/toppa.py key out/raw out/key.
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
# Her jacket's shadow is within 24 of the background's blue on every channel (the model often draws it closer), so her
# figure is whatever differs from the background by more than its own noise (12 at most), not SHUWA's 40.
BG_THR = 14
KEEP_SMALL = {"white", "ink", "amber", "lens"}  # eye glints, irises, pupils, lens glints


def pixel(rgb, height=HEIGHT, scale=None, spiral=False, reach=1.0, ramps=None):
    """reach scales the goggle rule's distances (goggles()); None measures it, for an upright drawing whose head is bigger
    than her sprites' (the select portrait and face close-ups, where the frames and the gap between the lenses grow with
    it): her head's height (head()) over KEY_HEAD. ramps replaces her sprites' ramps (tools/ui.py's PIECE_RAMPS)."""
    ramps = ramps or (dict(RAMPS, **SHADES) if spiral else RAMPS)
    spr, s, corner = crisp.sprite(rgb, BG, height=height, scale=scale, ramps=ramps, keep_small=KEEP_SMALL, iris="amber",
                                  bg_thr=BG_THR)
    if reach is None:
        reach = head(spr, ramps) / KEY_HEAD
    return fix(spr, ramps, reach), s, corner


KEY_HEAD = 58  # her head on sprites/idle.png (head()), the size the goggle rule's distances are set for


def head(spr, ramps):
    """Her head's height in an upright drawing: the top of her hard hat to the bottom of her face (the biggest skin blob)."""
    skin = is_col(spr, tones(ramps, "skin")[:2])
    lab_, n = ndi.label(skin)
    face = lab_ == 1 + np.argmax(ndi.sum(skin, lab_, range(1, n + 1)))
    return np.nonzero(face.any(1))[0][-1] - np.nonzero(hard_hat(spr, ramps).any(1))[0][0]


def tones(ramps, name):
    t, ln = ramps[name]
    return [np.array(c) for c in t] + [np.array(ln)]


def is_col(spr, cols):
    m = np.zeros(spr.shape[:2], bool)
    for c in cols:
        m |= (spr[..., :3] == c).all(-1)
    return m & (spr[..., 3] > 0)


def fix(spr, ramps, reach=1.0):
    """Lens colours only on the goggles (see goggles(), whichever way up she is); anywhere else
    they become the nearest jacket tone. Each lens has both tones, like every material: where the model drew the glass
    flat, its lower part takes the shadow tone. The hand drill is steel: a yellow blob below the face that the black top
    surrounds (the pendant, which the model tends to paint gold from the design sheet) takes the steel ramp."""
    spr = spr.copy()
    a = spr[..., 3] > 0
    ys = np.nonzero(a.any(1))[0]
    top, h = ys[0], ys[-1] - ys[0] + 1
    lens = tones(ramps, "lens")[:2]
    lab_, n = ndi.label(is_col(spr, lens))
    jac = tones(ramps, "jacket")
    on = goggles(lab_, n, hard_hat(spr, ramps), touch=6.5 * reach, chain=10 * reach)
    for i in range(1, n + 1):
        reg = lab_ == i
        if i not in on:
            for y, x in zip(*np.nonzero(reg)):
                c = spr[y, x, :3].astype(int)
                spr[y, x, :3] = min(jac[:2], key=lambda j: ((j - c) ** 2).sum())
    shade_lenses(spr, lens)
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


def hard_hat(spr, ramps):
    """Her hard hat: the blobs of hat colour at least a quarter the size of the biggest (the band and goggles may split it;
    the sleeve stripes and pocket buttons are far smaller)."""
    m = is_col(spr, tones(ramps, "hat"))
    lab_, n = ndi.label(m, np.ones((3, 3)))
    if not n:
        return m
    sizes = ndi.sum(m, lab_, range(1, n + 1))
    return np.isin(lab_, 1 + np.nonzero(sizes >= sizes.max() / 4)[0])


def goggles(lab_, n, hat, touch=6.5, chain=10):
    """Labels of the lens blobs that make her goggles: those within `touch` px of the hard hat, then any within `chain` px
    of one already taken (the far lens, past the hat's edge, and the pieces either side of a glint)."""
    dist = ndi.distance_transform_edt(~hat) if hat.any() else np.full(hat.shape, np.inf)
    on = {i for i in range(1, n + 1) if dist[lab_ == i].min() <= touch}
    while True:
        if not on:
            return on
        d = ndi.distance_transform_edt(~np.isin(lab_, list(on)))
        more = {i for i in range(1, n + 1) if i not in on and d[lab_ == i].min() <= chain}
        if not more:
            return on
        on |= more


def lens_area(spr):
    """Goggle lens pixels: her size check where the head template can't find her head (both lenses show on every drawing)."""
    return int(is_col(spr, tones(RAMPS, "lens")[:2]).sum())


def shade_lenses(spr, lens, flat=0.2, cut=0.6):
    """A lens (its pieces either side of the glint, joined) with under `flat` of its pixels in the shadow tone gets the
    shadow tone on its rows below `cut` of its height."""
    light, shadow = lens
    on = is_col(spr, lens)
    lab_, n = ndi.label(ndi.binary_dilation(on, np.ones((3, 3)), iterations=2))
    for i in range(1, n + 1):
        reg = (lab_ == i) & on
        ys = np.nonzero(reg.any(1))[0]
        if not len(ys) or is_col(spr, [shadow])[reg].sum() >= flat * reg.sum():
            continue
        low = np.zeros_like(reg)
        low[ys[0] + int(np.ceil((ys[-1] - ys[0] + 1) * cut)):] = True
        spr[reg & low & is_col(spr, [light]), :3] = shadow


def check(spr, name, ramps, pair=False):
    """Both lens tones on every drawing: the game turns exactly those two colours red while SPIRAL ON runs. pair: both
    lenses too, for an upright head-and-shoulders drawing (the select portrait and face close-ups), where neither hides."""
    missing = ["#%02x%02x%02x" % tuple(c) for c in tones(ramps, "lens")[:2] if not is_col(spr, [c]).any()]
    if missing:
        sys.exit(f"{name}: no goggle lens pixels in {', '.join(missing)}; the lenses must show both tones")
    if pair and lenses(spr, ramps) < 2:
        sys.exit(f"{name}: one goggle lens; the other came out in another colour (see goggles())")


def lenses(spr, ramps):
    """How many lenses: lens pixels joined across a glint (gaps up to 2 px at her sprites' head size), counting blobs at
    least a quarter the size of the biggest (specks left on the frames are not a lens)."""
    on = is_col(spr, tones(ramps, "lens")[:2])
    grow = max(1, round(head(spr, ramps) / KEY_HEAD))
    lab_, n = ndi.label(ndi.binary_dilation(on, np.ones((3, 3)), iterations=grow))
    sizes = ndi.sum(on, lab_, range(1, n + 1))
    return int((sizes >= sizes.max() / 4).sum()) if n else 0


def load(path):
    return np.asarray(Image.open(path).convert("RGB"))


PICK = {"key": "idle", "spiral": "spiral"}  # the picked key drawing and SPIRAL pose reference -> their sprite names


def key(src=HERE.parent / "refs", out=HERE.parent / "sprites"):
    src, out = Path(src), Path(out)
    todo = [p for p in sorted(src.glob("*.png")) if p.stem in PICK or p.stem.startswith(("key-", "spiral-"))]
    if not todo:
        sys.exit(f"no key drawings in {src}: expected key.png and spiral.png (the pick) or key-*.png and spiral-*.png")
    out.mkdir(parents=True, exist_ok=True)
    for p in todo:
        spiral = p.stem.startswith("spiral")
        spr, s, _ = pixel(load(p), spiral=spiral)
        check(spr, p.name, dict(RAMPS, **SHADES) if spiral else RAMPS)
        name = PICK.get(p.stem, p.stem)
        Image.fromarray(spr).save(out / f"{name}.png")
        print(f"{p.name} -> {out / name}.png", spr.shape[1], "x", spr.shape[0], "scale %.4f" % s,
              "specks %.0f" % crisp.specks(spr))


if __name__ == "__main__":
    {"key": key}[sys.argv[1]](*sys.argv[2:])
