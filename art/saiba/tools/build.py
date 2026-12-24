"""Build one batch of SAIBA's drawings into game-size sprites.

usage: python3 -I tools/build.py BATCH|POSE... [--raw DIR] [--out DIR]     BATCH: body, attacks or skills (poses.txt)
  Reads out/raw/<pose>.png, whichever of the named drawings are there, and writes sprites/<pose>.png and its entry in
  sprites/anchors.json. The body batch also writes the idles from the key drawing, refs/city.png. The drawings are not
  committed.

Every drawing is pixelled at its key drawing's scale (sprites/city.png is 236 px tall; the skills' key is
sprites/six-wing.png), corrected by the size of her head where the head template finds it. BY_EYE holds the corrections where
it does not (lying, tumbling, a bowed head, a face behind her wings). The cats and the birds are tools/beasts.py's.
"""
import argparse
import hashlib
import sys
from multiprocessing import Pool
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import keys  # noqa: E402  (puts SHUWA's tools on the path)
import crisp  # noqa: E402
import sword  # noqa: E402
from save import save  # noqa: E402
from v4 import Ref  # noqa: E402

ROOT = HERE.parent
BG = (40, 88, 156)
RAMPS = keys.RAMPS | keys.CITY
ANGEL = keys.RAMPS | keys.ANGEL
ANGEL_SCALE = 0.286  # tools/keys.py's, for the six-wing key drawing
FACE = slice(165, 480), slice(640, 980)  # her head on the six-wing key drawing, between the wings: rows, columns
# A skill stands on the point below her gem, as far under it as the key's hover is above the floor: 10 px under her toes there.
HANG = 145
# but on these she has landed: the lowest point of her robe and boots is on the floor
LANDED = {"advent-5", "advent-6", "shadow-4", "shadow-5", "nova-6"}
FOLD = 107  # the idle's breathing folds rows away here, under her chin: the hand on the sword and the sword stay still
# drawings with no soles to stand on: their anchor is on the lowest point of her body, the sword left out
LYING = {"tumble", "fly", "down", "ko", "air-dash"}
# drawings where the boots do not show where she stands (in the air, or one leg swung out): their anchor is as far behind
# her pendant as the idle's, so her body stays in place from one drawing to the next
BY_PENDANT = {"jump-2", "jump-3", "fall", "air-guard", "air-hit", "air-dash", "sweep-1", "sweep-2", "aircut-1", "aircut-2",
              "airheel-1", "airheel-2", "updraft-2", "updraft-3"}
