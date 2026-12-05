"""Step 2 build: TOPPA's body set as game-size sprites, and the clips the preview page plays.

usage: python3 -I tools/body.py [RAW_DIR [OUT_DIR]]
  RAW_DIR (default out/raw) holds the body batch's drawings (poses.txt, batch body); whichever of them are there are built,
  so one redrawn pose rebuilds alone. OUT_DIR (default sprites/) gets one PNG per drawing and its entry in anchors.json;
  out/body-clips.json gets the clips for tools/preview.py. The drawings are not committed (about 2 MB each).

Every drawing is pixelled at the key drawing's scale (sprites/idle.png is 178 px tall), corrected by the size of her head
where the head template finds it (upright poses). A drawing whose head it can't find (lying, flying, curled) is sized by
her goggle lenses instead, which show on every drawing: pixelled once at the batch median, then again at the scale that
gives its lenses the key drawing's lens area. Idle is made from the key drawing by code (A B C B: the chest folds one and two rows), and the walk drawings
carry the key drawing's head, pixel for pixel, as the cast's do. Timing follows CHUNG's clips (10 ms ticks).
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
from v4 import Ref, feet, match_offset  # noqa: E402

ROOT = HERE.parent
SKIN = toppa.RAMPS["skin"][0]
# drawings whose anchor is the bottom-centre of the whole sprite (lying, flying, tumbling), not the soles
LYING = {"tumble", "fly", "down", "ko"}
WALK = ["walk-1", "walk-2", "walk-3", "walk-4", "walk-5"]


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


def main(raw=ROOT / "out" / "raw", out=ROOT / "sprites"):
    raw, out = Path(raw), Path(out)
    poses = [ln.split()[0] for ln in (ROOT / "poses.txt").read_text().splitlines()
             if ln.strip() and not ln.startswith("#") and ln.split()[1] == "body"]
    poses = [p for p in poses if (raw / f"{p}.png").exists()]
    if not poses:
        sys.exit(f"no body drawings in {raw}: expected the body batch of poses.txt (walk-1.png, jump-1.png, ...)")
    out.mkdir(parents=True, exist_ok=True)

    key = toppa.load(ROOT / "refs" / "key.png")
    _, s_key, _ = toppa.pixel(key)
    ref = Ref(key, np.array(toppa.BG))
    found = {}
    for p in poses:
        a = toppa.load(raw / f"{p}.png")
        r = Ref(toppa.load(ROOT / "refs" / "spiral.png"), np.array(toppa.BG)) if p == "win" else ref
        (f, _, _), score = r.find(a, np.arange(0.75, 1.26, 0.01))
        found[p] = (a, float(f), float(score))
    good = [f for p, (_, f, sc) in found.items() if sc >= 0.6]
    median = float(np.median(good)) if good else 1.0

    spr, report, bad, head_x = {}, {}, [], {}
    idle = np.asarray(Image.open(ROOT / "sprites" / "idle.png").convert("RGBA"))
    spr["idle"] = idle
    spr["idle-2"], spr["idle-3"] = fold(idle, 1), fold(idle, 2)
    lens0 = toppa.lens_area(idle)
    for p, (a, f, score) in found.items():
        use = f if score >= 0.6 else median
        s, _, _ = toppa.pixel(a, scale=s_key / use, spiral=p == "win")
        report[p] = dict(head=round(f, 3), score=round(score, 3))
        if score < 0.6 and toppa.lens_area(s):
            # no head found: size her by her goggle lenses against the key drawing's, and pixel her again at that size
            use = round(use * (toppa.lens_area(s) / lens0) ** 0.5, 3)
            s, _, _ = toppa.pixel(a, scale=s_key / use, spiral=p == "win")
            report[p]["lens"] = True
        report[p]["used"] = round(use, 3)
        if p in WALK:
            s, off, head_x[p] = pin_head(idle, s)
            report[p]["head_moved"] = [int(v) for v in off]
        spr[p] = s
    for name, s in spr.items():
        ramps = dict(toppa.RAMPS, **toppa.SHADES) if name == "win" else toppa.RAMPS
        if not all(toppa.is_col(s, [c]).any() for c in toppa.tones(ramps, "lens")[:2]):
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

    clips = {k: dict(loop=loop, frames=[dict(image=i, ms=t * 10, dx=dx, dy=dy) for i, t, dx, dy in fr])
             for k, (loop, fr) in CLIPS.items()}
    (ROOT / "out").mkdir(exist_ok=True)
    (ROOT / "out" / "body-clips.json").write_text(json.dumps(clips, indent=1))
    for name, r in report.items():
        s = spr[name]
        print(f"{name:13s} {s.shape[1]:3d}x{s.shape[0]:3d}  specks {toppa.crisp.specks(s):5.1f}  {r}")
    if bad:
        sys.exit(f"no goggle lens pixels in both tones on: {' '.join(bad)} (redraw them)")


# Her clips for the preview: (loop, [(drawing, 10 ms ticks, dx, dy)]), CHUNG's timing. dx, dy move a frame from its anchor
# (screen px, +x toward the opponent, +y down), as his clips' shakes and hops do. Dashes take SHUWA's.
CLIPS = {
    "idle": (True, [("idle", 15, 0, 0), ("idle-2", 10, 0, 0), ("idle-3", 15, 0, 0), ("idle-2", 8, 0, 0)]),
    "walk": (True, [("walk-1", 8, 0, 0), ("walk-2", 6, 0, 0), ("walk-3", 12, 0, 0), ("walk-4", 8, 0, 0),
                    ("walk-5", 6, 0, 0), ("walk-3", 12, 0, 0)]),
    "backwalk": (True, [("walk-1", 8, 0, 0), ("walk-2", 6, 0, 0), ("walk-3", 12, 0, 0), ("walk-4", 8, 0, 0),
                        ("walk-5", 6, 0, 0), ("walk-3", 12, 0, 0)]),
    "jump": (False, [("jump-1", 8, 0, 0), ("jump-2", 10, 0, -10), ("jump-3", 25, 0, -50), ("fall", 40, 0, -10)]),
    "fall": (True, [("fall", 100, 0, 0)]),
    "land": (False, [("crouch", 5, 0, 0), ("jump-1", 3, 0, 0)]),
    "crouch": (True, [("crouch", 35, 0, 0)]),
    "guard": (True, [("guard", 28, 0, 0)]),
    "crouchGuard": (True, [("crouch-guard", 28, 0, 0)]),
    "airGuard": (True, [("air-guard", 23, 0, -40)]),
    "hit": (False, [("hit", 5, 0, 0), ("hit", 20, 0, 0), ("hit", 5, 0, 0)]),
    "hitHeavy": (False, [("hit", 3, 0, 0), ("hit", 3, -10, 0), ("hit", 3, 0, 0), ("hit", 10, 0, 0), ("hit", 15, 0, 0)]),
    "airHit": (False, [("air-hit", 5, 0, 0), ("air-hit", 20, 0, 0)]),
    "launchAway": (False, [("air-hit", 2, 0, -20), ("air-hit", 2, -10, -20), ("air-hit", 2, 0, -20),
                           ("tumble", 25, 0, -35), ("fly", 60, 0, -35)]),
    "knockdown": (False, [("tumble", 10, 0, 0), ("down", 50, 0, 0)]),
    "getUp": (False, [("down", 10, 0, 0), ("getup", 10, 0, 0), ("jump-1", 10, 0, 0)]),
    "launchUp": (False, [("air-hit", 25, 0, -10), ("tumble", 30, 0, -40), ("fly", 10, 0, -55), ("tumble", 40, 0, -40)]),
    "ko": (False, [("air-hit", 5, 0, -20), ("air-hit", 5, 0, -20), ("air-hit", 2, -10, -20), ("air-hit", 2, 0, -20),
                   ("tumble", 25, 0, -35), ("fly", 30, 0, -35), ("tumble", 10, 0, 0), ("ko", 150, 0, 0)]),
    "timeOver": (False, [("crouch", 8, 0, 0), ("timeover", 150, 0, 0)]),
    "dashForward": (False, [("jump-1", 3, 0, 0), ("dash", 30, 0, -12), ("jump-1", 10, 0, 0)]),
    "dashBack": (False, [("jump-1", 3, 0, 0), ("dash-back", 20, 0, -12), ("jump-1", 10, 0, 0)]),
    "turn": (False, [("idle", 10, 0, 0)]),
    "win": (False, [("idle", 20, 0, 0), ("win", 150, 0, 0)]),
}

if __name__ == "__main__":
    main(*sys.argv[1:3])
