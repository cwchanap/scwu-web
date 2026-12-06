"""Build one batch of DELTA's drawings into game-size sprites.

usage: python3 -I tools/build.py BATCH [RAW_DIR [OUT_DIR]]     BATCH: body, attacks, skills or armed (steps 2 to 4, 6)
  RAW_DIR (default out/raw) holds the batch's drawings (poses.txt); whichever of them are there are built, so one redrawn
  pose rebuilds alone. OUT_DIR (default sprites/) gets one PNG per drawing and its entry in anchors.json. Nothing is written
  if a drawing lacks a crystal tone. The drawings are not committed (about 2 MB each).

Every drawing is pixelled at the key drawing's scale (sprites/armed-idle.png is 214 px tall), corrected by the size of his
head where the head template finds it (upright poses, landscape strikes). A drawing whose form (poses.txt) is plain is the
boy without the armour: its head template, size guesses and pixel step are the plain idle's (refs/plain.png,
sprites/idle.png; no vents). A sure head match alone sizes the drawing: his lab coat flares out in a strike, so the areas
below came out 20% too big there and shrank about sixty drawings when they had a say. Where the head is unsure (lying,
flying, curled, bowed, his face behind his hands), the drawing is pixelled once at the key drawing's scale and sized by the
middle of three guesses: the head match, his white's area (coat, helmet, plates, gauntlets, boots, lance) and his whole
figure's area against the idle's. The body and armed batches also make the idle's breathing (idle-2, idle-3 and armed-idle-2, armed-idle-3)
from the idle sprites by code (A B C B: the chest folds one and two rows). The
walk drawings keep their own heads: they are edits of the key drawing, so the head barely changes, and the lance crosses
under his chin, where a pasted head would cut it.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent.parent / "shuwa" / "tools"))
import delta  # noqa: E402
from v4 import Ref, feet  # noqa: E402

ROOT = HERE.parent
# drawings whose anchor is the bottom-centre of the whole sprite (lying, flying, diving, tumbling, the long dash strides,
# BLASTER VOLTEKKA floating with the lance tip lowest), not
# the soles
# (and their armed- twins)
LYING = {"tumble", "fly", "down", "ko", "dash", "air-dash", "crash-3", "crash-4", "crash-5", "flash-2", "payback-2",
         "bv-1", "bv-2"}
IDLE = {"body": "idle", "armed": "armed-idle"}  # the batches that make an idle's breathing, and its sprite (tools/delta.py)
# head factors set by eye where every guess failed (6 Dec: PRY's lever and BLASTER VOLTEKKA's roar; checked against his
# eye-to-chin, 24 px on the idles)
SIZE = {"pry-2": 0.63, "bv-3": 0.59, "bv-4": 0.8}
SURE = 0.4  # a head match below this score is unsure (checked on 6 Dec against his eye-to-chin on every sprite)


def bottom(spr):
    ys, xs = np.nonzero(spr[..., 3] > 0)
    return (xs.min() + xs.max()) // 2, ys.max() + 1


def fold(spr, n, at=0.58):
    """Breathing: the rows above `at` of the height move down n px; the n rows just above it are folded away."""
    r = int(spr.shape[0] * at)
    out = spr.copy()
    out[n: r + 1] = spr[: r + 1 - n]
    out[:n] = 0
    return out


def mass(spr):
    """His figure's area in pixels."""
    return int((spr[..., 3] > 0).sum())


def white(spr):
    """His white's area in pixels (lab coat and cosplay pieces)."""
    return int(delta.is_col(spr, delta.tones("white")[:2]).sum())


def crystals(spr):
    return all(delta.is_col(spr, [c]).any() for c in delta.tones("crystal")[:2])