PENDANT = 16
SURE = 0.5  # a head match below this score is named at the end, to check by eye and correct in BY_EYE if it is wrong
# Corrections made by eye, each for one drawing: pose -> (the start of the drawing's md5, the correction). A pose drawn
# again has another md5, so its old correction is left out and named at the end.
#   size: her head's size against the key drawing's, where the head template gets it wrong
#   short: she is drawn too tall for the pose, so the part below her chin is made this much shorter
#   mark: (star x, y, tip x, y) in drawing px, where sword.find() is wrong. It is read after `short`, on the shortened drawing
#   paint: (colour, corners in drawing px) of areas painted flat before anything else, to take out or close up a small fault
BY_EYE = {
    "advent-2": ("00afb09d", dict(paint=[
        ((4, 13, 74), [(595, 488), (681, 488), (668, 499), (648, 522), (644, 533), (595, 532)]),
        ((236, 238, 250), [(595, 492), (675, 492), (664, 500), (646, 522), (643, 528), (595, 526)]),
        ((138, 189, 238), [(600, 514), (653, 513), (646, 522), (643, 528), (595, 526)]),
    ])),
    "air-hit": ("fbb232aa", dict(size=0.91)),
    "aircut-2": ("02c7db99", dict(size=0.83)),
    "airheel-1": ("e833cb96", dict(size=0.91)),
    "airheel-2": ("fd61b993", dict(size=0.93)),
    "bird-1": ("0e5c851c", dict(paint=[
        (BG, [(375, 601), (420, 601), (442, 606), (468, 612), (469, 624), (482, 626), (497, 615), (511, 600),
            (499, 620), (487, 650), (487, 664), (500, 669), (490, 678), (465, 692), (375, 692)]),
        (BG, [(817, 647), (831, 646), (865, 659), (880, 650), (900, 636), (945, 637), (992, 634), (992, 722),
            (875, 722), (856, 708), (833, 678), (815, 653)]),
    ])),
    "crouch": ("20a1b978", dict(short=0.85)),
    "crouch-guard": ("cb429b56", dict(short=0.78)),
    "down": ("d659236c", dict(size=0.95)),
    "fly": ("8f9a0ab0", dict(size=0.74)),
    "jump-2": ("d4ad43ef", dict(short=0.8)),
    "kick2-2": ("c2e35969", dict(short=0.93)),
    "kick3-2": ("c75dfb8e", dict(short=0.85)),
    "kick3-3": ("bc461407", dict(short=0.9, mark=(515, 461, 317, 468))),
    "ko": ("19e07f59", dict(size=1.12)),
    "lowcut-2": ("49dc798d", dict(short=0.92)),
    "nova-3": ("68772e9f", dict(size=0.87, mark=(340, 460, 208, 309))),
    "nova-5": ("4873cccd", dict(paint=[
        (BG, [(905, 416), (925, 416), (939, 406), (941, 410), (930, 428), (922, 432), (914, 434), (908, 430)]),
    ])),
    "peace-2": ("f886e036", dict(short=0.92)),
    "peace-3": ("6a5297c2", dict(short=0.88)),
    "sword1-1": ("60396107", dict(short=0.92)),
    "timeover": ("3e3039f1", dict(size=1.05)),
    "tumble": ("931bb6dc", dict(size=0.88)),
    "updraft-2": ("b160c8d5", dict(short=0.9)),
    "updraft-3": ("75d0a6af", dict(size=0.87, short=0.85)),
    "walk-2": ("7dcc102f", dict(short=0.84)),
}
GEM = {}  # six-wing drawings that hide her gem: where it would be on the sprite, x, y
LEAST_GEM = 15  # px of red with its outline: the smallest patch gem() takes for her gem. Partly hidden, on shadow-4, it is 18
PAD = 200
LEAST = {"coat": 40, "skirt": 90, "boots": 160}  # px, costume()
IN_HAIR = {"coat": 0.25, "skirt": 0.4, "boots": 0.1}  # the share of its edge a garment may have on her hair: boots never touch it


def load(path):
    """The drawing, with any ground shadow cleared: a darker tint of the background's own blue (her navy is greyer)."""
    rgb = np.array(Image.open(path).convert("RGB"))
    r, g, b = rgb.astype(float).transpose(2, 0, 1) / np.array(BG, float)[:, None, None]
    shadow = (b > 0.3) & (b < 0.95) & (abs(g - b) < 0.14) & (r < b + 0.14) & (r > b - 0.4)
    # only a big patch out on the background: a small one is a dark edge or a fold of hers
    lab, n = ndi.label(ndi.binary_opening(shadow, iterations=2))
    ground = ndi.binary_dilation(np.abs(rgb.astype(int) - BG).max(-1) < 25, iterations=3)
    size, touch = ndi.sum(lab > 0, lab, range(n + 1)), ndi.sum(ground, lab, range(n + 1))
    shadow = np.isin(lab, [i for i in range(1, n + 1) if size[i] > 600 and touch[i] > 0.08 * size[i]])
    if not shadow.any():
        return rgb
    rgb[ndi.binary_dilation(shadow, iterations=2) & (np.abs(rgb.astype(int) - BG).max(-1) < 125)] = BG
    return rgb


def is_col(spr, cols):
    return (spr[..., None, :3] == np.array(cols, np.uint8)).all(-1).any(-1) & (spr[..., 3] > 0)


def costume(spr):
    """The colour schemes recolour the coat, skirt and boots by exact colour, so the same shade anywhere else (a shadow or a
    glint in her hair, the outline of the grip) takes the fixed copy with red reduced by 8, as keys.separate_costume() does
    with regions drawn by hand. Here a garment is a patch at least 3 px thick that has LEAST pixels or more and is not lying
    in her hair, with the lines and edges that touch it."""
    out = spr.copy()
    hair = ndi.binary_dilation(is_col(spr, keys.colours(RAMPS["hair"])[:2]), iterations=2)
    for name, ramp in keys.CITY.items():
        cols = keys.colours(ramp)
        every = is_col(spr, cols)
        core = ndi.binary_opening(every, np.ones((3, 3)))
        lab, _ = ndi.label(core)
        worn = np.zeros(core.shape, bool)
        for i, box in enumerate(ndi.find_objects(lab), 1):
            blob = lab[box] == i
            edge = blob & ~ndi.binary_erosion(blob)
            if blob.sum() >= LEAST[name] and (hair[box] & edge).sum() < IN_HAIR[name] * edge.sum():
                worn[box] |= blob
        fixed = every & ~ndi.binary_dilation(worn, np.ones((3, 3)), iterations=4, mask=every)
        for r, g, b in cols:
            out[fixed & (spr[..., :3] == (r, g, b)).all(-1), 0] = r - 8
    return out


