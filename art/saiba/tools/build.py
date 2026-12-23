"""Build one batch of SAIBA's drawings into game-size sprites.

usage: python3 -I tools/build.py BATCH|POSE... [--raw DIR] [--out DIR]     BATCH: body or attacks (poses.txt)
  Reads out/raw/<pose>.png, whichever of the named drawings are there, and writes sprites/<pose>.png and its entry in
  sprites/anchors.json. The body batch also writes the idles from the key drawing, refs/city.png. The drawings are not
  committed.

Every drawing is pixelled at the key drawing's scale (sprites/city.png is 236 px tall), corrected by the size of her head
where the head template finds it. SIZE holds the factors set by eye where it does not (lying, tumbling, a bowed head).
"""
import argparse
import json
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
from v4 import Ref  # noqa: E402

ROOT = HERE.parent
BG = (40, 88, 156)
RAMPS = keys.RAMPS | keys.CITY
FOLD = 107  # the idle's breathing folds rows away here, under her chin: the hand on the sword and the sword stay still
# drawings whose anchor is the bottom centre of the whole sprite, not the soles
LYING = {"tumble", "fly", "down", "ko", "air-dash"}
SURE = 0.5  # a head match below this score is named at the end, to check by eye and correct in SIZE if it is wrong
SIZE = {"ko": 1.12, "timeover": 1.05, "air-hit": 0.91, "tumble": 0.88, "fly": 0.74, "down": 0.95, "aircut-2": 0.83, "airheel-1": 0.91,
        "airheel-2": 0.93, "updraft-3": 0.87}
# (star x, y, tip x, y) in drawing px, read by eye where sword.find() is wrong (the star or the blade is partly hidden)
MARK = {"kick3-3": (515, 461, 317, 468)}
# drawn too tall for the pose: the part below her chin is made this much shorter
SHORT = {"walk-2": 0.84, "jump-2": 0.8, "crouch": 0.85, "crouch-guard": 0.78, "sword1-1": 0.92, "lowcut-2": 0.92,
         "kick2-2": 0.93, "kick3-2": 0.85, "kick3-3": 0.9, "updraft-2": 0.9, "updraft-3": 0.85, "peace-2": 0.92,
         "peace-3": 0.88}
PAD = 200
LEAST = {"coat": 40, "skirt": 90, "boots": 160}  # px, costume()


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
    """The colour schemes recolour the coat, skirt and boots by exact colour, so the same shade anywhere else (a glint in
    her hair, a shadow on the turtleneck) takes the fixed copy with red reduced by 8, as keys.separate_costume() does with
    regions drawn by hand. Here a blob of garment colours is the garment when it has at least LEAST pixels and is not
    mostly closed in by hair and skin. On the key drawing this agrees with the hand-drawn regions on 99.6% of her
    pixels."""
    out = spr.copy()
    head = is_col(spr, keys.colours(RAMPS["hair"]) + keys.colours(RAMPS["skin"]))
    head = ndi.binary_dilation(head, np.ones((3, 3)))
    for name, ramp in keys.CITY.items():
        cols = keys.colours(ramp)
        lab, _ = ndi.label(is_col(spr, cols), np.ones((3, 3)))
        for i, box in enumerate(ndi.find_objects(lab), 1):
            blob = lab[box] == i
            edge = blob & ~ndi.binary_erosion(blob)
            if blob.sum() >= LEAST[name] and (head[box] & edge).sum() < 0.7 * edge.sum():
                continue
            for r, g, b in cols:
                out[box][blob & (spr[box][..., :3] == (r, g, b)).all(-1), 0] = r - 8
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
    p, path, ref, scale = job
    rgb, check = load(path), []
    f, chin, score = head_size(ref, rgb)
    if p in SHORT:
        body = cv2.resize(rgb[chin:], None, fx=1, fy=SHORT[p], interpolation=cv2.INTER_AREA)
        rgb = np.concatenate([rgb[:chin], body])
    use = SIZE.get(p, f)
    if p not in SIZE and score < SURE:
        check.append(f"{p} (head)")
    mark, blade = MARK.get(p) or sword.find(rgb, BG), "no sword found"
    if mark:
        # room for a blade drawn short at the canvas's edge
        rgb = cv2.copyMakeBorder(rgb, PAD, PAD, PAD, PAD, cv2.BORDER_CONSTANT, value=BG)
        mark = [m + PAD for m in mark]
        drawn = np.hypot(mark[2] - mark[0], mark[3] - mark[1]) * scale / use
        rgb = sword.set_length(rgb, mark, sword.BLADE * use / scale, half=38 * use)
        blade = f"blade {drawn:.0f} set by MARK"
        if p not in MARK:
            now = sword.find(rgb, BG)
            now = np.hypot(now[2] - now[0], now[3] - now[1]) * scale / use if now else 0
            blade = f"blade {drawn:.0f} -> {now:.1f}"
            if abs(now - sword.BLADE) > 1.5:
                check.append(f"{p} (blade)")
    else:
        check.append(f"{p} (blade)")
    spr = pixel(rgb, scale / use)
    line = f"{p:13s} {spr.shape[1]:3d}x{spr.shape[0]:3d}  head {f:.3f} score {score:.2f} used {use:.3f}  {blade}"
    return p, spr, line, check


