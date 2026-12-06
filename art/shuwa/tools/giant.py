"""SHUWA's giant form (HPA-1355): nine drawings at GIANT times his hero size, for THREE MINUTES (HPA-1357).

usage: python3 -I tools/giant.py RAW_DIR REFS_DIR PREV_OUT OUT_DIR
RAW_DIR holds the drawings the giant is cut from (POSES), REFS_DIR the key drawings (hero.png). PREV_OUT is the batch 5
build: its clips are kept and the giant's are added (the page's Giant group, his worker stance beside them). The game's
copies are made by game_art.py, which calls build().

The giant is the hero he already is, only bigger. Each drawing is cut from a full-size drawing at GIANT times the scale his
hero drawings get (tools/crisp.py at that scale), never an enlarged game drawing, so his pixels and his 1 px outline are the
cast's size. Four poses are new (the `giant` batch in poses.txt): a heavy step on each leg, and the stomp's lift and impact.
Five are drawings he already has, cut again: his hero stance (rc-117), ULTRA CHOP (chop-1 to chop-3) and the fist-up pose
he grows and shrinks on (p-fistup, round 7's drawing).

Size: the head match against the hero key drawing, as every hero drawing; a head the template misses is sized by its eye
(b5_poses.lost_head). rc-117 keeps the head scale it has in the game (FIXED), so the giant stance is that drawing at exactly
GIANT times. Anchor: the point on the floor under him. Its x is the canvas column he is drawn on (posref.POINT: where the
key drawing stands, which the model keeps him over), the column ULTRA CHOP's drawings are placed by today, so he stands in
one place from pose to pose. A pose on one foot (PLANT) is placed instead so that foot stands where the stance has it: the
planted foot stays still and his body shifts over it. Its y is the row under his lowest pixel, the foot he stands on.
"""
import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
import crisp  # noqa: E402
from b5_poses import lost_head  # noqa: E402
from posref import POINT  # noqa: E402
from v4 import BLUE, SPRITE_H_P, Frame, Ref, feet, load, pixel, save  # noqa: E402

# Times his hero size: as big as he can stand under the HUD. The floor is at source y 424 and the HUD (bars, faces, names,
# his lamp pips) ends at about y 67, and it draws over the fighters, so 357 px are free; his hero stance (rc-117, 219 px)
# fits up to 1.63 times. At 1.6 the giant stance is 259 x 350 and his fin stops just under the HUD. (HPA-1355 asked for
# about 1.8, from a sketch that drew the fighters 20% small for its screen: at 1.8 his fin and helmet go behind the bars.)
# The grow pose (giant-grow, 393 px) reaches y 31, so its raised fist, about 36 px, is drawn behind the bars: fine for a
# pose he passes through while he grows.
GIANT = 1.6
# giant drawing -> the drawing it is cut from
POSES = {
    "giant-stance": "rc-117",
    "giant-walk-1": "giant-walk-1",  # standing on his back leg, the front leg lifted to step
    "giant-walk-2": "giant-walk-2",  # standing on his front leg, the back leg lifted behind him
    "giant-stomp-1": "giant-stomp-1",  # the lift: front knee up, arms out
    "giant-stomp-2": "giant-stomp-2",  # the impact: wide, low stance
    "giant-chop-1": "chop-1",
    "giant-chop-2": "chop-2",
    "giant-chop-3": "chop-3",
    "giant-grow": "p-fistup",
}
# A pose on one foot -> that foot ("back" or "front"), which stands where the stance has it so it does not slide.
PLANT = {"giant-walk-1": "back", "giant-walk-2": "front", "giant-stomp-1": "back"}
# A head scale that is not matched here: rc-117's head does not match, and the game cuts it at batch 3's hero median.
FIXED = {"rc-117": 0.94}
# Preview clips: key -> [(drawing, hold in ms)]. Only for checking the poses by eye: HPA-1357 times the moves. LOOPS play on.
CLIPS = {
    "giantStance": [("giant-stance", 600)],
    "giantWalk": [("giant-walk-1", 300), ("giant-stance", 160), ("giant-walk-2", 300), ("giant-stance", 160)],
    "giantStomp": [("giant-stance", 200), ("giant-stomp-1", 400), ("giant-stomp-2", 500)],
    "giantChop": [("giant-chop-1", 200), ("giant-chop-2", 240), ("giant-chop-3", 180)],
    "giantGrow": [("giant-grow", 600)],
}
LOOPS = {"giantStance", "giantWalk", "giantGrow"}
LAMP = {*BLUE, crisp.RAMPS["blue"][1]}  # the chest lamp's three blues, which the game recolours (spec.json swaps)