# the flat colours the model draws -> the ramp's tone. They sit between the ramps (its skin halfway to the hair, a warmer
# coat near the skin, the boots near the hair's shadow), so without this a drawing a shade off comes out patchy.
DRAWN = [((252, 202, 168), "skin", 0), ((252, 230, 207), "coat", 0), ((186, 150, 125), "coat", 1),
         ((171, 131, 104), "coat", 1), ((118, 82, 57), "coat", 1),  # the inside of the coat where it folds back
         ((245, 189, 126), "hair", 0), ((155, 101, 60), "hair", 1), ((137, 86, 49), "boots", 0), ((97, 53, 28), "boots", 1),
         ((3, 150, 158), "teal", 0), ((5, 90, 102), "teal", 1)]
# drawn colours that stay as they are, so none of the above takes them
OTHERS = [(204, 128, 96), (255, 180, 8), (184, 110, 3), (243, 240, 243), (183, 177, 200), (75, 42, 24), (48, 24, 12)]


def even(rgb):
    """Each pixel close to one of the DRAWN colours, and closer to it than to any other, takes its ramp's tone."""
    lab = crisp.lab(rgb).astype(np.float32)
    protos = crisp.lab(np.array([[d[0] for d in DRAWN] + OTHERS], np.uint8))[0]
    dist = np.stack([np.linalg.norm(lab - c.astype(np.float32), axis=-1) for c in protos])
    near, out = np.where(dist.min(0) < 10, dist.argmin(0), -1), rgb.copy()
    for i, (_, name, tone) in enumerate(DRAWN):
        out[near == i] = RAMPS[name][0][tone]
    return out


def browns(spr):
    """The boots' light tone and the hair's shadow are drawn in nearly the same brown, so a blob of one closed in by the
    other material goes over to it, tone for tone."""
    hair, boots = (keys.colours(RAMPS[n]) for n in ("hair", "boots"))
    pairs = [(hair, hair[1:], boots, [boots[0], boots[2]], hair[0]), (boots, boots[:1], hair, [hair[1]], None)]
    for group, src, other, dst, never in pairs:
        out = spr.copy()
        lab, _ = ndi.label(is_col(spr, group if never else src), np.ones((3, 3)))
        near = is_col(spr, other)
        for i, box in enumerate(ndi.find_objects(lab), 1):
            win = tuple(slice(max(0, b.start - 1), b.stop + 1) for b in box)
            blob = lab[win] == i
            ring = ndi.binary_dilation(blob, np.ones((3, 3))) & ~blob & (spr[win][..., 3] > 0)
            if not ring.any() or (near[win] & ring).sum() < 0.4 * ring.sum():
                continue
            if never and (is_col(spr[win], [never]) & blob).sum() > 0.05 * blob.sum():
                continue  # hair proper: it holds the hair's light tone
            for a, b in zip(src, dst):
                out[win][blob & (spr[win][..., :3] == a).all(-1), :3] = b
        spr = out  # the second pass sees the boots already whole
    return spr


def gem(spr):
    """Her red gem on a six-wing sprite, as a mask, or None where it is hidden: the red patch with the most of the cuirass and
    the gold along its edge. Her open mouth is as red, but only skin touches it, and a speck on the gold is smaller."""
    lab, n = ndi.label(is_col(spr, keys.colours(ANGEL["ruby"])), np.ones((3, 3)))
    worn = is_col(spr, keys.colours(ANGEL["armour"]) + keys.colours(ANGEL["gold"]) + keys.colours(keys.BANDS))
    best, most = None, 0
    for i in range(1, n + 1):
        blob = lab == i
        touch = (ndi.binary_dilation(blob) & ~blob & worn).sum()
        if blob.sum() >= LEAST_GEM and touch > most:
            best, most = blob, touch
    return best


def middle(spr, blob):
    """The gem's middle, x, y: of its two flat tones, without its outline."""
    ys, xs = np.nonzero(blob & is_col(spr, keys.colours(ANGEL["ruby"])[:2]))
    return int(np.median(xs)), int(np.median(ys))


