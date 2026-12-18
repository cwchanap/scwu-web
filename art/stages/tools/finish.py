"""Fit each drawing in out/raw/ to its stage's size in the game.

  finish.py            -> out/stage/<stage>-<variant>.png, a 256-colour palette PNG at game size (the game's stage format)
                          out/preview/<stage>-<variant>.jpg, the same picture as a small JPEG for review

A drawing in the stage's own shape is only scaled. A 1536 x 1024 fallback drawing loses the padding tools/sheet.py added:
the middle 4:3 of a normal stage, the bottom 2:1 of the wide one.
"""
import os
from pathlib import Path
from PIL import Image

os.chdir(Path(__file__).resolve().parents[1])  # paths below are relative to art/stages
rows = [line.split() for line in Path("stages.txt").read_text().splitlines() if line.strip() and not line.startswith("#")]
for stage, _, game, *_ in rows:
    gw, gh = map(int, game.split("x"))
    for raw in sorted(Path("out/raw").glob(f"{stage}-*.png")):
        im = Image.open(raw).convert("RGB")
        w, h = im.size
        if abs(w * gh - h * gw) > 0.01 * w * gh:  # not the stage's shape: a padded 3:2 drawing
            if gw * 3 > gh * 4:
                im = im.crop((0, h - w * gh // gw, w, h))
            else:
                cw = h * gw // gh
                im = im.crop(((w - cw) // 2, 0, (w - cw) // 2 + cw, h))
        im = im.resize((gw, gh), Image.LANCZOS)
        for folder in ("out/stage", "out/preview"):
            Path(folder).mkdir(parents=True, exist_ok=True)
        pal = im.quantize(256, method=Image.Quantize.MEDIANCUT, kmeans=3, dither=Image.Dither.FLOYDSTEINBERG)
        pal.save(f"out/stage/{raw.stem}.png", optimize=True)
        pal.convert("RGB").save(f"out/preview/{raw.stem}.jpg", quality=88)
        print(f"{raw.name}: {w}x{h} -> {gw}x{gh}")