def soles(spr, x):
    """The middle of each sole on the floor (the lowest 3 rows), back to front, in px from column x."""
    al = spr[..., 3] > 0
    bot = np.nonzero(al.any(1))[0].max()
    cols = np.nonzero(al[max(0, bot - 2):bot + 1].any(0))[0]
    return [(r[0] + r[-1]) / 2 - x for r in np.split(cols, np.nonzero(np.diff(cols) > 2)[0] + 1)]


def build(raw, refs_dir):
    """The giant drawings: ({name: RGBA sprite}, {name: [anchor x, anchor y]}, {name: report})."""
    raw, refs_dir = Path(raw), Path(refs_dir)
    key, bg = load(refs_dir, "hero")
    ref = Ref(key, bg)
    base = SPRITE_H_P / ref.fig_h  # a hero drawing's scale, as game_art.py's
    sprites, anchors, report = {}, {}, {}
    if missing := [src for src in POSES.values() if not (raw / f"{src}.png").exists()]:
        sys.exit(f"no raw drawing in {raw} for {', '.join(missing)}: the giant is cut from them (README, His giant form)")
    for name, src in POSES.items():
        a, bg = load(raw, src)
        if src in FIXED:
            f, score = FIXED[src], 1.0
        else:
            (f, _, _), score = ref.find(a, np.arange(0.75, 1.26, 0.01))
            if score < 0.6:
                f, score = lost_head(a, key, f, score)
        if score < 0.6:
            sys.exit(f"{src}: neither his head nor his eye sizes it; give it a scale in FIXED")
        s = base * GIANT / f
        spr, (x0, _) = pixel(a, bg, s, line_scale=base / f)  # his hero drawings' line width: a coloured outline
        sprites[name] = spr
        column = POINT["hero", f"{a.shape[1]}x{a.shape[0]}"][0]  # the canvas column of his key drawing, for this canvas
        anchors[name] = [round((column - x0) * s), int(feet(spr)[1])]
        lamp = sum(int(np.all(spr[..., :3] == c, -1)[spr[..., 3] > 0].sum()) for c in LAMP)
        report[name] = dict(source=src, head=round(float(f), 3), size=f"{spr.shape[1]}x{spr.shape[0]}", lamp_px=lamp)
    stance = soles(sprites["giant-stance"], anchors["giant-stance"][0])
    if len(stance) != 2:
        sys.exit(f"giant-stance: {len(stance)} soles on the floor, not 2; PLANT needs both")
    stance = dict(back=stance[0], front=stance[1])
    for name, foot in PLANT.items():
        sole = soles(sprites[name], 0)
        if len(sole) != 1:
            sys.exit(f"{name}: {len(sole)} soles on the floor, not 1; check the drawing or take it out of PLANT")
        anchors[name][0] = round(sole[0] - stance[foot])  # a typo in PLANT is a KeyError
    for name, r in report.items():  # where his feet stand, for HPA-1357's boxes and steps
        r.update(anchor=anchors[name], soles=[round(v) for v in soles(sprites[name], anchors[name][0])])
    return sprites, anchors, report


def main(raw, refs_dir, prev, out):
    prev, out = Path(prev), Path(out)
    if out.exists():
        shutil.rmtree(out)
    shutil.copytree(prev, out)
    meta = json.loads((out / "frames.json").read_text())
    spr, anchor, report = build(raw, refs_dir)
    for clip, beats in CLIPS.items():
        meta[clip] = save(clip, [Frame(ms).add(np.ascontiguousarray(spr[n]), *anchor[n]) for n, ms in beats], out,
                          clip in LOOPS)
    (out / "frames.json").write_text(json.dumps(meta, indent=1, default=int))
    (out / "report-giant.json").write_text(json.dumps(report, indent=1))
    for n, s in spr.items():
        Image.fromarray(s).save(out / f"key-{n}.png")
    for n, r in report.items():
        print(f"{n:13s} {r}")


if __name__ == "__main__":
    main(*sys.argv[1:5])