def stray(spr):
    """Four mistakes of the colour step on the six-wing drawings: a line in her hair that took the skin's outline goes back to
    the hair's shadow, a warm patch of a few pixels on the robe to the robe's shadow, orange specks in her hair's
    shadow to that shadow, and a line on her hands or on the gold that took the red of her gem to the outline of what it lies
    on. Her open mouth keeps its red."""
    out = spr.copy()
    skin, hair = keys.colours(ANGEL["skin"]), keys.colours(ANGEL["hair"])
    robe = ANGEL["white"][0] + keys.colours(ANGEL["teal"]) + keys.colours(ANGEL["gold"])
    for cols, near, most, into in ((skin[2:], hair + skin[:1], 60, hair[1]), (skin[:2], robe, 40, ANGEL["white"][0][1])):
        lab, _ = ndi.label(is_col(spr, cols), np.ones((3, 3)))
        by = is_col(spr, near)
        for i, box in enumerate(ndi.find_objects(lab), 1):
            win = tuple(slice(max(0, b.start - 1), b.stop + 1) for b in box)
            blob = lab[win] == i
            ring = ndi.binary_dilation(blob) & ~blob
            if blob.sum() <= most and (by[win] & ring).sum() > 0.85 * ring.sum():
                out[win][blob, :3] = into
    gold = keys.colours(ANGEL["gold"])  # the halo and the clasp on her hair are drawn with gold's light tone, its shadow is not
    orange = is_col(spr, gold[1:]) & ~ndi.binary_dilation(is_col(spr, gold[:1]), iterations=2)
    out[orange & (ndi.uniform_filter(is_col(spr, hair).astype(np.float32), 9) > 0.2), :3] = hair[1]
    jewel = gem(spr)
    if jewel is not None:
        gx, gy = middle(spr, jewel)
        flesh = is_col(spr, skin)
        lab, n = ndi.label(is_col(spr, keys.colours(ANGEL["ruby"])) & ~jewel, np.ones((3, 3)))
        for i, (y, x) in enumerate(ndi.center_of_mass(lab > 0, lab, range(1, n + 1)), 1):
            ring = ndi.binary_dilation(lab == i) & (lab != i)
            on_skin = (ring & flesh).sum() > 0.4 * ring.sum()
            mouth = on_skin and gy - y > 15 and abs(x - gx) < 45
            if not mouth:
                out[lab == i, :3] = skin[2] if on_skin else keys.colours(ANGEL["gold"])[2]
    return out


def trims(spr, star):
    """The six-wing form's costume(): the schemes recolour the cuirass and the robe's gold bands, so the cuirass's shades more
    than 28 px from her gem take the fixed copy, and gold becomes a band where it is sewn on the robe: a patch with robe white,
    teal lining or cuirass along its edge, and not on the sword's guard (star: its middle, in sprite px)."""
    out = spr.copy()
    y, x = np.indices(spr.shape[:2])
    jewel = gem(spr)
    far = np.ones(spr.shape[:2], bool)
    if jewel is not None:
        gx, gy = middle(spr, jewel)
        far = np.hypot(x - gx, y - gy) > 28
    armour = is_col(spr, keys.colours(ANGEL["armour"]))
    for r, g, b in keys.colours(ANGEL["armour"]):
        out[far & (spr[..., :3] == (r, g, b)).all(-1), 0] = r - 8
    robe = is_col(spr, ANGEL["white"][0] + keys.colours(ANGEL["teal"])) | (armour & ~far)
    gold = is_col(spr, keys.colours(ANGEL["gold"]))
    if star:
        gold &= np.hypot(x - star[0], y - star[1]) > 24
    lab, _ = ndi.label(gold, np.ones((3, 3)))
    sewn = np.zeros(gold.shape, bool)
    for i, box in enumerate(ndi.find_objects(lab), 1):
        win = tuple(slice(max(0, b.start - 2), b.stop + 2) for b in box)
        blob = lab[win] == i
        ring = ndi.binary_dilation(blob, iterations=2) & ~blob
        sewn[win] |= blob & ((robe[win] & ring).sum() > 0.3 * ring.sum())
    for a, b in zip(keys.colours(ANGEL["gold"]), keys.colours(keys.BANDS)):
        out[sewn & (spr[..., :3] == a).all(-1), :3] = b
    return out