def main(batch, raw=ROOT / "out" / "raw", out=ROOT / "sprites"):
    raw, out = Path(raw), Path(out)
    rows = [ln.split() for ln in (ROOT / "poses.txt").read_text().splitlines() if ln.strip() and not ln.startswith("#")]
    # key0, key, plain0 (the key drawings and the plain idle's choices): tools/delta.py key
    batches = list(dict.fromkeys(r[1] for r in rows if not r[1].startswith(("key", "plain"))))
    if batch not in batches:
        sys.exit(f"usage: build.py BATCH [RAW_DIR [OUT_DIR]], BATCH one of {', '.join(batches)}")
    poses = [r[0] for r in rows if r[1] == batch and (raw / f"{r[0]}.png").exists()]
    plain = {r[0] for r in rows if r[3].split("+")[0] == "plain"}
    if not poses:
        sys.exit(f"no {batch} drawings in {raw}: expected the {batch} batch of poses.txt")
    out.mkdir(parents=True, exist_ok=True)

    _, s_key, _ = delta.pixel(delta.load(ROOT / "refs" / "key.png"))
    look = {}  # armour (False: plain) -> his head template and idle sprite, his figure's and white's areas on it
    for armour, ref, idle in ((True, "key", "armed-idle"), (False, "plain", "idle")):
        im = np.asarray(Image.open(ROOT / "sprites" / f"{idle}.png").convert("RGBA"))
        look[armour] = Ref(delta.load(ROOT / "refs" / f"{ref}.png"), np.array(delta.BG)), im, mass(im), white(im)

    spr, report = {}, {}
    if batch in IDLE:
        idle = look[batch == "armed"][1]
        spr[IDLE[batch]] = idle
        spr[IDLE[batch] + "-2"], spr[IDLE[batch] + "-3"] = fold(idle, 1), fold(idle, 2)
    for p in poses:
        armour = p not in plain
        ref, _, mass0, white0 = look[armour]
        a = delta.load(raw / f"{p}.png")
        (f, _, _), score = ref.find(a, np.arange(0.5, 1.26, 0.01))
        f, score = float(f), float(score)
        use = f if score >= SURE else 1.0
        s, _, _ = delta.pixel(a, scale=s_key / use, armour=armour)
        report[p] = dict(head=round(f, 3), score=round(score, 3))
        area = [use * (white(s) / white0) ** 0.5, use * (mass(s) / mass0) ** 0.5]
        if p in SIZE:
            use = SIZE[p]
            s, _, _ = delta.pixel(a, scale=s_key / use, armour=armour)
            report[p]["set"] = True
        elif score < SURE or not 0.7 < area[1] / f < 1.35:
            # the head template is unsure, or its match makes his figure over a third bigger (or 30% smaller) than the
            # idle's (the plain hits and clutch, where his hair fooled it; a strike's flaring coat makes it up to a third
            # bigger): size him by the middle of three guesses, each against the idle's sprite (so a drawing's size never
            # depends on the others built with it): the head match, the area of his white and the area of his figure
            use = round(float(np.median([f, *area])), 3)
            s, _, _ = delta.pixel(a, scale=s_key / use, armour=armour)
            report[p]["median"] = True
        report[p]["used"] = round(use, 3)
        report[p]["vents"] = int(delta.is_col(s, delta.tones("vent")[:2]).sum())
        spr[p] = s
    bad = [name for name, s in spr.items() if not crystals(s)]
    for name, r in report.items():
        s = spr[name]
        print(f"{name:13s} {s.shape[1]:3d}x{s.shape[0]:3d}  specks {delta.crisp.specks(s):5.1f}  {r}")
    if bad:  # before anything is written, so a rejected redraw leaves the accepted sprites as they are
        sys.exit(f"a crystal tone is missing on: {' '.join(bad)} (both crystals show on every drawing; redraw them)")

    anchors = {}
    for name, s in spr.items():
        if name not in IDLE.values():  # the idles are the key drawings' sprites (tools/delta.py key)
            Image.fromarray(s).save(out / f"{name}.png", optimize=True)
        ax, ay = bottom(s) if name.removeprefix("armed-") in LYING else feet(s)
        anchors[name] = dict(anchor=[int(ax), int(ay)], size=[int(s.shape[1]), int(s.shape[0])])
    old = json.loads((out / "anchors.json").read_text()) if (out / "anchors.json").exists() else {}
    old.update(anchors)
    rows = [f'  "{k}": {{ "anchor": [{v["anchor"][0]}, {v["anchor"][1]}], "size": [{v["size"][0]}, {v["size"][1]}] }}'
            for k, v in sorted(old.items())]
    (out / "anchors.json").write_text("{\n" + ",\n".join(rows) + "\n}\n")  # one drawing a line, as Prettier keeps it


if __name__ == "__main__":
    main(*sys.argv[1:4])
