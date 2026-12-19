"""Export SAIBA's two key drawings with SHUWA's pixel pipeline."""
from pathlib import Path
import sys

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT.parent / "shuwa/tools"))
import crisp

# Give each material its own ramp so UI palettes can change the costume independently.
RAMPS = {
    "skin": crisp.RAMPS["skin"],
    "hair": ([(240, 192, 136), (152, 104, 64)], (88, 56, 40)),
    "ink": ([(32, 24, 40)], (16, 16, 24)),
    "white": ([(248, 248, 248), (208, 208, 232)], (104, 104, 136)),
    "gold": ([(248, 200, 48), (200, 120, 8)], (128, 72, 16)),
    "teal": ([(40, 176, 176), (8, 112, 120)], (8, 64, 88)),
    "ruby": ([(224, 24, 40), (152, 8, 32)], (88, 8, 24)),
}
CITY = {
    "coat": ([(248, 232, 208), (184, 152, 128)], (96, 72, 64)),
    "skirt": ([(56, 56, 96), (32, 32, 64)], (16, 16, 40)),
    "boots": ([(144, 80, 40), (88, 48, 24)], (56, 32, 16)),
}
ANGEL = {
    "wings": ([(240, 240, 248), (144, 192, 216)], (64, 96, 136)),
    "armour": ([(184, 184, 208), (112, 112, 144)], (64, 64, 88)),
}

def export(key, materials, scale):
    rgb = np.asarray(Image.open(ROOT / f"refs/{key}.png").convert("RGB"))
    pixels, _, _ = crisp.sprite(
        rgb, (40, 88, 156), scale=scale, ramps=RAMPS | materials,
        corners=True, iris="teal", keep_small={"white", "ink", "teal", "ruby"},
    )
    out = ROOT / "game/drawings"
    out.mkdir(parents=True, exist_ok=True)
    Image.fromarray(pixels).save(out / f"{key}.png")
    print(key, pixels.shape, round(crisp.specks(pixels), 2))

if __name__ == "__main__":
    export("city", CITY, 236 / 886)
    export("six-wing", ANGEL, 0.286)