def angel(rgb, scale, star=None):
    """A drawing of the six-wing form. star: the sword's teal star, in drawing px."""
    spr, _, (x0, y0) = crisp.sprite(rgb, BG, scale=scale, ramps=ANGEL, corners=True, iris="teal",
                                    keep_small={"white", "ink", "teal", "ruby"})
    return trims(stray(spr), star and ((star[0] - x0) * scale, (star[1] - y0) * scale))


def pixel(rgb, scale):
    rgb = even(rgb)
    spr, _, _ = crisp.sprite(rgb, BG, scale=scale, ramps=RAMPS, corners=True, iris="teal",
                             keep_small={"white", "ink", "teal", "ruby"})
    return costume(browns(spr))


def head_size(ref, rgb):
    """(her head's size against the key drawing's, the row her chin is on, match score): searched at a quarter of the size, then refined at half."""
    def best(div, sizes):
        small = Ref.__new__(Ref)
        small.tpl = cv2.resize(ref.tpl, None, fx=1 / div, fy=1 / div, interpolation=cv2.INTER_AREA)
        (f, _, y), score = small.find(cv2.resize(rgb, None, fx=1 / div, fy=1 / div, interpolation=cv2.INTER_AREA), sizes)
        return float(f), int(y * div + ref.tpl.shape[0] * f), float(score)
    f, _, _ = best(4, np.arange(0.6, 1.5, 0.02))
    return best(2, np.arange(f - 0.03, f + 0.031, 0.005))


def one(job):
    """One drawing: (pose, sprite, its report line, what to check by eye)."""
    p, path, ref, scale, form = job
    rgb, check = load(path), []
    f, chin, score = head_size(ref, rgb)
    made_for, fix = BY_EYE.get(p, ("", {}))
    if fix and hashlib.md5(path.read_bytes()).hexdigest()[:8] != made_for:
        check.append(f"{p} (drawn again: its BY_EYE entry was not used)")
        fix = {}
    for colour, corners in fix.get("paint", ()):
        cv2.fillPoly(rgb, [np.array(corners, np.int32)], colour)
    if "short" in fix and chin >= len(rgb):
        check.append(f"{p} (short: no chin found, the head match is wrong)")
    elif "short" in fix:
        body = cv2.resize(rgb[chin:], None, fx=1, fy=fix["short"], interpolation=cv2.INTER_AREA)
        rgb = np.concatenate([rgb[:chin], body])
    if score < SURE and form == "six-wing":  # codex keeps the key's size when it edits, so the key's is the better guess
        f = 1.0
    use = fix.get("size", f)
    if "size" not in fix and score < SURE:
        check.append(f"{p} (head)")
    wings = form == "six-wing"
    mark, blade = fix.get("mark") or sword.find(rgb, BG, wings), "no sword found"
    if mark:
        # room for a blade drawn short at the canvas's edge
        rgb = cv2.copyMakeBorder(rgb, PAD, PAD, PAD, PAD, cv2.BORDER_CONSTANT, value=BG)
        mark = [m + PAD for m in mark]
        drawn = np.hypot(mark[2] - mark[0], mark[3] - mark[1]) * scale / use
        rgb = sword.set_length(rgb, mark, sword.BLADE * use / scale, half=round(42 * use), line=round(2.4 * use / scale))
        blade = f"blade {drawn:.0f} marked by eye"
        if "mark" not in fix:
            now = sword.find(rgb, BG, wings)
            now = np.hypot(now[2] - now[0], now[3] - now[1]) * scale / use if now else 0
            blade = f"blade {drawn:.0f} -> {now:.1f}"
            if abs(now - sword.BLADE) > 1.5:
                check.append(f"{p} (blade)")
    else:
        check.append(f"{p} (blade)")
    spr = angel(rgb, scale / use, mark) if wings else pixel(rgb, scale / use)
    line = f"{p:13s} {spr.shape[1]:3d}x{spr.shape[0]:3d}  head {f:.3f} score {score:.2f} used {use:.3f}  {blade}"
    return p, spr, line, check


def fold(spr, n):
    """Breathing: the rows above FOLD move down n px; the n rows just above it are folded away."""
    out = spr.copy()
    out[n:FOLD] = spr[:FOLD - n]
    out[:n] = 0
    return out


def patches(spr, names, least):
    """The pixels in these materials' colours, in patches of `least` px or more, with their outline."""
    on = is_col(spr, [c for n in names for c in keys.colours(RAMPS[n])])
    on = ndi.binary_dilation(on, iterations=2) & (spr[..., 3] > 0)
    lab, n = ndi.label(on)
    return np.isin(lab, 1 + np.nonzero(ndi.sum(on, lab, range(1, n + 1)) >= least)[0])


