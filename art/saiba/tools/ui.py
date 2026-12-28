"""Build SAIBA's HPA-1048 select pieces with SHUWA's shared art tools."""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent.parent / "shuwa" / "tools"))
import keys
import crisp
import select_art

ROOT = keys.ROOT
GAME = ROOT / "game/ui"
OUT = ROOT / "out/ui"
SCHEMES = ROOT / "ui/schemes"
BG = (40, 88, 156)


def halves(name):
    sheet = np.array(Image.open(ROOT / f"out/raw/{name}.png").convert("RGB"))
    return zip("ab", np.array_split(sheet, 2, axis=1))


def pixel(rgb, height, extra=None):
    ramps = keys.RAMPS | (extra or {})
    pixels, _, _ = crisp.sprite(rgb, BG, height=height, ramps=ramps, iris="teal", corners=True,
                                keep_small={"white", "ink", "teal", "ruby", "gold"})
    return pixels


def variants():
    OUT.mkdir(parents=True, exist_ok=True)
    for take, rgb in halves("portraits"):
        # The portrait uses fixed colours for the cats and wing shading.
        extra = {"wings": keys.ANGEL["wings"],
                 "steel": ([(176, 176, 208), (104, 104, 144)], (64, 64, 80)),
                 "kuro": ([(56, 56, 88), (32, 32, 56)], (16, 16, 32)),
                 "wind": ([(192, 248, 248), (96, 232, 216)], (32, 144, 152))}
        spr = Image.fromarray(pixel(rgb, 406, extra))
        left = (spr.width - 220) // 2
        spr.crop((left, 0, left+220, 406)).save(OUT / f"portrait-{take}.png")
    for take, rgb in halves("faces"):
        # The teal eyes and feather clasp in each pose sit at different heights.
        # Preserve the narrow nose and smile from the large face at tile resolution.
        head, scale, (x, y) = crisp.sprite(rgb, BG, height=74, ramps=keys.RAMPS, iris="teal", corners=True)
        r, g, b = rgb.transpose(2, 0, 1).astype(int)
        marks = (r < 190) & (r > g + 28) & (g > b)
        for l, t, right, bottom in ([(617, 565, 705, 610), (694, 492, 740, 559)] if take == "a"
                                     else [(518, 595, 616, 644), (591, 520, 640, 590)]):
            yy, xx = np.where(marks[t:bottom, l:right])
            rows = ((yy+t-y)*scale).astype(int)
            cols = ((xx+l-x)*scale).astype(int)
            inside = (rows >= 0) & (rows < head.shape[0]) & (cols >= 0) & (cols < head.shape[1])
            head[rows[inside], cols[inside], :3] = crisp.SKIN_LINE
        head = Image.fromarray(head)
        left, top = (43, 5) if take == "a" else (33, 8)
        tile = head.crop((left, top, left + 24, top + 60))
        Image.alpha_composite(Image.new("RGBA", tile.size, (40, 88, 152, 255)), tile).save(OUT / f"tile-{take}.png")
        if take == "a":
            hud = Image.fromarray(pixel(rgb, 112))
            hud.crop((54, 48, 124, 69)).save(OUT / "hud-face.png")


# Golds of the chosen portrait that are no robe trim: the halo, the feather clasp, the sword's guard and pommel, the
# pendant, the two anklets and the cats' eyes and bells. A gold patch that fits inside one of these boxes (left,
# top, right, bottom) stays gold in every scheme.
KEEP_GOLD = [(58, 0, 185, 74), (96, 74, 110, 87), (53, 95, 109, 128), (99, 147, 113, 160), (106, 131, 133, 147),
             (66, 284, 83, 305), (81, 322, 106, 342), (0, 350, 220, 406)]


def bands():
    """Give the portrait's robe trim the bands' golds, one shade off the halo's, so that the schemes recolour the trim
    alone, as on the six-wing sprites. A portrait that has them is left as it is."""
    path = GAME / "portrait.png"
    spr = np.array(Image.open(path).convert("RGBA"))
    ramp = keys.colours(keys.RAMPS["gold"])
    gold = spr[..., 3].astype(bool) & np.any([(spr[..., :3] == c).all(-1) for c in ramp], axis=0)
    lab, _ = ndi.label(gold, np.ones((3, 3)))
    for i, (rows, cols) in enumerate(ndi.find_objects(lab), 1):
        if any(l <= cols.start and cols.stop <= r and t <= rows.start and rows.stop <= b for l, t, r, b in KEEP_GOLD):
            continue
        for source, target in zip(ramp, keys.colours(keys.BANDS)):
            spr[(lab == i) & (spr[..., :3] == source).all(-1), :3] = target
    Image.fromarray(spr).save(path)


def schemes():
    table = json.loads((GAME / "palettes.json").read_text())
    SCHEMES.mkdir(parents=True, exist_ok=True)
    for key in keys.SIZES:
        src = ROOT / f"sprites/{key}.png"
        for n in range(1, len(table["schemes"])):
            select_art.recolour(src, table["colors"], n).save(SCHEMES / f"{key}-{n+1}.png")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("steps", choices=["variants", "bands", "name", "schemes"], nargs="+")
    GAME.mkdir(parents=True, exist_ok=True)
    for step in parser.parse_args().steps:
        if step == "name":
            select_art.lettering("SAIBA").save(GAME / "name.png")
        elif step == "variants":
            variants()
        elif step == "bands":
            bands()
        else:
            schemes()
