"""Batch 5 builder: SHUWA's own basic attacks (HPA-1358), the preview clips.

usage: python3 -I tools/b5.py RAW_DIR REFS_DIR PREV_OUT OUT_DIR RYUKO_JSON RYUKO_PNG_DIR
RAW_DIR holds the batch 5 drawings (<pose>.png, see b5_poses.POSES); REFS_DIR the key drawings (base.png, hero.png).
PREV_OUT is the batch 4 build: its clips are kept and the seven attacks are added to them.

Unlike b2, a clip does not play RYUKO's script. Each attack is its three drawings at the holds in b5_poses.CLIPS, which
add up to the length HPA-1359 gives the attack. A drawing is cut as b2 cuts its free poses (same head match, same scale,
and the median of the batch for a head that does not match), so the page shows what game_art.py puts in the game. Its
anchor height is its lowest row plus RYUKO's offset from feet to position point in the beat it replaces (b5_poses.POSES);
its anchor x is the canvas column he is drawn on (b5_poses.canvas_x).
"""
import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
import crisp  # noqa: E402
from b5_poses import CLIPS, POSES, canvas_x, eye_factor  # noqa: E402
from v4 import BASE_ACTION, Frame, Ref, feet, load, pixel, save  # noqa: E402


def main(raw, ref_dir, prev, out, ryuko_json, ryuko_png):
    raw, ref_dir, prev, out, ryuko_png = map(Path, (raw, ref_dir, prev, out, ryuko_png))
    R = json.loads(Path(ryuko_json).read_text())
    if out.exists():
        shutil.rmtree(out)
    shutil.copytree(prev, out)
    meta = json.loads((out / "frames.json").read_text())

    refs = {}
    for form, h in (("base", 208.0), ("hero", 205.0)):
        a, bg = load(ref_dir, form)
        r = Ref(a, bg)
        refs[form] = (r, h / r.fig_h)
    hero_key = load(ref_dir, "hero")[0]

    def height_offset(n):
        """RYUKO's position point minus his feet, vertically, in image n (sprite px; same scale as SHUWA's)."""
        _, dy, _, h = R["frames"][str(n)]
        im = np.asarray(Image.open(ryuko_png / f"{n}.png").convert("RGBA"))
        return (h - dy) - feet(im)[1]

    found = {}
    for name, (_, form, _, _) in POSES.items():
        if not (raw / f"{name}.png").exists():
            print("missing", name)
            continue
        a, bg = load(raw, name)
        (f, hx, _), score = refs[form][0].find(a, np.arange(0.75, 1.26, 0.01))
        if score < 0.6 and form == "hero":  # a head the template can't find: size it by its eye
            f = eye_factor(a, hero_key) or f
            score = 0.6 if 0.6 < f < 1.3 else score
        found[name] = a, bg, f, score
    # as in b2: a pose whose head can't be matched (and has no eye to measure) takes its form's median
    median = {form: float(np.median([v[2] for k, v in found.items() if POSES[k][1] == form and v[3] >= 0.6] or [1.0]))
              for form in refs}

    spr, anchor, report = {}, {}, {}
    for name, (a, bg, f, score) in found.items():
        n, form, size, _ = POSES[name]
        use = f if score >= 0.6 else median[form]
        s0 = refs[form][1] * (BASE_ACTION if form == "base" else 1)
        spr[name], (x0, _) = pixel(a, bg, s0 / use)
        ay = feet(spr[name])[1] + height_offset(n)
        anchor[name] = round((canvas_x(name) - x0) * s0 / use), ay
        right = int(np.nonzero((spr[name][..., 3] > 0).any(0))[0].max())
        report[name] = dict(head=round(float(f), 3), head_score=round(float(score), 3), used=round(float(use), 3),
                            size=f"{spr[name].shape[1]}x{spr[name].shape[0]}", anchor=[int(anchor[name][0]), int(anchor[name][1])],
                            reach=right - int(anchor[name][0]), specks=round(float(crisp.specks(spr[name])), 1))

    for clip, beats in CLIPS.items():
        if any(name not in spr for name, _ in beats):
            continue
        meta[clip] = save(clip, [Frame(ms).add(np.ascontiguousarray(spr[name]), *anchor[name]) for name, ms in beats], out, False)

    (out / "frames.json").write_text(json.dumps(meta, indent=1, default=int))
    (out / "report-b5.json").write_text(json.dumps(report, indent=1))
    for n, s in spr.items():
        Image.fromarray(s).save(out / f"key-{n}.png")
    for n, r in report.items():
        print(f"{n:7s} {r}")


if __name__ == "__main__":
    main(*sys.argv[1:7])