def hover(name, spr):
    """The anchor of a six-wing drawing (HANG, LANDED)."""
    jewel = gem(spr)
    if name in GEM:
        x, y = GEM[name]
    elif jewel is not None:
        x, y = middle(spr, jewel)
    else:
        sys.exit(f"{name}: her gem is hidden. Put where it would be in GEM.")
    if name in LANDED:
        body = is_col(spr, keys.colours(ANGEL["white"]) + keys.colours(keys.BANDS) + keys.colours(ANGEL["gold"]))
        lab, n = ndi.label(ndi.binary_dilation(body, iterations=6))
        body &= lab == 1 + np.argmax(ndi.sum(body, lab, range(1, n + 1)))
        return x - PENDANT, np.nonzero(body)[0].max() + 1
    return x - PENDANT, y + HANG


def anchor(name, spr, form):
    if form == "six-wing":
        return hover(name, spr)
    if name in LYING:
        ys = np.nonzero(patches(spr, ("coat", "skirt", "boots"), 400))[0]
        xs = np.nonzero(spr[..., 3] > 0)[1]
        x, y = (xs.min() + xs.max()) // 2, ys.max() + 1
    else:  # between the boots, on their soles: not the tip of a sword held lower than they are
        boots = patches(spr, ("boots",), LEAST["boots"])
        if not boots.any():
            sys.exit(f"{name}: no boots found to stand her on. Add it to LYING.")
        y = np.nonzero(boots.any(1))[0].max() + 1
        xs = np.nonzero(boots[max(0, y - 25):].any(0))[0]
        x = (xs.min() + xs.max()) // 2
    if name in BY_PENDANT:
        ruby = np.nonzero(is_col(spr, keys.colours(RAMPS["ruby"])[:2]))[1]
        if not ruby.size:
            sys.exit(f"{name}: her pendant is hidden. Take it out of BY_PENDANT.")
        x = int(np.median(ruby)) - PENDANT
    return x, y


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("names", nargs="+")
    ap.add_argument("--raw", type=Path, default=ROOT / "out/raw")
    ap.add_argument("--out", type=Path, default=ROOT / "sprites")
    a = ap.parse_args()
    rows = [ln.split() for ln in (ROOT / "poses.txt").read_text().splitlines() if ln.strip() and not ln.startswith("#")]
    rows = [r for r in rows if r[1] in ("body", "attacks", "skills")]  # the key drawings' rows are tools/keys.py's
    want = [r[0] for r in rows if r[0] in a.names or r[1] in a.names]
    unknown = [n for n in a.names if not any(n in r[:2] for r in rows)]
    if unknown:
        sys.exit(f"unknown batch or pose: {' '.join(unknown)}")
    key = load(ROOT / "refs/city.png")
    ref = Ref(key, np.array(BG))
    ys = np.nonzero(crisp.figure_mask(key, BG).any(1))[0]
    scale = 236 / (ys[-1] - ys[0] + 1)

    six = load(ROOT / "refs/six-wing.png")
    face = Ref.__new__(Ref)
    face.tpl = cv2.cvtColor(six[FACE], cv2.COLOR_RGB2GRAY)
    form = {r[0]: "six-wing" if r[1] == "skills" else "city" for r in rows}

    done, unsure = {}, []
    if "body" in a.names:
        idle = pixel(key, scale)
        done |= {"idle": idle, "idle-2": fold(idle, 1), "idle-3": fold(idle, 2)}
    jobs = [(p, a.raw / f"{p}.png", *((face, ANGEL_SCALE) if form[p] == "six-wing" else (ref, scale)), form[p]) for p in want if (a.raw / f"{p}.png").exists()]
    if len(jobs) < len(want):
        print("no drawing yet:", ", ".join(sorted(set(want) - {j[0] for j in jobs})))
    with Pool(4) as pool:
        for p, spr, line, check in pool.imap(one, jobs):
            done[p] = spr
            unsure += check
            print(line, flush=True)
    # every anchor first: a pose without one stops the build before a drawing is replaced
    save({name: (spr, anchor(name, spr, form.get(name, "city"))) for name, spr in done.items()}, a.out)
    if unsure:
        print("check by eye, and correct in BY_EYE:", ", ".join(unsure))


if __name__ == "__main__":
    main()