def fold(spr, n):
    """Breathing: the rows above FOLD move down n px; the n rows just above it are folded away."""
    out = spr.copy()
    out[n:FOLD] = spr[:FOLD - n]
    out[:n] = 0
    return out


def anchor(name, spr):
    if name in LYING:
        ys, xs = np.nonzero(spr[..., 3] > 0)
        return (xs.min() + xs.max()) // 2, ys.max() + 1
    # between the boots, on their soles: feet() would stand her on the tip of a sword held lower than they are
    boots = ndi.binary_dilation(is_col(spr, keys.colours(RAMPS["boots"])), iterations=2) & (spr[..., 3] > 0)
    lab, n = ndi.label(boots)
    boots = np.isin(lab, 1 + np.nonzero(ndi.sum(boots, lab, range(1, n + 1)) >= LEAST["boots"])[0])
    bottom = np.nonzero(boots.any(1))[0].max()
    xs = np.nonzero(boots[bottom - 24:].any(0))[0]
    return (xs.min() + xs.max()) // 2, bottom + 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("names", nargs="+")
    ap.add_argument("--raw", type=Path, default=ROOT / "out/raw")
    ap.add_argument("--out", type=Path, default=ROOT / "sprites")
    a = ap.parse_args()
    rows = [ln.split() for ln in (ROOT / "poses.txt").read_text().splitlines() if ln.strip() and not ln.startswith("#")]
    want = [r[0] for r in rows if r[1] in ("body", "attacks") and (r[0] in a.names or r[1] in a.names)]
    unknown = [n for n in a.names if not any(n in r[:2] for r in rows)]
    if unknown:
        sys.exit(f"unknown batch or pose: {' '.join(unknown)}")
    a.out.mkdir(parents=True, exist_ok=True)
    key = load(ROOT / "refs/city.png")
    ref = Ref(key, np.array(BG))
    ys = np.nonzero(crisp.figure_mask(key, BG).any(1))[0]
    scale = 236 / (ys[-1] - ys[0] + 1)

    done, unsure = {}, []
    if "body" in a.names:
        idle = pixel(key, scale)
        done |= {"idle": idle, "idle-2": fold(idle, 1), "idle-3": fold(idle, 2)}
    jobs = [(p, a.raw / f"{p}.png", ref, scale) for p in want if (a.raw / f"{p}.png").exists()]
    if len(jobs) < len(want):
        print("no drawing yet:", ", ".join(sorted(set(want) - {j[0] for j in jobs})))
    with Pool(4) as pool:
        for p, spr, line, check in pool.imap(one, jobs):
            done[p] = spr
            unsure += check
            print(line, flush=True)
    path = a.out / "anchors.json"
    old = json.loads(path.read_text()) if path.exists() else {}
    for name, spr in done.items():
        Image.fromarray(spr).save(a.out / f"{name}.png", optimize=True)
        x, y = anchor(name, spr)
        old[name] = dict(anchor=[int(x), int(y)], size=[spr.shape[1], spr.shape[0]])
    lines = [f'  "{k}": {{ "anchor": {v["anchor"]}, "size": {v["size"]} }}' for k, v in sorted(old.items())]
    path.write_text("{\n" + ",\n".join(lines) + "\n}\n")  # one drawing a line, as Prettier keeps it
    if unsure:
        print("check by eye and set SIZE or MARK:", ", ".join(unsure))


if __name__ == "__main__":
    main()
