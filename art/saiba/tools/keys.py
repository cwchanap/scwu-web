"""Export SAIBA's two key drawings with SHUWA's pixel pipeline."""
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT.parent / "shuwa/tools"))
import crisp

# Colours used during quantization. Separate costume pixels after downsampling.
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


# Game-pixel boundaries for these two keys only. A matching colour outside
# its garment keeps a fixed shade, even when all costume colours change.
SIZES = {"city": (183, 236), "six-wing": (368, 277)}
REGIONS = {
    "city": {
        "coat": [(84, 101), (97, 96), (106, 111), (120, 111), (123, 99), (137, 111), (141, 124),
                 (151, 129), (141, 141), (154, 201), (141, 207), (78, 209),
                 (40, 199), (79, 153), (52, 148)],
        "skirt": [(108, 143), (129, 143), (148, 211), (54, 215), (88, 192)],
        "boots": [(60, 209), (91, 214), (127, 213), (150, 209), (156, 235), (48, 235)],
    },
    "six-wing": {
        "armour": [(173, 137), (185, 129), (210, 128), (218, 151),
                   (212, 167), (184, 165), (178, 154), (184, 147)],
        "bands": [(142, 153), (167, 146), (187, 158), (211, 158), (227, 121),
                  (234, 119), (250, 159), (241, 181), (219, 168), (259, 215),
                  (253, 241), (118, 241), (118, 218), (178, 169), (131, 204), (134, 179)],
    },
}
BANDS = ([(248, 192, 48), (200, 112, 8)], (128, 64, 16))


def colours(ramp):
    tones, edge = ramp
    return [*tones, edge]


def separate_costume(key, pixels, ramps):
    height, width = pixels.shape[:2]
    if (width, height) != SIZES[key]:
        raise ValueError(f"{key} crop changed to {width} × {height}. Check the garment and sword coordinates.")
    # The colour schemes cover both forms, even when exporting just one.
    palette = {colour for ramp in (CITY | ANGEL | ramps | {"bands": BANDS}).values()
               for colour in colours(ramp)}
    rgb = pixels[:, :, :3]
    visible = pixels[:, :, 3] > 0
    for name, points in REGIONS[key].items():
        mask = Image.new("1", SIZES[key])
        ImageDraw.Draw(mask).polygon(points, fill=1)
        inside = np.asarray(mask)
        if name == "bands":
            # Keep the halo, sword and other gold on the original ramp.
            for source, target in zip(colours(ramps["gold"]), colours(BANDS)):
                rgb[visible & inside & (rgb == source).all(2)] = target
        else:
            for r, g, b in colours(ramps[name]):
                fixed = (r - 8, g, b)
                if r < 8 or fixed in palette:
                    raise ValueError(f"{name} needs a distinct fixed colour for {(r, g, b)}")
                rgb[visible & ~inside & (rgb == (r, g, b)).all(2)] = fixed


def check_blade(key, pixels):
    # Teal guard centres and isolated tip search areas in the two key poses.
    y, x = np.indices(pixels.shape[:2])
    if key == "city":
        guard = (158, 150)
        blade = (x >= 156) & (x <= 165) & (y >= 160)
    else:
        guard = (265, 93)
        blade = (x >= 270) & (x <= 315) & (y < 90)
    centre = pixels[guard[1], guard[0]]
    if centre[3] != 255 or tuple(centre[:3]) not in colours(RAMPS["teal"]):
        raise ValueError(f"{key} lacks a teal sword guard at {guard}")
    distance = np.hypot(x - guard[0], y - guard[1])
    length = distance[blade & (pixels[:, :, 3] > 0)].max(initial=0)
    if abs(length - 84) > 1:
        raise ValueError(f"{key} blade measures {length:.1f} px, expected 84 ± 1 px")
    print(f"{key} blade {length:.1f} px")


def render(key, materials, *, height=None, scale=None):
    ramps = RAMPS | materials
    rgb = np.asarray(Image.open(ROOT / f"refs/{key}.png").convert("RGB"))
    pixels, _, _ = crisp.sprite(
        rgb, (40, 88, 156), height=height, scale=scale, ramps=ramps,
        corners=True, iris="teal", keep_small={"white", "ink", "teal", "ruby"},
    )
    separate_costume(key, pixels, ramps)
    check_blade(key, pixels)
    print(key, pixels.shape, round(crisp.specks(pixels), 2))
    return Image.fromarray(pixels)


if __name__ == "__main__":
    # Validate the pair before replacing either drawing.
    city = render("city", CITY, height=236)
    angel = render("six-wing", ANGEL, scale=0.286)
    out = ROOT / "sprites"
    out.mkdir(exist_ok=True)
    city.save(out / "city.png")
    angel.save(out / "six-wing.png")
