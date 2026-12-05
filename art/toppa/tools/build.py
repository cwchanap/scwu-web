"""Build one batch of TOPPA's drawings into game-size sprites, and the clips the preview page plays.

usage: python3 -I tools/build.py BATCH [RAW_DIR [OUT_DIR]]     BATCH: body (step 2), attacks (step 3) or skills (step 4)
  RAW_DIR (default out/raw) holds the batch's drawings (poses.txt); whichever of them are there are built, so one redrawn
  pose rebuilds alone. OUT_DIR (default sprites/) gets one PNG per drawing and its entry in anchors.json; out/<batch>-clips.json
  gets the batch's clips (tools/clips.py) for tools/preview.py. The drawings are not committed (about 2 MB each).

Every drawing is pixelled at the key drawing's scale (sprites/idle.png is 178 px tall), corrected by the size of her head
where the head template finds it (upright poses). Where it is unsure (lying, flying, curled, bowed), the drawing is pixelled
once at the key drawing's scale and sized by the middle of three guesses: the head match, her goggle lens area and her whole
figure's area against the key drawing's. Each alone fails on some poses (lenses seen edge-on, a hat seen from above). The body batch also makes idle from the key drawing by code (A B C B: the
chest folds one and two rows), and its walk drawings carry the key drawing's head, pixel for pixel, as the cast's do.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent.parent / "shuwa" / "tools"))
import toppa  # noqa: E402
from clips import CLIPS  # noqa: E402
from v4 import Ref, feet, match_offset  # noqa: E402

ROOT = HERE.parent
SKIN = toppa.RAMPS["skin"][0]
# drawings whose anchor is the bottom-centre of the whole sprite (lying, flying, tumbling, sliding), not the soles
LYING = {"tumble", "fly", "down", "ko", "slide", "spin-2", "spin-3", "mole-dive"}
WALK = ["walk-1", "walk-2", "walk-3", "walk-4", "walk-5"]  # they carry the idle head
MIN_LENS = 0.4  # her goggle lenses must cover at least this much of the key drawing's (the least of the accepted art is 0.6)


def bottom(spr):
    ys, xs = np.nonzero(spr[..., 3] > 0)
    return (xs.min() + xs.max()) // 2, ys.max() + 1


def face_box(spr):
    """(chin row, right column) of her face: the biggest skin blob starting in the top 45% of the sprite."""
    skin = toppa.is_col(spr, SKIN)
    top = np.nonzero((spr[..., 3] > 0).any(1))[0][0]
    lab, n = ndi.label(skin)
    best = None
    for i in range(1, n + 1):
        ys, xs = np.nonzero(lab == i)
        if ys.min() - top < spr.shape[0] * 0.45 and (best is None or len(ys) > best[0]):
            best = (len(ys), ys.max(), xs.max())
    return best[1], best[2]


def pad(spr, p):
    out = np.zeros((spr.shape[0] + 2 * p, spr.shape[1] + 2 * p, 4), np.uint8)
    out[p:p + spr.shape[0], p:p + spr.shape[1]] = spr
    return out


def head_mask(idle):
    """Her head on the idle drawing: every pixel from the crest down to the chin, except her raised fist, which comes up
    beside her chin (rows from the fist's top down keep only the columns up to the face's right edge)."""
    chin, right = face_box(idle)
    fist = toppa.is_col(idle, SKIN + toppa.tones(toppa.RAMPS, "glove"))
    fist[:, : right + 1] = False
    rows = np.nonzero(fist[: chin + 1].any(1))[0]
    fist_top = rows[0] if len(rows) else chin + 1
    m = idle[..., 3] > 0
    m[chin + 1:] = False
    m[fist_top: chin + 1, right + 4:] = False
    return m, (fist_top, chin, right + 4)


def pin_head(idle, spr, p=24):
    """spr with the idle drawing's head laid where spr's own head is (found by matching colours), its own head cleared.
    Returns the new sprite, the head's offset from where the feet anchors would put it, and the anchor x under the head."""
    head, (fist_top, chin, cut) = head_mask(idle)
    ax0, ay0 = feet(idle)
    ax1, ay1 = feet(spr)
    big = pad(spr, p)
    src = np.zeros_like(big)  # the idle head placed on spr's feet anchor
    ox, oy = p + ax1 - ax0, p + ay1 - ay0
    ys, xs = np.nonzero(head)
    ok = (ys + oy >= 0) & (ys + oy < big.shape[0]) & (xs + ox >= 0) & (xs + ox < big.shape[1])
    ys, xs = ys[ok] + oy, xs[ok] + ox
    src[ys, xs] = idle[ys - oy, xs - ox]
    dx, dy = match_offset(src, big, (int(ys.min()), int(ys.max())), search=16)
    # clear spr's own head: every row above the fist, then left of the cut down to the chin; lay the idle head on it
    big[: fist_top + oy + dy] = 0
    big[fist_top + oy + dy: chin + oy + dy + 1, : cut + ox + dx] = 0
    big[ys + dy, xs + dx] = src[ys, xs]
    ys, xs = np.nonzero(big[..., 3] > 0)
    # her anchor's x keeps its place under the head, as on the idle drawing, so the head walks steadily over the legs
    return big[ys.min(): ys.max() + 1, xs.min(): xs.max() + 1].copy(), (dx, dy), ax0 + ox + dx - xs.min()


def fold(spr, n, at=0.58):
    """Breathing: the rows above `at` of the height move down n px; the n rows just above it are folded away."""
    r = int(spr.shape[0] * at)
    out = spr.copy()
    out[n: r + 1] = spr[: r + 1 - n]
    out[:n] = 0
    return out


