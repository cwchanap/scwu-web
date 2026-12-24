"""Build SAIBA's two cats and the two birds of AKASHIC BUSTER into game-size sprites.

usage: python3 -I tools/beasts.py [POSE...] [--raw DIR] [--out DIR]     default: every one that is in out/raw/
Reads out/raw/<pose>.png (the batches beasts and beasts2 of poses.txt). The cats go to sprites/ and sprites/anchors.json with
her drawings; the birds are effects and go to fx/ and fx/anchors.json. The anchor is the middle of the body for a bird and for
a clinging cat, and the floor under the middle for a running or leaping one. --out writes them all to one folder instead.

A set (kuro-run-1 and -2, say) is pixelled at one scale, from the width or height of its first drawing (SETS), so the first
one's raw drawing must be there too.
"""
import argparse
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from build import BG, ROOT, load  # noqa: E402  (puts SHUWA's tools on the path)
import crisp  # noqa: E402
import keys  # noqa: E402
from save import save  # noqa: E402

# No colour scheme changes a cat or a bird, so these are her fixed shades only.
GOLD, RUBY, WHITE = (keys.RAMPS[n] for n in ("gold", "ruby", "white"))
SKY = keys.ANGEL["wings"]
PINK = ([(248, 216, 192), (232, 144, 128)], (168, 80, 64))  # inside an ear, a nose
KURO = {"fur": ([(56, 64, 88), (32, 24, 40)], (16, 16, 24)), "gold": GOLD, "ruby": RUBY, "white": WHITE, "pink": PINK}
SHIRO = {"white": WHITE, "gold": GOLD, "ruby": RUBY, "ink": keys.RAMPS["ink"], "pink": PINK}
FIRE = {"white": ([(248, 248, 248), (240, 232, 208)], (200, 120, 8)), "gold": GOLD, "ruby": RUBY}
SILVER = {"white": WHITE, "steel": ([(176, 184, 208), (104, 112, 144)], (56, 64, 88)), "sky": SKY, "gold": GOLD,
          "teal": keys.RAMPS["teal"], "ruby": RUBY, "ink": keys.RAMPS["ink"]}
# set -> (its colours, "w" or "h" and how many game px its first drawing is across or high, where its anchor is)
SETS = {
    "kuro-run": (KURO, "w", 88, "floor"),
    "kuro-cling": (KURO, "h", 62, "middle"),
    "shiro-leap": (SHIRO, "w", 88, "floor"),
    "shiro-cling": (SHIRO, "h", 62, "middle"),
    "fire": (FIRE, "w", 180, "middle"),
    "silver": (SILVER, "w", 210, "middle"),
}


def one(path, first, look):
    ramps, side, size, where = look
    ys, xs = np.nonzero(crisp.figure_mask(load(first), BG))
    across = np.ptp(xs if side == "w" else ys) + 1
    spr, _, _ = crisp.sprite(load(path), BG, scale=size / across, ramps=ramps, corners=True, face=False,
                             keep_small={"gold", "ruby", "ink", "teal"})
    if where == "floor":
        return spr, (spr.shape[1] // 2, spr.shape[0])
    ys, xs = np.nonzero(spr[..., 3])
    return spr, (int(np.median(xs)), int(np.median(ys)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("names", nargs="*")
    ap.add_argument("--raw", type=Path, default=ROOT / "out/raw")
    ap.add_argument("--out", type=Path)
    a = ap.parse_args()
    names = a.names or sorted(p.stem for p in a.raw.glob("*.png") if p.stem.rpartition("-")[0] in SETS)
    done = {"sprites": {}, "fx": {}}
    for name in names:
        kind = name.rpartition("-")[0]
        if kind not in SETS:
            sys.exit(f"unknown: {name}. One of {', '.join(SETS)}, with its number.")
        spr, at = one(a.raw / f"{name}.png", a.raw / f"{kind}-1.png", SETS[kind])
        done["fx" if kind in ("fire", "silver") else "sprites"][name] = spr, at
        print(f"{name:14s} {spr.shape[1]:3d}x{spr.shape[0]:3d}")
    for folder, every in done.items():
        if every:
            save(every, a.out or ROOT / folder)


if __name__ == "__main__":
    main()