def mass(spr):
    """Her figure's area in pixels: pose changes it far less than it changes her lenses."""
    return int((spr[..., 3] > 0).sum())


def main(batch, raw=ROOT / "out" / "raw", out=ROOT / "sprites"):
    raw, out = Path(raw), Path(out)
    if batch not in CLIPS:
        sys.exit(f"usage: build.py BATCH [RAW_DIR [OUT_DIR]], BATCH one of {', '.join(CLIPS)}")
    rows = [ln.split() for ln in (ROOT / "poses.txt").read_text().splitlines() if ln.strip() and not ln.startswith("#")]
    poses = [r[0] for r in rows if r[1] == batch]
    # drawn from refs/spiral.png: she wears the red shades (and, drawn from it alone, the cape)
    shades = {r[0] for r in rows if "spiral" in r[3].split("+")}
    cape = {r[0] for r in rows if r[3] == "spiral"}
    poses = [p for p in poses if (raw / f"{p}.png").exists()]
    if not poses:
        sys.exit(f"no {batch} drawings in {raw}: expected the {batch} batch of poses.txt")
    out.mkdir(parents=True, exist_ok=True)

    key = toppa.load(ROOT / "refs" / "key.png")
    _, s_key, _ = toppa.pixel(key)
    ref = Ref(key, np.array(toppa.BG))
    ref_spiral = Ref(toppa.load(ROOT / "refs" / "spiral.png"), np.array(toppa.BG))
    found = {}
    for p in poses:
        a = toppa.load(raw / f"{p}.png")
        (f, _, _), score = (ref_spiral if p in shades else ref).find(a, np.arange(0.75, 1.26, 0.01))
        found[p] = (a, float(f), float(score))

    spr, report, bad, head_x = {}, {}, [], {}
    idle = np.asarray(Image.open(ROOT / "sprites" / "idle.png").convert("RGBA"))
    if batch == "body":
        spr["idle"] = idle
        spr["idle-2"], spr["idle-3"] = fold(idle, 1), fold(idle, 2)
    lens0, mass0 = toppa.lens_area(idle), mass(idle)
    mass_cape = mass(np.asarray(Image.open(ROOT / "sprites" / "spiral.png").convert("RGBA")))
    for p, (a, f, score) in found.items():
        use = f if score >= 0.6 else 1.0
        s, _, _ = toppa.pixel(a, scale=s_key / use, spiral=p in shades)
        report[p] = dict(head=round(f, 3), score=round(score, 3))
        if score < 0.6:
            # the head template is unsure: size her by the middle of three guesses, each against the key drawing pixelled at
            # its own scale (so a drawing's size never depends on the others built with it): the head match, the area of her
            # goggle lenses and the area of her whole figure (against the SPIRAL pose's for a drawing in the cape)
            m0 = mass_cape if p in cape else mass0
            use = round(float(np.median([f, (toppa.lens_area(s) / lens0) ** 0.5, (mass(s) / m0) ** 0.5])), 3)
            s, _, _ = toppa.pixel(a, scale=s_key / use, spiral=p in shades)
            report[p]["median"] = True
        report[p]["used"] = round(use, 3)
        if p in WALK:
            s, off, head_x[p] = pin_head(idle, s)
            report[p]["head_moved"] = [int(v) for v in off]
        spr[p] = s
    for name, s in spr.items():
        ramps = dict(toppa.RAMPS, **toppa.SHADES) if name in shades else toppa.RAMPS
        # the red lenses of her SPIRAL form must show on every drawing: both lens tones, and lenses that read as lenses
        if not all(toppa.is_col(s, [c]).any() for c in toppa.tones(ramps, "lens")[:2]) or toppa.lens_area(s) < MIN_LENS * lens0:
            bad.append(name)

    anchors = {}
    for name, s in spr.items():
        if name != "idle":  # idle is the key drawing's sprite (tools/toppa.py key)
            Image.fromarray(s).save(out / f"{name}.png", optimize=True)
        ax, ay = bottom(s) if name in LYING else feet(s)
        ax = head_x.get(name, ax)
        anchors[name] = dict(anchor=[int(ax), int(ay)], size=[int(s.shape[1]), int(s.shape[0])])
    old = json.loads((out / "anchors.json").read_text()) if (out / "anchors.json").exists() else {}
    old.update(anchors)
    rows = [f'  "{k}": {{ "anchor": [{v["anchor"][0]}, {v["anchor"][1]}], "size": [{v["size"][0]}, {v["size"][1]}] }}'
            for k, v in sorted(old.items())]
    (out / "anchors.json").write_text("{\n" + ",\n".join(rows) + "\n}\n")  # one drawing a line, as Prettier keeps it

    clips = {k: dict(loop=loop, frames=[dict(image=f[0], ms=f[1] * 10, dx=f[2], dy=f[3],
                                            fx=[dict(image=e[0], x=e[1], y=e[2], layer=e[3]) for e in f[4]] if len(f) > 4 else [])
                                       for f in fr])
             for k, (loop, fr) in CLIPS[batch].items()}
    (ROOT / "out").mkdir(exist_ok=True)
    (ROOT / "out" / f"{batch}-clips.json").write_text(json.dumps(clips, indent=1))
    for name, r in report.items():
        s = spr[name]
        print(f"{name:13s} {s.shape[1]:3d}x{s.shape[0]:3d}  specks {toppa.crisp.specks(s):5.1f}  {r}")
    if bad:
        sys.exit(f"goggle lenses missing a tone or under {MIN_LENS:.0%} of the key drawing's on: {' '.join(bad)} (redraw them)")


if __name__ == "__main__":
    main(*sys.argv[1:4])
